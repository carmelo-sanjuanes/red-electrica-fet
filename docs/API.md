# API de Comunidad Eléctrica FET

API REST en Express 4 + SQLite (better-sqlite3). Todas las rutas viven bajo `/api` y responden JSON.
Código: `server/app.js` (construye la app), `server/index.js` (arranca), `server/routes/*.js` (dominios).
Tipos TypeScript del contrato: `src/types/community.ts`.

## Arranque y configuración

| Variable          | Por defecto                        | Uso                                                                                                      |
| ----------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `PORT`            | `3001`                             | Puerto HTTP.                                                                                             |
| `DB_PATH`         | `server/data/red-electrica.sqlite` | Archivo SQLite (modo WAL, `foreign_keys = ON`).                                                          |
| `DIST_DIR`        | `dist/`                            | Build del frontend. Si existe `index.html`, se sirve con fallback SPA.                                   |
| `NODE_ENV`        | —                                  | `production` activa cookie `Secure`, HSTS, `upgrade-insecure-requests` y desactiva CORS de desarrollo.   |
| `TRUST_PROXY`     | —                                  | Valor de `app.set('trust proxy')` detrás de un proxy inverso (necesario para el rate limit por IP real). |
| `ALLOWED_ORIGINS` | —                                  | Orígenes extra (separados por comas) aceptados por la protección CSRF.                                   |
| `LOG`             | `1`                                | `0` desactiva el log de peticiones.                                                                      |

`createApp({ dbPath, seed = true, seedPath, isProd, log, distDir, rateLimits: { auth, write }, allowedOrigins, trustProxy })`
devuelve la app sin escuchar (usada por las pruebas). `app.locals.close()` cierra la BD.

### Base de datos y migraciones

- `server/db.js` define `MIGRATIONS` versionadas; las aplicadas se registran en `schema_migrations`. Nunca edites una migración publicada: agrega otra al final.
- Tablas: `members`, `sessions`, `posts`, `post_likes`, `comments`, `channels`, `messages`, `jobs`, `job_applications`, `courses`, `enrollments`, `ads`, `forum_threads`, `forum_replies`, `votes`, `reports`.
- Claves primarias compuestas evitan duplicados: `post_likes(post_id, member_id)`, `job_applications(job_id, member_id)`, `enrollments(course_id, member_id)`, `votes(member_id, target_type, target_id)`, `reports(reporter_id, target_type, target_id)`. Índice único parcial: una sola respuesta validada por hilo.
- `likes`, `applicants` y `enrolled` se calculan desde las tablas. `jobs.applicants_base` y `courses.enrolled_base` conservan los contadores históricos de `db.json` (que eran mayores que los ids registrados); para datos nuevos valen 0.

### Semilla y usuarios de demostración

Si la tabla `members` está vacía, se importa `server/data/db.json` (miembros, publicaciones, comentarios, likes, canales, mensajes, empleos, cursos, anuncios) **preservando los ids**, y se crean 4 hilos de foro con respuestas y votos (`thread-001` puesta a tierra, `thread-002` protecciones, `thread-003` CREG autogeneración, `thread-004` RETIE). `db.json` no se modifica.

> **Contraseña demo de TODOS los miembros semilla: `FET-demo-2026`.** Solo para desarrollo y demostración: cámbiala o elimina la semilla antes de exponer el servicio.

| Correo                       | Id             | Rol         | Notas                                                |
| ---------------------------- | -------------- | ----------- | ---------------------------------------------------- |
| `cmendoza@fet.edu.co`        | `m-carlos`     | docente     | **Único moderador** (`isModerator`).                 |
| `lferrer@fet.edu.co`         | `m-lucia`      | docente     | Puede validar respuestas del foro.                   |
| `hquintero@fet.edu.co`       | `m-hernan`     | docente     | Puede validar respuestas del foro.                   |
| `carmelo.ruiz@fet.edu.co`    | `m-carmelo`    | estudiante  | Tiene DM con `m-lucia`, `m-daniela`, `m-electrosur`. |
| `vrojas@fet.edu.co`          | `m-valentina`  | estudiante  |                                                      |
| `dperdomo@solarsur.example`  | `m-daniela`    | egresado    |                                                      |
| `talento@electrosur.example` | `m-electrosur` | empresa     | Puede publicar anuncios.                             |
| `ventas@voltex.example`      | `m-voltex`     | empresa     | Puede publicar anuncios.                             |
| `jpolania@example.com`       | `m-jorge`      | contratista |                                                      |

