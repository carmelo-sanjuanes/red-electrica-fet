# PLAN.md — Comunidad Eléctrica FET

> Plataforma comunitaria del sector eléctrico colombiano: profesionales, entidades, bolsa de oferta y demanda, mensajería, grupos, foros técnicos, noticias/regulación, cursos y publicidad B2B, con voz integrada y accesibilidad WCAG 2.2 AA.
>
> **Stack:** Next.js (App Router) · TypeScript estricto · Tailwind CSS · shadcn/ui · Supabase (Postgres, Auth, Storage, Realtime, Edge Functions).
> **Idioma de producto:** español (es-CO). **Zona horaria:** America/Bogota. **Moneda:** COP.
> **Fecha del plan:** 2026-11-14 · **Versión:** 1.0

---

## 0. Cómo usar este documento

1. Este archivo es la **fuente única de verdad** para construir la app. Se ejecuta en orden: §2 (arquitectura) → §3 (base de datos) → §4–§5 (transversales) → §6 (módulos) → §10 (checklist maestro por fases).
2. Cada módulo (§6) tiene: objetivo, rutas, flujos, tablas, RLS, componentes, criterios de aceptación (CA) y checklist. Una tarea solo se marca `[x]` cuando cumple **todos** sus CA y la Definición de Terminado (§11).
3. Lo que **no puede decidirse desde código** (formatos oficiales de matrícula, proveedores, costos, contratos con entidades) está en **§12 Pendientes de gestión**, marcado explícitamente. Nada queda implícito.
4. Estado del repositorio al momento de escribir este plan (carpeta `networking fet`): existe un andamiaje **Vite + React 19 + Express** (`package.json` nombre `fet-electrica-comunidad`, `index.html` "Comunidad Eléctrica FET", sin `src/` ni `server/` aún). La decisión es **migrar a Next.js App Router** (ver §2.9). No se reutiliza Express: su rol lo cumplen Route Handlers, Server Actions y Edge Functions.

---

## 1. Visión, alcance y usuarios

### 1.1 Objetivo
Conectar a ingenieros, tecnólogos y técnicos electricistas con entidades (gremio, academia, operadores de red, organismos de inspección, fabricantes) para empleo, servicios, conocimiento técnico validado, capacitación y comunicación directa, usable **en campo** (sol directo, guantes, ruido, conectividad intermitente) y por personas con discapacidad visual, motriz o auditiva.

### 1.2 Roles de la aplicación

| Rol | Descripción | Alcance |
|---|---|---|
| `visitante` | Sin sesión | Lee directorios públicos, noticias, cursos, foros (solo lectura), bolsa pública |
| `usuario` | Registrado sin perfil profesional | Foros, grupos abiertos, noticias, cursos |
| `profesional` | Perfil con matrícula declarada (COPNIA/CONTE) | Todo lo anterior + perfil en directorio, postular, ofrecer servicios |
| `profesional_verificado` | Matrícula verificada por moderación | Insignia verificada; puede ser **validador** si moderación lo habilita |
| `miembro_entidad` / `admin_entidad` | Pertenece a una entidad verificada | Publica en nombre de la entidad (vacantes, cursos, eventos) |
| `anunciante` | Miembro de entidad con cuenta publicitaria | Gestiona campañas B2B |
| `validador` | Profesional verificado designado por categoría | Marca "Respuesta Técnica Validada" |
| `moderador` | Equipo interno | Verifica matrículas/entidades, modera reportes |
| `admin` | Equipo interno | Todo, incluida configuración, glosario y publicidad |

> Los roles de **sistema** viven en `profiles.app_role` (`user|moderator|admin`). Los demás son **derivados** de tablas (`professionals`, `entity_members`, `forum_validators`, `advertisers`) para evitar duplicar estado.

### 1.3 Métricas de éxito (v1, 90 días tras lanzamiento)
- ≥ 500 profesionales registrados, ≥ 40 % con matrícula verificada.
- ≥ 25 entidades verificadas.
- ≥ 60 % de las transcripciones corregidas por glosario sin edición manual del usuario.
- 0 hallazgos críticos/serios en auditoría axe + revisión manual con lector de pantalla.
- LCP < 2,5 s en 4G simulado (Moto G Power) en rutas principales.

### 1.4 Fuera de alcance de v1 (explícito)
Pagos en línea (cursos y pauta se facturan fuera de la plataforma), videollamadas, app nativa (se entrega **PWA**), marketplace de compra-venta de equipos, firma electrónica de contratos, scraping masivo de licitaciones (solo enlace/registro manual).

---

## 2. Arquitectura técnica

### 2.1 Vista general

```
                ┌──────────────────────────── Cliente (PWA) ────────────────────────────┐
                │ Next.js App Router · React Server Components + Client Components       │
                │ Tailwind + shadcn/ui · MediaRecorder · Web Speech (TTS fallback)      │
                │ Supabase JS (Realtime/Storage/Auth) · Service Worker (offline-lite)  │
                └───────────────┬───────────────────────────────┬────────────────────────┘
                                │ HTTPS                          │ WSS (Realtime)
                ┌───────────────▼──────────────┐      ┌─────────▼─────────┐
                │ Next.js server (Vercel/Node) │      │ Supabase Realtime │
                │ RSC · Server Actions · Route │      └─────────┬─────────┘
                │ Handlers (/api/*) · Middleware│                │
                └───────┬───────────┬──────────┘                │
         JWT + RLS      │           │ service role (solo server)│
                ┌───────▼───────────▼───────────────────────────▼──────────┐
                │ Supabase: Postgres (RLS) · Auth · Storage · Edge Functions │
                │ pg_cron · pg_trgm · unaccent · citext                      │
                └───────┬───────────────────────────┬─────────────────────────┘
                        │                           │
              ┌─────────▼────────┐        ┌─────────▼──────────┐
              │ STT: Deepgram    │        │ TTS: Azure/OpenAI  │
              │ (primario) /     │        │ es-CO / es-MX      │
              │ Whisper (fallback)│       │ + Web Speech (fallback)
              └──────────────────┘        └────────────────────┘
                        │
              ┌─────────▼────────┐   ┌────────────────┐   ┌──────────────┐
              │ LLM (Claude API) │   │ Resend (email) │   │ Sentry · PostHog(self/no-PII)│
              └──────────────────┘   └────────────────┘   └──────────────┘
```

### 2.2 Decisiones de arquitectura (ADR resumidos)

| # | Decisión | Razón | Alternativa descartada |
|---|---|---|---|
| ADR-01 | Next.js App Router + RSC | Menos JS al cliente, SEO de directorios/noticias | SPA Vite (andamiaje actual): sin SSR, SEO débil |
| ADR-02 | Supabase como BaaS | Auth + RLS + Realtime + Storage en un solo plano; RLS es la barrera de seguridad real | API propia Express: más superficie y mantenimiento |
| ADR-03 | **RLS como fuente de autorización**; el servidor nunca usa `service_role` para lecturas de usuario | Defensa en profundidad | Autorización solo en código de app |
| ADR-04 | Server Actions para mutaciones, Route Handlers solo para webhooks, STT/TTS y streaming | Tipado extremo a extremo con Zod | tRPC (capa extra sin beneficio claro) |
| ADR-05 | Validación con **Zod** compartida cliente/servidor + restricciones SQL (`CHECK`) | Nunca confiar en un solo borde | Solo validación de cliente |
| ADR-06 | STT: Deepgram `nova-3` (es) primario con *keyterms*; Whisper (`whisper-1` / `gpt-4o-transcribe`) como fallback | Latencia y soporte de vocabulario clave; ver §5.1 | Solo Web Speech API (calidad y privacidad inconsistentes) |
| ADR-07 | Corrección de siglas por **glosario en BD** (no solo prompt) | Determinista, auditable, editable por admin | Confiar en el modelo |
| ADR-08 | PWA con caché de lectura y **cola de salida** para mensajes/postulaciones | Campo con señal intermitente | App nativa (costo) |
| ADR-09 | Noticias: guardar **título, enlace, fecha y resumen propio**; no copiar texto completo | Derechos de autor | Replicar artículos |
| ADR-10 | Publicidad sin trackers de terceros; conteo agregado propio | Privacidad + accesibilidad + Ley 1581 | Ad network externa |

### 2.3 Stack y versiones (fijar en `package.json`, sin `^` en producción)

| Capa | Paquete | Nota |
|---|---|---|
| Framework | `next` (≥15, App Router), `react` 19, `typescript` 5.7+ | `strict: true`, `noUncheckedIndexedAccess: true` |
| Estilos | `tailwindcss` 4 (o 3.4 si shadcn lo exige), `tailwindcss-animate`, `class-variance-authority`, `clsx`, `tailwind-merge` | Tokens en §5.3 |
| UI | `shadcn/ui` (Radix) + `lucide-react` | Se **auditan** todos los componentes importados (§5.4) |
| Datos | `@supabase/supabase-js`, `@supabase/ssr` | Cliente por contexto (browser/server/middleware) |
| Formularios | `react-hook-form`, `zod`, `@hookform/resolvers` | |
| Estado servidor | `@tanstack/react-query` (solo donde haya Realtime/paginación infinita) | RSC por defecto |
| Fechas | `date-fns` + `date-fns-tz` (`es`) | |
| Búsqueda | Postgres FTS (`spanish`) + `pg_trgm` | Sin servicio externo en v1 |
| Voz | `MediaRecorder` nativo, `@deepgram/sdk`, `openai` (fallback), Azure Speech o OpenAI TTS | Ver §5 |
| IA texto | `@anthropic-ai/sdk` | Extracción de formularios y resúmenes |
| Email | `resend` + `@react-email/components` | |
| Observabilidad | `@sentry/nextjs` | Sin PII en eventos |
| Rate limit | `@upstash/ratelimit` + `@upstash/redis` | Por IP y por usuario |
| Calidad | `eslint` + `eslint-plugin-jsx-a11y`, `prettier`, `vitest`, `@testing-library/react`, `playwright`, `@axe-core/playwright`, `husky`, `lint-staged` | |
| PWA | `serwist` (service worker para App Router) | |

### 2.4 Estructura de carpetas

```
networking fet/
├─ PLAN.md
├─ .env.example
├─ next.config.ts
├─ tailwind.config.ts
├─ components.json                  # shadcn
├─ middleware.ts                    # sesión Supabase + headers de seguridad
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/                   # 0001_extensions.sql … (ver §3.10)
│  ├─ seed/                         # departamentos, municipios, especialidades, glosario
│  ├─ functions/                    # Edge Functions (transcribe, tts, digest, news-ingest, notify)
│  └─ tests/                        # pgTAP: RLS por tabla
├─ src/
│  ├─ app/
│  │  ├─ (public)/                  # landing, noticias, cursos, directorios (SSR/ISR)
│  │  ├─ (auth)/ingresar · registro · recuperar · verificar-correo
│  │  ├─ (app)/                     # requiere sesión
│  │  │  ├─ profesionales/ [id]/
│  │  │  ├─ entidades/ [slug]/
│  │  │  ├─ bolsa/ (oferta | demanda) [id]/ publicar/
│  │  │  ├─ mensajes/ [conversationId]/
│  │  │  ├─ grupos/ [slug]/ (muro | eventos | documentos | miembros)
│  │  │  ├─ foros/ [categoria]/ [hilo]/
│  │  │  ├─ noticias/ [id]/ · resumen-diario/
│  │  │  ├─ cursos/ [id]/
│  │  │  ├─ cuenta/ (perfil | accesibilidad | privacidad | notificaciones)
│  │  │  └─ moderacion/ · admin/    # roles internos
│  │  ├─ api/
│  │  │  ├─ stt/route.ts            # transcripción
│  │  │  ├─ tts/route.ts            # síntesis
│  │  │  ├─ voice/extract/route.ts  # dictado → campos de formulario
│  │  │  ├─ ads/event/route.ts      # impresión/clic agregado
│  │  │  └─ webhooks/…              # Resend, Supabase
│  │  ├─ layout.tsx · error.tsx · not-found.tsx · manifest.ts
│  ├─ components/
│  │  ├─ ui/                        # shadcn auditado
│  │  ├─ a11y/ (SkipLink, LiveRegion, FocusTrap, VisuallyHidden, ReducedMotion)
│  │  ├─ voice/ (VoiceRecorder, VoiceNotePlayer, TranscriptView, DictateButton, ReadAloudButton, AudioQueuePlayer)
│  │  ├─ ads/SponsoredCard.tsx
│  │  └─ domain/…                   # por módulo
│  ├─ lib/
│  │  ├─ supabase/ (client.ts, server.ts, middleware.ts, admin.ts[solo server])
│  │  ├─ validators/ (license.ts, nit.ts, phone.ts, forms/*.ts)
│  │  ├─ voice/ (recorder.ts, mime.ts, glossary.ts, postprocess.ts, tts-queue.ts)
│  │  ├─ ai/ (extract-form.ts, summarize.ts, prompts/)
│  │  ├─ rate-limit.ts · env.ts (Zod de variables) · logger.ts
│  ├─ hooks/ (useRealtimeMessages, useVoiceRecorder, usePrefersReducedMotion, useOnlineStatus)
│  ├─ types/database.types.ts       # generado: supabase gen types
│  └─ styles/globals.css
└─ tests/ (e2e/, a11y/, unit/)
```

### 2.5 Variables de entorno (`.env.example`)

```
NEXT_PUBLIC_SITE_URL=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=          # SOLO servidor / Edge Functions. Jamás NEXT_PUBLIC_
DEEPGRAM_API_KEY=
OPENAI_API_KEY=                     # fallback Whisper / TTS
AZURE_SPEECH_KEY=  AZURE_SPEECH_REGION=   # TTS es-CO (opcional)
ANTHROPIC_API_KEY=
RESEND_API_KEY=  EMAIL_FROM=
UPSTASH_REDIS_REST_URL=  UPSTASH_REDIS_REST_TOKEN=
SENTRY_DSN=
CRON_SECRET=                        # protege endpoints invocados por pg_cron/Vercel Cron
VAPID_PUBLIC_KEY=  VAPID_PRIVATE_KEY=     # Web Push
```
`src/lib/env.ts` valida con Zod al arrancar; **falla el build** si falta una variable obligatoria.

### 2.6 Entornos y despliegue
- **local** (Supabase CLI + Docker), **preview** (por PR, proyecto Supabase de staging), **producción**.
- Migraciones solo vía `supabase db push` desde CI; prohibido editar el esquema en el panel.
- Región Supabase: `sa-east-1` (São Paulo, menor latencia a Colombia). Hosting web: Vercel (`gru1`) o equivalente.
- Backups diarios + PITR en producción. Prueba de restauración trimestral (checklist §10, fase 9).

### 2.7 Seguridad (resumen; detalle de RLS en §3.8)
- Headers vía `middleware.ts`/`next.config.ts`: CSP estricta (nonce), `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: microphone=(self)`, `frame-ancestors 'none'`.
- Subidas: lista blanca de MIME + tamaño máximo + renombrado con UUID + análisis antivirus (ClamAV en Edge Function o servicio) antes de marcar `scan_status='clean'`. Mientras tanto el archivo **no** es descargable por terceros.
- Rate limiting: login (5/min/IP), STT (20/h/usuario), TTS (60/h), mensajes (60/min), registro de impresiones de anuncios (deduplicado).
- Sanitización: contenido enriquecido solo Markdown restringido, render con `rehype-sanitize`; nunca `dangerouslySetInnerHTML` sin sanitizar.
- Auditoría: `audit_log` para verificación de matrículas/entidades, validación de respuestas, moderación y cambios de glosario.
- Secretos: nunca en el cliente; rotación documentada.

### 2.8 Cumplimiento legal (Colombia)
- **Ley 1581 de 2012 y Decreto 1377 de 2013 (habeas data):** política de tratamiento de datos, autorización informada y explícita en registro, canal de consultas/reclamos, finalidad declarada, derecho a supresión (ver §5.7).
- **Audio de voz:** consentimiento específico, separado (tabla `consents`, tipo `voice`), con retención definida (§5.1.6).
- **Derechos de autor:** noticias (ADR-09) y documentos compartidos (cláusula de titularidad al subir).
- **Publicidad:** etiquetado "Patrocinado" visible y programático (Estatuto del Consumidor, Ley 1480 de 2011, principio de publicidad identificable).
- **Normativa técnica referenciada en contenidos** (sin reproducirla): RETIE (Resolución 40117 de 2024 del Ministerio de Minas y Energía y sus modificaciones), RETILAP, regulación CREG, NTC 2050, NFPA 70E, normas de trabajo en alturas vigentes. *Las referencias normativas del producto se revisan con asesor jurídico antes del lanzamiento (§12).*

### 2.9 Plan de migración desde el andamiaje Vite
1. Crear rama `feat/next-migration`; **no borrar** aún `vite.config.ts`, `index.html` ni dependencias.
2. Inicializar Next.js en la raíz (`create-next-app` con TS, Tailwind, App Router, `src/`, alias `@/*`) conservando `package.json` y fusionando scripts.
3. Retirar `vite`, `@vitejs/plugin-react`, `express`, `cors`, `concurrently` y sus tipos cuando el primer módulo funcione en Next.
4. Conservar la identidad: título "Comunidad Eléctrica FET — Comunidad de Ingeniería Eléctrica y Grupos de Interés", tipografías Inter y Plus Jakarta Sans (cargarlas con `next/font` autoalojadas; **no** `fonts.googleapis.com`, por privacidad/rendimiento).
5. Validar con `npm run build`, `tsc --noEmit` y el job de a11y en CI antes de eliminar el andamiaje.

---

## 3. Base de datos (Supabase / PostgreSQL)

### 3.1 Convenciones
- Claves primarias `uuid default gen_random_uuid()`; usuarios: `profiles.id = auth.users.id`.
- Todas las tablas: `created_at timestamptz default now()`, `updated_at` con trigger `set_updated_at()`.
- Borrado lógico (`deleted_at`) en contenido de usuario (mensajes, posts, publicaciones); duro en datos derivados.
- Nombres en inglés técnico en BD (`snake_case`), textos de interfaz en español.
- Departamentos y municipios con **códigos DANE** (departamento 2 dígitos, municipio 5 dígitos).
- Todas las tablas en `public` con **RLS habilitado y forzado** (`alter table … enable row level security; … force row level security;`). Una tabla sin política = nadie accede.
- Funciones auxiliares `security definer` con `set search_path = public, pg_temp` y `revoke execute … from public` salvo las necesarias.

### 3.2 Extensiones y utilidades

```sql
-- 0001_extensions.sql
create extension if not exists pgcrypto;
create extension if not exists citext;
create extension if not exists pg_trgm;
create extension if not exists unaccent;
create extension if not exists pg_cron;

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- config de FTS en español sin acentos
create text search configuration public.es_unaccent ( copy = pg_catalog.spanish );
alter text search configuration public.es_unaccent
  alter mapping for hword, hword_part, word with unaccent, spanish_stem;
```

### 3.3 Tipos enumerados

