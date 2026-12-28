import { defineConfig } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 4317);

// La app corre contra un Supabase falso (e2e/fake.ts): ningun pedido sale de la maquina.
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  workers: 2,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  snapshotPathTemplate: "{testDir}/__snapshots__/{testFilePath}/{arg}{ext}",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "es-AR",
    timezoneId: "America/Argentina/Buenos_Aires",
    viewport: { width: 1366, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      VITE_SUPABASE_URL: "http://fakesb.localhost:54999",
      VITE_SUPABASE_PUBLISHABLE_KEY: "clave-falsa-e2e",
      VITE_SUPABASE_PROJECT_ID: "fakesb",
    },
  },
});