(El resto de miembros de `db.json` también usa `FET-demo-2026`.)

## Autenticación

- Sesión por cookie `rfet_sid`: `HttpOnly`, `SameSite=Lax`, `Path=/`, 14 días, `Secure` en producción. El token (32 bytes aleatorios) solo viaja en la cookie; en la BD se guarda su SHA-256. Expiración deslizante: se renueva (máximo una vez por hora) mientras se use.
- Contraseñas con `crypto.scrypt` (N=16384, r=8, p=1, sal aleatoria de 16 bytes), comparación con `timingSafeEqual`.
- El frontend debe usar `fetch(..., { credentials: 'same-origin' })` (por defecto en el mismo origen; con el proxy de Vite funciona igual).
- **Autor siempre = usuario de la sesión.** El servidor ignora `authorId`, `senderId`, `postedBy`, `instructorId`, `userId`, `sponsorMemberId` del cuerpo.

### Protección CSRF

Para `POST`, `PUT`, `PATCH` y `DELETE` bajo `/api`:

1. `Content-Type: application/json` obligatorio (también en `DELETE` sin cuerpo y en `logout`). Si falta → **415**.
2. Si llega la cabecera `Origin`, debe coincidir con el host de la petición, con `http://localhost:5173` (solo fuera de producción) o con `ALLOWED_ORIGINS`. Si no → **403**.

## Seguridad

- `x-powered-by` desactivado; Helmet con CSP: `default-src 'self'; script-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'` (+ `upgrade-insecure-requests` en producción). También `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, HSTS en producción.
- `express.json({ limit: '100kb' })` → **413** si se excede.
- Rate limit: **10 intentos / 15 min por IP** en `POST /api/auth/login` y `/register` (cuentan también los exitosos); **120 escrituras / min por IP** en el resto. Exceso → **429** con cabeceras `RateLimit-*`.
- CORS solo en desarrollo para `http://localhost:5173` con `credentials: true`.
- Log de una línea por petición: `MÉTODO /ruta ESTADO ms` (sin query, cuerpos ni cookies).
- Los errores 500 nunca exponen stack ni detalles internos.

## Errores

Todo error responde `{ "error": "mensaje en español", "fields"?: { "campo": "mensaje" } }`.

| Código  | Cuándo                                                                                            |
| ------- | ------------------------------------------------------------------------------------------------- |
| 400     | Validación (zod) o JSON mal formado. `fields` indica cada campo.                                  |
| 401     | Sin sesión: `"Inicia sesión para continuar"`. Login fallido: `"Correo o contraseña incorrectos"`. |
| 403     | Sin permiso (no autor/moderador, rol insuficiente, DM ajeno, votar lo propio, Origin ajeno).      |
| 404     | Recurso o ruta `/api` inexistente.                                                                |
| 409     | Correo ya registrado; curso sin cupos.                                                            |
| 413     | Cuerpo mayor a 100 kB.                                                                            |
| 415     | Escritura sin `Content-Type: application/json`.                                                   |
| 429     | Límite de tasa excedido.                                                                          |
| 500/503 | Error interno / BD no disponible (`/api/health`).                                                 |

Límites de longitud: títulos ≤ 140, cuerpos ≤ 5000, comentarios y mensajes ≤ 2000, etiquetas ≤ 8 de ≤ 30 caracteres (se eliminan duplicadas). Los enums obligatorios inválidos dan 400; los opcionales toman su valor por defecto **solo si no se envían** (un valor inválido también da 400). Las cadenas vacías en campos opcionales se tratan como ausentes.

## Endpoints

Leyenda: 🔓 público · 🔒 requiere sesión · 🛡️ requiere rol/moderador.

### Salud

- `GET /api/health` 🔓 → `{ status: 'ok', time, db: 'ok', schemaVersion }`; 503 si la BD falla.

### Autenticación (`/api/auth`)

- `POST /register` 🔓 `{ name (3–100), email, password (≥10), role: 'estudiante'|'egresado'|'empresa'|'contratista' (el rol docente lo asigna la moderación), headline?, organization?, location? }` → **201** `{ user }` e inicia sesión. Color de avatar aleatorio de una paleta con contraste AA.
- `POST /login` 🔓 `{ email, password }` → `{ user }`; 401 genérico.
- `POST /logout` 🔓 → `{ ok: true }` (borra la sesión y la cookie).
- `GET /me` 🔓 → `{ user: Member | null }` (siempre 200).
- `PATCH /me` 🔒 `{ headline? (≤140), bio? (≤1000), skills? (≤12 de ≤40), location?, organization?, online? }` → `{ user }`. No permite cambiar rol, correo ni `isModerator`.

