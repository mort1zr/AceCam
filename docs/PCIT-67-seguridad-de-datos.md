# PCIT-67 · Seguridad de los datos y pruebas de acceso

Revisión de cómo AceCam protege los datos personales que guarda, según la
Ley N.° 29733 de Protección de Datos Personales del Perú y su reglamento.

| Parte | Contenido | Tarea |
| --- | --- | --- |
| 1 | [Inventario de datos personales](#1-inventario-de-datos-personales) | PCIT-209 |
| 2 | [Matriz de acceso por rol y organización](#2-matriz-de-acceso-por-rol-y-organización) | PCIT-210, PCIT-211 |
| 3 | [Cobertura de las reglas](#3-cobertura-de-las-reglas) | PCIT-212 |
| 4 | [Revisión de reglas y hallazgos](#4-revisión-de-reglas-y-hallazgos) | PCIT-217 |
| 5 | [OWASP Top 10 y ASVS nivel 1](PCIT-216-owasp.md) (documento aparte) | PCIT-216 |

Fuentes revisadas: `firebase/firestore.rules`, `firebase/storage.rules`,
[`docs/firestore-schema.md`](firestore-schema.md), el servidor de videos
(`web/server/video-import/`), el worker (`model/worker/`) y la
[política de privacidad](../web/src/landing/pages/Privacidad.jsx).

## 1. Inventario de datos personales

### Clasificación

| Nivel | Qué incluye | Por qué |
| --- | --- | --- |
| **Sensible** | Datos de **menores** y de sus apoderados, videos donde aparecen personas, notas sobre un jugador | Un menor necesita la autorización de su apoderado. La imagen de una persona es un dato personal y su difusión causa más daño |
| **Personal** | Nombre, correo, teléfono, fecha de nacimiento y datos deportivos de un adulto | Identifican a una persona |
| **Interno** | Plan, contadores, enlaces y configuración | No identifican a nadie, pero no son públicos |

### Firestore

"Quién lee" resume las reglas actuales. Se comprueba celda por celda en la
matriz de acceso (PCIT-210).

| Colección | Datos personales | ¿Menores? | Nivel | Quién lee | Conservación |
| --- | --- | --- | --- | --- | --- |
| `platformAudit/{id}` (PCIT-203) | `actorId` (UID de quien hizo el cambio), `targetId` y los valores antes y después: nombre y plan de una organización, rol y suspensión de un usuario, organización y rol de una invitación | No | Personal (identifica a personas por su UID) | Solo el administrador de plataforma | ⚠️ **Sin plazo.** Nadie puede editar ni borrar, como corresponde a una bitácora, pero falta definir cuánto se guarda |
| `users/{uid}` | `email`, `displayName`, `jobTitle` | No | Personal | La propia persona, los miembros de su organización y el administrador de plataforma | ⚠️ **Sin plazo.** Las reglas no permiten borrar |
| `orgs/{orgId}` | `ownerId` (UID de quien la creó); el nombre es de una institución | No | Interno | Miembros de la organización y administrador de plataforma | ⚠️ **Sin plazo.** Las reglas no permiten borrar |
| `orgs/{orgId}/usage/{YYYY-MM}` | Ninguno: cantidad de análisis y último partido | No | Interno | Miembros de la organización y administrador de plataforma | Un documento por mes, sin plazo. No identifica a nadie |
| `invites/{correo}` | El **correo** de la persona invitada (es el ID), `invitedBy`, `acceptedBy` | No | Personal | La persona invitada (la suya) y el dueño o los administradores de la organización | Pendiente: se puede anular. ⚠️ Aceptada: **sin plazo** |
| `platformAdmins/{uid}` | Ninguno: solo marca que un UID es administrador | No | Interno | Solo la propia cuenta | Mientras dure el permiso. Lo gestiona un operador desde la consola |
| `players/{playerId}` | `fullName`, `birthDate`, `academy`, `nationality`, `coachName`, datos deportivos (`utr`, `nationalRanking`, `graduationYear`…), **`guardian`** (nombre, teléfono y correo del apoderado), `consent` | **Sí** | **Sensible** | Administradores de la organización y el entrenador que creó la ficha | ⚠️ **Sin plazo.** "Eliminar de la plantilla" solo marca `deletedAt` y conserva todo. Las reglas permiten borrar, pero la web no lo hace |
| `players/{playerId}/media/{foto}` | **Foto de perfil** del jugador (JPEG de 256×256, hasta 60 KB). La ficha guarda su ruta en `photoPath` | **Sí** | **Sensible** (imagen de una persona, puede ser menor) | Administradores de la organización y el entrenador que creó la ficha. Nunca con un enlace público | Hasta que la quitan desde el perfil ("Quitar foto") o se borran los datos del jugador (ARCO) |
| `matches/{matchId}` | Jugador (`playerId`), **nombre del rival** (`opponent`, un tercero), torneo, fecha, resultado y `statistics` (rendimiento de una persona) | Indirecto: el jugador puede ser menor | Personal | Administradores de la organización y el entrenador que creó el partido | ⚠️ **Sin plazo.** Las reglas permiten borrar, pero la web no lo hace |
| `matches/{matchId}/coachNotes/{uid}` | Texto libre de un entrenador sobre el partido de un jugador | Indirecto | **Sensible** (opiniones sobre una persona) | Solo su autor | El autor la borra al guardar un texto vacío |
| `orgs/{orgId}/applicationForms/{formId}` | Ninguno: solo `createdAt` | No | Interno | Cualquiera con el ID del enlace (formulario público); solo el dueño o los administradores pueden listarlos | Hasta que se desactiva el enlace |
| `orgs/{orgId}/recruitmentIntegrations/googleForms` | Ninguno directo, pero apunta a una **hoja de Google con postulaciones** | Indirecto | Interno (confidencial) | Dueño o administradores de la organización | Mientras exista la integración |
| `applications/{appId}` | `fullName`, `birthDate`, `city`, `email`, `graduationYear`, `academy`, `message`, **`guardian`**, `videoLinks`, `videoPaths`, `consent`, `internalNotes`, `playerId` | **Sí** | **Sensible** | **Todos** los miembros de la organización (administradores y entrenadores) | ⚠️ **Sin plazo.** Las reglas permiten borrar, pero la web no lo hace |

### Storage

| Ruta | Contenido | ¿Menores? | Nivel | Quién lee | Conservación |
| --- | --- | --- | --- | --- | --- |
| `orgs/{orgId}/matches/{matchId}/video.{mp4,mov}` | Video original del partido | Puede haber | **Sensible** | Administradores de la organización y el entrenador del partido. Antes de crear el partido, solo quien lo subió | ⚠️ **Sin plazo.** No se borra al borrar el partido |
| `orgs/{orgId}/matches/{matchId}/processed.mp4` | Video anotado por el worker (PCIT-161) | Puede haber | **Sensible** | Igual que el original. Solo el worker escribe y borra | ⚠️ **Sin plazo** |
| `orgs/{orgId}/applications/{appId}/video.{mp4,mov}` | Video de una postulación | **Sí** | **Sensible** | Nadie desde la web: las reglas lo cierran. El equipo de la organización lo ve a través del servidor, que comprueba la sesión y la organización (`Cache-Control: private, no-store`) | ⚠️ **Sin plazo.** Se conserva aunque se desactive el enlace |
| Cualquier otra ruta | — | — | — | Nadie: todo lo demás está cerrado | — |

### Azure Blob Storage (PCIT-222)

Desde PCIT-225 la web sube y lee los videos de los partidos en Azure Blob cuando
`VITE_VIDEO_API_URL` está configurada (producción). Cuenta `acecamvideosfba600`,
contenedor privado `videos`, región **Chile Central**, cifrado en reposo de Azure.
La web nunca recibe claves: la API de videos comprueba la sesión de Firebase y el rol
y entrega un enlace SAS temporal (10 minutos para leer, 15 para subir).

| Ruta | Contenido | ¿Menores? | Nivel | Quién lee | Conservación |
| --- | --- | --- | --- | --- | --- |
| `orgs/{orgId}/matches/{matchId}/video.{mp4,mov}` | Video original del partido | Puede haber | **Sensible** | Mismas condiciones que en Storage, aplicadas por la API de videos (`web/server/azure-videos/access.js`) | ⚠️ **Sin plazo** (PCIT-221). Borrado accidental recuperable 7 días (*soft delete*) |
| `orgs/{orgId}/matches/{matchId}/processed.mp4` | Video anotado por el worker en Azure (PCIT-226) | Puede haber | **Sensible** | Igual que el original. Solo el worker escribe, con su identidad administrada | ⚠️ **Sin plazo** (PCIT-221) |
| Registros de la API de videos (Log Analytics `acecam-logs`) | Método, ruta, estado y duración de cada petición; **sin** token, correo ni nombre | No | Interno | El equipo, desde el portal de Azure | 30 días (retención por defecto del espacio de trabajo) |

### Fuera de Firestore y Storage

| Lugar | Datos | Conservación |
| --- | --- | --- |
| Firebase Authentication | Correo y contraseña (Google guarda la contraseña cifrada) | ⚠️ **Sin plazo.** La web no permite borrar la cuenta |
| Archivos temporales del worker (`acecam-worker/match-…`) | Copia del video mientras se analiza | Se borran al terminar, con éxito o con error (`shutil.rmtree`) |
| Contenedor del worker en Azure (tarea `acecam-worker`) | Copia del video mientras se analiza, y la cuenta de servicio de Firebase en un archivo temporal con permisos `0600` | Se borran al terminar; el contenedor de cada ejecución se descarta |
| Archivos temporales del servidor de videos (`acecam-application-video-…`) | Video recibido de una postulación | Se borran al terminar la subida |
| Hoja de Google de la organización (PCIT-197) | Respuestas del Google Form | Las gestiona la organización en su propia cuenta de Google |
| Datos de ejemplo (`npm run seed`) | Personas ficticias | Solo en los emuladores |

### Hallazgos del inventario

Pasan a la revisión de reglas (PCIT-217), que decide si cada uno se corrige o se
acepta con justificación.

1. **No hay borrado real.** La política de privacidad promete borrar los datos y
   videos en un máximo de 30 días si la organización cierra su cuenta o lo pide, y
   reconoce los derechos ARCO. Pero ni la web ni ningún script borran cuentas,
   organizaciones, jugadores, partidos, postulaciones ni videos.
2. **Retirar un jugador no borra nada.** "Eliminar de la plantilla" lo oculta,
   pero conserva sus datos, los de su apoderado, sus partidos y sus videos.
3. **Videos huérfanos.** Si se borra un partido o una postulación, su video sigue
   en Storage.
4. **Datos de terceros.** `matches.opponent` guarda el nombre del rival, que no
   ha dado ninguna autorización.
5. **Las postulaciones de menores las ve todo el equipo**, entrenadores incluidos,
   no solo los administradores.
6. **El administrador de plataforma** (PCIT-188) lee los correos y nombres de los
   usuarios de **todas** las organizaciones.
7. **La bitácora administrativa** (`platformAudit`, PCIT-203) no tiene un plazo de
   conservación definido.

## 2. Matriz de acceso por rol y organización

Qué puede hacer cada rol con cada recurso. La fuente es
[`web/tests/rules/accessMatrix.js`](../web/tests/rules/accessMatrix.js): las pruebas
de reglas la recorren celda por celda (PCIT-211) y esta tabla se genera a partir de
ella, así que no se edita a mano.

**Roles**

| Rol | Quién es |
| --- | --- |
| Visitante | Sin sesión |
| Sin club | Con sesión, sin ficha en `users` (por ejemplo, a mitad del registro) |
| Entrenador | Entrenador del club A que creó el jugador y el partido de prueba |
| Otro entrenador | Otro entrenador del mismo club A |
| Admin | Administrador y dueño del club A |
| Entrenador club B, Admin club B | Miembros de **otra** organización |
| Plataforma | Administrador de plataforma (PCIT-188), sin ficha en `users` |

El **worker** usa el Admin SDK y no pasa por las reglas. Es el único que escribe
los estados `procesando`, `listo` y `error`, las estadísticas y `processed.mp4`.

**Datos de partida:** club A con el jugador `p-a`, el partido Listo `m-a` y su
video (todos de `coach-a`), la postulación `app-a`, un enlace de postulación, la
integración de Google y una invitación pendiente; club B con sus dos miembros.

<!-- matriz:inicio (generada con node scripts/accessMatrixTable.mjs --write) -->

| Recurso | Operación | Visitante | Sin club | Entrenador | Otro entrenador | Admin | Entrenador club B | Admin club B | Plataforma | Motivo |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `platformAdmins/{uid propio}` | leer | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | Cada cuenta puede saber si ella misma es administradora de plataforma. |
| `platformAdmins/plataforma` | leer | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | Nadie más puede saber quién administra la plataforma. |
| `platformAdmins` | listar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | La lista de administradores no se consulta desde la web. |
| `platformAdmins/{uid propio}` | crear | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | El permiso solo lo concede un operador desde la consola o el Admin SDK. |
| `users/{uid propio}` | leer | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | Cada cuenta lee su propia ficha, exista o no. |
| `users/coach-a` | leer | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ | La ven su equipo y el administrador de plataforma. |
| `users (orgId = org-a)` | listar | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ | El equipo lista sus miembros; la plataforma, los de cualquier club. |
| `users/{uid propio} + orgs/{nueva}` | crear | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | Solo se registra quien todavía no tiene ficha, creando su propia organización. |
| `users/coach-a` | editar | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | Cada uno edita su nombre y cargo; nadie edita la ficha de otro. |
| `users/coach-a` | borrar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Las fichas no se borran desde la web. |
| `orgs/org-a` | leer | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ | La ven sus miembros y el administrador de plataforma. |
| `orgs` | listar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | Solo la administración de plataforma recorre todas las organizaciones. |
| `orgs/org-a` | editar | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | Solo el dueño cambia el nombre y el programa. |
| `orgs/org-a` | borrar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Las organizaciones no se borran desde la web. |
| `orgs/org-a/usage/{mes}` | leer | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ | El contador lo ven el equipo y la plataforma. |
| `orgs/org-a/usage/{mes}` | editar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo sube junto con el alta de un partido nuevo (PCIT-41); nunca suelto. |
| `orgs/org-a/usage/{mes}` | borrar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Borrar el contador devolvería análisis gastados. |
| `invites/nuevo@club-a.test` | leer | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | La ven quien puede invitar en el club y la persona invitada. |
| `invites (orgId = org-a)` | listar | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ✅ | Solo el dueño o un administrador listan las invitaciones de su club. |
| `invites/{correo nuevo}` | crear | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | Invitan el dueño y los administradores (PCIT-40). |
| `invites/nuevo@club-a.test` | editar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo la persona invitada la acepta, al registrarse con ese correo. |
| `invites/nuevo@club-a.test` | borrar | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | El dueño o un administrador anulan una invitación pendiente. |
| `players/p-a` | leer | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | El entrenador ve sus jugadores; el administrador, todos los del club (PCIT-39). |
| `players (org-a, creados por coach-a)` | listar | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | Igual que leer: otro entrenador no ve jugadores ajenos. |
| `players/{nuevo} en org-a` | crear | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | Cualquier miembro registra jugadores en su club, con su UID y la autorización. |
| `players/p-a` | editar | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | Edita quien lo gestiona; nunca el club, el autor ni la autorización. |
| `players/p-a` | borrar | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | Borra quien lo gestiona. |
| `players/p-a/media/{foto}` | leer | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | La foto de perfil la ve quien ve la ficha del jugador. |
| `players/p-a/media` | listar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Las fotos se piden por la ruta guardada en la ficha, nunca listando. |
| `players/p-a/media/{nueva}` | crear | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | Sube la foto quien gestiona al jugador: JPEG de 256 px, hasta 60 KB y con su UID. |
| `players/p-a/media/{foto}` | editar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Una foto no se edita: se sube otra y se borra la anterior. |
| `players/p-a/media/{foto}` | borrar | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | La quita quien gestiona al jugador. |
| `matches/m-a` | leer | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ | El entrenador ve sus partidos; el administrador, todos los del club. |
| `matches (org-a, creados por coach-a)` | listar | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ | Igual que leer. |
| `matches/{nuevo} con el jugador p-a` | crear | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | Analiza quien gestiona al jugador, sumando un análisis al mes (PCIT-41). |
| `matches/m-a` | editar | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | Quien gestiona el partido corrige sus datos; las estadísticas, solo el worker. |
| `matches/m-a` | borrar | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | Quien gestiona el partido lo borra, salvo mientras se procesa. |
| `matches/m-a/coachNotes/{uid propio}` | leer | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | Cada cuenta lee su nota en un partido Listo que gestiona (PCIT-44). |
| `matches/m-a/coachNotes/coach-a` | leer | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | La nota es privada: ni el administrador lee la de otro. |
| `matches/m-a/coachNotes` | listar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Listar mostraría notas ajenas. |
| `matches/m-a/coachNotes/{uid propio}` | crear | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | Escribe su nota quien gestiona el partido. |
| `matches/m-a/coachNotes/{uid propio}` | borrar | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | Borra su propia nota. |
| `orgs/org-a/applicationForms/{enlace activo}` | leer | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | El formulario público comprueba que el enlace existe, sin sesión (PCIT-54). |
| `orgs/org-a/applicationForms` | listar | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | Solo el dueño o un administrador ven todos los enlaces. |
| `orgs/org-a/applicationForms/{nuevo}` | crear | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | Crean enlaces el dueño y los administradores. |
| `orgs/org-a/applicationForms/{enlace activo}` | borrar | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | Desactivan enlaces el dueño y los administradores. |
| `orgs/org-a/recruitmentIntegrations/googleForms` | leer | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | La hoja de Google tiene datos personales: solo el dueño o un administrador (PCIT-69). |
| `orgs/org-a/recruitmentIntegrations/googleForms` | editar | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | Solo el dueño o un administrador la configuran. |
| `orgs/org-a/recruitmentIntegrations/googleForms` | borrar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | No hay regla de borrado: se reemplaza al configurarla de nuevo. |
| `applications/app-a` | leer | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | La bandeja de Reclutamiento es de todo el equipo del club. |
| `applications (orgId = org-a)` | listar | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | Igual que leer. |
| `applications/{nueva} con enlace activo` | crear | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | Cualquiera con el enlace envía una postulación válida, con o sin sesión (PCIT-54). |
| `applications/{nueva} sin enlace` | crear | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | El equipo registra postulaciones a mano en su club. |
| `applications/app-a` | editar | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | El equipo avanza el estado en la bandeja (PCIT-177). |
| `applications/app-a` | borrar | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | El equipo borra postulaciones de su club. |
| `platformAudit/audit-1` | leer | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | La bitácora administrativa es solo de la plataforma (PCIT-203). |
| `platformAudit` | listar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | Igual que leer. |
| `platformAudit/{nueva} sin cambio asociado` | crear | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Una entrada solo se crea junto con el cambio que registra. |
| `platformAudit/audit-1` | borrar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Nadie edita ni borra la bitácora. |
| `legalAcceptances/{uid propio}` | leer | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | Cada cuenta consulta su propia constancia de aceptación. |
| `legalAcceptances/coach-a` | leer | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ | La constancia es privada de su titular y de la plataforma. |
| `legalAcceptances` | listar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | Solo la plataforma consulta todas las constancias. |
| `legalAcceptances/{uid propio}` | crear | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | El titular registra versiones y fecha de servidor; la constancia es inmutable. |
| `privacyRequests/request-a` | leer | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | Solo la plataforma consulta solicitudes de privacidad. |
| `privacyRequests/{nueva}` | crear | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | La plataforma registra solicitudes recibidas sin ejecutar borrados. |
| `privacyRequests/request-a` | editar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | La plataforma avanza el estado sin modificar el contenido recibido. |
| `applications/app-a/history/{evento}` | leer | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | El historial de revisión solo lo consulta el equipo del club. |
| `applications/app-a/comments/{comentario}` | leer | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | Los comentarios internos solo los consulta el equipo del club. |
| `applications/app-a/comments/{nuevo}` | crear | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | El autor autenticado agrega comentarios inmutables a su equipo. |
| `orgs/org-a/recruitmentIntegrations/googleForms/syncStatus/latest` | leer | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | Solo quien gestiona la integración consulta el resumen. |
| `orgs/org-a/recruitmentIntegrations/googleForms/syncStatus/latest` | crear | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | Solo quien gestiona la integración guarda cantidades con autor y fecha. |
| `Storage orgs/org-a/matches/m-a/video.mp4` | leer | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | El video del partido lo ven quienes gestionan el partido (PCIT-24, PCIT-39). |
| `Storage orgs/org-a/matches/{nuevo}/video.mp4` | crear | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | Cualquier miembro sube el video de un partido nuevo de su club, a su nombre. |
| `Storage orgs/org-a/matches/m-a/video.mp4` | borrar | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | Borran quienes gestionan el partido. |
| `Storage orgs/org-a/matches/m-a/processed.mp4` | crear | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | El video procesado solo lo escribe el worker (PCIT-161). |
| `Storage orgs/org-a/applications/app-a/video.mp4` | leer | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Se sirve solo a través del servidor, que comprueba la sesión y el club (PCIT-182). |

<!-- matriz:fin -->

**Pruebas (PCIT-211).** `npm run test:rules` comprueba cada celda contra los
emuladores: `tests/rules/accessMatrix.rules.test.js` (Firestore) y
`tests/storage/accessMatrix.storage.test.js` (Storage). Cada escritura parte de los
mismos datos. Si una regla cambia sin actualizar la matriz, falla la celda con su
rol y su operación, por ejemplo
`players.get · leer players/p-a > otroEntrenador → denegado`.

**Las filas `storage.*` también se prueban contra Azure (PCIT-228).** En producción los
videos están en Azure Blob y quien decide es la API de videos, no `storage.rules`.
`tests/azure/accessMatrix.azure.test.js` recorre las mismas filas y roles: pide el enlace
a la API y lo usa en Azurite. Única diferencia, a propósito y más estricta:
**`storage.videoDelete` en Azure no lo permite nadie**, porque la API solo firma enlaces
para subir o leer; el borrado será parte de PCIT-221. La prueba falla si aparece
cualquier otra diferencia, o si una diferencia concede un permiso que la matriz no da.

Para cambiar un permiso: edita la regla, actualiza su fila en `accessMatrix.js`,
ejecuta `node scripts/accessMatrixTable.mjs --write` desde `web/` y
`npm run test:rules`.

El generador conserva los finales de línea de la tabla (LF o CRLF).

## 3. Cobertura de las reglas

Ninguna regla de Firestore entra sin pruebas. `npm run test:rules` hace, en orden:

1. Ejecuta la matriz de acceso (`tests/rules/accessMatrix.rules.test.js`).
2. Descarga del emulador el informe de cobertura y ejecuta
   [`scripts/checkRulesCoverage.mjs`](../web/scripts/checkRulesCoverage.mjs), que
   comprueba que **cada `allow`** de `firestore.rules` se evaluó al menos una vez.
3. Ejecuta el resto de pruebas de reglas.

| Resultado del control | Qué significa | Qué hacer |
| --- | --- | --- |
| Probada | La matriz evalúa esa regla | Nada |
| Cerrada | `allow …: if false`, deniega siempre | Nada |
| **Sin pruebas** ❌ | Ninguna fila de la matriz llega a esa regla | Añade la fila en `accessMatrix.js` y su operación en `accessMatrix.rules.test.js` |
| **Sin condición** ❌ | `allow …;` o `if true`: cualquiera pasa | Escribe la condición |

En la CI, el resumen aparece en la página del run y queda como artefacto
`cobertura-reglas-firestore` (`resumen.md`) durante 14 días. El script solo consulta
el emulador local y un proyecto `demo-*`, y no guarda el informe crudo del emulador
(alerta de CodeQL "Network data written to file").

**Por qué después de la matriz.** El informe del emulador incluye todas las
expresiones, pero solo las evaluadas traen resultados, y se vacía cada vez que un
archivo de pruebas vuelve a cargar las reglas. Medirlo justo después de la matriz
da un criterio claro: toda regla tiene que tener su fila en la matriz.

**Comprobado:** con una regla nueva sin fila en la matriz, el control falla con
`::error file=firebase/firestore.rules,line=…::allow get no se evalúa en ninguna prueba de reglas`
y el comando termina con código 1.

Storage no tiene informe de cobertura en el emulador. Sus 5 rutas están cubiertas
por las filas `storage.*` de la matriz.

## 4. Revisión de reglas y hallazgos

Revisión completa de `firebase/firestore.rules` y `firebase/storage.rules`, junto
con los hallazgos del inventario (sección 1). Cada hallazgo tiene una decisión:
**corregido** (con prueba), **pendiente** (con tarea) o **aceptado** (con motivo).

### Hallazgos

| # | Hallazgo | Riesgo | Decisión |
| --- | --- | --- | --- |
| R1 | **Invitaciones sin verificar el correo.** El registro con correo y contraseña no verifica el correo. Quien conozca el correo invitado puede registrarse antes que la persona, leer `invites/{correo}` y aceptar la invitación, aunque sea de administrador | **Alto** | **Corregido en PCIT-220.** Las reglas exigen `email_verified` para leer la invitación propia, aceptarla y crear la ficha por invitación. El registro con invitación envía el correo de verificación y la pantalla *Verifica tu correo* termina la unión al club. Pruebas: `tests/rules/invites.rules.test.js` y `tests/auth/register.test.js` |
| R2 | **El equipo podía reescribir cualquier campo de una postulación**: ciudad, mensaje, videos, el apoderado de un menor… La regla solo impedía cambiar unos pocos campos | Medio | **Corregido.** El equipo solo cambia `status`, `internalNotes` (hasta 2000 caracteres), `reviewedBy` (solo con su propio UID) y `updatedAt`. La vinculación de jugador sigue en su regla aparte |
| R3 | **El alta manual de postulaciones casi no validaba**: admitía cualquier campo y un menor sin apoderado | Medio | **Corregido.** Mismos campos y validaciones que una postulación importada de Google, con la autorización firmada por quien la registra y apoderado obligatorio para menores. La web no usa esta vía; queda cerrada a datos válidos |
| R4 | **No hay borrado real ni plazos de conservación** (inventario 1, 2, 3 y 7). La política de privacidad promete borrar en 30 días y reconoce los derechos ARCO | Medio | **Corregido en PCIT-221.** Comando `scripts/borrarDatos.mjs` (Firestore, Storage, Azure y Auth) y plazos de conservación (abajo) |
| R5 | **El administrador de plataforma lee usuarios y organizaciones de todos los clubes** (PCIT-188) | Medio | **Aceptado.** La administración (PCIT-189) lo necesita. Solo lee `users`, `orgs` y `usage`; la matriz prueba que **no** lee jugadores, partidos, postulaciones, notas ni videos. El permiso solo se concede desde la consola y los cambios quedan en la bitácora (PCIT-203) |
| R6 | **Formulario público sin sesión**: posible spam de postulaciones | Medio | **Mitigado.** Enlace activo obligatorio, validación estricta de cada campo, campo trampa (PCIT-185). Se completa con App Check (PCIT-219) |
| R7 | **Todos los entrenadores del club ven las postulaciones**, también las de menores | Bajo | **Aceptado.** Reclutamiento es una tarea del equipo. Ningún otro club ni la plataforma las ven (matriz) |
| R8 | **`matches.opponent` guarda el nombre del rival**, que no dio su autorización | Bajo | **Aceptado.** Es el dato mínimo para identificar el partido y solo lo ven quienes gestionan el partido. Se puede escribir solo un apellido o iniciales |
| R9 | **Leer un ID que no existe se permite** en `players`, `matches` y `applications`, lo que revela si un ID existe en otro club | Bajo | **Aceptado.** Los IDs son aleatorios de 20 caracteres y el alta de partidos lo necesita. Nunca se devuelven datos ajenos |
| R10 | **Cualquiera con el ID lee un enlace de postulación** | Bajo | **Aceptado por diseño** (PCIT-54). El documento solo tiene `createdAt`; el ID es aleatorio y listar los enlaces exige ser dueño o administrador |
| R11 | **La bitácora administrativa no tiene plazo** | Bajo | **Corregido en PCIT-221.** Plazo de 2 años, con `borrarDatos.mjs --audit-before` |

### Puntos revisados sin hallazgos

| Punto | Resultado |
| --- | --- |
| Lecturas con `get()` de documentos o campos que pueden faltar | **Fallan cerradas.** Si falta la ficha o el campo, la regla da error y Firestore deniega. La matriz lo comprueba con los roles sin ficha ("Sin club" y "Plataforma"), que son denegados en todo lo del club |
| Aislamiento entre clubes | Ningún miembro del club B accede a nada del club A (matriz, 59 filas) |
| Alcance por rol (PCIT-39) | Otro entrenador del mismo club no ve jugadores, partidos ni videos ajenos (matriz) |
| Notas privadas | Solo su autor las lee; ni el administrador (matriz) |
| Campos del worker | La web no escribe `statistics`, los estados del worker ni `processed.mp4` |
| Storage | Todo cerrado salvo los videos de partidos; los videos de postulaciones solo se sirven por el servidor, que comprueba la sesión y el club |
| Reglas sin condición | Ninguna (control de cobertura, sección 3) |

### Borrado de datos y plazos de conservación (PCIT-221)

Una solicitud ARCO o el cierre de una organización se resuelve con **un solo comando**,
que ejecuta un operador del proyecto desde `web/` en un máximo de 30 días:

```bash
node scripts/borrarDatos.mjs --project acecam-e93a2 --org <orgId>          # una organización entera
node scripts/borrarDatos.mjs --project acecam-e93a2 --player <playerId>    # un jugador (titular de los datos)
node scripts/borrarDatos.mjs --project acecam-e93a2 --application <appId>  # una postulación
node scripts/borrarDatos.mjs --project acecam-e93a2 --user <uid>           # un miembro del equipo
node scripts/borrarDatos.mjs --project acecam-e93a2 --audit-before <AAAA-MM-DD>  # depurar la bitácora
```

- **Sin `--execute` no borra nada**: muestra el plan (documentos, archivos de Firebase Storage,
  videos de Azure Blob y cuentas de Auth). Se revisa y se repite con `--execute`.
- `--out informe.json` guarda la constancia de lo borrado: solo rutas e IDs, sin nombres ni
  correos. Se adjunta a la respuesta de la solicitud.
- Borra en este orden: videos (Firebase Storage **y Azure Blob**: original, `processed.mp4` y
  videos de postulaciones), documentos con sus subcolecciones y, al final, las cuentas. Si se
  corta, repetir el comando termina el trabajo.
- `--user` no borra a la dueña de una organización: hay que borrar la organización. Los
  jugadores y partidos que creó un miembro son del club y se conservan.
- Credenciales: `GOOGLE_APPLICATION_CREDENTIALS` (cuenta de servicio con permisos de
  Firestore, Storage y Auth) y `az login` con un rol de datos sobre `acecamvideosfba600`.
- Probado contra los emuladores y Azurite: `tests/arco/erase.test.js`.

**Ningún video queda huérfano desde la web:** la web no borra partidos ni postulaciones (solo
marca jugadores como retirados) y, en Azure, la API no firma enlaces de borrado. Todo borrado
pasa por este comando, que quita el documento y sus videos juntos.

**Plazos de conservación** (también en la política de privacidad):

| Dato | Plazo | Cómo se aplica |
| --- | --- | --- |
| Datos de una organización activa | Mientras la cuenta esté activa | — |
| Cierre de cuenta o solicitud ARCO | Máximo 30 días desde la solicitud | `--org`, `--player`, `--application` o `--user` |
| Jugador retirado de la plantilla (`deletedAt`) | 12 meses | `--player` |
| Postulación descartada | 6 meses | `--application` |
| Bitácora administrativa (`platformAudit`) | 2 años | `--audit-before` con la fecha de hace 2 años |

Los plazos se revisan cada mes. Automatizarlos (una tarea programada) queda para cuando
el proyecto tenga un entorno de servidor con credenciales propias.

### Pruebas

`tests/rules/securityReview.rules.test.js` fija las correcciones R2 y R3: el equipo
cambia estado y notas, pero no los datos de la persona ni su apoderado; no firma por
otra persona; las notas tienen límite; el alta manual exige datos válidos y apoderado
para menores. La matriz sigue en verde y el control de cobertura no deja reglas sin
probar.
