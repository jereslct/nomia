import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import QRCode from "react-qr-code";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { test, expect, open, ORG_ID } from "./fake";

/** Reemplaza la camara por un lienzo que muestra el QR: html5-qrcode lo decodifica de verdad. */
async function fakeCamera(page: Page, value: string) {
  const svg = renderToStaticMarkup(createElement(((QRCode as unknown as { default?: unknown }).default ?? QRCode) as never, { value, size: 256, xmlns: "http://www.w3.org/2000/svg" } as never));
  await page.addInitScript((markup) => {
    const img = new Image();
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(markup);
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 640;
      const ctx = canvas.getContext("2d")!;
      const draw = () => {
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, 640, 640);
        if (img.complete) ctx.drawImage(img, 170, 170, 300, 300);
      };
      draw();
      setInterval(draw, 100);
      return canvas.captureStream(10);
    };
  }, svg);
}

test("ingresar: valida los campos y entra al panel", async ({ page, backend }) => {
  backend.role = "admin";
  await open(page, "/acceso");
  await page.getByRole("button", { name: "Iniciar Sesión" }).click();
  await expect(page.getByText("Correo electrónico inválido")).toBeVisible();
  expect(backend.calls.filter((c) => c.path === "/auth/v1/token")).toHaveLength(0);

  await page.getByLabel("Correo electrónico").fill("ana@demo.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("secreta123");
  await page.getByRole("button", { name: "Iniciar Sesión" }).click();
  await expect(page).toHaveURL(/\/panel$/);
  const token = backend.calls.find((c) => c.path === "/auth/v1/token");
  expect(token?.body).toMatchObject({ email: "ana@demo.test", password: "secreta123" });
});

test("fichar: escanea el QR y avisa el resultado", async ({ page, backend }) => {
  await backend.signIn(page, "user");
  await fakeCamera(page, "nomia:E2E");
  await open(page, "/escanear");
  await page.getByRole("button", { name: "Activar Cámara" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Fichaje registrado" })).toHaveCount(1);
  const call = backend.calls.find((c) => c.path === "/functions/v1/validate-qr-scan");
  expect(call?.body).toMatchObject({ qr_code: "nomia:E2E", force_reentry: false, desired_event: "auto" });
});

test("alta: crea un empleado con los datos del formulario", async ({ page, backend }) => {
  await backend.signIn(page, "admin");
  await open(page, "/admin/empleados");
  await page.getByRole("button", { name: "Dar de alta empleado" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Crear empleado" }).click();
  await expect(dialog.getByText("Ingresá el nombre completo.")).toBeVisible();
  await expect(dialog.getByLabel("Nombre completo")).toHaveAttribute("aria-invalid", "true");
  await expect(dialog.getByText("La contraseña debe tener al menos 8 caracteres.")).toBeVisible();
  expect(backend.calls.some((c) => c.path === "/functions/v1/create-employee")).toBe(false);

  await dialog.getByLabel("Nombre completo").fill("Gina Prueba");
  await dialog.getByLabel("Correo electrónico").fill("Gina@Demo.test");
  await dialog.getByLabel("Contraseña temporal").fill("temporal123");
  await dialog.getByRole("button", { name: "Crear empleado" }).click();
  await expect(dialog.getByText("Gina Prueba ya puede ingresar")).toBeVisible();
  const call = backend.calls.find((c) => c.path === "/functions/v1/create-employee");
  expect(call?.body).toEqual({
    full_name: "Gina Prueba", email: "gina@demo.test", password: "temporal123", organization_id: ORG_ID,
    phone_number: null, role: "user", location_id: null, shift_id: null,
  });
});

test("exportar: descarga el resumen en CSV", async ({ page, backend }) => {
  await backend.signIn(page, "admin");
  await open(page, "/admin/reportes");
  await page.getByRole("button", { name: /Exportar/ }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: "Resumen CSV" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^resumen_asistencia_este_mes_.*\.csv$/);
  const csv = await readFile(await download.path(), "utf8");
  expect(csv).toContain("Empleado");
  expect(csv).toContain("Bruno Gómez");
});