### Miembros

- `GET /api/members?role=` 🔓 → `Member[]`. `email` solo aparece en el propio usuario. Incluye `isModerator`.
- `GET /api/members/:id` 🔓 → `Member`.

### Publicaciones

- `GET /api/posts?category=&limit=` 🔓 → `Post[]` (recientes primero, máx. 200). Cada post trae `likes`, `likedBy`, `comments`.
- `GET /api/posts/:id` 🔓 → `Post`.
- `POST /api/posts` 🔒 `{ title, body, category?: 'noticia'|'anuncio-fet'|'retie-creg'|'renovables'|'evento' (def. noticia), tags? }` → **201** `Post`.
- `DELETE /api/posts/:id` 🔒 autor o moderador → `{ ok: true, id }`.
- `POST /api/posts/:id/like` 🔒 → `Post`. Alterna el like del usuario de la sesión (nunca duplica).
- `POST /api/posts/:id/comments` 🔒 `{ text }` → **201** `Post` completo.
- `DELETE /api/posts/:id/comments/:cid` 🔒 autor del comentario, autor del post o moderador → `Post`.

### Canales, mensajes y conversaciones

- `GET /api/channels` 🔓 → `Channel[]`.
- `GET /api/messages` 🔒 (orden cronológico, últimos `limit` mensajes, def. 200, máx. 500):
  - `?channelId=<id>` → mensajes del canal.
  - `?withUser=<id>` → DM entre el usuario de la sesión y `<id>` (nunca DMs ajenos).
  - `&after=<ISO 8601>` → solo mensajes con `createdAt` estrictamente posterior (sondeo incremental; deduplica por `id`).
  - Compatibilidad: `?dmUserA=&dmUserB=` (uno debe ser el usuario de la sesión) y `?dmUserA=<yo>` (todos mis DM). Otro caso → 403.
- `POST /api/messages` 🔒 `{ text (≤2000), channelId? | toUserId? }` → **201** `Message` `{ id, channelId, dmUserA, dmUserB, senderId, text, createdAt }`. En un DM, `dmUserA` = remitente, `dmUserB` = destinatario. Se acepta `{ dmUserA, dmUserB }` si uno es el usuario de la sesión.
- `GET /api/conversations` 🔒 → `Conversation[]` `{ withUserId, lastMessage, messageCount }`, más reciente primero.

### Empleos, oferta y demanda

- `GET /api/jobs?kind=` 🔓 → `Job[]` con `applicants` y `applicantIds`.
- `GET /api/jobs/:id` 🔓 → `Job`.
- `POST /api/jobs` 🔒 `{ kind: 'empleo'|'oferta'|'demanda' (obligatorio), title, description, company? (def. organización o nombre), location?, modality?: 'presencial'|'remoto'|'híbrido', compensation?, tags?, deadline?: 'AAAA-MM-DD' }` → **201** `Job`.
- `DELETE /api/jobs/:id` 🔒 autor o moderador → `{ ok: true, id }`.
- `POST /api/jobs/:id/apply` 🔒 → `Job`. Idempotente. 400 si es tu propia publicación.

### Cursos

- `GET /api/courses?category=` 🔓 → `Course[]` con `enrolled` y `enrolledIds`.
- `GET /api/courses/:id` 🔓 → `Course`.
- `POST /api/courses` 🔒 `{ title, description, category?, hours? (def. 20), modality?, level?, price?, startDate?, certification?, capacity? (def. 30) }` → **201** `Course` (instructor = usuario de la sesión; solo docentes, empresas o moderación, si no **403**).
- `POST /api/courses/:id/enroll` 🔒 → `Course`. Idempotente; **409** `"Curso sin cupos disponibles"`. Transacción `BEGIN IMMEDIATE`: no se sobrepasa el cupo.
- `DELETE /api/courses/:id/enroll` 🔒 → `Course` (cancela la inscripción propia; idempotente).

### Publicidad nativa

- `GET /api/ads?kind=` 🔓 → `Ad[]`.
- `POST /api/ads` 🛡️ rol `empresa` o moderador `{ title, body (≤500), sponsor?, kind?: 'proveedor'|'software'|'evento', cta? (≤40), url?: solo http(s) (def. '#'), color?: '#RRGGBB' }` → **201** `Ad`. `sponsorMemberId` = usuario de la sesión. `javascript:`, `data:` y similares → 400.

### Foros técnicos (`/api/forum`)

