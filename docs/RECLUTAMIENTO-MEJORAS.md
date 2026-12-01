# Reclutamiento: revisión, videos y trabajo del equipo

## Alcance

Los cambios visibles corresponden exclusivamente a la pestaña Reclutamiento. Se actualizan también sus servicios, permisos y procesador para vincular los análisis, conservar el seguimiento y separar la candidatura del resultado del video. No se rediseñan Administración ni las demás secciones. El correo completo se muestra dentro de la ficha privada del equipo.

## Comportamiento

- La ficha se divide en Perfil, Videos y Seguimiento, con los colores e iconos del panel existente.
- Perfil muestra el correo completo con un enlace para escribir al postulante. El acceso sigue limitado al equipo autorizado de su organización.
- La bandeja permite combinar nombre/ciudad/referencia y estado con academia, edad, graduación, UTR mínimo, presencia de video y responsable (sin asignar/mi revisión). Un dato desconocido no cumple un filtro que exige ese dato. Al cambiar filtros o página se limpia la selección anterior.
- Los enlaces HTTPS se deduplican; las variantes del mismo YouTube cuentan una vez. Se conserva el enlace original para validar su pertenencia a la postulación.
- Videos muestra una miniatura de YouTube y un enlace externo. Abrir la ficha, visualizar el enlace, importar respuestas o cambiar a «En revisión» no crea partidos ni consume cuota.
- Para analizar se vincula primero un jugador, se eligen posición y fecha del video y se confirma «Analizar video». El resultado conserva applicationId y sourceUrl. La cola y el resultado aparecen junto al video; su estado es independiente de la candidatura.
- Los archivos adjuntos mantienen el flujo privado existente. No se añaden descargas automáticas a la ficha.

## Seguimiento

Se permite descartar desde Nueva o En revisión y reabrir una descartada a En revisión. El descarte y la reapertura exigen un motivo de 5 a 500 caracteres. Las decisiones guardan autor, fecha, estado anterior y posterior en una transacción. Una decisión basada en un estado o responsable que cambió en otra sesión falla y pide revisar los datos actuales.

Cada miembro puede asignarse una revisión libre y liberar la suya. Un administrador puede tomar una asignada a otra persona. La asignación coordina el trabajo, sin impedir las decisiones de otros miembros autorizados del equipo.

Los comentarios son entradas independientes con autor y fecha, de hasta 2000 caracteres. No se sobrescriben comentarios anteriores. Las notas antiguas se conservan para consulta. Se muestran los últimos 50 comentarios y 50 cambios; «Actualizar seguimiento» consulta los nuevos registros de otros entrenadores. No se reconstruye un historial ficticio de decisiones antiguas.

## Google Forms y Sheets

La fecha original de respuesta se conserva como día de calendario (sourceSubmittedDate), separada de importedAt. Si no se reconoce la fecha original, se muestra como desconocida y no se cuenta como una respuesta de este mes por haber sido importada hoy.

La sincronización informa nuevas, sin cambios, enlaces completados y filas para revisar. Una respuesta ya importada puede completar enlaces que faltaban y metadatos de fecha, sin sobrescribir enlaces, evaluación, notas ni perfil existentes. El identificador estable conserva la idempotencia. El resumen de la última sincronización registra fecha, actor y cantidades, sin tokens de Google ni contenido de respuestas.

## Datos y permisos

- applications/{id}: reviewerId, discardReason, reviewedBy, lastEventId, updatedAt; opcionales sourceSubmittedDate e importedAt.
- applications/{id}/history/{eventId}: kind, actorId, createdAt, before, after, reason. Creación atómica con la actualización de la candidatura; entradas inmutables.
- applications/{id}/comments/{commentId}: text, authorId, createdAt. Entradas inmutables y con autor autenticado.
- orgs/{orgId}/recruitmentIntegrations/googleForms/syncStatus/latest: resumen de la sincronización, accesible solo a quienes pueden gestionar la integración.
- matches/{id}: applicationId y sourceUrl para los enlaces analizados desde una postulación. Se validan organización, jugador, enlace registrado, ruta de video y cuota.
- El borrado ARCO de una aplicación incluye sus subcolecciones, análisis asociados y prefijos de video. No se ha ejecutado ningún borrado en producción.

## Publicación coordinada

1. Desplegar el procesador actualizado en Azure: acepta el video importado en la ruta privada de su propio partido cuando tiene applicationId/sourceUrl y deja de cambiar automáticamente la candidatura a «Analizada». Esta parte la realiza el encargado de Azure (Axel).
2. Publicar las reglas de Firestore y la web de esta misma versión. Las reglas nuevas exigen historial atómico; una pestaña abierta con una versión anterior debe recargarse antes de guardar decisiones.
3. Mantener configurada la importación de YouTube existente. Este cambio no resuelve los bloqueos de descarga que YouTube pueda imponer al servidor; muestra el error existente y permite abrir el enlace para revisión manual.
4. Probar con una postulación ficticia: sincronizar dos veces, revisar sin consumir cuota, analizar explícitamente un enlace, comprobar el resultado, descartar y reabrir con motivo, y escribir comentarios desde dos sesiones del equipo.

## Vista previa local

Con Vite en ejecución, abrir /previews/recruitment.html. Usa componentes reales con servicios de demostración y datos ficticios. Sus acciones solo cambian memoria local; no descarga videos ni escribe en Firebase. Para revisar la bandeja completa y las reglas se utilizan las pruebas de interfaz e integración.

## Verificación local

- 45 pruebas específicas de interfaz y servicios: correctas, incluido correo completo, paginación y ausencia de análisis automático.
- Suite de integración: 699 pruebas correctas; una prueba de persistencia de demo exige los puertos estándar y se ejecutó aparte junto a ARCO (11 correctas, incluida una nueva de borrado de comentarios/historial/análisis).
- Procesador Python: 52 pruebas correctas.
- Build y lint: correctos; lint conserva advertencias del proyecto.
- Suite general de web: 494 correctas y un fallo previo en Dashboard.test.jsx, que espera «Ver datos del gráfico». No corresponde al módulo de reclutamiento.
- Vista previa revisada en navegador: correo completo, miniatura, análisis bloqueado sin posición/fecha, seguimiento, motivo obligatorio e historial de descarte.
