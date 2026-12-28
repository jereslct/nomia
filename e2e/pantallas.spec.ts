import AxeBuilder from "@axe-core/playwright";
import { test, expect, open, ADMIN_PAGES, USER_PAGES, PUBLIC_PAGES, type Role } from "./fake";

const SIZES = { escritorio: { width: 1366, height: 900 }, celular: { width: 390, height: 844 } };
const PAGES: [Role, [string, string][]][] = [["admin", ADMIN_PAGES], ["user", USER_PAGES], ["anon", PUBLIC_PAGES]];

for (const [size, viewport] of Object.entries(SIZES)) {
  test.describe(size, () => {
    test.use({ viewport });
    for (const [role, pages] of PAGES) {
      for (const [path, heading] of pages) {
        test(`${role} ${path}: carga, sin desborde y sin fallas graves de accesibilidad`, async ({ page, backend }) => {
          await backend.signIn(page, role);
          await open(page, path);
          if (heading) await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
          await expect(page.locator("h1:visible, h2:visible").first()).toBeVisible();
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          expect(overflow, "desborde horizontal").toBeLessThanOrEqual(1);
          if (size === "celular" && path !== "/") { // la comparativa de la portada se desliza a proposito
            const anchas = await page.locator("table").evaluateAll((ts) =>
              ts.filter((t) => t.parentElement!.scrollWidth - t.parentElement!.clientWidth > 1).map((t) => t.textContent!.slice(0, 80)));
            expect(anchas, "tablas con desplazamiento lateral").toEqual([]);
          }
          // Se apagan las animaciones para medir el contraste en el estado final.
          await page.addStyleTag({ content: "*,*::before,*::after{animation:none!important;transition:none!important;opacity:1}" });
          const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
          const serious = violations
            .filter((v) => v.impact === "serious" || v.impact === "critical")
            .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ") + " {" + n.html.slice(0, 160) + "}").slice(0, 3).join(" | ")}`);
          expect(serious).toEqual([]);
        });
      }
    }
  });
}
