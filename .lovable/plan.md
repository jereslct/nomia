# Nomia: auditoría inicial y plan de hardening

## Resultado de la fase 1

Inspección del 27 de diciembre de 2026, sin modificar código, configuración ni datos. Se revisaron inventario, rutas, autenticación, cuatro funciones públicas, operaciones sensibles, exportaciones, políticas reales, restricciones, permisos efectivos y encabezados publicados. No fue una revisión línea por línea de todos los archivos.

El chequeo básico automático no reportó problemas; la inspección sí encontró riesgos importantes. El análisis profundo está en curso: incorporar sus resultados al recibir la notificación, sin consultar repetidamente su estado. No se confirmó una vulnerabilidad CRITICAL por explotación. Priorizar los HIGH.

## Arquitectura

React 18, TypeScript, Vite 5, React Router 6, Tailwind y componentes Radix. El navegador realiza consultas y escrituras con RLS. Lovable Cloud proporciona autenticación, PostgreSQL, archivos y funciones: `create-employee`, `send-invitation-email` (Resend), `generate-secure-qr` y `validate-qr-scan`. El dominio publicado usa HTTPS y Cloudflare.

Datos sensibles: identidad, teléfonos, fotos, roles, organizaciones, fichajes, certificados médicos, legajos, recibos y vacaciones. Hay 16 tablas públicas con RLS. Facturación, Comercial y Evaluaciones no tienen rutas actuales; las tablas y el hook de Evaluaciones permanecen y requieren revisión, sin reactivar su interfaz.

## Diagnóstico priorizado

Severidades cualitativas provisionales. No se asignan cifras CVSS 4.0 sin validar condiciones de explotación y efectos; no se confunden avisos de dependencias con vulnerabilidades explotables de Nomia.

| ID | Severidad | Evidencia inspeccionada | Impacto y corrección propuesta |
|---|---|---|---|
| N01 | HIGH | RLS `user_roles`: INSERT y UPDATE exigen únicamente el rol global admin; los permisos efectivos permiten ambas operaciones. La unicidad es por usuario y rol, no por usuario. | Un administrador puede alterar roles de usuarios ajenos a su organización; además admite roles contradictorios. |
| N02 | HIGH | RLS `attendance_records`: lectura administrativa solo comprueba admin global; INSERT del empleado comprueba únicamente `auth.uid() = user_id`. | Lectura de fichajes de otras organizaciones y creación de fichajes propios sin QR, con ubicación y fecha elegidas. |
| N03 | HIGH | `locations` conserva INSERT/UPDATE/DELETE basados solo en admin global. `qr_codes` conserva una política ALL equivalente, además de SELECT por organización. | El filtro seguro de lectura no anula otras políticas permisivas: administración de ubicaciones y QR ajenos. |
| N04 | HIGH | `generate-secure-qr/index.ts` verifica usuario y rol, pero no que `location_id` pertenezca a una organización administrada por el solicitante; inserta con privilegios de servicio. | Generación de QR para una ubicación ajena pese a RLS. |
| N05 | HIGH | RLS de `absences` permite UPDATE propio sin limitar campos; `pay_stubs` permite UPDATE propio aunque su nombre diga solo `downloaded_at`. INSERT propio de documentos y vacaciones no verifica pertenencia a la organización ni restringe campos administrativos. | Manipulación de estado, revisión, metadatos o asociación organizacional. |
| N06 | HIGH | Storage permite al dueño de la segunda carpeta INSERT/UPDATE/DELETE en los tres contenedores, incluido `pay-stubs`; los contenedores no tienen límites propios de tamaño ni MIME. | El empleado puede modificar o eliminar sus archivos salariales. |
| N07 | HIGH | `send-invitation-email/index.ts` exige admin global, pero acepta destinatario, organización, remitente visible y `app_url` del cuerpo. La URL acepta cualquier host HTTP/HTTPS; no consulta una invitación autorizada ni limita envíos. | Abuso de correo y enlaces de phishing usando una invitación con apariencia de Nomia. |
| N08 | MEDIUM | `create-employee/index.ts` autoriza la organización, pero no valida que sucursal y turno pertenezcan a ella. Si falla la asignación solo registra el error y devuelve éxito. El rollback no comprueba el error devuelto por eliminación. | Asignaciones cruzadas o alta parcial presentada como completa. |
| N09 | MEDIUM | `validate-qr-scan/index.ts` lee y luego inserta sin atomicidad; no hay una restricción de idempotencia para esta operación. Si no obtiene organización de la ubicación, salta el chequeo de pertenencia. | Duplicación/ciclos inconsistentes bajo concurrencia y comportamiento permisivo ante fallos. |
| N10 | MEDIUM | `useVacations.ts` aprueba una solicitud y actualiza saldo en llamadas independientes; usa lectura más suma y no comprueba el resultado del cambio de saldo. No hay trigger de negocio que haga atómica la aprobación. | Saldos desincronizados, descuento repetido o pérdida de cambios concurrentes. |
| N11 | MEDIUM | Ambas funciones QR usan `QR_SIGNING_SECRET` o los primeros 32 caracteres de la clave de servicio. Comparan firma con igualdad de cadenas. | Se reutiliza material de credenciales como secreto de firma; el riesgo depende del secreto efectivo. |
| N12 | MEDIUM | CORS de QR cae en `*`; invitaciones confían en cualquier subdominio `.lovable.app`; las funciones no restringen explícitamente POST ni el tamaño del cuerpo. Las cuotas QR viven en un Map del proceso; altas e invitaciones no tienen cuota propia. `generate-secure-qr` devuelve `details` con errores internos. | Controles de origen y abuso incompletos, validación irregular y filtración de detalles. |
| N13 | MEDIUM | `exportUtils.ts` escapa comillas y separadores, no prefijos de fórmula; `AdminReports.tsx` y `History.tsx` utilizan CSV. | Nombres u otros textos controlables pueden interpretarse como fórmulas al abrir exportaciones. |
| N14 | MEDIUM | `app_private.is_org_admin` referencia `public.has_role`, y el catálogo confirma que esa función pública no existe. | Posibles fallos de permisos para administradores miembros y operaciones de archivos/asignaciones. |
| N15 | MEDIUM | Funciones registran IDs, correos y respuestas del proveedor; no se observó una tabla de auditoría administrativa entre las tablas públicas consultadas. | Información personal innecesaria en registros y trazabilidad incompleta. |
| N16 | LOW | La respuesta publicada contiene HSTS, `nosniff` y Referrer-Policy, pero no CSP ni X-Frame-Options. El HTML fuente tampoco declara CSP. | Falta de defensa adicional frente a contenido inyectado y encuadre. |


