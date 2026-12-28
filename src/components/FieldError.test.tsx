import { render, screen } from "@testing-library/react";
import { FieldError, fieldA11y } from "./FieldError";

const Field = ({ error }: { error?: string }) => (
  <>
    <input aria-label="Correo" {...fieldA11y("mail", error)} />
    <FieldError id="mail" message={error} />
  </>
);

describe("FieldError", () => {
  it("ata el mensaje al campo y lo marca como inválido", () => {
    render(<Field error="Ingresá un correo válido." />);
    const input = screen.getByRole("textbox", { name: "Correo" });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(input.getAttribute("aria-describedby")!)?.textContent).toBe("Ingresá un correo válido.");
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("sin error no agrega nada", () => {
    render(<Field />);
    expect(screen.getByRole("textbox").hasAttribute("aria-invalid")).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
