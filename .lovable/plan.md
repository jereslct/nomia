# Nomia: diagnóstico de seguridad y plan de hardening

## Resultado de la fase 1

Auditoría inicial del 27 de diciembre de 2026. No se modificó código, configuración, datos ni políticas. Se inspeccionaron el inventario de archivos, rutas, autenticación, las cuatro funciones públicas, operaciones sensibles del cliente, exportaciones, políticas reales de base de datos y archivos, restricciones, funciones auxiliares, permisos efectivos y encabezados del dominio publicado.

El chequeo básico automático no reportó problemas. Eso no equivale a seguridad: la inspección encontró permisos que no aíslan organizaciones y vías para omitir controles del fichaje. El análisis profundo automático está en curso; sus resultados se incorporarán cuando llegue la notificación, sin esperar ni consultar repetidamente su estado.

No se confirmó una vulnerabilidad CRITICAL mediante explotación. Hay hallazgos HIGH que deben abordarse primero. No se ejecutaron ataques ni escrituras de prueba sobre los datos compartidos entre preview y producción.

## Arquitectura y superficie de ataque

```text
Navegador: React 18 + TypeScript + Vite 5 + React Router 6
  ├─ Acceso por correo, Google y recuperación
  ├─ Panel del empleado y administración
  ├─ Consultas/escrituras directas sujetas a RLS
  ├─ Cargas y descargas de archivos privados
  └─ Funciones de Lovable Cloud
       ├─ create-employee
       ├─ send-invitation-email → Resend
       ├─ generate-secure-qr
       └─ validate-qr-scan
Lovable Cloud: autenticación, PostgreSQL y almacenamiento
Dominio publicado: HTTPS y capa de entrega Cloudflare
```

Datos sensibles: nombres, correos, teléfonos, fotos, fichajes, pertenencia a organizaciones, roles, certificados médicos, legajos, recibos y vacaciones. Las contraseñas temporales del alta manual pasan por el navegador del administrador y se muestran para copiar; no deben persistirse ni registrarse.

Hay 16 tablas públicas, todas con RLS habilitado. Los tres contenedores de archivos de RRHH son privados. Las rutas actuales no incluyen Facturación, Comercial ni Evaluaciones; las tablas y el hook de Evaluaciones siguen existiendo y también forman parte de la superficie de acceso a datos, sin reactivar su interfaz.

## Diagnóstico priorizado

Severidades cualitativas provisionales. No se asignan cifras CVSS 4.0 sin validar condiciones de explotación y efectos; no se confunden avisos de dependencias con vulnerabilidades explotables de Nomia.

