// Qué hacer cuando falla `validate-qr-scan`. Sin dependencias de React Native para poder probarlo.
export type ScanFailure = {
  /** offline: no hubo respuesta. rejected: el servidor la rechazó. server: respondió, pero no pudo ahora. */
  kind: "offline" | "rejected" | "server";
  code: string;
  message: string | null;
};

/** Con un estado no 2xx supabase-js deja `data` en null: el motivo viene en `error.context`. */
export async function readScanFailure(data: unknown, error: unknown): Promise<ScanFailure> {
  const context = (error as { context?: Partial<Response> } | null)?.context;
  const status = typeof context?.status === "number" ? context.status : null;
  let body = data as { code?: string; error?: string; message?: string } | null;
  if (!body && status !== null) {
    try {
      body = (await context?.clone?.().json()) as typeof body;
    } catch {
      // Respuesta sin JSON: alcanza con el estado.
    }
  }
  const code = body?.code ?? "";
  const message = body?.error ?? body?.message ?? null;

  // Sin estado HTTP: o no hubo respuesta (error) o respondió 2xx sin éxito (sin error).
  if (status === null) return { kind: error ? "offline" : "rejected", code, message };
  const rejected = status >= 400 && status < 500 && ![401, 408, 429].includes(status);
  return { kind: rejected ? "rejected" : "server", code, message };
}