```sql
-- 0002_enums.sql
create type app_role            as enum ('user','moderator','admin');
create type professional_level  as enum ('ingeniero','tecnologo','tecnico');
create type license_body        as enum ('COPNIA','CONTE');
create type verification_status as enum ('pending','verified','rejected','expired','revoked');
create type availability_status as enum ('available','open_to_offers','busy','not_available');
create type entity_type         as enum ('association','university','grid_operator','inspection_body','manufacturer','supplier','public_body','company','other');
create type entity_member_role  as enum ('owner','admin','editor','member');
create type listing_side        as enum ('oferta','demanda');
create type listing_type        as enum ('vacancy','tender','crew_search','design_service','short_circuit_study','testing_service','equipment_rental','consulting','other_service');
create type listing_status      as enum ('draft','published','paused','closed','expired','removed');
create type application_status  as enum ('sent','viewed','shortlisted','accepted','rejected','withdrawn');
create type contract_kind       as enum ('indefinido','fijo','obra_labor','prestacion_servicios','aprendizaje','otro');
create type conversation_kind   as enum ('direct','group');
create type message_kind        as enum ('text','file','image','voice','system');
create type media_kind          as enum ('image','pdf','audio','document','other');
create type scan_status         as enum ('pending','clean','infected','failed');
create type transcript_status   as enum ('queued','processing','done','failed');
create type group_visibility    as enum ('open','private');
create type group_scope         as enum ('region','university','specialty','company','other');
create type member_status       as enum ('active','pending','invited','banned');
create type group_member_role   as enum ('owner','moderator','member');
create type vote_target         as enum ('thread','post');
create type report_status       as enum ('open','reviewing','actioned','dismissed');
create type course_kind         as enum ('diplomado','taller','certificacion','curso','seminario','otro');
create type course_modality     as enum ('presencial','virtual_sincronico','virtual_asincronico','hibrido');
create type enrollment_status   as enum ('registered','waitlist','cancelled','attended','completed');
create type ad_status           as enum ('draft','in_review','approved','active','paused','ended','rejected');
create type consent_kind        as enum ('terms','privacy','voice','marketing','contact_visibility');
```

### 3.4 Referencias geográficas y catálogos

```sql
-- 0003_catalogs.sql
create table departments (
  code char(2) primary key,              -- DANE
  name text not null
);
create table cities (
  code char(5) primary key,              -- DANE
  department_code char(2) not null references departments(code),
  name text not null
);
create index on cities(department_code);
create index cities_name_trgm on cities using gin (name gin_trgm_ops);

create table specialties (
  id smallint generated always as identity primary key,
  slug text unique not null,
  name text not null,
  grp text not null,                     -- 'tension','subestaciones','renovables','automatizacion','diseno','interventoria','otros'
  sort smallint default 0,
  active boolean default true
);
-- Seed mínimo: alta-tension, media-tension, baja-tension, subestaciones, solar-fotovoltaica,
-- eolica, almacenamiento-baterias, automatizacion-control, scada-protecciones, diseno-electrico,
-- estudios-cortocircuito-coordinacion, puesta-a-tierra, iluminacion-retilap, interventoria,
-- mantenimiento, pruebas-y-ensayos, lineas-de-transmision, redes-de-distribucion,
-- telecomunicaciones-energia, eficiencia-energetica, seguridad-electrica-nfpa70e.

create table license_formats (           -- formatos configurables, NO hardcodeados (ver §6.1.3)
  id smallint generated always as identity primary key,
  body license_body not null,
  level professional_level,              -- null = aplica a todos los niveles del organismo
  label text not null,
  regex text not null,                   -- expresión sobre el valor NORMALIZADO
  example text not null,
  active boolean default true,
  notes text,
  unique (body, level, label)
);

create table glossary_terms (            -- corrector de siglas/voz (ver §5.1.4)
  id uuid primary key default gen_random_uuid(),
  canonical text not null,               -- 'kVA'
  variants text[] not null default '{}', -- {'kva','ka va','cavea','kilo voltio amperio'}
  category text not null,                -- 'unidad','norma','entidad','concepto','equipo'
  description text,
  weight smallint default 5,             -- prioridad en keyterms/prompt (1-10)
  active boolean default true,
  created_by uuid, created_at timestamptz default now(), updated_at timestamptz default now()
);
create index on glossary_terms using gin (variants);
```

Semillas obligatorias del glosario (mínimo, ver lista completa en §5.1.4): kVA, kW, kWh, kV, kVAR, MVA, MW, A, Ω, Hz, RETIE, RETILAP, CREG, UPME, XM, NTC 2050, NFPA 70E, IEC, IEEE, ONAC, COPNIA, CONTE, ACIEM, SPT/puesta a tierra, DPS, TC, TT, interruptor termomagnético, relé, SCADA, PLC, AGPE, SSFV, OR (operador de red), CND, STN, STR, SDL.

### 3.5 Identidad, perfiles y consentimientos

```sql
-- 0004_identity.sql
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle citext unique check (handle ~ '^[a-z0-9_]{3,30}$'),
  full_name text not null check (char_length(full_name) between 2 and 120),
  avatar_media_id uuid,                  -- fk a media_assets (se añade tras crearla)
  app_role app_role not null default 'user',
  locale text not null default 'es-CO',
  phone text check (phone is null or phone ~ '^\+?[0-9]{7,15}$'),
  accessibility_prefs jsonb not null default
    '{"theme":"auto","contrast":"normal","fontScale":1,"reduceMotion":false,"autoReadAloud":false,"voiceInput":true,"ttsRate":1.0,"ttsVoice":"es-CO"}',
  onboarding_done boolean default false,
  last_seen_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz default now(), updated_at timestamptz default now()
);
create trigger trg_profiles_upd before update on profiles for each row execute function set_updated_at();

create table consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  kind consent_kind not null,
  version text not null,                 -- versión del texto aceptado
  granted boolean not null,
  granted_at timestamptz default now(),
  ip inet, user_agent text
);
create index on consents(user_id, kind, granted_at desc);

-- trigger: crear profile al registrarse
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into profiles(id, full_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();
```

### 3.6 Profesionales y entidades

```sql
-- 0005_directory.sql
create table professionals (
  user_id uuid primary key references profiles(id) on delete cascade,
  level professional_level not null,
  headline text check (char_length(headline) <= 140),
  bio text check (char_length(bio) <= 2000),
  license_body license_body not null,
  license_number text not null,          -- tal como lo escribe el usuario
  license_normalized text not null,      -- mayúsculas, sin espacios; lo calcula el servidor
  license_status verification_status not null default 'pending',
  license_evidence_media_id uuid,        -- certificado de vigencia (privado)
  license_verified_by uuid references profiles(id),
  license_verified_at timestamptz,
  license_expires_at date,
  license_reject_reason text,
  years_experience smallint not null check (years_experience between 0 and 60),
  availability availability_status not null default 'open_to_offers',
  availability_note text check (char_length(availability_note) <= 200),
  department_code char(2) references departments(code),
  city_code char(5) references cities(code),
  willing_to_relocate boolean default false,
  public_profile boolean not null default true,
  show_contact boolean not null default false,   -- exige consentimiento 'contact_visibility'
  contact_email citext, contact_phone text,
  languages text[] default '{es}',
  search tsvector generated always as (
    setweight(to_tsvector('public.es_unaccent', coalesce(headline,'')), 'A') ||
    setweight(to_tsvector('public.es_unaccent', coalesce(bio,'')), 'C')
  ) stored,
  created_at timestamptz default now(), updated_at timestamptz default now(),
  constraint level_body_chk check (
    (level = 'tecnico' and license_body = 'CONTE') or
    (level = 'tecnologo' and license_body in ('CONTE','COPNIA')) or
    (level = 'ingeniero' and license_body = 'COPNIA')
  ),
  unique (license_body, license_normalized)
);
create index on professionals using gin (search);
create index on professionals (department_code, city_code);
create index on professionals (availability) where public_profile;
create index on professionals (license_status);
```
> **Nota:** la restricción `level_body_chk` refleja la regla de producto del encargo (COPNIA→ingenieros; CONTE→técnicos/tecnólogos). Si el organismo competente para los tecnólogos resulta distinto, se ajusta aquí y en `license_formats` (pendiente §12-P1). `unique (license_body, license_normalized)` impide registrar la misma matrícula en dos cuentas.

```sql
create table professional_specialties (
  user_id uuid references professionals(user_id) on delete cascade,
  specialty_id smallint references specialties(id),
  proficiency smallint check (proficiency between 1 and 3),   -- 1 básico, 2 competente, 3 experto
  primary key (user_id, specialty_id)
);
create table professional_credentials (  -- certificaciones declaradas (NFPA 70E, alturas, RETIE…)
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references professionals(user_id) on delete cascade,
  title text not null, issuer text, issued_on date, expires_on date, evidence_media_id uuid
);

create table entities (
  id uuid primary key default gen_random_uuid(),
  type entity_type not null,
  name text not null, legal_name text,
  slug citext unique not null,
  nit text check (nit is null or nit ~ '^[0-9]{8,10}-?[0-9]$'),
  description text check (char_length(description) <= 3000),
  website text, email citext, phone text,
  logo_media_id uuid,
  department_code char(2) references departments(code), city_code char(5) references cities(code),
  verification_status verification_status not null default 'pending',
  verified_by uuid references profiles(id), verified_at timestamptz, verification_note text,
  onac_accreditation_code text,          -- solo para type='inspection_body'
  onac_scope text,                       -- alcance acreditado (texto libre / enlace)
  onac_valid_until date,
  created_by uuid references profiles(id),
  search tsvector generated always as (
    setweight(to_tsvector('public.es_unaccent', coalesce(name,'')), 'A') ||
    setweight(to_tsvector('public.es_unaccent', coalesce(description,'')), 'C')) stored,
  created_at timestamptz default now(), updated_at timestamptz default now(),
  check (type <> 'inspection_body' or onac_accreditation_code is not null or verification_status <> 'verified')
);
create index on entities using gin (search);
create index on entities (type, verification_status);

create table entity_members (
  entity_id uuid references entities(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  role entity_member_role not null default 'member',
  status member_status not null default 'pending',
  created_at timestamptz default now(),
  primary key (entity_id, user_id)
);
create table entity_verification_requests (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid references entities(id) on delete cascade,
  requested_by uuid references profiles(id),
  evidence_media_ids uuid[] default '{}',      -- RUT, cámara de comercio, resolución ONAC…
  status verification_status default 'pending',
  reviewer_id uuid references profiles(id), reviewed_at timestamptz, note text,
  created_at timestamptz default now()
);
```

### 3.7 Medios, bolsa, mensajería, grupos, foros, noticias, cursos, publicidad

```sql
-- 0006_media.sql  (activos binarios: todo archivo pasa por aquí)
create table media_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  bucket text not null,                          -- 'avatars','chat','docs','voice','evidence','ads','tts'
  path text not null,                            -- {owner_id}/{uuid}.{ext}
  kind media_kind not null,
  mime text not null, size_bytes bigint not null check (size_bytes > 0),
  duration_ms integer,                           -- audio
  alt_text text,                                 -- obligatorio para imágenes públicas (CHECK abajo)
  scan scan_status not null default 'pending',
  created_at timestamptz default now(),
  unique (bucket, path),
  check (kind <> 'image' or bucket in ('chat','evidence') or alt_text is not null)
);
create table transcripts (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null unique references media_assets(id) on delete cascade,
  status transcript_status not null default 'queued',
  language text default 'es',
  provider text,                                 -- 'deepgram'|'whisper'
  text_raw text, text_corrected text,            -- corrected = tras glosario (§5.1.4)
  corrections jsonb default '[]',                -- [{from,to,term_id,pos}] para auditoría
  confidence real, words jsonb,
  error text,
  created_at timestamptz default now(), completed_at timestamptz
);
alter table profiles add constraint fk_avatar foreign key (avatar_media_id) references media_assets(id) on delete set null;
alter table entities add constraint fk_logo foreign key (logo_media_id) references media_assets(id) on delete set null;

-- 0007_listings.sql  (Bolsa de Oferta y Demanda)
create table listings (
  id uuid primary key default gen_random_uuid(),
  side listing_side not null,
  type listing_type not null,
  author_id uuid not null references profiles(id),
  entity_id uuid references entities(id),        -- publica "como entidad" (requiere membresía)
  title text not null check (char_length(title) between 8 and 140),
  description text not null check (char_length(description) between 30 and 8000),
  department_code char(2) references departments(code), city_code char(5) references cities(code),
  remote_ok boolean default false,
  contract contract_kind,                        -- vacantes
  salary_min_cop bigint, salary_max_cop bigint,  -- opcional; check coherencia
  budget_cop bigint,                             -- demanda/licitación
  tender_ref text, tender_url text,              -- licitaciones: referencia/enlace oficial (SECOP, etc.)
  crew_size smallint, crew_requirements text,    -- cuadrillas
  rental_equipment text, rental_rate_cop bigint, rental_period text,   -- alquiler de equipos
  required_level professional_level[],           -- niveles aceptados
  required_experience_years smallint,
  deadline date,
  status listing_status not null default 'draft',
  published_at timestamptz, expires_at timestamptz,
  views integer default 0,
  voice_media_id uuid references media_assets(id),  -- descripción dictada original (opcional)
  search tsvector generated always as (
    setweight(to_tsvector('public.es_unaccent', coalesce(title,'')),'A') ||
    setweight(to_tsvector('public.es_unaccent', coalesce(description,'')),'C')) stored,
  deleted_at timestamptz,
  created_at timestamptz default now(), updated_at timestamptz default now(),
  check (salary_max_cop is null or salary_min_cop is null or salary_max_cop >= salary_min_cop),
  check ((side='oferta' and type in ('vacancy','tender','crew_search'))
      or (side='demanda' and type in ('design_service','short_circuit_study','testing_service','equipment_rental','consulting','other_service')))
);
create index on listings using gin (search);
create index on listings (side, type, status, published_at desc);
create index on listings (department_code, city_code) where status='published';
create table listing_specialties (
  listing_id uuid references listings(id) on delete cascade,
  specialty_id smallint references specialties(id),
  primary key (listing_id, specialty_id)
);
create table applications (                       -- "postulación en un clic"
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings(id) on delete cascade,
  applicant_id uuid not null references profiles(id) on delete cascade,
  message text check (char_length(message) <= 2000),
  voice_media_id uuid references media_assets(id),
  attachment_media_ids uuid[] default '{}',
  snapshot jsonb not null,                        -- copia del perfil al postular (inmutable)
  status application_status not null default 'sent',
  status_changed_at timestamptz default now(),
  created_at timestamptz default now(),
  unique (listing_id, applicant_id)
);
create table saved_listings (user_id uuid references profiles(id) on delete cascade, listing_id uuid references listings(id) on delete cascade, primary key (user_id, listing_id));
create table saved_searches (id uuid primary key default gen_random_uuid(), user_id uuid references profiles(id) on delete cascade, name text, filters jsonb not null, notify boolean default true);

-- 0008_messaging.sql
create table conversations (
  id uuid primary key default gen_random_uuid(),
  kind conversation_kind not null,
  title text,                                      -- solo grupal
  direct_key text unique,                          -- 'uidMenor:uidMayor' evita duplicar 1 a 1
  group_id uuid,                                   -- si es el chat de un grupo (fk abajo)
  created_by uuid references profiles(id),
  last_message_at timestamptz default now(),
  created_at timestamptz default now(),
  check ((kind='direct' and direct_key is not null) or (kind='group'))
);
create table conversation_members (
  conversation_id uuid references conversations(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('admin','member')),
  last_read_at timestamptz default 'epoch',
  muted boolean default false,
  joined_at timestamptz default now(), left_at timestamptz,
  primary key (conversation_id, user_id)
);
create table messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  sender_id uuid not null references profiles(id),
  kind message_kind not null default 'text',
  body text check (char_length(body) <= 4000),
  media_id uuid references media_assets(id),
  reply_to uuid references messages(id),
  client_id uuid,                                  -- idempotencia de la cola offline
  edited_at timestamptz, deleted_at timestamptz,
  created_at timestamptz default now(),
  unique (conversation_id, sender_id, client_id),
  check (kind='text' and body is not null or kind<>'text' and media_id is not null or kind='system')
);
create index on messages (conversation_id, created_at desc);
create table user_blocks (blocker_id uuid references profiles(id) on delete cascade, blocked_id uuid references profiles(id) on delete cascade, primary key (blocker_id, blocked_id));

-- 0009_groups.sql
create table groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 4 and 80),
  slug citext unique not null,
  description text, visibility group_visibility not null default 'open',
  scope group_scope not null,
  department_code char(2) references departments(code),
  entity_id uuid references entities(id),          -- grupo universitario/corporativo
  specialty_id smallint references specialties(id),
  cover_media_id uuid references media_assets(id),
  rules text, created_by uuid not null references profiles(id),
  members_count integer default 0,
  archived_at timestamptz, created_at timestamptz default now(), updated_at timestamptz default now()
);
alter table conversations add constraint fk_conv_group foreign key (group_id) references groups(id) on delete cascade;
create table group_members (
  group_id uuid references groups(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  role group_member_role not null default 'member',
  status member_status not null default 'active',
  request_note text, joined_at timestamptz default now(),
  primary key (group_id, user_id)
);
create table group_posts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  author_id uuid not null references profiles(id),
  body text not null check (char_length(body) <= 5000),
  media_ids uuid[] default '{}', pinned boolean default false,
  deleted_at timestamptz, created_at timestamptz default now(), updated_at timestamptz default now()
);
create table group_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references group_posts(id) on delete cascade,
  author_id uuid not null references profiles(id), body text not null check (char_length(body) <= 2000),
  deleted_at timestamptz, created_at timestamptz default now()
);
create table group_events (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  created_by uuid not null references profiles(id),
  title text not null, description text,
  starts_at timestamptz not null, ends_at timestamptz,
  location text, online_url text, capacity integer,
  cancelled_at timestamptz, created_at timestamptz default now(),
  check (ends_at is null or ends_at > starts_at)
);
create table event_rsvps (event_id uuid references group_events(id) on delete cascade, user_id uuid references profiles(id) on delete cascade, status text check (status in ('going','maybe','no')), primary key (event_id, user_id));
create table group_documents (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  uploader_id uuid not null references profiles(id),
  media_id uuid not null references media_assets(id),
  title text not null, description text, doc_type text,        -- 'norma','plano','formato','memoria','otro'
  tags text[] default '{}', version text, rights_confirmed boolean not null default false check (rights_confirmed),
  downloads integer default 0, deleted_at timestamptz, created_at timestamptz default now()
);

-- 0010_forums.sql
create table forum_categories (
  id smallint generated always as identity primary key,
  slug text unique not null, name text not null, kind text not null check (kind in ('normativa','area')),
  description text, sort smallint default 0, active boolean default true
);
-- Seed: retie, retilap, creg, ntc-2050, puesta-a-tierra, protecciones, subestaciones, solar-fv,
--       media-tension, baja-tension, automatizacion, estudios-electricos, interventoria, seguridad-nfpa70e, general
create table forum_threads (
  id uuid primary key default gen_random_uuid(),
  category_id smallint not null references forum_categories(id),
  author_id uuid not null references profiles(id),
  title text not null check (char_length(title) between 10 and 160),
  body text not null check (char_length(body) <= 10000),
  voice_media_id uuid references media_assets(id),
  tags text[] default '{}', norm_refs text[] default '{}',       -- ej. {'RETIE Art. 15.x'} libre
  score integer default 0, answers_count integer default 0, views integer default 0,
  has_validated_answer boolean default false, locked boolean default false,
  search tsvector generated always as (
    setweight(to_tsvector('public.es_unaccent', title),'A') || setweight(to_tsvector('public.es_unaccent', body),'C')) stored,
  deleted_at timestamptz, created_at timestamptz default now(), updated_at timestamptz default now()
);
create index on forum_threads using gin (search);
create index on forum_threads (category_id, created_at desc);
create table forum_posts (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references forum_threads(id) on delete cascade,
  parent_id uuid references forum_posts(id) on delete cascade,
  author_id uuid not null references profiles(id),
  body text not null check (char_length(body) <= 10000),
  voice_media_id uuid references media_assets(id),
  score integer default 0,
  is_validated boolean default false,
  validated_by uuid references profiles(id), validated_at timestamptz, validation_note text,
  deleted_at timestamptz, created_at timestamptz default now(), updated_at timestamptz default now(),
  check (not is_validated or (validated_by is not null and validated_at is not null))
);
create table forum_validators (                    -- quién puede marcar "Respuesta Técnica Validada"
  user_id uuid references professionals(user_id) on delete cascade,
  category_id smallint references forum_categories(id),
  granted_by uuid references profiles(id), granted_at timestamptz default now(),
  primary key (user_id, category_id)
);
create table votes (
  user_id uuid references profiles(id) on delete cascade,
  target vote_target not null, target_id uuid not null,
  value smallint not null check (value in (-1, 1)),
  created_at timestamptz default now(),
  primary key (user_id, target, target_id)
);

-- 0011_news.sql
create table news_sources (id uuid primary key default gen_random_uuid(), name text not null, site_url text not null, feed_url text, active boolean default true, license_note text);
create table news_articles (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references news_sources(id),
  url text unique not null, title text not null,
  summary text,                                    -- resumen PROPIO (≤ 600 car.), no copia del texto
  topics text[] default '{}',                      -- 'retie','creg','tarifas','renovables','mercado','seguridad','empleo'…
  published_at timestamptz not null, ingested_at timestamptz default now(),
  tts_media_id uuid references media_assets(id),
  status text default 'published' check (status in ('draft','published','hidden')),
  search tsvector generated always as (to_tsvector('public.es_unaccent', coalesce(title,'')||' '||coalesce(summary,''))) stored
);
create index on news_articles using gin (search);
create index on news_articles (published_at desc);
create table daily_digests (
  digest_date date primary key,
  script text not null,                            -- texto limpio para TTS (≈ 3–5 min)
  article_ids uuid[] not null, tts_media_id uuid references media_assets(id),
  created_at timestamptz default now()
);

-- 0012_courses.sql
create table courses (
  id uuid primary key default gen_random_uuid(),
  provider_entity_id uuid references entities(id),
  provider_user_id uuid references profiles(id),    -- experto independiente
  created_by uuid not null references profiles(id),
  kind course_kind not null, title text not null, summary text, description text,
  modality course_modality not null,
  department_code char(2) references departments(code), city_code char(5) references cities(code), venue text, online_url text,
  starts_on date not null, ends_on date, schedule_text text, total_hours smallint,
  price_cop bigint check (price_cop is null or price_cop >= 0), price_note text,
  certifying_body text, certificate_valid_for text,       -- ej. 'Vigencia 1 año' (texto informativo)
  topics text[] default '{}', specialty_ids smallint[] default '{}',
  syllabus jsonb default '[]',                            -- ficha técnica: módulos [{title,hours,description}]
  requirements text, audience text, instructors jsonb default '[]',
  capacity integer, enrollment_mode text not null default 'internal' check (enrollment_mode in ('internal','external')),
  external_url text, enrollment_deadline date,
  status text not null default 'draft' check (status in ('draft','in_review','published','closed','cancelled')),
  search tsvector generated always as (to_tsvector('public.es_unaccent', title||' '||coalesce(summary,'')||' '||coalesce(description,''))) stored,
  created_at timestamptz default now(), updated_at timestamptz default now(),
  check (provider_entity_id is not null or provider_user_id is not null),
  check (ends_on is null or ends_on >= starts_on),
  check (enrollment_mode <> 'external' or external_url is not null)
);
create index on courses using gin (search);
create index on courses (status, starts_on);
create table course_enrollments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references courses(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  status enrollment_status not null default 'registered',
  note text, created_at timestamptz default now(),
  unique (course_id, user_id)
);

-- 0013_ads.sql  (Publicidad B2B)
create table advertisers (id uuid primary key default gen_random_uuid(), entity_id uuid not null unique references entities(id), billing_email citext, active boolean default true);
create table ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  advertiser_id uuid not null references advertisers(id),
  name text not null, status ad_status not null default 'draft',
  starts_on date not null, ends_on date not null, check (ends_on >= starts_on),
  daily_cap_impressions integer default 5000, pricing_model text default 'flat' check (pricing_model in ('flat','cpm','cpc')),
  amount_cop bigint, billing_ref text,             -- facturación externa
  reviewed_by uuid references profiles(id), reviewed_at timestamptz, review_note text,
  created_at timestamptz default now()
);
create table ad_creatives (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references ad_campaigns(id) on delete cascade,
  headline text not null check (char_length(headline) <= 60),
  body text not null check (char_length(body) <= 140),
  image_media_id uuid references media_assets(id),
  image_alt text, check (image_media_id is null or image_alt is not null),   -- alt obligatorio
  cta_label text not null check (char_length(cta_label) <= 24),
  cta_url text not null check (cta_url ~ '^https://'),
  sponsor_name text not null,                      -- se muestra junto a "Patrocinado"
  active boolean default true
);
create table ad_placements (slug text primary key, label text not null, max_per_page smallint default 1, route_pattern text);
-- Seed: directory-inline, listings-inline, news-sidebar, courses-inline, forum-category-footer
create table ad_targets (
  campaign_id uuid references ad_campaigns(id) on delete cascade,
  placement_slug text references ad_placements(slug),
  specialty_ids smallint[] default '{}', department_codes char(2)[] default '{}', levels professional_level[] default '{}',
  primary key (campaign_id, placement_slug)
);
create table ad_stats_daily (                      -- solo agregados; sin ID de usuario
  creative_id uuid references ad_creatives(id) on delete cascade, day date, placement_slug text,
  impressions integer default 0, clicks integer default 0,
  primary key (creative_id, day, placement_slug)
);

-- 0014_platform.sql
create table notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade,
  type text not null, title text not null, body text, url text, payload jsonb default '{}',
  read_at timestamptz, created_at timestamptz default now());
create index on notifications (user_id, read_at, created_at desc);
create table notification_prefs (user_id uuid primary key references profiles(id) on delete cascade, email jsonb default '{}', push jsonb default '{}', digest_frequency text default 'weekly');
create table push_subscriptions (id uuid primary key default gen_random_uuid(), user_id uuid references profiles(id) on delete cascade, endpoint text unique not null, keys jsonb not null, created_at timestamptz default now());
create table reports (
  id uuid primary key default gen_random_uuid(), reporter_id uuid not null references profiles(id),
  target_table text not null, target_id uuid not null, reason text not null check (reason in ('spam','suplantacion','matricula_falsa','ofensivo','informacion_erronea','derechos_autor','publicidad_enganosa','otro')),
  detail text, status report_status default 'open', handled_by uuid references profiles(id), handled_at timestamptz, resolution text,
  created_at timestamptz default now());
create table audit_log (id bigint generated always as identity primary key, actor_id uuid, action text not null, table_name text, record_id uuid, before jsonb, after jsonb, created_at timestamptz default now());
```