| ID | Severidad | Evidencia inspeccionada | Impacto y corrección propuesta |
|---|---|---|---|
| N01 | HIGH | RLS `user_roles`: INSERT y UPDATE exigen únicamente el rol global admin; los permisos efectivos permiten ambas operaciones. La unicidad es por usuario y rol, no por usuario. | Un administrador puede alterar roles de usuarios ajenos a su organización; además admite roles contradictorios. Centralizar cambios autorizados por organización, proteger propietarios y validar un único rol sin borrar datos automáticamente. |
| N02 | HIGH | RLS `attendance_records`: lectura administrativa solo comprueba admin global; INSERT del empleado comprueba únicamente `auth.uid() = user_id`. | Lectura de fichajes de otras organizaciones y creación de fichajes propios sin QR, con ubicación y fecha elegidas. Restringir lectura por organización y cerrar el INSERT directo del empleado; conservar el fichaje manual administrativo mediante una operación autorizada. |
| N03 | HIGH | `locations` conserva INSERT/UPDATE/DELETE basados solo en admin global. `qr_codes` conserva una política ALL equivalente, además de SELECT por organización. | El filtro seguro de lectura no anula otras políticas permisivas: administración de ubicaciones y QR ajenos. Sustituir todas las políticas afectadas por controles por recurso y organización, incluyendo nuevos valores. |
| N04 | HIGH | `generate-secure-qr/index.ts` verifica usuario y rol, pero no que `location_id` pertenezca a una organización administrada por el solicitante; inserta con privilegios de servicio. | Generación de QR para una ubicación ajena pese a RLS. Validar identificador, ubicación activa y permisos del solicitante antes de firmar o insertar. |
| N05 | HIGH | RLS de `absences` permite UPDATE propio sin limitar campos; `pay_stubs` permite UPDATE propio aunque su nombre diga solo `downloaded_at`. INSERT propio de documentos y vacaciones no verifica pertenencia a la organización ni restringe campos administrativos. | Manipulación de estado, revisión, metadatos o asociación organizacional. Limitar campos por operación en servidor, proteger autor/revisor/estado y validar pertenencia. Vacaciones UPDATE hereda la condición pending cuando falta WITH CHECK: no afirmar que permite aprobar sin comprobarla; también puede bloquear la cancelación legítima. |
| N06 | HIGH | Storage permite al dueño de la segunda carpeta INSERT/UPDATE/DELETE en los tres contenedores, incluido `pay-stubs`; los contenedores no tienen límites propios de tamaño ni MIME. | El empleado puede modificar o eliminar sus archivos salariales. Reservar escritura de recibos a administración; verificar organización, destinatario y metadatos, manteniendo lectura propia. Añadir límites de archivo y validación real del contenido. |
| N07 | HIGH | `send-invitation-email/index.ts` exige admin global, pero acepta destinatario, organización, remitente visible y `app_url` del cuerpo. La URL acepta cualquier host HTTP/HTTPS; no consulta una invitación autorizada ni limita envíos. | Abuso de correo y enlaces de phishing usando una invitación con apariencia de Nomia. Recibir identificador de invitación, autorizarla y derivar contenido y enlace del servidor. Aplicar cuotas y resultados seguros de Resend. No enviar correos de prueba a terceros. |
| N08 | MEDIUM | `create-employee/index.ts` autoriza la organización, pero no valida que sucursal y turno pertenezcan a ella. Si falla la asignación solo registra el error y devuelve éxito. El rollback no comprueba el error devuelto por eliminación. | Asignaciones cruzadas o alta parcial presentada como completa. Validar todos los recursos, tipos y tamaños antes de crear; verificar cada paso y su compensación. Mantener el alta manual y su activación inmediata ya aprobadas. |
| N09 | MEDIUM | `validate-qr-scan/index.ts` lee y luego inserta sin atomicidad; no hay una restricción de idempotencia para esta operación. Si no obtiene organización de la ubicación, salta el chequeo de pertenencia. | Duplicación/ciclos inconsistentes bajo concurrencia y comportamiento permisivo ante fallos. Fallar cerrado ante ubicación inválida y ejecutar la decisión e inserción de forma atómica con deduplicación que conserve reingresos legítimos. |
| N10 | MEDIUM | `useVacations.ts` aprueba una solicitud y actualiza saldo en llamadas independientes; usa lectura más suma y no comprueba el resultado del cambio de saldo. No hay trigger de negocio que haga atómica la aprobación. | Saldos desincronizados, descuento repetido o pérdida de cambios concurrentes. Transacción autorizada e idempotente; calcular y validar días según las reglas vigentes, sin inventar una política laboral. |
| N11 | MEDIUM | Ambas funciones QR usan `QR_SIGNING_SECRET` o los primeros 32 caracteres de la clave de servicio. Comparan firma con igualdad de cadenas. | Se reutiliza material de credenciales como secreto de firma; el riesgo depende del secreto efectivo. Configurar secreto independiente y rechazar su ausencia; verificar HMAC con la API criptográfica. No afirmar una falsificación demostrada ni mostrar secretos. |
| N12 | MEDIUM | CORS de QR cae en `*`; invitaciones confían en cualquier subdominio `.lovable.app`; las funciones no restringen explícitamente POST ni el tamaño del cuerpo. Las cuotas QR viven en un Map del proceso; altas e invitaciones no tienen cuota propia. `generate-secure-qr` devuelve `details` con errores internos. | Controles de origen y abuso incompletos, validación irregular y filtración de detalles. Lista explícita compatible con dominios y preview, métodos y esquemas estrictos, límites previos al parseo, cuotas compartidas y errores genéricos con correlación. CORS no sustituye autorización. |
| N13 | MEDIUM | `exportUtils.ts` escapa comillas y separadores, no prefijos de fórmula; `AdminReports.tsx` y `History.tsx` utilizan CSV. | Nombres u otros textos controlables pueden interpretarse como fórmulas al abrir exportaciones. Neutralizar fórmulas en campos de texto sin alterar números legítimos. |
| N14 | MEDIUM | `app_private.is_org_admin` referencia `public.has_role`, y el catálogo confirma que esa función pública no existe. | Posibles fallos de permisos para administradores miembros y operaciones de archivos/asignaciones. Corregir la referencia privada y verificar propietarios, administradores miembros y usuarios comunes. No solucionarlo exponiendo helpers nuevamente. |
| N15 | MEDIUM | Funciones registran IDs, correos y respuestas del proveedor; no se observó una tabla de auditoría administrativa entre las tablas públicas consultadas. | Información personal innecesaria en registros y trazabilidad incompleta. Eventos mínimos de alta, roles, revisiones, fichajes manuales y denegaciones; acceso restringido, correlación y sin tokens/contraseñas/certificados. Revisar también los registros administrados antes de declarar ausencia total de auditoría. |
| N16 | LOW | La respuesta publicada contiene HSTS, `nosniff` y Referrer-Policy, pero no CSP ni X-Frame-Options. El HTML fuente tampoco declara CSP. | Falta de defensa adicional frente a contenido inyectado y encuadre. Evaluar CSP y protección de marcos por superficie; preservar cámara, Google y el preview embebido. No cambiar cookies de la plataforma ni agregar headers incompatibles sin verificar. |

