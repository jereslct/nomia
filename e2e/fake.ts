import { test as base, expect, type Page, type Route } from "@playwright/test";

/** Lunes 28/12/2026 12:00 en Argentina: el reloj del navegador queda fijo. */
export const NOW = new Date("2026-12-28T15:00:00Z");

const at = (h: number, m: number, daysAgo = 0) =>
  new Date(Date.UTC(2026, 11, 28 - daysAgo, h + 3, m)).toISOString();

export const USER_ID = "00000000-0000-4000-8000-000000000001";
export const ORG_ID = "00000000-0000-4000-8000-0000000000a1";
const uid = (i: number) => (i === 0 ? USER_ID : `00000000-0000-4000-8000-00000000010${i}`);
const PEOPLE = ["Ana Pereyra", "Bruno Gómez", "Carla Sosa", "Diego Funes", "Elena Ruiz", "Fabián Ortiz"];
const mail = (n: string) => `${n.split(" ")[0].toLowerCase()}@demo.test`;
const org = { id: ORG_ID, name: "Panadería La Espiga", owner_id: USER_ID, created_at: at(9, 0, 90) };

function seed(): Record<string, Record<string, unknown>[]> {
  const attendance: Record<string, unknown>[] = [];
  const locations = { name: "Local Centro", organization_id: ORG_ID, organizations: { name: org.name } };
  for (let d = 0; d < 6; d++) {
    PEOPLE.forEach((_, i) => {
      if (d === 0 && i > 3) return;
      const late = (i + d) % 4 === 1;
      const common = { user_id: uid(i), organization_id: ORG_ID, location_id: "l1", locations };
      attendance.push({ id: `r${d}-${i}e`, record_type: "entrada", recorded_at: at(late ? 9 : 8, late ? 40 : 1 + i, d), ...common });
      if (d > 0 || i === 2) attendance.push({ id: `r${d}-${i}s`, record_type: "salida", recorded_at: at(d ? 17 : 11, 4 + i, d), ...common });
    });
  }
  attendance.sort((a, b) => String(b.recorded_at).localeCompare(String(a.recorded_at)));
  return {
    profiles: PEOPLE.map((n, i) => ({ id: `p${i}`, user_id: uid(i), full_name: n, email: mail(n), avatar_url: null, phone_number: `11 5555-000${i}` })),
    organizations: [org],
    organization_members: PEOPLE.map((n, i) => ({ id: `m${i}`, organization_id: ORG_ID, user_id: uid(i), invited_email: mail(n), status: i === 5 ? "pending" : "accepted", role: i === 0 ? "admin" : "user", created_at: at(9, 0, 30 + i), organizations: org })),
    work_shifts: [
      { id: "s1", organization_id: ORG_ID, name: "Mañana", start_time: "08:00:00", end_time: "16:00:00", active_days: [1, 2, 3, 4, 5, 6], is_default: true, entry_grace_minutes: 10, exit_grace_minutes: 10 },
      { id: "s2", organization_id: ORG_ID, name: "Tarde", start_time: "14:00:00", end_time: "22:00:00", active_days: [1, 2, 3, 4, 5], is_default: false, entry_grace_minutes: 10, exit_grace_minutes: 10 },
    ],
    employee_assignments: PEOPLE.map((_, i) => ({ id: `a${i}`, organization_id: ORG_ID, user_id: uid(i), shift_id: "s1" })),
    locations: [{ id: "l1", organization_id: ORG_ID, name: "Local Centro", address: "San Martín 450", is_active: true, latitude: -34.6, longitude: -58.4, radius_meters: 100, created_at: at(9, 0, 90), organizations: { name: org.name } }],
    attendance_records: attendance,
    qr_codes: [],
    absences: [{ id: "ab1", organization_id: ORG_ID, user_id: uid(3), date: "2026-12-24", status: "pending", type: "unjustified", reason: null, justification: null, created_at: at(9, 0, 4) }],
    vacation_requests: [{ id: "v1", organization_id: ORG_ID, user_id: USER_ID, start_date: "2027-01-05", end_date: "2027-01-09", days_count: 5, status: "pending", reason: "Familia", created_at: at(9, 0, 3) }],
    vacation_balances: [{ id: "vb1", organization_id: ORG_ID, user_id: USER_ID, year: 2026, total_days: 14, used_days: 4 }],
    pay_stubs: [{ id: "ps1", organization_id: ORG_ID, user_id: USER_ID, period_month: 11, period_year: 2026, file_name: "recibo-noviembre.pdf", file_url: "x/y.pdf", file_size: 12000, created_at: at(9, 0, 20), downloaded_at: null }],
    employee_documents: [{ id: "d1", organization_id: ORG_ID, user_id: USER_ID, document_type: "other", status: "pending", file_name: "dni.pdf", file_url: "x/dni.pdf", file_size: 9000, created_at: at(9, 0, 50) }],
    performance_evaluations: [], evaluation_templates: [], organization_subscriptions: [], security_audit_events: [],
  };
}

export type Call = { method: string; path: string; search: string; body: unknown };
export type Role = "admin" | "user" | "anon";

const session = (() => {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const exp = Math.floor(NOW.getTime() / 1000) + 36_000;
  const user = { id: USER_ID, aud: "authenticated", role: "authenticated", email: "ana@demo.test", user_metadata: {}, app_metadata: {}, created_at: at(9, 0, 90) };
  return { access_token: `${b64({ alg: "HS256" })}.${b64({ sub: USER_ID, exp, role: "authenticated" })}.x`, refresh_token: "r", token_type: "bearer", expires_in: 36_000, expires_at: exp, user };
})();