### 3.8 Funciones auxiliares y políticas RLS

```sql
-- 0015_rls_helpers.sql
create or replace function auth_role() returns app_role language sql stable security definer set search_path=public,pg_temp
as $$ select app_role from profiles where id = auth.uid() $$;
create or replace function is_staff() returns boolean language sql stable security definer set search_path=public,pg_temp
as $$ select coalesce(auth_role() in ('moderator','admin'), false) $$;
create or replace function is_admin() returns boolean language sql stable security definer set search_path=public,pg_temp
as $$ select coalesce(auth_role() = 'admin', false) $$;
create or replace function is_entity_member(eid uuid, roles entity_member_role[] default '{owner,admin,editor,member}') returns boolean
language sql stable security definer set search_path=public,pg_temp
as $$ select exists(select 1 from entity_members where entity_id=eid and user_id=auth.uid() and status='active' and role = any(roles)) $$;
create or replace function is_group_member(gid uuid) returns boolean language sql stable security definer set search_path=public,pg_temp
as $$ select exists(select 1 from group_members where group_id=gid and user_id=auth.uid() and status='active') $$;
create or replace function is_group_mod(gid uuid) returns boolean language sql stable security definer set search_path=public,pg_temp
as $$ select exists(select 1 from group_members where group_id=gid and user_id=auth.uid() and status='active' and role in ('owner','moderator')) $$;
create or replace function is_conv_member(cid uuid) returns boolean language sql stable security definer set search_path=public,pg_temp
as $$ select exists(select 1 from conversation_members where conversation_id=cid and user_id=auth.uid() and left_at is null) $$;
create or replace function is_validator(cat smallint) returns boolean language sql stable security definer set search_path=public,pg_temp
as $$ select exists(select 1 from forum_validators fv join professionals p on p.user_id=fv.user_id
                    where fv.user_id=auth.uid() and fv.category_id=cat and p.license_status='verified') $$;
create or replace function is_verified_pro() returns boolean language sql stable security definer set search_path=public,pg_temp
as $$ select exists(select 1 from professionals where user_id=auth.uid() and license_status='verified') $$;
```

**Reglas por tabla** (todas con `enable` + `force row level security`; `anon` = visitante, `authenticated` = sesión):

```sql
-- 0016_rls_policies.sql  (ejemplos canónicos; el resto sigue la tabla-resumen siguiente)

-- profiles: cualquiera ve datos mínimos públicos; solo el dueño edita; app_role NO editable por el usuario
create policy profiles_read  on profiles for select using (deleted_at is null);
create policy profiles_upd   on profiles for update to authenticated using (id = auth.uid())
  with check (id = auth.uid() and app_role = (select app_role from profiles where id = auth.uid()));
-- (la columna app_role solo cambia vía función admin; además: revoke update (app_role) on profiles from authenticated;)

-- professionals: perfil público si public_profile; datos de contacto SOLO por vista segura
create policy pro_read_public on professionals for select using (public_profile or user_id = auth.uid() or is_staff());
create policy pro_ins  on professionals for insert to authenticated with check (user_id = auth.uid() and license_status = 'pending');
create policy pro_upd  on professionals for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid()
    and license_status = (select license_status from professionals where user_id = auth.uid())   -- no auto-verificarse
    and license_normalized = (select license_normalized from professionals where user_id = auth.uid()));
create policy pro_staff on professionals for update to authenticated using (is_staff()) with check (is_staff());
-- vista pública sin contacto: create view professionals_public with (security_invoker=on) as select … (sin contact_*) ;
-- contacto: función get_professional_contact(uid) → devuelve solo si show_contact y el solicitante tiene sesión.
-- Cambiar matrícula (license_number) se hace por RPC change_license() que reinicia license_status='pending'.

-- listings: lectura pública de publicadas; escritura del autor o de miembros de la entidad
create policy list_read on listings for select using (
  (status='published' and deleted_at is null) or author_id=auth.uid()
  or (entity_id is not null and is_entity_member(entity_id)) or is_staff());
create policy list_ins on listings for insert to authenticated with check (
  author_id = auth.uid() and (entity_id is null or is_entity_member(entity_id,'{owner,admin,editor}')));
create policy list_upd on listings for update to authenticated using (
  author_id = auth.uid() or (entity_id is not null and is_entity_member(entity_id,'{owner,admin,editor}')) or is_staff());

-- applications: ve el postulante y quien publicó; nadie más
create policy app_read on applications for select to authenticated using (
  applicant_id = auth.uid() or exists (select 1 from listings l where l.id=listing_id and
    (l.author_id=auth.uid() or (l.entity_id is not null and is_entity_member(l.entity_id,'{owner,admin,editor}')))));
create policy app_ins on applications for insert to authenticated with check (
  applicant_id = auth.uid() and exists (select 1 from listings l where l.id=listing_id and l.status='published' and l.author_id <> auth.uid()));
create policy app_upd_owner on applications for update to authenticated using (
  exists (select 1 from listings l where l.id=listing_id and (l.author_id=auth.uid() or (l.entity_id is not null and is_entity_member(l.entity_id,'{owner,admin,editor}')))))
  with check (true);   -- el postulante solo puede 'withdrawn' vía RPC withdraw_application()

-- conversations / messages
create policy conv_read on conversations for select to authenticated using (is_conv_member(id));
create policy cm_read   on conversation_members for select to authenticated using (is_conv_member(conversation_id));
create policy msg_read  on messages for select to authenticated using (is_conv_member(conversation_id));
create policy msg_ins   on messages for insert to authenticated with check (
  sender_id = auth.uid() and is_conv_member(conversation_id)
  and not exists (select 1 from conversation_members cm join user_blocks b on b.blocker_id = cm.user_id and b.blocked_id = auth.uid()
                  where cm.conversation_id = messages.conversation_id and (select kind from conversations c where c.id = conversation_id)='direct'));
create policy msg_upd   on messages for update to authenticated using (sender_id = auth.uid()) with check (sender_id = auth.uid());
-- crear conversación 1 a 1: RPC start_direct_conversation(other uuid) (security definer; calcula direct_key; respeta bloqueos)

-- groups: abiertos visibles a todos; privados solo a miembros (existencia visible, contenido no)
create policy grp_read on groups for select using (archived_at is null and (visibility='open' or is_group_member(id) or is_staff()));
create policy gp_read  on group_posts for select using (deleted_at is null and (is_group_member(group_id)
  or exists (select 1 from groups g where g.id=group_id and g.visibility='open') ));
create policy gp_ins   on group_posts for insert to authenticated with check (author_id=auth.uid() and is_group_member(group_id));
create policy gd_read  on group_documents for select to authenticated using (deleted_at is null and is_group_member(group_id));

-- forums: lectura pública; solo validadores de la categoría pueden fijar is_validated
create policy ft_read  on forum_threads for select using (deleted_at is null);
create policy fp_read  on forum_posts   for select using (deleted_at is null);
create policy ft_ins   on forum_threads for insert to authenticated with check (author_id=auth.uid());
create policy fp_ins   on forum_posts   for insert to authenticated with check (author_id=auth.uid() and not is_validated
  and not exists (select 1 from forum_threads t where t.id = thread_id and t.locked));
-- validación SOLO por RPC validate_post(post_id, note) que comprueba is_validator(category) y que el validador ≠ autor;
-- revoke update (is_validated, validated_by, validated_at) on forum_posts from authenticated;

-- votes: un voto por usuario/objetivo; no se vota el propio contenido (comprobado en trigger)
create policy votes_own on votes for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
-- trigger AFTER INSERT/UPDATE/DELETE actualiza score en threads/posts

-- ads: creativos activos legibles por todos solo a través de RPC get_sponsored(placement, ctx);
-- tablas de campañas: solo miembros de la entidad anunciante (owner/admin) y staff
create policy ads_read_adv on ad_campaigns for select to authenticated using (
  is_staff() or exists (select 1 from advertisers a where a.id=advertiser_id and is_entity_member(a.entity_id,'{owner,admin}')));
-- ad_stats_daily: lectura solo anunciante/staff; escritura solo vía función record_ad_event() (security definer)
```

**Resumen de acceso por tabla** (lo no listado = denegado):

| Tabla | anon | authenticated | Notas |
|---|---|---|---|
| departments, cities, specialties, forum_categories, ad_placements | R | R | escritura solo admin |
| license_formats, glossary_terms | — | R (formatos), glosario solo vía API | escritura admin |
| profiles | R (mínimo) | R / U propio | `app_role` bloqueado |
| professionals | R (si público; vista sin contacto) | CRUD propio; staff verifica | no auto-verificación |
| entities | R (verificadas) | CRUD según rol en entidad | staff verifica |
| listings | R (publicadas) | CRUD autor/entidad | |
| applications | — | autor/postulante | |
| conversations, members, messages | — | solo miembros | Realtime respeta RLS |
| groups/posts/events/docs | R abiertos | miembros | privados ocultos |
| forum_threads/posts | R | C propio; validar por RPC | |
| news_articles, daily_digests | R | R | escritura Edge Function / admin |
| courses | R (publicados) | CRUD proveedor | |
| course_enrollments | — | propio / proveedor | |
| ad_* | creativos vía RPC | anunciante/staff | |
| media_assets | — | según bucket/objeto padre | ver §3.9 |
| transcripts | — | quien puede ver el media | |
| notifications, push_subscriptions, notification_prefs | — | propio | |
| reports | — | C propio; staff R/U | |
| audit_log | — | staff R | insert vía triggers |

**Pruebas de RLS (obligatorias, pgTAP en `supabase/tests/`):** por cada tabla, un caso `anon`, un `authenticated` ajeno, un dueño y un staff; más casos negativos: usuario no se auto-verifica, no lee mensajes ajenos, no ve grupos privados, no valida su propia respuesta, no inserta en entidad ajena.

### 3.9 Storage (buckets y políticas)

| Bucket | Público | MIME permitidos | Máx. | Acceso |
|---|---|---|---|---|
| `avatars` | sí | jpeg, png, webp | 2 MB | escritura: dueño en `{uid}/…` |
| `chat` | no | jpeg, png, webp, pdf | 25 MB | lectura: miembros de la conversación (URL firmada 5 min) |
| `voice` | no | audio/webm, audio/ogg, audio/mp4 | 15 MB (~10 min) | miembros / autor del hilo/postulación |
| `docs` | no | pdf, dwg*, dxf*, xlsx, docx | 50 MB | miembros del grupo (*ver P9 en §12) |
| `evidence` | no | pdf, jpeg, png | 10 MB | solo dueño + staff (matrículas, RUT) |
| `ads` | sí | jpeg, png, webp | 500 KB | escritura: anunciante; revisión staff |
| `tts` | no | audio/mpeg | 10 MB | caché; lectura autenticada o pública para digest |

Reglas: la ruta siempre empieza con `{auth.uid()}/`; política `storage.objects` valida prefijo y registra en `media_assets`; descarga con **URL firmada de corta vida**; `scan='clean'` requerido para servir a terceros.

### 3.10 Realtime y orden de migraciones
- Publicar en `supabase_realtime`: `messages`, `conversation_members`, `notifications`, `group_posts`, `group_comments`, `forum_posts`, `transcripts` (para que la UI reciba "transcripción lista"). Realtime **hereda RLS**; no usar canales *broadcast* sin autorización para datos privados.
- Orden: `0001_extensions` → `0002_enums` → `0003_catalogs` → `0004_identity` → `0005_directory` → `0006_media` → `0007_listings` → `0008_messaging` → `0009_groups` → `0010_forums` → `0011_news` → `0012_courses` → `0013_ads` → `0014_platform` → `0015_rls_helpers` → `0016_rls_policies` → `0017_triggers` (contadores, scores, `last_message_at`, notificaciones, auditoría) → `0018_rpc` (funciones de negocio) → `0019_storage` → `0020_cron` → `seed/*`.
- `pg_cron`: `news-ingest` cada 30 min; `daily-digest` 05:30 America/Bogota; `expire-listings` diario; `expire-licenses` diario; `purge-voice` diario (§5.1.6); `ad-stats-rollup` horario.
- Tipos TypeScript: `supabase gen types typescript --local > src/types/database.types.ts` en cada migración (CI falla si hay diferencia sin commitear).