### Dependencias: hallazgo separado N17

El escáner encontró **16 avisos** de producción en **8 paquetes afectados**, incluidos transitivos: `ws`, `@remix-run/router`, `react-router`, `lodash`, `xlsx` y `zod`, además de las dependencias declaradas bajo las que el escáner agrupa algunos de ellos. La tabla del escáner presenta cuatro dependencias contenedoras adicionales o compartidas; usar su resultado por versión instalada, no contar cada fila como un fallo independiente de la aplicación.

La severidad máxima informada es HIGH. Priorizar versiones compatibles y revisar alcance real: SSR no está presente en las rutas inspeccionadas; `xlsx` se usa para exportar, sin uso de `XLSX.read` encontrado; `ws` no demuestra por sí mismo un ataque al cliente web. Verificar procedencia y disponibilidad de versiones corregidas de SheetJS antes de instalar; no asumir que la versión sugerida está en npm. No migrar a React Router 7 o Zod 4 sin necesidad y pruebas de compatibilidad. No usar overrides para ocultar rangos vulnerables.

## Controles positivos verificados y límites

- Las cuatro funciones verifican identidad antes de sus operaciones sensibles; el alta manual además autoriza su organización.
- QR valida prefijo, firma, expiración y existencia en base de datos; sus problemas no significan ausencia de todos esos controles.
- Descargas de RRHH usan URLs firmadas de duración corta y apertura con `noopener,noreferrer`.
- Helpers sensibles están en `app_private`; el trigger público de alta tiene ejecución restringida a roles de servicio.
- No se encontró una clave privada incrustada en el cliente mediante la búsqueda realizada. La clave publicable no es un secreto. No se auditó exhaustivamente el historial completo de Git.
- El seed contiene una contraseña demo compartida en texto literal. No se comprobó si sigue vigente en cuentas accesibles: verificar sin divulgarla y pedir autorización antes de desactivar cuentas o invalidar accesos de prueba.
- Sesión publicada usa almacenamiento del navegador gestionado por el cliente generado. Es exposición potencial ante XSS, no una filtración demostrada; no editar archivos generados ni prometer cookies HttpOnly desde una SPA.
- No se comprobaron ajustes reales de MFA, protección de contraseñas filtradas, límites de autenticación, esquemas expuestos por la API, retención de logs ni cifrado en reposo. Consultar configuración/documentación disponible antes de afirmarlos.
- No se halló una suite de tests ni un comando de tests en el inventario. El último registro de compilación disponible dice build OK; no prueba seguridad. No se ejecutó lint, compilación, tests ni explotación en esta fase de planificación.
- No se demostraron SQL injection, SSRF, command injection ni XSS ejecutable. El uso observado de consultas estructuradas es positivo, pero no certifica toda la aplicación.

## Ejecución propuesta tras aprobación

### 1. Completar evidencia y cerrar HIGH

Incorporar la notificación del análisis profundo y validar acceso con dos organizaciones aisladas: propietario, administrador miembro, empleado y visitante. Consultar permisos/configuración faltantes. Corregir N01–N07 y dependencias de mayor riesgo, sin eliminar módulos ni datos. No usar usuarios reales ajenos como objetivos de escritura; preparar recursos sintéticos mediante flujos autorizados y limpieza trazable.

### 2. Corregir integridad y defensa adicional

Resolver N08–N16 en cambios pequeños. Migraciones aditivas, políticas restrictivas y operaciones transaccionales donde haga falta; conservar fichaje manual, reingresos confirmados y documentos ya existentes. Antes de imponer restricciones nuevas, detectar filas incompatibles y explicar su tratamiento; no borrarlas ni reasignarlas automáticamente. Rotación de credenciales, eliminación de demos y cambios de reglas de negocio requieren una decisión explícita si afectan accesos.

### 3. Validar cada corrección

Agregar pruebas de reglas de autorización y negocio, ejecutar la suite limitada en concurrencia, lint y comprobación de tipos/compilación. Probar en navegador los flujos legítimos de empleado y administración. Verificar denegación entre organizaciones y por rol, rechazo de campos sensibles y entradas malformadas, acceso privado a archivos, QR inválidos/expirados y repetidos, concurrencia, cancelación y revisión de vacaciones. No marcar como resuelto un hallazgo que solo tiene un cambio de código.

### 4. Informe final

Entregar tabla por N01–N17 y nuevos hallazgos con severidad, estado, evidencia, cambio y prueba: corregida y verificada, corregida sin verificar, pendiente, no aplicable o no evaluada. Enumerar archivos modificados, resultados de pruebas y riesgos residuales. Repetir el chequeo básico para las correcciones; no publicar sin aprobación explícita. No afirmar seguridad absoluta ni certificación OWASP.
