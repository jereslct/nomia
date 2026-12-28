/** Mensaje de error junto al campo; se anuncia a lectores de pantalla. */
export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}

/** Atributos del campo que lo atan a su mensaje. */
// eslint-disable-next-line react-refresh/only-export-components
export const fieldA11y = (id: string, message?: string) =>
  message ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {};