### 3.11 RPC (funciones de negocio, `security definer`, validan `auth.uid()`)

| RPC | Propósito |
|---|---|
| `register_professional(payload jsonb)` | Normaliza matrícula, valida contra `license_formats`, crea `professionals` en `pending` |
| `change_license(new_number, body)` | Cambia matrícula y reinicia verificación |
| `verify_license(user_id, decision, note)` | Staff; registra en `audit_log`, notifica |
| `start_direct_conversation(other uuid)` | Crea/recupera 1 a 1 |
| `apply_to_listing(listing_id, message, voice_media_id)` | Postulación en un clic con *snapshot* del perfil |
| `withdraw_application(id)` | Retiro del postulante |
| `validate_post(post_id, note)` / `unvalidate_post` | Respuesta Técnica Validada |
| `join_group(group_id, note)` / `decide_join(group_id, user_id, accept)` | Abiertos: inmediato; privados: solicitud |
| `enroll_course(course_id)` | Respeta cupo → `registered`/`waitlist` |
| `get_sponsored(placement, ctx jsonb)` | Devuelve ≤ `max_per_page` creativos elegibles, rotación justa |
| `record_ad_event(creative_id, placement, kind)` | Incrementa agregado diario (sin ID de usuario) |
| `search_global(q, filters)` | Búsqueda unificada con `ts_rank` + trigram |
| `export_my_data()` / `delete_my_account()` | Habeas data (§5.7) |

---

## 4. Autenticación, onboarding y flujos base

### 4.1 Autenticación (Supabase Auth)
- Métodos: correo + contraseña (mín. 12 caracteres, sin reglas de composición absurdas), **enlace mágico** y **passkeys** si el plan de Supabase lo permite; Google OAuth opcional. Permitir gestores de contraseñas y pegar en campos (WCAG 3.3.8 Autenticación accesible).
- Verificación de correo obligatoria antes de publicar, postular, escribir o validar.
- Anti-bot: Cloudflare Turnstile en modo **invisible/gestionado**; sin CAPTCHA de imágenes ni de audio distorsionado.
- Sesión por cookies HTTP-only vía `@supabase/ssr`; `middleware.ts` refresca el token y protege `(app)/*`.
- Recuperación de contraseña por correo; bloqueo progresivo tras intentos fallidos (rate limit).

### 4.2 Flujo de registro y onboarding (máx. 4 pasos, guardado automático, dictado disponible en cada campo de texto)
1. **Cuenta:** nombre completo, correo, contraseña. Casillas **separadas y sin premarcar**: términos y política de datos (obligatoria); *consentimiento de voz* (opcional, explica qué se graba y retención); *comunicaciones* (opcional). Se escriben en `consents` con versión del texto.
2. **¿Quién eres?** Profesional (ingeniero / tecnólogo / técnico) · Representante de entidad · Solo quiero leer y participar.
3. **Si profesional:** nivel, organismo (COPNIA/CONTE se sugiere según el nivel), número de matrícula (validación en vivo, §6.1.3), años de experiencia, departamento/ciudad, especialidades (multi-selección con búsqueda), disponibilidad. Subida opcional de certificado de vigencia (acelera la verificación).
   **Si entidad:** tipo, nombre, NIT, sitio web, cargo del solicitante, evidencia (RUT/cámara de comercio/resolución ONAC según tipo).
4. **Preferencias de accesibilidad y voz:** tema (claro / oscuro / **Campo alto contraste**), tamaño de texto, reducir movimiento, lectura en voz alta automática, entrada por voz. Se pueden cambiar luego en `/cuenta/accesibilidad` y desde un botón persistente en el encabezado.

Resultado: `profiles` + `professionals`/`entities` en `pending`; correo "Recibimos tu solicitud; la verificación toma hasta N días hábiles" (N definido en §12-P2).

### 4.3 Estados de verificación y qué habilitan

| Estado matrícula | Insignia | Puede |
|---|---|---|
| `pending` | "En verificación" | Aparece en directorio con etiqueta *no verificado*, puede foros y mensajes; **no** postula a vacantes con requisito "verificado", **no** valida respuestas |
| `verified` | "Matrícula verificada" + fecha | Todo; puede ser designado validador |
| `rejected` | — | Se oculta del directorio; recibe motivo y puede reenviar evidencia |
| `expired` / `revoked` | "Vigencia vencida" | Se retira insignia y rol de validador automáticamente |

### 4.4 Moderación y verificación (panel `/moderacion`)
Colas: matrículas pendientes (con evidencia y enlace a la consulta oficial), entidades pendientes, reportes, anuncios en revisión, cursos en revisión. Cada decisión: motivo obligatorio, notificación al usuario, fila en `audit_log`. SLA objetivo y plantillas de respuesta en §12-P2.

---

## 5. Requisitos transversales

### 5.1 Voz e IA — Entrada de voz y transcripción

#### 5.1.1 Casos de uso de voz
| Caso | Componente | Duración máx. | Salida |
|---|---|---|---|
| Nota de voz en chat | `VoiceRecorder` (modo `message`) | 5 min | `messages.kind='voice'` + transcripción debajo del audio |
| Nota de voz en hilo/respuesta de foro | `VoiceRecorder` (`forum`) | 3 min | `voice_media_id` + texto editable que rellena el cuerpo |
| Dictado en un campo (título, descripción, mensaje de postulación) | `DictateButton` | 60 s | texto insertado en el campo |
| **Dictado de formulario completo** (publicar oferta/demanda, perfil) | `VoiceFormFiller` | 3 min | extracción estructurada → pantalla de revisión (§5.1.5) |
| Búsqueda por voz | `DictateButton` en barra de búsqueda | 15 s | texto → consulta |

#### 5.1.2 Captura de audio (`MediaRecorder`) — `src/lib/voice/recorder.ts`
- Solicitar permiso **solo tras gesto del usuario**; explicar antes por qué se pide (diálogo propio) y qué hacer si se niega (instrucciones por navegador + alternativa de escribir/adjuntar audio).
- Restricciones: `getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true, sampleRate: 48000 } })`.
- **Negociación de formato** (`mime.ts`): probar en orden `audio/webm;codecs=opus` → `audio/ogg;codecs=opus` → `audio/mp4` (Safari/iOS) con `MediaRecorder.isTypeSupported`; guardar el MIME real junto al activo. Bitrate objetivo 24–32 kbps (voz).
- `start(1000)` (trozos de 1 s) para no perder audio si falla; recomponer `Blob` al detener. Detener pistas (`track.stop()`) siempre, incluso en error/desmontaje.
- Estados de máquina: `idle → requesting → recording ⇄ paused → stopped → uploading → queued → transcribing → done | error`. Cada transición actualiza la región `aria-live` (§5.5).
- Límite de tiempo con aviso a los 30 s antes; corte automático; cancelar descarta sin subir.
- **Pre-escucha obligatoria** antes de enviar (excepto "mantener para grabar" en chat si el usuario lo activó): reproducir, regrabar, descartar, enviar.
- Detección de silencio (energía RMS con `AnalyserNode`): si el audio es casi inaudible, avisar "No se oyó voz, revisa el micrófono".
- Indicador de nivel: barra con **texto** ("Nivel bueno/bajo/saturado") además del gráfico (no solo color).
- Respaldo cuando `MediaRecorder` no existe o falla: `<input type="file" accept="audio/*" capture>`.
- **Offline:** guardar el blob en IndexedDB (cola); reintentar subida al volver la conexión; mostrar estado "Pendiente de enviar" (§5.6).

#### 5.1.3 Pipeline de transcripción
1. Cliente sube a `voice/{uid}/{uuid}.{ext}` con URL firmada; crea `media_assets` (`scan='pending'`).
2. Cliente llama `POST /api/stt { mediaId, context }` (`context`: `chat|forum|dictation|form`).
3. Route Handler: autentica, aplica rate limit, verifica propiedad del media, crea `transcripts(status='queued')` y responde **202** de inmediato. Trabajos < 20 s (dictado) se procesan en la misma petición; > 20 s van a **Edge Function** asíncrona.
4. **Proveedor primario Deepgram** `nova-3`, `language=es`, `smart_format`, `punctuate`, `utterances`, y **`keyterm`** con los términos de mayor `weight` del glosario (verificar límite de términos en la documentación vigente al implementar). **Fallback Whisper** (`whisper-1`/`gpt-4o-transcribe`) con `language=es` y `prompt` = lista de siglas del glosario; se activa por error, timeout (> 30 s) o confianza media < 0.6.
5. Guardar `text_raw`, `confidence`, `words` y `provider`.
6. **Post-proceso** (§5.1.4) → `text_corrected`; `status='done'`; `completed_at`.
7. Realtime emite el cambio de `transcripts`; el cliente muestra el texto debajo del audio y **anuncia** (`aria-live="polite"`): *"Transcripción lista"* (+ primeras palabras en notas cortas).
8. Errores: `status='failed'` con mensaje amable y botón **Reintentar**; el audio no se pierde.
9. Detectar idioma distinto de español → transcribir igual y marcar `language`; no bloquear.

#### 5.1.4 Corrección de siglas y términos eléctricos colombianos — `src/lib/voice/postprocess.ts`
Fuente: tabla `glossary_terms` (editable por admin, cacheada en memoria 5 min y por `revalidateTag`). Se añade a la tabla: `alter table glossary_terms add column tts_alias text;` (pronunciación para TTS, §5.2).

**Orden de las reglas (determinista, auditable):**
1. Normalizar Unicode (NFC), espacios y puntuación.
2. **Reglas de unidades con número** (regex, antes que el glosario general):
   - `(\d+(?:[.,]\d+)?)\s*(kilo\s?voltio[s]?\s?amperio[s]?|ka\s?va|kva|k\s?v\s?a)` → `$1 kVA`
   - `kilo\s?vatio[s]?(\s?hora)?|k\s?w(\s?h)?` → `kW` / `kWh`; `kilo\s?voltio[s]?|k\s?v` → `kV`; `mega\s?voltio\s?amperio[s]?` → `MVA`; `kilo\s?var(es)?` → `kVAR`; `ohmio[s]?|ohm` → `Ω` (con espacio fino: `5 Ω`).
   - Números hablados ("quince mil") → dígitos solo cuando acompañan unidad; en el resto, se respeta lo que devolvió el proveedor.
3. **Variantes del glosario**: coincidencia por palabra completa sobre texto sin acentos y en minúsculas, **de la variante más larga a la más corta**; se reemplaza por `canonical` conservando mayúsculas oficiales (`RETIE`, `RETILAP`, `CREG`, `kVA`, `kW`, `NFPA 70E`, `NTC 2050`). Ejemplos de variantes: "re tie", "retí", "retie" → RETIE; "retilap", "re ti lap" → RETILAP; "creg", "cre g", "crek" → CREG; "puesta tierra" → "puesta a tierra".
4. **Coincidencia aproximada** (Levenshtein ≤ 1 para términos ≥ 5 letras; ≤ 2 si ≥ 9) solo contra términos del glosario y **sin reemplazo automático** cuando hay más de un candidato: se marca como *sugerencia* ("¿Quisiste decir RETILAP?") que el usuario acepta o ignora.
5. Reglas de contexto: "TC"/"TT" solo se capitalizan si hay términos eléctricos cercanos (ventana de 5 palabras) para evitar falsos positivos.
6. Registrar cada cambio en `transcripts.corrections` `[{from,to,term_id,rule,pos}]`.

**UI de transparencia:** el texto mostrado es el corregido; botón *"Ver original"* alterna `text_raw`; cada corrección es un `<mark>` con tooltip accesible (también por teclado y lector de pantalla: `aria-describedby`); *Deshacer corrección* individual. El usuario puede **editar la transcripción** antes de publicar (queda `edited=true`).

**Lista mínima de términos del glosario (semilla):** kVA, kW, kWh, kV, kVAR, MVA, MW, MWh, V, A, Hz, Ω, cos φ/factor de potencia, RETIE, RETILAP, CREG, UPME, XM, ONAC, COPNIA, CONTE, ACIEM, NTC 2050, NFPA 70E, IEC, IEEE, NEC, SPT, DPS, puesta a tierra, malla de puesta a tierra, resistividad del terreno, equipotencialización, apantallamiento, transformador, TC/TP, relé de protección, seccionador, interruptor termomagnético, corto circuito, coordinación de protecciones, flicker, armónicos, SCADA, PLC, HMI, AGPE, SSFV, OR/operador de red, STN, STR, SDL, CND, "trabajo en alturas", "arco eléctrico", "energía incidente", "EPP", "bloqueo y etiquetado". (Ampliar con equipo de campo de la comunidad; ver §12-P7.)

**Evaluación continua:** conjunto de oro de ≥ 200 frases reales (con acentos de Huila, Antioquia, Costa, Bogotá) con transcripción de referencia; métrica WER y *tasa de aciertos de siglas* ≥ 95 %; se ejecuta en CI al cambiar glosario/proveedor.

#### 5.1.5 Dictado de formulario completo (`VoiceFormFiller`) — llenado automático por voz
Flujo: botón "Dictar toda la publicación" → grabar → STT → **extracción estructurada** → pantalla de revisión → confirmar.
- `POST /api/voice/extract { transcriptId, formId }` → LLM (Claude) con **salida estructurada** contra el esquema Zod del formulario (`src/lib/ai/schemas/{listing,profile,course}.ts`), temperatura 0, instrucciones del sistema: *"Extrae solo lo que el hablante dijo; si un dato no se dijo, devuélvelo `null`; no inventes; usa los catálogos dados (especialidades, departamentos) y devuelve el `slug`/código más cercano"*.
- Seguridad: la transcripción es **dato no confiable** (anti *prompt injection*): va dentro de delimitadores, el modelo no ejecuta instrucciones del audio, y la respuesta se **valida con Zod**; campos fuera de esquema se descartan; números se acotan (rangos).
- Pantalla de revisión: cada campo con valor extraído, icono + texto de **confianza** (alta/media/baja; nunca solo color), campos vacíos resaltados, botón *"Escuchar lo que dije"* en cada fragmento, edición directa. **Nunca se envía automáticamente**; el usuario pulsa "Publicar".
- Fallback: si el LLM no responde, se rellena la descripción con la transcripción y el resto queda manual.
- Costos y límites: máx. 10 extracciones/h/usuario; registrar tokens (sin guardar contenido) para presupuesto (§12-P4).

#### 5.1.6 Privacidad y retención del audio
- Consentimiento de voz explícito (tabla `consents`); sin consentimiento se ofrece solo teclado.
- Retención: audios de **chat** se conservan mientras exista el mensaje; audios de **dictado/formulario** se **eliminan a las 24 h** de transcribir (job `purge-voice`), conservando solo el texto; audios de foro/grupos mientras exista la publicación.
- El proveedor STT se configura **sin retención de datos ni entrenamiento** (verificar cláusulas del contrato y región; §12-P4).
- Auditoría: nunca registrar contenido de audio ni transcripción en logs/Sentry.

### 5.2 Voz — Lectura en voz alta (TTS)
- **`ReadAloudButton`** en: noticias, resumen diario, cada respuesta de foro, descripción de ofertas/cursos, transcripciones de chat (opcional) y fichas de entidad.
- **Dos motores:**
  1. **Servidor** (calidad, consistencia): `POST /api/tts { text|articleId, voice }` → Azure Neural `es-CO-SalomeNeural` / `es-CO-GonzaloNeural` (o equivalente OpenAI) → MP3 en bucket `tts`, **cacheado por hash** (texto+voz+velocidad) para no pagar dos veces. El **resumen diario** y cada noticia se pre-generan por `pg_cron`/Edge Function.
  2. **Navegador** (`speechSynthesis`, sin costo, funciona sin conexión si hay voz instalada): selección de voz por preferencia `es-CO` → `es-419` → `es-MX` → `es-*`.
- **Preprocesado de texto para TTS** (`prepareForSpeech()`): quitar Markdown/URLs/emojis; expandir siglas con `glossary_terms.tts_alias` ("kVA" → "kilovoltio-amperios", "RETIE" → "retie", "CREG" → "creg", "Ω" → "ohmios", "kWh" → "kilovatios hora", "NTC 2050" → "ene te ce dos mil cincuenta"); números de norma con separación; fechas y montos en COP leídos de forma natural.
- **`AudioQueuePlayer`** (modo manos libres): cola de noticias/hilos, reproducción continua, **Media Session API** (controles en pantalla de bloqueo/auriculares: reproducir, pausa, siguiente, anterior, ±15 s), velocidad 0.75×–2×, temporizador de apagado, recuerda posición, continúa con pantalla apagada (audio nativo `<audio>`; evitar `speechSynthesis` para sesiones largas por cortes en móviles).
- **Comandos de voz opcionales** (experimental, desactivado por defecto): "siguiente", "pausa", "repetir", usando reconocimiento del navegador; siempre hay botones equivalentes.
- Reglas: **nada se reproduce solo** (políticas de autoplay y accesibilidad); el botón anuncia estado ("Leyendo… / En pausa"); el audio no compite con un lector de pantalla (aviso: "Si usas un lector de pantalla, puede ser preferible desactivar la lectura integrada" y opción de pausar al detectar foco en controles); resalte opcional de la frase actual (no animado si `reduceMotion`).
- Todo audio TTS lleva **transcripción visible** (el texto fuente) → cumple 1.2.1.

### 5.3 Accesibilidad extrema — diseño visual

**Objetivo:** WCAG 2.2 **AA** como piso en toda la app y **AAA en contraste de texto** (≥ 7:1) en el tema "Campo".

**Tokens de color (verificados; razones calculadas con la fórmula WCAG):**

| Token (tema claro) | Hex | Par | Razón |
|---|---|---|---|
| `--fg` texto | `#0B1220` | sobre `#FFFFFF` | **18,72** |
| `--fg-muted` | `#334155` | sobre `#FFFFFF` | **10,35** |
| `--placeholder` | `#4A5568` | sobre `#FFFFFF` | **7,53** |
| `--primary` fondo | `#0A2A5E` (azul marino) | texto `#FFFFFF` | **13,95** |
| `--link` | `#0B4FA8` | sobre `#FFFFFF` | **7,78** |
| `--accent` ámbar de campo | `#FFB800` | texto `#0B1220` | **10,80** |
| `--danger` | `#A4000F` | texto `#FFFFFF` | **8,12** |
| `--success` | `#0B6B2E` | texto `#FFFFFF` | **6,65** |
| `--warning-bg` | `#FFE08A` | texto `#0B1220` | **14,52** |
| `--border` (control) | `#5B6B80` | sobre `#FFFFFF` | **5,44** (≥ 3 requerido en no-texto) |
| `--focus-ring` | `#0A2A5E` + halo `#FFB800` | ver §5.5 | **13,95 / 8,04** entre sí |
| `--sponsor-bg` | `#EEF2F7` | texto `#0B1220` | **16,65** |

