import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AppShell } from "./AppShell";
import { ROUTES } from "@/lib/routes";

const show = (isAdmin: boolean, path: string = ROUTES.PANEL) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppShell isAdmin={isAdmin}>contenido</AppShell>
    </MemoryRouter>,
  );

describe("AppShell", () => {
  it("muestra las secciones de administración solo al administrador", () => {
    show(true);
    expect(screen.getByRole("link", { name: "Ubicaciones" }).getAttribute("href")).toBe(ROUTES.ADMIN_UBICACIONES);
    expect(screen.queryByRole("link", { name: "Fichar" })).toBeNull();
  });

  it("no ofrece al empleado ninguna ruta de administración ni el plan", () => {
    show(false);
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href") ?? "");
    expect(hrefs.filter((h) => h.startsWith(ROUTES.ADMIN))).toEqual([]);
  });

  it("marca Personas como sección actual en sus subpáginas", () => {
    show(true, ROUTES.ADMIN_RECIBOS);
    const bar = screen.getByRole("navigation", { name: "Accesos rápidos" });
    expect(within(bar).getByRole("link", { name: "Personas" }).getAttribute("aria-current")).toBe("page");
  });
});
