# Administración de plataforma

## Pantallas

- `/admin`: usuarios con ficha de organización, organizaciones activas, uso mensual (UTC), suspensiones, distribución por plan vigente, alertas de consumo y de fin de prueba, invitaciones y actividad reciente. Las cuentas de Auth todavía sin ficha de equipo no se cuentan como miembros. El uso mensual viene del contador de cada organización; nunca se infiere a partir de una muestra de partidos.
- `/admin/organizaciones`: búsqueda, filtros por plan vigente y estado, paginación de 20 filas, ficha con propietario y miembros, creación/edición/archivo/reactivación e invitaciones pendientes (hasta 100). La edición conserva el plan asignado, aunque una prueba vencida tenga plan vigente `free`.
- `/admin/usuarios`: búsqueda por nombre/correo/organización, filtros por plan vigente/rol/estado, paginación y acciones existentes de rol y acceso. La suspensión o reactivación pide un motivo de 5 a 500 caracteres, guardado junto al cambio y a su auditoría en una transacción. Los propietarios y operadores siguen protegidos por las reglas.
- `/admin/analisis`: supervisión de solo lectura, páginas de 50 ordenadas por `createdAt`, cursor y filtros locales por ID/estado. Los contadores expresan solo la muestra cargada. Espera/procesamiento se calcula con las fechas disponibles a la hora de consultar; no es una estimación del tiempo restante. Actualizar vuelve a la primera página. No se reproducen videos, reencolan análisis ni escriben estadísticas.
- `/admin/privacidad`: últimas 100 constancias y solicitudes; registro manual de solicitudes recibidas, seguimiento `pendiente → en atención → resuelta` con confirmación. Resolver NO ejecuta borrados: la gestión se realiza por los canales autorizados y el operador registra el resultado. No se asegura que una cuenta antigua sin constancia haya aceptado documentos.
- `/admin/auditoria`: últimos 100 cambios, búsqueda y filtro por entidad, valores anteriores/nuevos, fecha y responsable. Solo lectura.

Se reutilizan las variables de tema, tipografías y `DataTable`. Hay etiquetas en formularios, foco visible, navegación con `aria-current`, estados de carga/error/vacío, indicadores con texto y barra etiquetada, y confirmaciones. El diseño adapta tarjetas y navegación a pantallas pequeñas; las tablas mantienen desplazamiento horizontal accesible. Esto no constituye una auditoría formal de conformidad WCAG.

## Nuevos datos y permisos

- `legalAcceptances/{uid}`: `termsVersion: terms-2026-11-05`, `privacyVersion: privacy-2026-11-24`, `acceptedAt` (hora del servidor). Solo el propio usuario crea una constancia; no se edita desde la web. El operador puede consultar todas; los demás solo la propia. El registro normal la escribe en el lote de alta; el invitado la guarda tras crear la cuenta, antes del correo de verificación. No hay migración retroactiva.
- `privacyRequests/{id}`: `subjectId` (UID), `type`, `note`, `status`, `createdBy`, `createdAt`; al avanzar, `updatedBy` y `updatedAt`. Solo operadores pueden leer/crear y avanzar los estados. Descripción y autor originales permanecen inmutables. La herramienta ARCO contempla constancias y solicitudes del usuario al eliminar su cuenta u organización.
- `users.suspensionReason` es opcional para compatibilidad. Cuando existe, forma parte del estado anterior/nuevo en `platformAudit`. No permite editar la cuenta sin su cambio y entrada de auditoría asociados.
- Se concede a operadores de plataforma lectura de documentos `matches` y listado de invitaciones para supervisión global. Firestore autoriza documentos completos; la interfaz proyecta solo los metadatos operativos, sin exponer enlaces de video en sus tablas. No se amplían los permisos de entrenadores ni administradores de equipo, ni los permisos de escritura de partidos.

El plan asignado no prueba el pago. No se incorporan ingresos, estado de correo verificado ni último acceso sin una fuente real. Stripe continúa en modo prueba; la sincronización de facturación no forma parte de este cambio.

## Revisión y despliegue

Vista previa aislada con datos ficticios: `npm run dev -- --host 127.0.0.1 --port 5188`, después `/previews/admin.html`. No otorga acceso administrativo ni escribe datos.

El despliegue debe incluir las reglas de Firestore antes de validar las funciones nuevas. Comprobar con una cuenta de operador autorizada y una cuenta de equipo: navegación, filtros, propietario protegido, motivo y auditoría de acceso, registro normal/invitado y constancia, privacidad y consultas operativas. No se ejecutaron suspensiones o borrados en producción.

Validación local: pruebas del panel y registro, matriz de acceso y nuevas pruebas de reglas, alta normal/invitada y borrado ARCO. La suite web completa dio 487/488: se reprodujo el mismo fallo de `Dashboard.test.jsx` (texto «Ver datos del gráfico») en una copia limpia del commit base `0da5865`, sin este rediseño. Se deja documentado y no se modifica el dashboard deportivo dentro de este cambio.