export class FakeBackend {
  role: Role = "admin";
  db = seed();
  calls: Call[] = [];
  functions: Record<string, unknown> = {
    "validate-qr-scan": { success: true, record_type: "entrada", message: "Fichaje registrado", verification_status: "verified" },
    "create-employee": { success: true },
    "generate-secure-qr": { success: true, qr_code: "nomia:E2E", expires_in_seconds: 300 },
  };

  async handle(route: Route) {
    const req = route.request();
    const url = new URL(req.url());
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "content-range" };
    const send = (body: unknown, extra: Record<string, string> = {}, status = 200) =>
      route.fulfill({ status, headers: { ...headers, "content-type": "application/json", ...extra }, body: JSON.stringify(body) });
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });

    let body: unknown = null;
    try { body = req.postDataJSON(); } catch { body = req.postData(); }
    this.calls.push({ method: req.method(), path: url.pathname, search: url.search, body });

    if (url.pathname.startsWith("/auth/")) return send(url.pathname.endsWith("/user") ? session.user : session);
    if (url.pathname.startsWith("/functions/v1/")) return send(this.functions[url.pathname.split("/").pop()!] ?? {});
    if (!url.pathname.startsWith("/rest/v1/")) return send({});

    const table = url.pathname.split("/").pop()!;
    let rows = table === "user_roles" ? [{ user_id: USER_ID, role: this.role }] : this.db[table] ?? [];
    for (const [k, v] of url.searchParams) {
      const has = (r: Record<string, unknown>) => k in r;
      if (v.startsWith("eq.")) rows = rows.filter((r) => !has(r) || String(r[k]) === v.slice(3));
      else if (v.startsWith("in.(")) {
        const set = v.slice(4, -1).split(",").map((x) => x.replace(/"/g, ""));
        rows = rows.filter((r) => !has(r) || set.includes(String(r[k])));
      } else if (v.startsWith("gte.")) rows = rows.filter((r) => !has(r) || String(r[k]) >= v.slice(4));
      else if (v.startsWith("lte.")) rows = rows.filter((r) => !has(r) || String(r[k]) <= v.slice(4));
    }
    const order = url.searchParams.get("order");
    if (order) {
      const [col, dir] = order.split(".");
      rows = [...rows].sort((a, b) => String(a[col]).localeCompare(String(b[col])) * (dir === "desc" ? -1 : 1));
    }
    const limit = Number(url.searchParams.get("limit"));
    if (limit) rows = rows.slice(0, limit);
    const single = (req.headers().accept ?? "").includes("pgrst.object");

    if (req.method() === "POST") {
      const created = { id: "nuevo-id", created_at: NOW.toISOString(), ...(Array.isArray(body) ? body[0] : (body as object)) };
      return send(single ? created : [created], {}, 201);
    }
    if (req.method() === "PATCH" || req.method() === "DELETE") return send(single ? rows[0] ?? null : rows);

    const range = { "content-range": `0-${Math.max(rows.length - 1, 0)}/${rows.length}` };
    if (req.method() === "HEAD") return route.fulfill({ status: 200, headers: { ...headers, ...range } });
    return send(single ? rows[0] ?? null : rows, range);
  }

  /** Cambia el rol antes de abrir la primera pantalla. */
  async signIn(page: Page, role: Role) {
    this.role = role;
    if (role === "anon") return;
    await page.addInitScript((s) => {
      if (!sessionStorage.getItem("e2e-salio")) localStorage.setItem("sb-fakesb-auth-token", s);
    }, JSON.stringify(session));
  }
}

export const test = base.extend<{ backend: FakeBackend; pageErrors: string[] }>({
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await use(errors);
      expect(errors, "errores de JavaScript en la pagina").toEqual([]);
    },
    { auto: true },
  ],
  backend: [
    async ({ page }, use) => {
      const backend = new FakeBackend();
      // Todo lo que no sea la app local se corta; el backend falso se registra despues y gana.
      await page.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
      await page.route(/fakesb\.localhost/, (r) => backend.handle(r));
      await page.clock.setFixedTime(NOW);
      await use(backend);
    },
    { auto: true },
  ],
});
export { expect };

export const ADMIN_PAGES: [string, string][] = [
  ["/panel", "Nomia"], ["/admin", "En vivo"], ["/admin/empleados", "Empleados"], ["/admin/reportes", "Reportes"],
  ["/admin/turnos", ""], ["/admin/ausencias", ""], ["/admin/legajos", ""], ["/admin/recibos", ""],
  ["/admin/vacaciones", ""], ["/admin/ubicaciones", ""], ["/admin/qr", ""], ["/admin/suscripcion", ""],
];
export const USER_PAGES: [string, string][] = [
  ["/panel", "Nomia"], ["/escanear", "Escanear QR"], ["/historial", ""], ["/perfil", ""], ["/perfil/documentos", ""],
  ["/empleado", ""], ["/ausencias", ""], ["/recibos", ""], ["/vacaciones", ""],
];
export const PUBLIC_PAGES: [string, string][] = [["/", ""], ["/acceso", ""], ["/no-existe", ""]];

/** Abre una pantalla y espera a que terminen las cargas. */
export async function open(page: Page, path: string) {
  await page.goto(path, { waitUntil: "networkidle" });
  await expect(page.locator(".animate-spin:visible, [data-loading]:visible")).toHaveCount(0);
}