Categorías: `retie`, `retilap`, `creg`, `puesta-a-tierra`, `protecciones`, `fotovoltaica`, `general`.

- `GET /categories` 🔓 → `ForumCategory[]`.
- `GET /threads?category=&q=&sort=recent|top` 🔓 → `ForumThread[]` con `replyCount`, `score`, `myVote` (null sin sesión), `hasValidated`, `lastActivityAt`. `q` busca todas las palabras en título, cuerpo y etiquetas sin distinguir tildes ni mayúsculas.
- `GET /threads/:id` 🔓 → `{ thread, replies }`. Respuestas: validada primero, luego `score`, luego más antigua.
- `POST /threads` 🔒 `{ category, title (8–140), body (10–5000), tags? }` → **201** `ForumThread`.
- `POST /threads/:id/replies` 🔒 `{ body }` → **201** `{ thread, replies }`.
- `POST /vote` 🔒 `{ targetType: 'thread'|'reply', targetId, value: 1|-1|0 }` → `{ targetType, targetId, score, myVote }`. Un voto por usuario y objetivo; `0` lo retira. Votar lo propio → **403**.
- `POST /replies/:id/validate` 🛡️ rol `docente` o moderador → `{ thread, replies }`. Alterna la marca **"Respuesta Técnica Validada"** (guarda `validatedBy`, `validatedAt`). Máximo una por hilo: validar otra des-valida la anterior. No se puede validar la respuesta propia (403).

### Moderación

- `POST /api/reports` 🔒 `{ targetType: 'post'|'comment'|'job'|'course'|'ad'|'message'|'member'|'thread'|'reply', targetId, reason (5–500) }` → **201** `Report` (si ya lo reportaste, 200 con el existente). 404 si el contenido no existe.
- `GET /api/reports` 🛡️ moderador → `Report[]`.

### Búsqueda

- `GET /api/search?q=` 🔓 (2–100 caracteres) → `{ members, posts, jobs, courses, threads }`, máx. 5 por tipo. Coinciden todas las palabras, sin distinguir tildes ni mayúsculas (normalización en JS; migrar a FTS5 si el volumen crece).

## Producción

- `express.static(DIST_DIR)` + fallback SPA con `app.get('*')` para peticiones HTML sin extensión. (La versión anterior usaba `'/{*splat}'`, sintaxis de Express 5 que en Express 4 no coincide con ninguna ruta: comprobado, respondía 404.) Las rutas `/api` desconocidas responden 404 JSON y los archivos inexistentes (`/logo.png`) 404.
- Detrás de un proxy TLS, define `TRUST_PROXY=1` y `NODE_ENV=production`.

## Pruebas

`npx vitest run tests/server` (supertest + BD temporal en `os.tmpdir()` por archivo, log desactivado).

## Endurecimiento posterior a la auditoría (2026-11-29)

- **Cuentas demo:** la contraseña `FET-demo-2026` solo se asigna a los miembros semilla fuera de producción. Con `NODE_ENV=production` los miembros semilla quedan sin contraseña utilizable, salvo que se defina `DEMO_ACCOUNTS=1` (solo para demostraciones).
- **Límites de tasa:** ingreso, 10 intentos **fallidos** cada 15 min por IP + correo (un tercero en la misma red no bloquea a otra cuenta); registro, 5 cuentas por hora por IP; escrituras, 120 por minuto por IP. Detrás de un proxy usa `TRUST_PROXY=1` (número de saltos), nunca `true`, para que `X-Forwarded-For` no permita evadir los límites.
- **Empresas verificadas:** `Member.isVerified`. Las cuentas nuevas nacen sin verificar; los anuncios exigen empresa verificada o moderación, y los cursos docente, empresa verificada o moderación (si no, **403**). `POST /api/members/:id/verify` 🔒 (solo moderación) `{ verified?: boolean }` → `Member`.
- **Anuncio FET:** la categoría `anuncio-fet` solo la publican docentes o moderación (**403** con `fields.category`).
- **Privacidad (Ley 1581):** `applicantIds` y `enrolledIds` completos solo los ve quien publicó la oferta o el curso (y la moderación); los demás reciben solo su propio id, si aplica. Los contadores `applicants` y `enrolled` siguen siendo públicos.
- **Contraseñas:** además del mínimo de 10 caracteres, se rechazan las triviales (solo números, menos de 5 caracteres distintos o repeticiones como `abcabcabc`).
- **CSP:** `font-src 'self' data:` para las fuentes pequeñas que Vite incrusta. Una URI malformada responde **400**.
