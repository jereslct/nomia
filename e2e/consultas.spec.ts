// Contrato de datos: cada pantalla tiene que seguir pidiendo exactamente lo mismo al backend.
// Si un cambio visual altera este archivo, cambio una consulta.
import { test, expect, open, ADMIN_PAGES, USER_PAGES, type Role } from "./fake";

const PAGES: [Role, [string, string][]][] = [["admin", ADMIN_PAGES], ["user", USER_PAGES]];

for (const [role, pages] of PAGES) {
  for (const [path] of pages) {
    test(`${role} ${path}`, async ({ page, backend }) => {
      await backend.signIn(page, role);
      await open(page, path);
      await page.waitForTimeout(500);
      const calls = backend.calls
        .filter((c) => !c.path.startsWith("/auth/"))
        .map((c) => `${c.method} ${c.path}${decodeURIComponent(c.search)}${c.body ? " " + JSON.stringify(c.body) : ""}`)
        .sort();
      // El numero de repeticiones depende de los efectos de React; importa el conjunto.
      expect([...new Set(calls)].join("\n") + "\n").toMatchSnapshot(`${role}${path.replace(/\//g, "-")}.txt`);
    });
  }
}