| Token (tema oscuro) | Hex | Par | Razón |
|---|---|---|---|
| `--fg` | `#F5F7FA` | sobre `#0B1220` | **17,45** |
| `--primary` botón | `#7CC4FF` | texto `#0B1220` | **9,98** |
| `--link` | `#8CC8FF` | sobre `#0B1220` | **10,54** |
| `--border` | `#8FA3BA` | sobre `#0B1220` | **7,24** |
| `--danger-text` | `#FFB4B4` | sobre `#0B1220` | **11,09** |
| `--accent` | `#FFC933` | texto `#0B1220` | **12,17** |

**Tema "Campo / Sol" (alto contraste):** fondo `#FFFFFF`, texto `#000000` (**21:1**), bordes de **3 px** `#000000`, énfasis en `#0A2A5E` y `#FFB800`, sin sombras ni degradados ni texto sobre imágenes, **tamaño base 18 px** (escala 1,0–1,5×), peso de fuente ≥ 500 en etiquetas y botones, iconos con texto siempre visible. Soportar además `forced-colors: active` (Windows Alto Contraste: usar `CanvasText`, `ButtonText`, `Highlight`; no depender de `background-image` para información) y `prefers-contrast: more`.

> **Regla de oro:** ningún significado se transmite solo con color; estados (error, éxito, verificado, patrocinado, no leído) llevan **icono + texto + forma**. Los tokens se fijan en `globals.css` como variables CSS y se validan en CI con un script que **falla el build** si un par de tokens declarado baja de su umbral.

**Tipografía y espaciado:** Inter (texto) y Plus Jakarta Sans (títulos) autoalojadas con `next/font`; base 18 px móvil/desktop (mín. 16), `line-height` 1,5, párrafos ≤ 70 ch, interletrado y espacio entre párrafos ajustables sin pérdida (1.4.12), reflujo sin scroll horizontal hasta **320 px / 400 % zoom** (1.4.10), unidades `rem`, nunca `maximum-scale=1`.

**Tamaño y separación de objetivos táctiles:** todo control interactivo **≥ 48 × 48 px** (área clicable, aunque el icono sea menor) con **≥ 8 px** de separación; botones primarios de acción en campo (grabar, enviar, postular, reproducir) **≥ 56 px**. Implementación: utilidades `min-h-12 min-w-12`, `.tap-target` y regla ESLint/Playwright que mide cada `button, a, [role=button], input, select, summary` y falla si < 48 px (excepciones documentadas: enlaces dentro de párrafos, que usan `padding-block` para alcanzar 48 px de alto cuando es viable).

**Movimiento:** sin animaciones automáticas ni parpadeos; transiciones ≤ 150 ms; todo respeta `prefers-reduced-motion` y el ajuste `reduceMotion` de la cuenta; sin carruseles automáticos.

**Contenido:** `lang="es"` (y `lang` en fragmentos en inglés), títulos de página únicos por ruta, una sola `<h1>`, jerarquía sin saltos, textos de enlace descriptivos ("Ver vacante: Ingeniero de diseño"), imágenes con `alt` (decorativas `alt=""`), tablas con `<th scope>` y `<caption>`, listas semánticas.

### 5.4 Auditoría de componentes shadcn/ui
shadcn/Radix cubre gran parte de ARIA, pero **cada componente importado se audita y se ajusta** antes de usarse:
- [ ] `Button`/`Input`/`Select`/`Checkbox`/`Switch`/`Tabs`/`Dialog`/`Sheet`/`Popover`/`DropdownMenu`/`Command`/`Toast`/`Tooltip`/`Accordion`/`Calendar`/`Form`: tamaños 48 px, foco visible 3 px, contraste de estados `hover/active/disabled` (el *disabled* no exime de contraste del texto informativo; preferir `aria-disabled` + explicación), etiquetas visibles.
- [ ] `Toast` → `role="status"` (informativo) / `role="alert"` (error), **duración ≥ 8 s o persistente con botón de cierre**, pausa al enfocar/pasar el ratón (2.2.1).
- [ ] `Tooltip` solo para información **adicional** (nunca esencial); accesible por foco y `Esc`.
- [ ] `Dialog`/`Sheet`: trampa de foco, `Esc`, devuelve foco al disparador, título y descripción asociados.
- [ ] `Calendar`/date pickers: alternativa de **entrada de texto** `dd/mm/aaaa` y navegación por teclado completa.
- [ ] `Select` nativo preferido en móvil; `Combobox` (Command) con patrón ARIA 1.2 y anuncio de resultados ("12 resultados").
- [ ] Prohibido usar `div` clicable; usar `button`/`a`.
- Registro de auditoría en `docs/a11y/components.md` (componente, fecha, hallazgos, correcciones).

### 5.5 Teclado, foco y ARIA
- **100 % operable por teclado** (2.1.1): orden de tabulación lógico, sin trampas (salvo diálogos modales con salida por `Esc`), atajos no destructivos y **desactivables/remapeables** (2.1.4). Atajos propuestos (solo con modificador `Alt`): `Alt+R` grabar/detener (en contexto de entrada), `Alt+/` ir a búsqueda, `Alt+M` mensajes, `Alt+N` notificaciones; lista visible en `/cuenta/accesibilidad` y diálogo `?`.
- **Skip links** al inicio: "Saltar al contenido", "Saltar a la navegación", "Saltar a mensajes" (en chat). Puntos de referencia: `header`, `nav aria-label`, `main id="main"`, `aside`, `footer`, `search`.
- **Foco visible** (2.4.7, 2.4.11/13): anillo doble — 3 px `--primary` + 2 px halo `--accent` con `outline-offset: 2px` — razón ≥ 3:1 contra cualquier fondo, nunca `outline: none` sin sustituto; el elemento enfocado no queda oculto bajo cabeceras fijas (`scroll-padding-top`).
- **Cambios de ruta (SPA):** al navegar, mover el foco a `<h1>` (con `tabindex="-1"`) y actualizar `document.title`; anuncio en región `aria-live` ("Cargado: Bolsa de empleo").
- **Regiones vivas** (`src/components/a11y/LiveRegion.tsx`; una `polite` y una `assertive` globales, montadas en el layout):
  - Grabación: "Grabando", "Grabación pausada", "Grabación detenida, 0:42".
  - Procesamiento: "Procesando transcripción…" → **"Transcripción lista"** (`aria-live="polite"`, `aria-atomic="true"`); error → `role="alert"`: "No se pudo transcribir. Puedes reintentar".
  - Resultados de búsqueda/filtros: "24 resultados".
  - Mensajes nuevos en chat: el contenedor del hilo es `role="log"` `aria-live="polite"` `aria-relevant="additions"`; **no** se roba el foco; ráfagas se agrupan ("3 mensajes nuevos de Ana").
  - Estado de conexión: "Sin conexión. Los mensajes se enviarán al reconectar".
- **Formularios:** `<label>` visible y asociado; `autocomplete` correcto (1.3.5: `name`, `email`, `tel`, `organization`, `address-level1/2`); ayuda vinculada con `aria-describedby`; errores en línea (`aria-invalid`, `aria-errormessage`) **y** resumen al enviar con `role="alert"` y enlaces a cada campo; no borrar lo escrito al fallar; datos ya ingresados no se piden otra vez (3.3.7); confirmación/revisión antes de acciones irreversibles (3.3.4).
- **Reproductor de audio:** botones con nombre ("Reproducir nota de voz de Ana, 0:42"), barra de progreso `role="slider"` con `aria-valuetext` ("0:12 de 0:42"), velocidad, y **transcripción visible siempre debajo** (no escondida en un `details` cerrado por defecto).
- **Zonas con mapas/gráficos:** si aparecen, alternativa textual/tabular.
- **Ayuda coherente** (3.2.6): enlace "Ayuda y accesibilidad" en la misma posición de todas las páginas; contacto humano de soporte accesible.
- **Pruebas manuales obligatorias por módulo:** NVDA + Firefox y Chrome (Windows), VoiceOver (iOS Safari y macOS), TalkBack (Android Chrome), solo teclado, zoom 200 % y 400 %, `forced-colors`, simulación de daltonismo (deuteranopía/protanopía), y **prueba física a pleno sol** con un móvil de gama media a brillo máximo.

### 5.6 PWA y uso en campo (conectividad intermitente)
- `manifest.ts` (nombre "Comunidad Eléctrica FET", iconos maskable, `display: standalone`, `theme_color #0A2A5E`), service worker con **Serwist**: caché *stale-while-revalidate* de lectura (directorios visitados, hilos, noticias, resumen diario) y página `/sin-conexion` accesible.
- **Cola de salida offline** (IndexedDB): mensajes, notas de voz, postulaciones y publicaciones en borrador; cada elemento muestra estado ("Pendiente", "Enviando", "Enviado", "Error: reintentar") y usa `client_id` para **idempotencia** (sin duplicados al reconectar).
- Autoguardado de borradores de formularios cada 5 s local + servidor.
- Imágenes: compresión en cliente (≤ 1600 px, WebP/JPEG 80 %) para fotos de obra; subida reanudable (TUS) para PDF grandes.
- Peso de página: presupuesto JS inicial ≤ 170 kB gzip por ruta; `next/image`, carga diferida de módulos de voz (`dynamic import`) solo cuando se usan.
- Notificaciones Web Push opcionales (VAPID) con preferencias por tipo.

### 5.7 Privacidad, datos personales y habeas data
- Página y registro de **Política de tratamiento de datos** (responsable, finalidades, derechos, canal), versionada; aceptación guardada en `consents`.
- **Exportar mis datos** (`export_my_data()` → ZIP/JSON) y **eliminar mi cuenta** (`delete_my_account()`: anonimiza contenido público —"Usuario eliminado"—, borra medios privados, conserva `audit_log` mínimo exigido legalmente).
- Visibilidad por campo: contacto solo si `show_contact` y consentimiento; bloquear indexación (`noindex`) de perfiles que lo pidan.
- Minimización: no se guardan IP completas fuera de `consents`/`audit_log`; analítica sin PII (PostHog autoalojado o Plausible).
- Menores: registro solo mayores de 18 años (declaración en términos).
- Incidentes: procedimiento de notificación de brechas (SIC) documentado en `docs/seguridad/incidentes.md` (§12-P6).

### 5.8 Búsqueda, notificaciones y moderación (transversales)
- **Búsqueda global** `search_global()` (FTS `es_unaccent` + `pg_trgm` para tolerancia a errores y siglas: "retie" encuentra "RETIE"); filtros facetados; resultados paginados por *cursor*; sinónimos del glosario ("puesta a tierra" ⇄ "SPT").
- **Notificaciones**: in-app (campana con contador y lista accesible), correo (Resend, plantillas accesibles, resumen semanal opcional) y Web Push; tipos: mensaje nuevo, postulación recibida/cambio de estado, respuesta en hilo, respuesta validada, invitación/solicitud de grupo, curso próximo, verificación aprobada/rechazada, alerta guardada.
- **Moderación:** botón *Reportar* en todo contenido (≥ 48 px, accesible); cola en `/moderacion`; acciones: ocultar, advertir, suspender, expulsar de grupo; apelación por correo; reglas de comunidad visibles. Filtro previo de enlaces/spam y *rate limit* por reputación.
- **Reputación ligera (opcional v1.1):** puntos por respuestas validadas/votos; sin ranking público agresivo.

---

## 6. Módulos (especificación + checklist)

> Convención de cada módulo: **Rutas · Flujos · Datos · Reglas · Componentes · Voz · Accesibilidad específica · Criterios de aceptación (CA) · Checklist**. Todo CA incluye implícitamente §5.3–§5.5 y la DoD (§11).

---

### 6.1 Módulo 1 — Directorio de Profesionales

**Rutas:** `/profesionales` (listado + filtros), `/profesionales/[id]` (perfil), `/cuenta/perfil-profesional` (edición), `/registro/profesional`.
**Tablas:** `professionals`, `professional_specialties`, `professional_credentials`, `license_formats`, `specialties`, `departments`, `cities`, `media_assets`.