## Dependencias: N17

El escáner informa 16 avisos sobre seis paquetes directos o transitivos: `ws`, `@remix-run/router`, `react-router`, `lodash`, `xlsx` y `zod`; severidad máxima HIGH. No son 16 vulnerabilidades explotables demostradas de Nomia. SSR no está presente en las rutas inspeccionadas; `xlsx` se usa para exportar y no se encontró `XLSX.read`.

Actualizar a versiones compatibles y verificar alcance real. Comprobar procedencia y disponibilidad de versiones corregidas de SheetJS antes de instalar: no asumir que la sugerencia está en npm. No migrar a Router 7 o Zod 4 sin necesidad; no ocultar vulnerabilidades con overrides.

## Controles positivos y verificaciones pendientes

- RLS habilitado en las 16 tablas; tres contenedores RRHH privados y descargas con URLs firmadas.
- Las cuatro funciones verifican identidad; el alta autoriza organización. QR valida prefijo, firma, expiración y existencia.
- Helpers sensibles en `app_private`. No se encontró clave privada incrustada en el cliente en la búsqueda realizada; no se auditó todo Git.
- El seed contiene una contraseña demo compartida. No se comprobó su vigencia; no divulgarla ni desactivar cuentas sin autorización.
- Sesión publicada en almacenamiento del navegador gestionado por el cliente generado: riesgo ante XSS, no filtración demostrada. No editar archivos generados ni prometer cookies HttpOnly desde una SPA.
- Pendientes: ajustes reales de MFA, protección de contraseñas filtradas, límites de autenticación, esquemas expuestos, retención y cifrado en reposo.
- No se halló suite ni comando de tests. El último registro dice build OK; no prueba seguridad. No se ejecutaron lint, tests, ataques ni escrituras en esta fase.
- No se demostraron SQL injection, SSRF, command injection ni XSS ejecutable. No asignar CVSS 4.0 numérico sin validar condiciones y efectos.

## Ejecución tras aprobación

### 1. Completar evidencia y resolver HIGH

Incorporar análisis profundo y consultar configuración pendiente. Validar permisos con dos organizaciones aisladas: propietario, administrador miembro, empleado y visitante. No escribir sobre recursos reales ajenos.

Cerrar N01–N07: autorización por organización en roles, fichajes, ubicaciones y QR; campos sensibles protegidos; recibos con escritura exclusivamente administrativa; invitaciones autorizadas cuyo contenido y enlace deriven del servidor. Preservar alta manual y fichaje manual administrativo mediante operaciones autorizadas. Verificar unicidad de roles sin borrar filas automáticamente. Atender N17 por versiones y alcance.

### 2. Resolver MEDIUM y LOW

Validar sucursal/turno y compensación del alta (N08); fichaje atómico y deduplicación conservando reingresos (N09); aprobación y saldo de vacaciones transaccionales (N10); secreto QR independiente y verificación criptográfica (N11); esquemas, métodos, cuerpos limitados, cuotas compartidas, CORS explícito y errores genéricos (N12); CSV seguro (N13); referencia privada correcta (N14); auditoría mínima sin secretos (N15); CSP compatible con Google, cámara y preview embebido (N16).

Cargas: límites de tamaño y tipo, contenido real validado en servidor, nombres aleatorios y acceso por organización/destinatario. No afirmar que controles MIME equivalen a antimalware.

Migraciones aditivas y cambios pequeños. Antes de nuevas restricciones, detectar filas incompatibles y explicar tratamiento; no eliminarlas ni reasignarlas automáticamente. Rotaciones que invaliden accesos, desactivación de demos y cambios de reglas de negocio requieren decisión explícita. No eliminar funciones ni reactivar módulos retirados.

### 3. Validación

Agregar pruebas de reglas y ejecutar suite con concurrencia limitada, lint, tipos y compilación. Probar flujos legítimos en navegador: acceso, alta, QR, fichaje manual, documentos, recibos, ausencias y vacaciones. Verificar denegación por rol/organización, campos protegidos, entradas malformadas, archivos privados, QR inválidos/expirados/repetidos y concurrencia. Cada corrección debe tener una prueba que la ejerza; no basta leer el cambio. No enviar correos de prueba a terceros.

### 4. Informe final

Tabla N01–N17 y nuevos hallazgos: severidad, estado, evidencia, cambio y prueba. Distinguir corregida/verificada, corregida sin verificar, pendiente, no aplicable y no evaluada. Incluir archivos, resultados y riesgos residuales. Repetir chequeo básico para las correcciones. No publicar sin aprobación, afirmar seguridad absoluta ni certificación OWASP.
