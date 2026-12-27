import {
  z,
  preflight,
  parseBody,
  authenticate,
  quota,
  audit,
  response,
  failure,
  HttpError,
} from "../_shared/security.ts";

const schema = z
  .object({
    confirmation: z.literal("ELIMINAR"),
  })
  .strict();

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  try {
    const { admin, user } = await authenticate(req);
    await parseBody(req, schema);

    // Apply rate limit when migration 0011 is applied; never block deletion solely on missing quota action
    try {
      await quota(admin, user.id, "account.delete");
    } catch (err) {
      if (err instanceof HttpError && err.status === 429) {
        throw err;
      }
    }

    // Prevent leaving active employees orphaned under a deleted sole owner
    const { data: ownedOrgs } = await admin
      .from("organizations")
      .select("id")
      .eq("owner_id", user.id);

    const ownedOrgIds = (ownedOrgs ?? []).map((o: { id: string }) => o.id);
    for (const orgId of ownedOrgIds) {
      const { count } = await admin
        .from("organization_members")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", orgId)
        .eq("status", "accepted")
        .neq("user_id", user.id);

      if ((count ?? 0) > 0) {
        throw new HttpError(
          409,
          "Sos titular de una organización con empleados activos. Desvinculá o transferí al equipo antes de eliminar tu cuenta.",
          "ORG_OWNER_HAS_MEMBERS",
        );
      }
    }

    const { data: memberRow } = await admin
      .from("organization_members")
      .select("organization_id")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();

    const auditOrgId = ownedOrgIds[0] ?? memberRow?.organization_id ?? null;
    await audit(admin, user.id, "account.self_delete", auditOrgId, user.id);

    // Best-effort cleanup of user-owned operational rows (gracefully ignores missing 0011 table)
    await admin.from("device_push_tokens").delete().eq("user_id", user.id).catch(() => undefined);
    await admin.from("organization_members").delete().eq("user_id", user.id);
    await admin.from("user_roles").delete().eq("user_id", user.id);
    if (ownedOrgIds.length > 0) {
      await admin.from("organizations").delete().in("id", ownedOrgIds).eq("owner_id", user.id);
    }
    await admin.from("profiles").delete().eq("user_id", user.id);

    const { error: deleteErr } = await admin.auth.admin.deleteUser(user.id);
    if (deleteErr) {
      throw new HttpError(500, "No se pudo eliminar la cuenta", "DELETE_FAILED");
    }

    return response(req, { success: true });
  } catch (e) {
    return failure(req, e);
  }
});