#### 6.1.1 Flujos
1. **Registro/alta de perfil** (§4.2 paso 3) con validación en vivo de matrícula (6.1.3). Dictado en biografía y titular.
2. **Búsqueda:** texto libre (FTS + trigram) + filtros: nivel, **especialidades** (multi), **departamento → ciudad** (selector dependiente con búsqueda), **años de experiencia** (rangos: 0–2, 3–5, 6–10, 11–20, 20+), **disponibilidad**, *solo matrícula verificada*. Orden: relevancia, experiencia, recientes. Paginación por cursor; "24 resultados" anunciado.
3. **Perfil público:** titular, nivel, insignia de verificación (con fecha), especialidades con nivel, ubicación, años de experiencia, disponibilidad (icono + texto), certificaciones declaradas, botón **Enviar mensaje** (abre `start_direct_conversation`), **Guardar**/**Reportar**. Contacto directo solo si `show_contact`.
4. **Cambiar disponibilidad en un toque** desde el encabezado (conmutador de 4 estados) — útil en campo.
5. **Verificación de matrícula** (moderación): ver §4.4. Si el usuario sube certificado de vigencia, se muestra en la cola; el moderador valida en el portal oficial del organismo y marca `verified` + `license_expires_at` si aplica.

#### 6.1.2 Especialidades (catálogo `specialties`, con agrupador `grp`)
Alta tensión · Media tensión · Baja tensión · Subestaciones · Solar/renovables (fotovoltaica, eólica, almacenamiento) · Automatización y control (PLC/SCADA) · Protecciones · Diseño eléctrico · Estudios eléctricos (cortocircuito, coordinación) · Puesta a tierra · Iluminación (RETILAP) · Interventoría · Mantenimiento · Pruebas y ensayos · Líneas y redes · Eficiencia energética · Seguridad eléctrica (NFPA 70E). Administrable por admin; los slugs son estables.

#### 6.1.3 Validación del formato de matrícula (COPNIA / CONTE) — `src/lib/validators/license.ts`
**Principio:** la validación de formato **detecta errores de digitación; no prueba que la matrícula exista ni esté vigente**. Solo la verificación humana contra la fuente oficial (consulta/certificado del organismo) otorga `verified`. La interfaz nunca dice "matrícula válida" por pasar el formato: dice "Formato correcto — pendiente de verificación".

**Formatos configurables:** los patrones viven en `license_formats` (no en código), versionados y editables por admin; la función los lee y cachea.
- `normalizeLicense(raw)`: mayúsculas, quitar espacios y caracteres invisibles, unificar guiones (– — − → `-`), eliminar puntos, `NFC`.
- `validateLicense({ body, level, raw })` devuelve `{ ok, normalized, matchedFormat?, reason?, hint }` — `hint` muestra el **ejemplo** del formato esperado en lenguaje claro si falla.
- Reglas de coherencia: ingeniero ⇒ COPNIA; técnico ⇒ CONTE; tecnólogo ⇒ CONTE o COPNIA según §12-P1 (la restricción SQL `level_body_chk` la refleja).
- **Unicidad:** `unique(license_body, license_normalized)`; si ya existe, mensaje neutro ("Esta matrícula ya está asociada a una cuenta. Si es tuya, contáctanos") — sin revelar a quién pertenece.
- Mismo validador en cliente (feedback inmediato, `aria-describedby`, sin bloquear escritura) y servidor (autoridad, dentro de `register_professional`).

**Patrones iniciales PROVISIONALES (sembrar en `license_formats` con `active=true` y nota "provisional"):**

| Organismo | Patrón sobre valor normalizado | Ejemplos de prueba (deben pasar) |
|---|---|---|
| COPNIA (ingeniero) | `^[A-Z0-9]{2,6}-?[0-9]{3,9}(-?[A-Z]{1,4})?$` | `AN205-12345`, `25202-123456`, `25202-123456CND` |
| CONTE (técnico/tecnólogo) | `^[A-Z]{0,4}-?[0-9]{3,9}(-?[A-Z0-9]{0,4})?$` | `T1-12345`, `12345`, `TE-001234` |

> ⚠️ **Pendiente de gestión (§12-P1):** los formatos reales y vigentes de numeración de COPNIA y CONTE (y cualquier cambio reciente) **deben confirmarse con cada organismo** antes del lanzamiento; los patrones de arriba son deliberadamente permisivos para no rechazar matrículas legítimas. Al confirmar, reemplazar por patrones estrictos y añadir casos de prueba reales (positivos y negativos) a `tests/unit/license.test.ts`.

**Pruebas unitarias mínimas:** normalización (espacios, guiones raros, minúsculas), cada patrón con ≥ 10 positivos y ≥ 10 negativos, combinaciones nivel/organismo incoherentes, unicidad (test de integración), inyección (`'; drop table`), Unicode confuso (homoglifos cirílicos) → rechazar caracteres fuera de `[A-Z0-9-]` tras normalizar.

#### 6.1.4 Datos y reglas
- `years_experience` entero 0–60; `availability` ∈ {available, open_to_offers, busy, not_available}; texto corto opcional (≤ 200).
- Ubicación: departamento obligatorio, ciudad obligatoria (lista DANE), opción "dispuesto a trasladarse".
- Edición de matrícula = RPC `change_license` (reinicia verificación y retira insignia).
- Privacidad: `public_profile=false` oculta de listado y de búsqueda (sigue visible a sí mismo/staff); `show_contact` requiere consentimiento.

#### 6.1.5 Componentes
`ProfessionalCard`, `ProfessionalFilters` (colapsable en móvil con botón "Filtros (3)"), `LicenseInput` (con ejemplo y validación), `SpecialtyPicker` (combobox multi con chips eliminables por teclado), `LocationPicker` (depto→ciudad), `AvailabilityToggle`, `VerifiedBadge` (icono escudo + texto + `title` con fecha), `ExperienceSelect`.

#### 6.1.6 CA
- [ ] Un técnico no puede registrarse con organismo COPNIA (UI lo impide y BD lo rechaza).
- [ ] Matrícula con formato incorrecto muestra mensaje y ejemplo; no se puede enviar.
- [ ] Dos cuentas no pueden compartir la misma matrícula normalizada.
- [ ] Usuario no puede cambiar su `license_status` (prueba RLS negativa).
- [ ] Filtros combinados devuelven resultados correctos (E2E) y anuncian el conteo.
- [ ] Un perfil `pending` muestra "No verificado"; uno `verified` muestra insignia con fecha.
- [ ] Lector de pantalla recorre la tarjeta y entiende nombre, nivel, ubicación, estado y disponibilidad sin ambigüedad.

#### 6.1.7 Checklist
- [ ] Migraciones `0003`–`0005` + semillas (departamentos, municipios DANE, especialidades, `license_formats`).
- [ ] `lib/validators/license.ts` + pruebas.
- [ ] RPC `register_professional`, `change_license`, `verify_license` + pgTAP.
- [ ] Páginas listado/perfil/edición/registro; vista `professionals_public`.
- [ ] Filtros + FTS + trigram + índices; paginación por cursor.
- [ ] Cola de verificación en `/moderacion` + plantillas + `audit_log`.
- [ ] Correos de estado (pendiente/verificado/rechazado/vence en 30 días).
- [ ] Job `expire-licenses`.
- [ ] Dictado en titular/bio; auditoría a11y y prueba con lector de pantalla.

---

### 6.2 Módulo 2 — Directorio de Entidades y Gremio

**Rutas:** `/entidades` (listado por tipo), `/entidades/[slug]`, `/entidades/registrar`, `/entidades/[slug]/administrar` (miembros, verificación, publicaciones).
**Tablas:** `entities`, `entity_members`, `entity_verification_requests`.

#### 6.2.1 Tipos y requisitos de verificación
| Tipo | Ejemplos | Evidencia requerida (mínimo) | Campos propios |
|---|---|---|---|
| `association` | ACIEM y capítulos | Documento de existencia/ estatutos + carta de representante | capítulos/regiones |
| `university` | FET, facultades de ingeniería | Resolución/registro (SNIES) + carta del decano/director | programas, registro SNIES |
| `grid_operator` | Electrohuila, Enel, EPM | Certificado de existencia y representación legal | área de cobertura |
| `inspection_body` | Organismos acreditados | **Certificado de acreditación ONAC vigente** + alcance | `onac_accreditation_code`, `onac_scope`, `onac_valid_until` |
| `manufacturer` / `supplier` | Fabricantes, distribuidores | Cámara de comercio + RUT | marcas, catálogo (enlace) |
| `public_body` / `company` / `other` | Ministerios, contratistas | Documento equivalente | — |

*(Los nombres citados son ejemplos de categorías; ninguna entidad se publica como verificada sin evidencia revisada.)*

#### 6.2.2 Flujos
1. **Registrar entidad:** formulario por pasos (datos, ubicación, evidencia, representante). Estado `pending`. Crea `entity_members(owner)` para el solicitante.
2. **Verificación:** moderador revisa evidencia (`entity_verification_requests`), para organismos de inspección **comprueba acreditación ONAC en la fuente oficial** y guarda código, alcance y vigencia; aprueba/rechaza con motivo; se notifica. Verificada ⇒ insignia "Entidad verificada" + sello de fecha.
3. **Reclamar entidad existente** (sembrada por el equipo): solicitud con evidencia; si hay conflicto se resuelve por moderación.
4. **Perfil institucional:** logo (con `alt`), descripción, sitio web, contacto, ubicación, eventos/cursos/vacantes publicados por la entidad, miembros visibles (opt-in), enlaces a grupos.
5. **Administración de miembros:** invitar por correo, aprobar solicitudes, roles `owner/admin/editor/member`; un `owner` no puede quedar sin reemplazo.
6. **Vigencia:** `onac_valid_until` vencida ⇒ job cambia a `expired` y oculta la insignia; aviso previo a 30/7 días.

#### 6.2.3 Reglas
- Solo entidades `verified` pueden publicar vacantes/licitaciones, cursos y contratar pauta; las `pending` pueden preparar borradores.
- Anti-suplantación: dominio del correo del solicitante debe coincidir con el sitio web declarado **o** requerir evidencia adicional; reportes de "suplantación" van a cola prioritaria.
- Un usuario puede pertenecer a varias entidades; al publicar elige "como persona" o "como entidad".

#### 6.2.4 Componentes
`EntityCard`, `EntityTypeFilter`, `EntityVerifiedBadge` (con tooltip accesible *y* texto visible), `OnacPanel`, `MemberManager`, `EvidenceUploader` (acepta teclado, no solo arrastrar), `EntityHeader`.

#### 6.2.5 CA
- [ ] Un organismo de inspección no puede quedar `verified` sin `onac_accreditation_code` (CHECK + UI).
- [ ] Un usuario sin membresía activa no puede publicar en nombre de una entidad (RLS).
- [ ] Vencida la vigencia ONAC, la insignia desaparece automáticamente.
- [ ] Listado filtra por tipo, departamento y búsqueda; muestra solo verificadas por defecto, con alternativa "incluir en verificación".
- [ ] Evidencias nunca son públicas (bucket `evidence`).

#### 6.2.6 Checklist
- [ ] Migraciones y RLS de `entities`, `entity_members`, solicitudes.
- [ ] Páginas listado/perfil/registro/administración.
- [ ] Flujo de evidencia + cola de moderación + `audit_log`.
- [ ] Reclamar entidad sembrada; semilla inicial de entidades *sin* marcar verificadas.
- [ ] Jobs de vigencia y avisos; plantillas de correo.
- [ ] Pruebas RLS y E2E; a11y.

---

### 6.3 Módulo 3 — Bolsa de Oferta y Demanda (bidireccional)

**Rutas:** `/bolsa` (pestañas **Oferta** | **Demanda**), `/bolsa/[id]`, `/bolsa/publicar` (asistente), `/bolsa/mis-publicaciones`, `/bolsa/mis-postulaciones`, `/bolsa/postulantes/[listingId]`, `/bolsa/guardadas`.
**Tablas:** `listings`, `listing_specialties`, `applications`, `saved_listings`, `saved_searches`.

> **Terminología (según el encargo):** **Oferta** = lo que *se ofrece al profesional*: vacantes laborales, licitaciones, búsqueda de cuadrillas. **Demanda** = lo que *ofrecen ingenieros o firmas*: diseño, estudios de cortocircuito, pruebas, alquiler de equipos. Si el equipo prefiere la lectura inversa (oferta de servicios / demanda de talento), basta con renombrar las etiquetas de interfaz; el modelo (`side`) no cambia (§12-P8).

#### 6.3.1 Tipos y campos específicos
| `side` | `type` | Campos específicos |
|---|---|---|
| oferta | `vacancy` | contrato (`contract_kind`), rango salarial opcional (COP), nivel requerido, experiencia mínima, modalidad (presencial/remoto), fecha límite |
| oferta | `tender` | referencia y **enlace oficial** (`tender_ref`, `tender_url`), entidad contratante, presupuesto, fecha de cierre, requisitos habilitantes (texto) — *la plataforma no gestiona la presentación de ofertas* |
| oferta | `crew_search` | tamaño de cuadrilla, perfiles requeridos, duración, lugar, requisitos de seguridad (alturas, NFPA 70E), tarifa/dia opcional |
| demanda | `design_service` / `short_circuit_study` / `testing_service` / `consulting` / `other_service` | alcance, entregables, normas aplicadas (RETIE/RETILAP/…), plazo estimado, tarifa de referencia/«a convenir», cobertura geográfica, portafolio (enlaces/archivos) |
| demanda | `equipment_rental` | equipo (marca/modelo), calibración vigente (fecha), tarifa y período, disponibilidad, entrega/transporte |

#### 6.3.2 Flujos
**A. Publicar (asistente en 4 pasos con autoguardado):** (1) lado y tipo → (2) datos específicos → (3) ubicación, especialidades, plazos → (4) revisión y publicar. Disponible el **llenado por voz** (§5.1.5): *"Dictar toda la publicación"* → revisión campo a campo → publicar. Publicar como persona o como entidad. Validaciones de coherencia (salario máx ≥ mín, fecha futura). Estados: `draft → published → paused/closed/expired/removed`. Expira por defecto a los 60 días (renovable).
**B. Explorar:** pestañas Oferta/Demanda; filtros: tipo, especialidad, departamento/ciudad, remoto, rango salarial/presupuesto, nivel requerido, fecha límite, **publicada por entidad verificada**; búsqueda de texto; orden por recientes/cierre próximo; **búsquedas guardadas con alerta**.
**C. Postulación en un clic (`apply_to_listing`):** botón único **"Postularme con mi perfil"**:
  1. Requiere sesión y perfil profesional completo (si falta algo, lista exacta de lo que falta con enlaces).
  2. Crea `applications` con **snapshot** del perfil (nombre, nivel, matrícula + estado, especialidades, experiencia, ubicación, contacto permitido).
  3. Mensaje opcional **escrito o dictado** (nota de voz con transcripción) y adjuntos opcionales (hoja de vida, portafolio).
  4. Confirmación inmediata y reversible ("Retirar postulación"); la publicación aparece en `/mis-postulaciones` con estado.
  5. Notificación al publicador; conversación de mensajería con un clic desde la postulación.
  6. Una postulación por usuario y publicación (`unique`); no se puede postular a la propia.
  7. Si se exige matrícula verificada, el botón explica el requisito y cómo cumplirlo.
**D. Gestión de postulantes (publicador):** tabla accesible (ordenar por fecha/ajuste), cambiar estado (visto/preseleccionado/aceptado/rechazado) con plantilla de mensaje, exportar CSV.
**E. En demanda (servicios):** el botón es **"Solicitar cotización"** (misma tabla `applications` con `kind` implícito por `side`): el solicitante describe su necesidad por texto o voz; el oferente responde por mensajería.
**F. Reportar** publicación engañosa; moderación puede retirar.

#### 6.3.3 Voz en la bolsa
- `VoiceFormFiller` para publicar (campos: título, descripción, tipo, especialidades, ubicación, plazo, rangos). Ejemplo dictado: *"Necesito una cuadrilla de cinco personas en Neiva para montaje de un tablero de media tensión, dos meses, con curso de alturas, pago por día"* → rellena `crew_search`, ubicación, tamaño, duración, requisitos.
- Mensaje de postulación por nota de voz con transcripción.
- Lectura en voz alta de la descripción (`ReadAloudButton`).

#### 6.3.4 Reglas y anti-abuso
- Máx. publicaciones activas por usuario sin entidad verificada: 3; con entidad verificada: configurable.
- Publicaciones de licitación **siempre** con enlace a la fuente oficial; sin enlace no se publica.
- Detección de datos sensibles en descripción (cédulas, cuentas bancarias) → advertencia/bloqueo.
- Salarios y presupuestos opcionales; si se muestran, formato COP con separador de miles y lectura accesible ("tres millones quinientos mil pesos").
- Sin discriminación: validar y moderar términos prohibidos (edad, género, estado civil) en vacantes.

#### 6.3.5 Componentes
`ListingCard`, `ListingFilters`, `SideTabs` (tabs ARIA), `PublishWizard`, `VoiceFormFiller`, `ApplyButton`, `ApplicationsTable`, `SavedSearchDialog`, `StatusBadge`.

#### 6.3.6 CA
- [ ] Una publicación de `side='oferta'` no puede tener tipo de demanda (CHECK en BD).
- [ ] Postular toma ≤ 1 acción cuando el perfil está completo; muestra confirmación y aparece en "Mis postulaciones".
- [ ] No hay doble postulación ni auto-postulación; el publicador no ve postulaciones de otras publicaciones (RLS).
- [ ] Dictar el ejemplo de §6.3.3 produce campos revisables con ≥ 80 % de acierto en el conjunto de prueba, y **nunca** publica sin confirmación.
- [ ] Licitación sin `tender_url` no se puede publicar.
- [ ] Búsqueda guardada genera notificación cuando aparece una publicación coincidente.
- [ ] Todo el flujo se completa solo con teclado y con lector de pantalla.

#### 6.3.7 Checklist
- [ ] Migración `0007` + RLS + pgTAP.
- [ ] `PublishWizard` por tipo con esquemas Zod separados.
- [ ] `/api/voice/extract` + esquemas de extracción + pantalla de revisión.
- [ ] RPC `apply_to_listing`, `withdraw_application`; tablas de postulantes.
- [ ] Filtros, FTS, búsquedas guardadas + job de alertas.
- [ ] Expiración y renovación; notificaciones; moderación de contenido.
- [ ] E2E (publicar → postular → gestionar) + a11y.

---

### 6.4 Módulo 4 — Mensajería Directa (chat 1 a 1 y grupal, tiempo real)

**Rutas:** `/mensajes` (lista), `/mensajes/[conversationId]`, `/mensajes/nuevo`.
**Tablas:** `conversations`, `conversation_members`, `messages`, `user_blocks`, `media_assets`, `transcripts`.

#### 6.4.1 Funcionalidades
- Chats **1 a 1** (`start_direct_conversation`) y **grupales** (hasta 256 miembros; admins de conversación; vinculados o no a un grupo de la comunidad).
- Tipos de mensaje: **texto**, **PDF** (planos), **foto de obra** (con vista previa), **nota de voz** (con **transcripción automática debajo del audio**), mensajes de sistema (alta/baja de miembros).
- **Tiempo real** con Supabase Realtime: suscripción `postgres_changes` sobre `messages` filtrada por `conversation_id` (RLS aplica), presencia/«escribiendo…» por *Realtime Presence* (mostrado como texto, no solo animación), lectura por `last_read_at`, contador de no leídos.
- Responder (cita), eliminar propio mensaje (`deleted_at`, muestra "Mensaje eliminado"), editar texto 15 min, reportar, silenciar, bloquear usuario.
- Búsqueda dentro del chat (FTS sobre `body` + transcripciones).
- **Cola offline** con `client_id` (§5.6); estados por mensaje: enviando / enviado / error con reintento.

#### 6.4.2 Notas de voz con transcripción (flujo completo)
1. Botón **Grabar** (≥ 56 px) → permiso → grabación (`VoiceRecorder`, modo `message`) → vista previa → **Enviar**.
2. Se inserta `messages(kind='voice', media_id)` **al instante** con la nota reproducible y estado "Transcribiendo…".
3. `/api/stt` procesa; al terminar, el cliente (de **todos** los miembros) recibe por Realtime el `transcripts` actualizado y renderiza el texto **debajo del reproductor**.
4. `aria-live="polite"`: el receptor oye "Transcripción lista" (sin leer todo el texto salvo preferencia "leer transcripciones automáticamente"); el emisor oye "Nota enviada. Transcripción lista".
5. Si falla: texto "No se pudo transcribir" + botón "Reintentar"; el audio sigue disponible.
6. Quien recibe puede **leer en voz alta** la transcripción (TTS) o ver el original.

#### 6.4.3 Adjuntos
- **PDF:** ≤ 25 MB, vista previa de la primera página (miniatura generada en Edge Function) y descarga con URL firmada; nombre original visible; análisis antivirus antes de habilitar a terceros ("Verificando archivo…").
- **Fotos de obra:** compresión en cliente, EXIF de ubicación **eliminado por defecto** (opción explícita para conservarlo), `alt` automático opcional ("Foto adjunta por {nombre}") y campo para describirla; visor accesible con zoom y teclado.
- Mensajes con adjunto fallan de forma segura si el archivo no es válido (MIME real por *magic bytes*, no por extensión).

#### 6.4.4 Seguridad y privacidad
- Solo miembros leen (RLS en `messages`, `conversation_members`, storage por URL firmada); Realtime hereda RLS.
- Mensajería 1 a 1 limitada si el destinatario bloqueó o si **no** permite mensajes de desconocidos (ajuste: todos / solo con vínculo / nadie); límite de mensajes nuevos a desconocidos (anti-spam).
- Cifrado en tránsito y en reposo (Supabase); **no** E2E en v1 (declararlo en política; §12-P6).
- Retención: mensajes se conservan hasta que el usuario los elimine o cierre la cuenta; exportable.

#### 6.4.5 Componentes
`ConversationList`, `ChatThread` (`role="log"`), `MessageBubble`, `Composer` (texto + adjuntar + grabar + dictar), `VoiceMessage` (reproductor + `TranscriptView`), `AttachmentPreview`, `TypingIndicator`, `UnreadBadge`, `NewChatDialog`, `GroupSettings`.

#### 6.4.6 CA
- [ ] Dos usuarios intercambian texto, PDF, foto y nota de voz en tiempo real (< 1 s en red estable).
- [ ] La transcripción aparece **debajo** del audio en ambos clientes sin recargar y se anuncia con `aria-live`.
- [ ] Un tercero no puede leer mensajes ni descargar adjuntos (pruebas RLS + storage).
- [ ] Mensajes enviados sin conexión salen al reconectar **una sola vez**.
- [ ] El chat completo se opera con teclado; nuevos mensajes no mueven el foco.
- [ ] Un archivo marcado `infected` nunca se sirve.

#### 6.4.7 Checklist
- [ ] Migraciones `0006`, `0008` + RLS + publicación Realtime.
- [ ] RPC `start_direct_conversation`; triggers (`last_message_at`, notificaciones).
- [ ] `Composer`, `ChatThread`, suscripciones con *backoff* y reconexión.
- [ ] Pipeline de adjuntos (validación, antivirus, miniaturas, EXIF).
- [ ] Voz: grabación → STT → Realtime → UI + anuncios.
- [ ] Bloqueos, silencio, reportes; límites anti-spam.
- [ ] Cola offline + idempotencia; pruebas E2E con dos navegadores; a11y con lector de pantalla.

---

### 6.5 Módulo 5 — Grupos de Trabajo y Comunidad

**Rutas:** `/grupos` (explorar), `/grupos/nuevo`, `/grupos/[slug]` con pestañas **Muro · Eventos · Documentos · Miembros · Chat · Ajustes**.
**Tablas:** `groups`, `group_members`, `group_posts`, `group_comments`, `group_events`, `event_rsvps`, `group_documents`.

#### 6.5.1 Tipos y reglas
- **Visibilidad:** `open` (cualquiera ve el contenido y se une al instante) | `private` (se ve la ficha mínima; contenido solo miembros; ingreso por solicitud/invitación).
- **Ámbito:** región (departamento), universidad/entidad, especialidad, empresa, otro.
- Roles: `owner`, `moderator`, `member`. El creador es `owner`; transferencia de propiedad antes de salir.
- Reglas del grupo (texto), límite de miembros opcional, archivar (solo lectura).

#### 6.5.2 Flujos
1. **Crear grupo** (asistente: nombre, descripción, ámbito, visibilidad, reglas, portada con `alt`); `slug` único.
2. **Unirse:** abierto → `join_group`; privado → solicitud con nota → moderadores deciden (`decide_join`) → notificación.
3. **Muro:** publicar texto/fotos/PDF; comentarios; fijar publicación; reaccionar; reportar; moderación por moderadores del grupo. Publicar **por voz** (nota con transcripción).
4. **Eventos:** crear (título, descripción, fecha/hora en America/Bogota, lugar físico o enlace virtual, cupo), RSVP (Voy / Tal vez / No), **exportar a calendario (.ics)**, recordatorios por notificación 24 h y 1 h antes, cancelar con aviso; vista lista y calendario **con alternativa de lista** accesible.
5. **Repositorio de documentos técnicos:** subir (PDF, XLSX, DOCX; CAD según §12-P9), título, tipo (norma, plano, formato, memoria de cálculo, otro), etiquetas, versión; **casilla obligatoria de titularidad/derechos** ("Confirmo que puedo compartir este documento"); búsqueda y filtros por tipo/etiqueta; control de versiones simple (nueva versión reemplaza y conserva historial); contador de descargas; **reportar infracción de derechos de autor**.
6. **Chat del grupo:** conversación `kind='group'` ligada al grupo (Módulo 4), con membresía sincronizada por trigger.
7. **Gestión de miembros:** aprobar, promover, silenciar, expulsar/banear con motivo.

#### 6.5.3 Componentes
`GroupCard`, `GroupHeader`, `Wall` + `PostComposer`, `PostCard`, `EventList` + `EventCalendar` (con equivalente en lista), `RsvpButtons`, `DocumentLibrary`, `DocumentUploader`, `MemberTable`, `JoinRequestQueue`.

#### 6.5.4 CA
- [ ] Un no miembro no puede leer el muro, eventos ni documentos de un grupo **privado** (RLS), pero sí ve su ficha mínima.
- [ ] Unirse a grupo abierto es de 1 acción; privado genera solicitud visible para moderadores.
- [ ] No se puede subir documento sin confirmar derechos.
- [ ] El `.ics` exportado abre correctamente en calendarios con zona horaria correcta.
- [ ] El `owner` no puede abandonar sin transferir; contadores (`members_count`) consistentes por trigger.
- [ ] Calendario operable por teclado y con alternativa de lista.

#### 6.5.5 Checklist
- [ ] Migración `0009` + RLS + triggers (contadores, chat del grupo).
- [ ] CRUD de grupos, membresía y moderación.
- [ ] Muro con comentarios, adjuntos y voz.
- [ ] Eventos + RSVP + `.ics` + recordatorios (`pg_cron`).
- [ ] Repositorio + versiones + antivirus + reporte de derechos.
- [ ] Pruebas RLS (privado/abierto/ban) + E2E + a11y.

---

### 6.6 Módulo 6 — Foros Técnicos

**Rutas:** `/foros` (categorías), `/foros/[categoria]`, `/foros/[categoria]/nuevo`, `/foros/[categoria]/[hilo]`, `/foros/validadas` (respuestas técnicas validadas).
**Tablas:** `forum_categories`, `forum_threads`, `forum_posts`, `forum_validators`, `votes`, `reports`.

#### 6.6.1 Categorías (semilla `forum_categories`)
**Por normativa:** RETIE · RETILAP · CREG (regulación y tarifas) · NTC 2050 · NFPA 70E.
**Por área:** Puesta a tierra · Protecciones · Subestaciones · Solar fotovoltaica · Media y baja tensión · Automatización y control · Estudios eléctricos · Interventoría · General.
Cada categoría con descripción, guía de buenas preguntas y *etiquetas* sugeridas. *Contenido normativo:* se **referencia** (artículo, numeral, versión) sin copiar textos protegidos; campo `norm_refs` estructurado.

#### 6.6.2 Flujos
1. **Crear hilo:** categoría, título, descripción (Markdown restringido), etiquetas, **referencias normativas** (selector "Norma + artículo/numeral"), adjuntos (foto/PDF), **nota de voz transcrita** (la transcripción rellena el cuerpo editable; el audio se conserva si el autor lo decide). Detección de duplicados: al escribir el título se sugieren hilos similares (trigram).
2. **Responder:** texto o voz; respuestas anidadas hasta 2 niveles; citar; adjuntar.
3. **Votos:** ↑/↓ a hilos y respuestas (un voto por usuario; no se vota el propio contenido; el voto negativo requiere cuenta con ≥ N días/respuestas para frenar abuso — parámetro en §12-P5); `score` por trigger; orden por votos/recientes/validadas primero.
4. **Marca "Respuesta Técnica Validada"** (distintivo del módulo):
   - Solo la pueden otorgar **validadores** de esa categoría (`forum_validators`): profesionales con matrícula `verified`, designados por moderación según experiencia/especialidad. El validador **no** puede validar su propia respuesta.
   - Acción por RPC `validate_post(post_id, note)`: exige **nota de validación** breve (qué se verificó y contra qué norma/versión) y registra `validated_by`, `validated_at` y `audit_log`.
   - Presentación: sello con **icono + texto "Respuesta Técnica Validada" + nombre del validador y fecha**; la respuesta se ancla bajo la pregunta; el hilo muestra "Tiene respuesta validada".
   - Reversible (`unvalidate_post`) si cambia la norma o se detecta error; pérdida de matrícula vigente retira validaciones nuevas y marca las previas "Validada por un profesional cuya matrícula venció" (decisión §12-P5).
   - **Aviso legal visible:** las respuestas son orientación entre colegas; no sustituyen concepto técnico, diseño ni inspección certificada.
5. **Marcar como resuelto** (autor) independiente de la validación.
6. **Reportar**, cerrar/bloquear hilo (moderación), mover de categoría, fusionar duplicados.
7. **Suscribirse** a hilo/categoría; notificaciones por respuesta/validación.
8. **Voz:** grabar pregunta/respuesta → STT con glosario → texto editable; `ReadAloudButton` por respuesta; lectura del hilo completo.

#### 6.6.3 Componentes
`CategoryGrid`, `ThreadList`, `ThreadView`, `PostComposer` (texto/voz), `NormRefPicker`, `VoteButtons` (botones con `aria-pressed`, conteo anunciado "12 votos"), `ValidatedBadge`, `ValidationDialog`, `SimilarThreads`, `ThreadSubscribeButton`.

#### 6.6.4 CA
- [ ] Solo un validador de la categoría puede validar; el autor de la respuesta no puede (pruebas RPC/RLS).
- [ ] Cada validación muestra validador, fecha y nota; queda en `audit_log`.
- [ ] Un usuario solo tiene un voto por objetivo y no vota lo propio; los contadores coinciden tras alta/cambio/baja de voto.
- [ ] Una nota de voz de 60 s se transcribe con siglas correctas (`RETIE`, `kVA`, `puesta a tierra`) y el usuario puede editarla antes de publicar.
- [ ] Búsqueda "retie puesta tierra" devuelve hilos con "puesta a tierra" (FTS + trigram).
- [ ] El sello se entiende sin ver colores (texto + icono) y se lee correctamente en lector de pantalla.

#### 6.6.5 Checklist
- [ ] Migración `0010` + RLS + triggers (score, `answers_count`, `has_validated_answer`).
- [ ] RPC `validate_post`/`unvalidate_post`; gestión de `forum_validators` en admin.
- [ ] Páginas de categorías, hilos, composer con voz y referencias normativas.
- [ ] Votación + orden + paginación por cursor.
- [ ] Suscripciones y notificaciones; moderación (cerrar, mover, fusionar).
- [ ] Página `/foros/validadas` y aviso legal.
- [ ] E2E + a11y + pruebas del glosario con audios reales.

---

### 6.7 Módulo 7 — Noticias y Regulación

**Rutas:** `/noticias` (listado + filtros), `/noticias/[id]`, `/noticias/resumen-diario` (reproductor), `/admin/noticias` (curaduría/fuentes).
**Tablas:** `news_sources`, `news_articles`, `daily_digests`, `media_assets` (bucket `tts`).

#### 6.7.1 Fuentes y derechos
- Fuentes **oficiales y abiertas** priorizadas (entidades regulatorias y del sector: MinEnergía, CREG, UPME, XM, Superservicios, operadores, gremio, medios con licencia/RSS permitido). La lista final y sus condiciones de uso se confirman en §12-P3.
- Se almacena **título, enlace canónico, fuente, fecha y un resumen propio** (≤ 600 caracteres, generado por IA y revisado/ajustable por curador). **No** se copia el texto completo; siempre se enlaza a la fuente (ADR-09).
- Etiqueta de **Regulación** para resoluciones/circulares con referencia ("CREG 0XX de 20XX") sin reproducir su texto.

#### 6.7.2 Ingesta y curaduría
- Edge Function `news-ingest` (cada 30 min): lee RSS/API autorizadas, deduplica por `url`, clasifica **tema** (taxonomía fija: RETIE, RETILAP, CREG/tarifas, mercado y precios, renovables, transmisión y distribución, seguridad eléctrica, empleo y formación, tecnología) con clasificador LLM + reglas por palabras clave, genera `summary`, deja en `published` o en `draft` según confianza/fuente.
- Cola de curaduría (admin/moderador): aprobar, editar resumen/temas, ocultar, fijar destacada.
- Salvaguardas: la IA solo resume lo recuperado de la fuente; si no hay certeza, `draft` para revisión. Etiqueta **"Resumen generado automáticamente"** visible.

#### 6.7.3 Interfaz y filtros
- Filtros: **tema** (multi), fuente, rango de fechas, **solo regulación**, texto; orden por fecha; vista compacta y detallada.
- Detalle: título, fuente (enlace claro "Leer en la fuente (se abre en pestaña nueva)"), fecha, resumen, temas, `ReadAloudButton`, compartir (copiar enlace), reportar error.
- Suscripción por correo/Push a temas.

#### 6.7.4 Reproductor de audio integrado (TTS) y resumen diario
- **Resumen diario** (`daily_digests`): `pg_cron` 05:30 → selecciona las ~8–10 noticias más relevantes del día anterior (puntaje por tema/fuente/regulación), redacta un **guion hablado** de 3–5 min (apertura "Resumen del sector eléctrico, {fecha}", un párrafo por noticia con fuente, cierre), genera audio (§5.2), guarda `script` + `tts_media_id`, notifica a suscriptores.
- **Página del reproductor:** `AudioQueuePlayer` con lista de noticias del resumen (saltar entre ellas), controles grandes (≥ 56 px), velocidad, ±15 s, temporizador, Media Session, **guion visible** debajo con la frase actual resaltada (opcional), descarga del MP3 para escuchar sin conexión.
- **Modo manos libres:** "Escuchar todo" reproduce la cola completa (resumen + noticias seleccionadas por tema) de corrido; pausa automática ante llamada (evento de audio del SO); reanuda posición.
- Cada noticia tiene su propio audio bajo demanda (cacheado).

#### 6.7.5 Componentes
`NewsCard`, `NewsFilters`, `TopicChips`, `DigestPlayer`, `AudioQueuePlayer`, `ReadAloudButton`, `SourceLink`, `CurationQueue`.

#### 6.7.6 CA
- [ ] Una noticia nueva de la fuente aparece en ≤ 45 min, deduplicada, con tema y resumen propio.
- [ ] Ninguna noticia reproduce texto completo de terceros; todas enlazan a la fuente.
- [ ] El resumen diario existe cada día antes de las 06:00 (alerta si falla el job).
- [ ] El reproductor funciona con pantalla apagada, con controles de sistema y por teclado; tiene guion visible.
- [ ] Filtrar por "RETIE" + "últimos 30 días" funciona y anuncia el número de resultados.
- [ ] "Escuchar todo" no arranca solo; requiere gesto.

#### 6.7.7 Checklist
- [ ] Migración `0011`; semillas de fuentes (sin activarlas hasta confirmar licencias).
- [ ] Edge Functions `news-ingest`, `daily-digest`, `tts`; jobs `pg_cron` + alertas.
- [ ] Páginas, filtros, detalle, curaduría.
- [ ] `AudioQueuePlayer` + Media Session + guion; pruebas en iOS/Android reales.
- [ ] Suscripciones por tema; correos accesibles.
- [ ] E2E + a11y + medición de costos TTS.

---

### 6.8 Módulo 8 — Cursos y Capacitaciones

**Rutas:** `/cursos` (cartelera), `/cursos/[id]` (ficha), `/cursos/publicar`, `/cursos/mis-inscripciones`, `/cursos/administrar/[id]` (inscritos).
**Tablas:** `courses`, `course_enrollments`.

#### 6.8.1 Contenido y ficha técnica
Tipos: diplomado, taller, certificación, curso, seminario. Temas ejemplo: **NFPA 70E**, **trabajo en alturas**, **actualización RETIE**, RETILAP, puesta a tierra, protecciones, solar FV, PLC/SCADA.
Ficha técnica (campos): título, resumen, descripción, proveedor (entidad verificada o experto), instructores, **modalidad**, lugar/enlace, **fechas** (inicio/fin) y horario, **intensidad horaria**, **valor** (COP o "gratuito"/"a convenir"), requisitos previos, público objetivo, **temario por módulos** (`syllabus`), **entidad certificadora y vigencia del certificado** (texto informativo), cupo, fecha límite de inscripción, enlace externo si la inscripción es en el sitio del proveedor.
Por seguridad de la comunidad: para cursos de **certificación regulada** (p. ej. alturas) se muestra la advertencia "Verifica que el proveedor esté autorizado por la autoridad competente" y, si aplica, se pide al proveedor adjuntar su autorización (campo de evidencia; §12-P10).

#### 6.8.2 Flujos
1. **Publicar curso** (entidad verificada o experto con matrícula verificada): asistente con vista previa, voz disponible, guardado como borrador → `in_review` → `published` (revisión de moderación en v1).
2. **Explorar:** filtros por tipo, tema, modalidad, departamento/ciudad, fechas (próximos 30/60/90 días), precio (gratuito/pago), proveedor; vistas lista y **calendario** (con lista equivalente).
3. **Inscripción:** `internal` → `enroll_course` (en un clic con confirmación; control de cupo ⇒ `registered`/`waitlist`; cancelación; correo con detalles y `.ics`); `external` → botón "Inscribirme en el sitio del proveedor (se abre en pestaña nueva)" + registro de clic (sin datos personales extra).
4. **Panel del proveedor:** lista de inscritos (exportar CSV con consentimiento: solo nombre y contacto autorizados), cambiar estado (asistió/completó), mensaje masivo vía notificación, cerrar inscripción.
5. **Recordatorios:** 7 días, 24 h y 1 h antes (correo/Push), y alerta "quedan pocos cupos".
6. **Guardar** curso, **suscribirse** a temas, **reportar**.

#### 6.8.3 CA
- [ ] No se puede inscribir dos veces; al llenar el cupo pasa a lista de espera y se promueve al liberarse un cupo.
- [ ] La ficha muestra todos los campos con formato COP y fechas en español (America/Bogota).
- [ ] El proveedor solo ve inscritos de **sus** cursos (RLS) y solo los datos consentidos.
- [ ] Cursos `draft`/`in_review` no aparecen en la cartelera pública.
- [ ] `.ics` correcto y calendario con alternativa en lista.
- [ ] Enlaces externos indican que abren nueva pestaña y usan `rel="noopener noreferrer"`.

#### 6.8.4 Checklist
- [ ] Migración `0012` + RLS + triggers de cupo/lista de espera.
- [ ] Cartelera, ficha, asistente de publicación, panel de inscritos.
- [ ] RPC `enroll_course` transaccional (bloqueo de fila para cupos).
- [ ] Recordatorios (`pg_cron` + notificaciones) y `.ics`.
- [ ] Moderación de cursos; semillas de temas.
- [ ] E2E + a11y.

---

### 6.9 Módulo 9 — Publicidad B2B Segmentada (`<SponsoredCard />`)

**Rutas:** `/anunciar` (información), `/anunciantes` (panel: campañas, creativos, métricas), `/moderacion/anuncios` (revisión).
**Tablas:** `advertisers`, `ad_campaigns`, `ad_creatives`, `ad_placements`, `ad_targets`, `ad_stats_daily`.

#### 6.9.1 Principios (no negociables)
1. **No invasiva:** solo tarjetas estáticas en espacios definidos; **sin pop-ups, interstitials, autoplay, video ni sonido, sin carruseles ni animación**, sin saltos de diseño (reservar altura) y sin interrumpir flujos críticos (chat, formularios, voz, reproductor).
2. **Claramente etiquetada:** la etiqueta **"Patrocinado"** es texto real, visible, de ≥ 14 px y contraste ≥ 7:1, ubicada al inicio de la tarjeta junto al nombre del anunciante; no se puede ocultar por CSS de campaña.
3. **Accesible:** `<aside aria-label="Contenido patrocinado">`, imagen con `alt` obligatorio, enlace con nombre descriptivo ("Patrocinado: {sponsor} — {CTA}"), foco visible, objetivo ≥ 48 px, orden DOM después del contenido principal relevante, **sin captura de foco**, sin trucos que se confundan con contenido editorial.
4. **Privada:** sin trackers de terceros ni cookies publicitarias; segmentación por **contexto** (especialidad de la página, departamento, nivel profesional declarado) evaluada en servidor; las métricas son **agregados diarios** sin ID de usuario.
5. **Honesta:** el anunciante es una entidad verificada; los anuncios pasan por revisión (afirmaciones técnicas/comparativas, cumplimiento de la Ley 1480).

#### 6.9.2 Componente `<SponsoredCard />` (contrato)
```tsx
type SponsoredCardProps = {
  creativeId: string
  sponsorName: string        // "ABB Colombia" (ejemplo)
  headline: string           // ≤ 60 caracteres
  body: string               // ≤ 140 caracteres
  imageUrl?: string; imageAlt?: string   // alt obligatorio si hay imagen
  ctaLabel: string           // ≤ 24 caracteres, verbo claro ("Ver catálogo")
  ctaUrl: string             // https, se abre en misma pestaña salvo configuración; rel="sponsored noopener noreferrer"
  placement: 'directory-inline'|'listings-inline'|'news-sidebar'|'courses-inline'|'forum-category-footer'
}
```
Render: `aside` con borde sólido 2 px + fondo `--sponsor-bg`; fila superior con **"Patrocinado"** (texto + icono de etiqueta) y `sponsorName`; título (`h3`/`p` según jerarquía, nunca `h1/h2` para no alterar el esquema del documento); cuerpo; CTA como enlace-botón. `prefers-reduced-motion` irrelevante porque **no hay animación**. Tests visuales y axe a cada variante, incluido modo Campo y alto contraste forzado.

#### 6.9.3 Ubicaciones (`ad_placements`) y límites
`directory-inline` (cada 8 resultados, máx. 1 por página), `listings-inline` (máx. 1), `news-sidebar` (lateral escritorio / tras 3 noticias en móvil, máx. 1), `courses-inline` (máx. 1), `forum-category-footer` (máx. 1, nunca dentro de un hilo). **Nunca** en: mensajería, formularios de registro/publicación, reproductor, páginas de moderación, ni a menores de contexto sensible.
Frecuencia: ≤ 1 anuncio por vista; el mismo creativo ≤ 3 veces/sesión/día (control en cookie propia de rotación, sin ID persistente) .

#### 6.9.4 Segmentación (`ad_targets`)
Por `specialty_ids` (contexto de la página o del perfil si el usuario consintió "personalización"), `department_codes`, `levels`; sin segmentación sensible. `get_sponsored(placement, ctx)` escoge entre campañas `active` y vigentes por **rotación ponderada** respetando topes diarios (`daily_cap_impressions`), registra solo agregados vía `record_ad_event` (deduplicado por ventana de sesión para no inflar métricas).

#### 6.9.5 Flujo comercial (v1 manual)
1. Entidad verificada solicita cuenta de anunciante → admin aprueba (`advertisers`).
2. Crea campaña (fechas, ubicaciones, segmentos) y creativos; valida límites de caracteres y `alt`.
3. Estado `in_review` → revisión de contenido y de afirmaciones → `approved` → activa por fechas.
4. Panel con impresiones, clics y CTR por creativo/ubicación/día; exportar CSV.
5. Facturación **fuera** de la plataforma (`billing_ref`) en v1 (§12-P11).

#### 6.9.6 CA
- [ ] Toda tarjeta renderiza "Patrocinado" como texto accesible; imposible publicar un creativo sin `alt` (si hay imagen) o con `cta_url` no HTTPS.
- [ ] axe sin violaciones en cada ubicación y tema; contraste ≥ 7:1 en etiqueta; objetivos ≥ 48 px.
- [ ] Ninguna animación, autoplay, ni *layout shift* (CLS ≈ 0 por la tarjeta).
- [ ] No hay cookies/trackers de terceros (verificado con auditoría de red).
- [ ] Métricas agregadas coinciden con eventos reales ±2 % (prueba de carga) y no contienen ID de usuario.
- [ ] Un anunciante solo ve sus campañas (RLS).

#### 6.9.7 Checklist
- [ ] Migración `0013` + RLS + semillas de `ad_placements`.
- [ ] `SponsoredCard` + variantes + pruebas visuales/a11y.
- [ ] RPC `get_sponsored`, `record_ad_event` + rollup horario.
- [ ] Panel de anunciante, cola de revisión, límites de frecuencia.
- [ ] Integración en directorio, bolsa, noticias, cursos y foros.
- [ ] Política de publicidad publicada (criterios, prohibiciones, reclamos).

---

## 7. Rendimiento, observabilidad y operación

| Tema | Meta / decisión |
|---|---|
| Web Vitals (móvil 4G, gama media) | LCP < 2,5 s · INP < 200 ms · CLS < 0,1 |
| Estrategia de render | RSC + ISR (`revalidate` + `revalidateTag`) en directorios, noticias, cursos; dinámico en chat/bolsa personalizada |
| Datos | Paginación por *cursor*; índices GIN/trigram ya definidos; `EXPLAIN` de las 10 consultas más frecuentes antes de lanzar; `pg_stat_statements` activo |
| Errores | Sentry (sin PII, `beforeSend` filtra transcripciones, mensajes y correos) |
| Logs | Estructurados (JSON), nivel por entorno; correlación `request_id` |
| Salud | `/api/health` (BD, Storage, proveedor STT/TTS); alertas para jobs fallidos (`news-ingest`, `daily-digest`, `purge-voice`) |
| Costos | Panel interno: minutos STT, caracteres TTS, tokens LLM, almacenamiento; **tope mensual** con *kill switch* por proveedor (degrada a TTS del navegador / solo texto) |
| Respaldo | Backup diario + PITR; prueba de restauración trimestral; exportación de buckets críticos |
| Estado de servicio | Página de estado simple y aviso de mantenimiento accesible |

---

## 8. Estrategia de pruebas

| Nivel | Herramientas | Qué cubre | Umbral |
|---|---|---|---|
| Unitarias | Vitest | validadores (matrícula, NIT), `postprocess` del glosario, `prepareForSpeech`, utilidades de fecha/COP | ≥ 85 % en `lib/validators` y `lib/voice` |
| Base de datos | pgTAP + `supabase test db` | RLS por tabla y rol, CHECKs, triggers, RPC | 100 % de tablas con casos positivo/negativo |
| Integración | Vitest + Supabase local | Server Actions, Route Handlers (`/api/stt`, `/api/voice/extract`) con proveedores *mock* | rutas críticas |
| E2E | Playwright (Chromium, Firefox, WebKit; móvil emulado) | flujos de §6 por módulo | todos los CA |
| Accesibilidad automática | `@axe-core/playwright` en cada ruta y estado (modales, errores, tema Campo, `forced-colors`) | WCAG 2.2 AA | **0** violaciones serias/críticas; falla el CI |
| Accesibilidad manual | NVDA, VoiceOver iOS/macOS, TalkBack, solo teclado, zoom 200/400 %, a pleno sol | experiencia real | informe por módulo en `docs/a11y/` |
| Voz | Conjunto de oro (≥ 200 frases/audios) | WER y acierto de siglas | ≥ 95 % siglas; regresión bloquea PR |
| Rendimiento | Lighthouse CI + k6 (carga de chat/Realtime y anuncios) | presupuesto JS, Web Vitals, 500 usuarios concurrentes de chat | según §7 |
| Seguridad | `npm audit`, Semgrep, OWASP ZAP baseline, revisión de políticas RLS | inyección, XSS, IDOR, subidas | sin hallazgos altos |
| Usabilidad | 5–8 usuarios reales (≥ 2 con tecnología de asistencia; técnicos de campo) | tareas clave: registrarse, postular, dictar, enviar nota de voz, escuchar resumen | ≥ 90 % de éxito sin ayuda |

Regla: **ningún PR se fusiona** con tests de a11y, tipos, lint (`jsx-a11y` en modo estricto) o pruebas RLS fallando.

---

## 9. CI/CD y flujo de trabajo

1. Ramas: `main` (producción), `develop` (staging), `feat/*`. PR con plantilla (descripción, CA cubiertos, capturas con tema Campo, checklist a11y).
2. GitHub Actions: instalar → `tsc --noEmit` → ESLint → Vitest → `supabase db reset` + pgTAP → build → Playwright + axe → Lighthouse CI → *preview deploy*.
3. Migraciones: revisión obligatoria; nunca editar una migración ya aplicada en `main` (se agrega otra); `supabase gen types` verificado en CI.
4. Despliegue: `develop` → staging automático; `main` → producción con aprobación manual; *rollback* documentado (revertir despliegue + migración inversa preparada para cambios destructivos).
5. Dependabot/Renovate semanal; *lockfile* obligatorio; versiones fijadas en producción.
6. Convenciones: Conventional Commits, `CODEOWNERS` (seguridad y a11y requieren revisor), `CONTRIBUTING.md` con guía de accesibilidad.

---

## 10. CHECKLIST MAESTRO (orden de ejecución)

> Marca `[x]` solo cuando se cumplan los CA del bloque y la DoD (§11). Cada fase termina con una **demo + auditoría a11y** del alcance entregado.

### Fase 0 — Fundamentos del proyecto
- [ ] Crear rama `feat/next-migration`; inicializar Next.js (App Router, TS estricto, Tailwind, `src/`, alias `@/*`) fusionando con el `package.json` existente (§2.9).
- [ ] Instalar y configurar shadcn/ui, `eslint-plugin-jsx-a11y`, Prettier, Husky + lint-staged, Vitest, Playwright + axe.
- [ ] `env.ts` con Zod + `.env.example`; Supabase CLI local (`supabase init`, `config.toml`, región y *auth* correos en español).
- [ ] Fuentes con `next/font`; tokens CSS de §5.3 (claro, oscuro, **Campo**, `forced-colors`) + script de verificación de contraste en CI.
- [ ] Layout base: skip links, landmarks, `LiveRegion`, gestión de foco en navegación, `ThemeProvider` con preferencias.
- [ ] Auditoría de componentes shadcn iniciales (§5.4) → `docs/a11y/components.md`.
- [ ] Pipeline CI (§9) verde con una página de ejemplo.
- [ ] Headers de seguridad + CSP con *nonce* + `middleware.ts`.

### Fase 1 — Datos, identidad y transversales de voz
- [ ] Migraciones `0001`–`0005` (+ `0004` consentimientos) y semillas DANE, especialidades, `license_formats`, glosario inicial.
- [ ] Helpers RLS (`0015`) y políticas base (`0016`) de `profiles`, `professionals`, `entities` + **pgTAP**.
- [ ] Auth completa (registro, ingreso, magic link, recuperación, verificación de correo, Turnstile) + onboarding de 4 pasos (§4.2) + consentimientos.
- [ ] `/cuenta/accesibilidad` (tema, escala, movimiento, voz, atajos) persistida en `profiles.accessibility_prefs`.
- [ ] Media: `0006`, buckets y políticas de Storage (§3.9), pipeline de subida + antivirus + `media_assets`.
- [ ] **Voz base:** `VoiceRecorder`, negociación de MIME, `/api/stt` (Deepgram + fallback Whisper), `transcripts`, `postprocess` con glosario, `TranscriptView`, anuncios `aria-live` + **conjunto de oro inicial** (§5.1).
- [ ] **TTS base:** `ReadAloudButton`, `prepareForSpeech`, `/api/tts` con caché, fallback `speechSynthesis`.
- [ ] Rate limiting (Upstash), auditoría (`audit_log`), notificaciones in-app mínimas.
- [ ] Generar `database.types.ts` y fijar tipos en CI.

### Fase 2 — Módulos 1 y 2: Directorios
- [ ] **M1 Profesionales** completo (§6.1.7): validador de matrícula + pruebas, registro/edición, listado con filtros, perfil, verificación en `/moderacion`, expiración, correos.
- [ ] **M2 Entidades** completo (§6.2.6): registro, evidencia, verificación (incl. ONAC), administración de miembros, vigencias.
- [ ] Panel de moderación v1 (colas de matrículas y entidades).
- [ ] Auditoría a11y + prueba con lector de pantalla de ambos directorios.

### Fase 3 — Módulo 3: Bolsa de Oferta y Demanda
- [ ] Migración `0007` + RLS + pgTAP.
- [ ] Asistente de publicación por tipo + **llenado por voz** (`/api/voice/extract`) con pantalla de revisión.
- [ ] Exploración con filtros, búsqueda guardada y alertas; "Postularme con mi perfil" en un clic; gestión de postulantes; "Solicitar cotización".
- [ ] Expiración/renovación, moderación y reportes. E2E del ciclo completo.

### Fase 4 — Módulo 4: Mensajería en tiempo real
- [ ] Migraciones `0008` + Realtime + RLS + RPC `start_direct_conversation`.
- [ ] Chat 1 a 1 y grupal, adjuntos (PDF/foto), **notas de voz con transcripción bajo el audio**, estados y cola offline idempotente.
- [ ] Bloqueos, silencio, reportes, límites anti-spam. Pruebas con dos clientes + a11y de `role="log"`.

### Fase 5 — Módulo 5: Grupos y comunidad
- [ ] Migración `0009` + RLS (abierto/privado) + triggers y chat del grupo.
- [ ] Muro, eventos (RSVP, `.ics`, recordatorios), repositorio de documentos con derechos y versiones, gestión de miembros.

### Fase 6 — Módulo 6: Foros técnicos
- [ ] Migración `0010` + RLS + triggers de votos; semilla de categorías.
- [ ] Hilos y respuestas con voz, referencias normativas, votos, suscripciones, moderación.
- [ ] Designación de validadores + **"Respuesta Técnica Validada"** (RPC, sello, auditoría) + `/foros/validadas`.

### Fase 7 — Módulo 7: Noticias y regulación
- [ ] Confirmar fuentes y licencias (§12-P3); migración `0011`.
- [ ] Ingesta, clasificación, resúmenes, curaduría; listado con filtros por tema.
- [ ] **Resumen diario** + `AudioQueuePlayer` (manos libres, Media Session, guion visible) + audios por noticia.

### Fase 8 — Módulos 8 y 9: Cursos y publicidad
- [ ] **M8** (§6.8.4): migración `0012`, cartelera, ficha, inscripción con cupos/lista de espera, panel del proveedor, recordatorios y `.ics`.
- [ ] **M9** (§6.9.7): migración `0013`, `SponsoredCard`, `get_sponsored`/`record_ad_event`, panel de anunciantes, revisión, integración en ubicaciones.

### Fase 9 — Endurecimiento y cumplimiento
- [ ] Auditoría de seguridad completa (RLS, subidas, XSS, IDOR, CSP) y pruebas de penetración básicas.
- [ ] **Auditoría WCAG 2.2 AA formal** (automática + manual + usuarios con tecnología de asistencia) y corrección de todo hallazgo serio/crítico; informe publicado (declaración de accesibilidad).
- [ ] Rendimiento (Lighthouse, carga k6 de Realtime), optimización de consultas.
- [ ] PWA/offline verificado en dispositivos reales (campo, sol, señal intermitente).
- [ ] Habeas data: política, exportar/eliminar cuenta, registro de consentimientos, procedimiento de incidentes (§5.7).
- [ ] Copias de seguridad + **prueba de restauración**; monitoreo, alertas y *kill switches* de costo.
- [ ] Documentación: `README`, `docs/arquitectura.md`, `docs/a11y/`, `docs/runbooks/` (verificación, moderación, jobs, incidentes), guía de contenido.

### Fase 10 — Lanzamiento
- [ ] Piloto cerrado (≈ 50 usuarios: FET, ACIEM, técnicos de campo) con encuesta y sesión de feedback.
- [ ] Correcciones del piloto; semillas finales (entidades reales sin marcar verificadas hasta revisar evidencia).
- [ ] Reemplazar patrones **provisionales** de matrícula por los oficiales (§12-P1).
- [ ] Lanzamiento escalonado; tablero de métricas (§1.3); plan de soporte y moderación 7 días.

---

## 11. Definición de Terminado (DoD) — aplica a cada tarea

1. Cumple sus **CA** y no rompe CA previos (E2E verde).
2. Tipado estricto sin `any` injustificados; sin advertencias de ESLint (`jsx-a11y` incluido).
3. **RLS y pgTAP** para toda tabla/RPC nuevas o modificadas; migración aplicada desde cero (`db reset`).
4. **a11y:** axe sin violaciones serias/críticas en todos los temas; navegable solo con teclado; foco visible; objetivos ≥ 48 px; anuncios `aria-live` donde corresponde; revisado con al menos un lector de pantalla.
5. Contraste dentro de los umbrales del §5.3 (verificación automática).
6. Funciona en móvil de gama media (Chrome Android y Safari iOS) y con señal intermitente cuando aplica.
7. Sin secretos en el cliente; entradas validadas con Zod **y** en BD; salidas sanitizadas.
8. Datos personales/voz conforme a §5.1.6 y §5.7; sin PII en logs.
9. Textos en español claro (nivel de lectura comprensible), sin jerga innecesaria; cifras en COP y fechas en America/Bogota.
10. Documentación actualizada (README/ADR/runbook) y casilla marcada en este archivo.

---

## 12. Pendientes de gestión y decisiones abiertas (explícitos — requieren a una persona, no código)

| ID | Pendiente | Dueño sugerido | Bloquea | Fecha límite sugerida |
|---|---|---|---|---|
| **P1** | Confirmar **formatos oficiales y vigentes** de numeración de matrícula de **COPNIA** y **CONTE** y el organismo competente para **tecnólogos**; obtener canal oficial de consulta de vigencia (y, si existe, API/convenio). Hasta entonces rigen los patrones provisionales (§6.1.3) | Dirección + asesor jurídico | Lanzamiento (no el desarrollo) | Antes de Fase 10 |
| **P2** | Definir SLA y responsables de **verificación** (matrículas, entidades, anuncios), plantillas de respuesta y horario | Dirección / moderación | Fase 2 | Inicio de Fase 2 |
| **P3** | Lista final de **fuentes de noticias** y confirmación de sus términos de uso/RSS; criterios de curaduría | Dirección / editor | Fase 7 | Inicio de Fase 7 |
| **P4** | Selección y contratación de proveedores **STT/TTS/LLM** (Deepgram, OpenAI, Azure, Anthropic): cláusulas de no retención/no entrenamiento, región, presupuesto mensual y topes | Dirección + TI | Fase 1 | Antes de Fase 1 |
| **P5** | Políticas de comunidad: umbrales de voto negativo, criterios para designar **validadores**, manejo de validaciones cuando vence la matrícula, reglas de conducta | Moderación / ACIEM-FET (si hay convenio) | Fase 6 | Inicio de Fase 6 |
| **P6** | **Asesoría jurídica:** política de tratamiento de datos (Ley 1581), términos y condiciones, política de publicidad, procedimiento de incidentes (SIC), mensajería sin cifrado E2E en v1, revisión de referencias normativas (RETIE Res. 40117/2024 y demás) | Asesor jurídico | Fase 9 | Antes del piloto |
| **P7** | **Glosario:** recopilar con técnicos de campo siglas, jerga regional y pronunciaciones (insumo para el conjunto de oro de voz) | Equipo técnico FET/INGELEC | Fase 1 | Continuo |
| **P8** | Confirmar la lectura de **"Oferta" vs "Demanda"** en la bolsa (§6.3) con usuarios reales; ajustar etiquetas si es necesario | Producto | Fase 3 | Inicio de Fase 3 |
| **P9** | Formatos permitidos en el repositorio (¿DWG/DXF?) y política de derechos/antivirus para archivos de ingeniería | TI + jurídico | Fase 5 | Inicio de Fase 5 |
| **P10** | Para cursos de certificación regulada (alturas, etc.): exigir autorización del proveedor ante la autoridad competente y definir qué evidencia se pide | Jurídico / moderación | Fase 8 | Inicio de Fase 8 |
| **P11** | Modelo comercial de publicidad (tarifas, facturación, contratos con anunciantes) y de cursos destacados | Dirección comercial | Fase 8 | Inicio de Fase 8 |
| **P12** | Nombre final de marca/dominio (provisional: "Comunidad Eléctrica FET"), identidad visual (logo) y dominio de correo transaccional (SPF/DKIM/DMARC) | Dirección | Fase 0–1 | Fase 1 |
| **P13** | Acuerdos institucionales (FET, ACIEM, Electrohuila, etc.) para sembrar y verificar entidades; **ninguna entidad se muestra como "aliada" sin autorización escrita** | Dirección | Fase 2 | Fase 2 |
| **P14** | Presupuesto de infraestructura (plan Supabase Pro, hosting, Sentry, Upstash, correo) y responsable de soporte técnico posterior al lanzamiento | Dirección | Fase 0 | Fase 0 |

---

## 13. Registro de riesgos

| Riesgo | Prob. | Impacto | Mitigación |
|---|---|---|---|
| Formatos de matrícula mal definidos → rechazo de legítimos | Alta | Alto | Patrones permisivos + verificación humana + P1 |
| Transcripción deficiente con jerga/ruido de obra | Media | Alto | Glosario en BD, `keyterm`, fallback Whisper, edición manual, conjunto de oro, captura con reducción de ruido |
| Costos de STT/TTS/LLM se disparan | Media | Medio | Caché TTS, retención corta, límites por usuario, *kill switch*, dictados cortos |
| Fuga de datos por RLS mal escrita | Baja | Crítico | pgTAP obligatorio, revisión de políticas, `force row level security`, pruebas de IDOR |
| Contenido protegido por derechos (noticias, normas, documentos) | Media | Alto | Solo resúmenes propios + enlace; casilla de derechos; flujo de reporte y retiro |
| Suplantación de profesionales/entidades | Media | Alto | Verificación humana con evidencia, reportes prioritarios, insignias con fecha |
| Spam/abuso en bolsa y mensajería | Alta | Medio | Rate limit, reputación, moderación, bloqueos, filtros |
| Incumplimiento de accesibilidad por regresiones | Media | Alto | axe en CI, `jsx-a11y`, auditoría de componentes, pruebas manuales por módulo |
| Conectividad pobre en campo | Alta | Medio | PWA, cola offline idempotente, compresión, borradores locales |
| Deriva de alcance (9 módulos) | Alta | Medio | Fases con demo y DoD; v1 sin pagos, sin llamadas, sin app nativa |

---

## 14. Anexo A — Glosario técnico del proyecto
**AGPE** autogenerador a pequeña escala · **CREG** Comisión de Regulación de Energía y Gas · **CONTE** Consejo Nacional de Técnicos Electricistas · **COPNIA** Consejo Profesional Nacional de Ingeniería · **DANE** código geográfico oficial · **ONAC** Organismo Nacional de Acreditación de Colombia · **RETIE** Reglamento Técnico de Instalaciones Eléctricas · **RETILAP** Reglamento Técnico de Iluminación y Alumbrado Público · **RLS** *Row Level Security* · **STT/TTS** voz a texto / texto a voz · **WCAG** Pautas de Accesibilidad para el Contenido Web · **WER** tasa de error de palabras.

## 15. Anexo B — Primer prompt sugerido para iniciar la construcción en Claude Code
> *"Lee `PLAN.md` completo. Ejecuta la **Fase 0** del §10 en la rama `feat/next-migration`, sin eliminar aún el andamiaje Vite existente. Al terminar cada casilla, márcala en `PLAN.md` y muéstrame el resultado de `tsc`, ESLint y los tests antes de pasar a la siguiente. No avances a la Fase 1 sin mi aprobación. Respeta §5.3–§5.5 y la DoD (§11) en cada cambio, y deja anotado en §12 cualquier decisión que dependa de una persona."*

*— Fin de PLAN.md —*
