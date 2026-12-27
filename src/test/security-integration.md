# Pruebas de seguridad de integración

Los archivos Python conservan los escenarios ejercitados en navegador y Lovable Cloud. Para ejecutarlos, copiar cada uno a su propia carpeta bajo `/tmp/browser`, preparar exclusivamente cuentas/organizaciones sintéticas y obtener una sesión autorizada con `lovable auth-session`. Nunca usar organizaciones de producción como fixtures.

`security-admin` requiere una cuenta administrativa propietaria y dos organizaciones aisladas. `security-employee` requiere la misma cuenta como empleado no propietario. `security-member` requiere administrador miembro no propietario. `security-final` comprueba las políticas combinadas. Los identificadores concretos dentro de los escenarios corresponden únicamente a fixtures eliminados, y deben sustituirse por los que la nueva preparación devuelva; no reutilizarlos sobre datos reales. No copiar archivos de sesión al repositorio ni imprimir tokens.

Las pruebas de CSV y contenido de archivos se ejecutan sin conexión con `bun run test --maxWorkers=2`.

`security-review-rules` requiere una cuenta administrativa propietaria de una organización sintética con una sucursal y una falta propia cuya justificación empiece con `=`. Comprueba que la exportación de faltas neutraliza fórmulas, que un QR no sirve para fichar a la cuenta que lo generó, que nadie aprueba su propia falta y que la fecha de revisión no se puede escribir a mano. Las reglas de revisión de faltas, vacaciones, legajos y evaluaciones entre dos personas se comprueban con un bloque SQL transaccional que termina en error para deshacer todo.
