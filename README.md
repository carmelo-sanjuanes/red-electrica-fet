# Comunidad Eléctrica FET

Comunidad web del sector eléctrico colombiano: conecta a estudiantes, egresados, docentes, empresas y contratistas de
Ingeniería Eléctrica de la FET con empleo, servicios, conocimiento técnico y capacitación. Está pensada para usarse
**en campo** (sol directo, guantes, conectividad intermitente) y por personas con discapacidad visual, motriz o auditiva.

> Fuente de verdad del producto: [`PLAN.md`](./PLAN.md). Este repositorio es la versión 1 sobre Vite + React + Express;
> la hoja de ruta contempla la migración a Supabase (ver [Hoja de ruta](#hoja-de-ruta)).

## Módulos

| Módulo                     | Qué permite                                                                     |
| -------------------------- | ------------------------------------------------------------------------------- |
| Noticias y actualizaciones | Publicaciones de la comunidad, anuncios FET, regulación (RETIE / CREG), eventos |
| Mensajes y chat            | Canales temáticos y mensajes directos 1 a 1                                     |
| Empleos, oferta y demanda  | Bolsa bidireccional: vacantes, servicios ofrecidos y servicios solicitados      |
| Cursos y formación         | RETIE, NTC 2050, fotovoltaica, AutoCAD Electrical, PLC / SCADA                  |
| Directorio de miembros     | Búsqueda de profesionales, empresas y contratistas por rol                      |
| Aliados (publicidad B2B)   | Avisos de proveedores, software y eventos, siempre etiquetados como patrocinio  |

## Stack

- **Cliente:** React 19 + TypeScript (estricto) + Vite 6, iconos `lucide-react`, fuentes Inter y Plus Jakarta Sans
  **autoalojadas** con `@fontsource` (sin peticiones a terceros).
- **API:** Node.js + Express 4 (`server/`), `helmet`, `express-rate-limit`, validación con `zod`, SQLite
  (`better-sqlite3`).
- **Calidad:** ESLint 9 (typescript-eslint, react-hooks, jsx-a11y estricto), Prettier, Vitest + Testing Library,
  Playwright + axe-core, verificación de contraste de tokens.

## Requisitos

- Node.js **22 o superior** y npm 10+.
- Para E2E: Chromium de Playwright (`npx playwright install chromium`).

## Instalación y desarrollo

```bash
npm ci            # instala exactamente lo del package-lock.json
cp .env.example .env
npm run dev       # API en http://localhost:3001 y cliente Vite en http://localhost:5173 (proxy /api)
```

### Datos de ejemplo (opcional)

Por defecto la app arranca **vacía**: sin miembros, publicaciones, empleos ni cursos (solo los canales del chat).
Si ya tenías una base con ejemplos, borra `server/data/red-electrica.sqlite` y vuelve a arrancar.
Para cargar los datos de ejemplo (útil para probar), arranca con `EXAMPLE_DATA=1`
(en PowerShell: `$env:EXAMPLE_DATA="1"; npm run dev`). Las pruebas e2e los usan siempre.

La base de ejemplo incluye miembros de ejemplo de cada rol (estudiante, egresado, docente, empresa, contratista), por
ejemplo `carmelo.ruiz@fet.edu.co` (estudiante) o `cmendoza@fet.edu.co` (docente). Todos los miembros semilla usan la
contraseña demo **`FET-demo-2026`**. Es solo para desarrollo: nunca la uses en un despliegue público.

### Demo publicada en GitHub Pages

El flujo `.github/workflows/pages.yml` publica la app en `https://<usuario>.github.io/red-electrica-fet/` en cada push a
`main`. Como GitHub Pages solo sirve archivos estáticos, ese build (`VITE_DEMO=1`) incluye la propia API de `server/`
ejecutándose en el navegador: las mismas rutas y consultas, sobre SQLite compilado a WebAssembly (`sql.js`), con
sustitutos de los módulos de Node en `demo/shims/`. La versión publicada **arranca vacía**: sin miembros, publicaciones,
empleos, cursos, anuncios ni hilos de ejemplo, y sin cuentas de prueba (solo existen los canales temáticos del chat).
Cada visitante crea su propia cuenta y sus datos se guardan solo en su navegador: lo que publica no lo ven los demás. Para una comunidad real con datos compartidos hace falta
desplegar el servidor Express (o migrar a Supabase, ver la hoja de ruta).

Activación (una sola vez): Settings → Pages → Build and deployment → Source: **GitHub Actions**.

## Scripts

| Script                   | Descripción                                                               |
| ------------------------ | ------------------------------------------------------------------------- |
| `npm run dev`            | API + cliente en modo desarrollo                                          |
| `npm run build`          | Verificación de tipos y build de producción en `dist/`                    |
| `npm start`              | Servidor Express (sirve la API y `dist/`)                                 |
| `npm run preview`        | Vista previa del build con Vite                                           |
| `npm run typecheck`      | `tsc --noEmit` del cliente y de los archivos de configuración / E2E       |
| `npm run lint`           | ESLint (`lint:fix` corrige lo automático)                                 |
| `npm run format`         | Prettier (`format:check` solo verifica)                                   |
| `npm test`               | Vitest: proyectos `server` (Node) y `client` (jsdom)                      |
| `npm run test:watch`     | Vitest en modo observación                                                |
| `npm run test:e2e`       | Playwright + axe (levanta la app en el puerto 4173 con una BD temporal)   |
| `npm run check:contrast` | Calcula el contraste WCAG de los tokens de `src/styles/theme.css`         |
| `npm run verify`         | typecheck + lint + test + check:contrast (lo mínimo antes de abrir un PR) |

## Estructura de carpetas

```
.
├── .github/              CI (GitHub Actions), Dependabot y plantilla de PR
├── docs/
│   ├── API.md            Contrato de la API REST
│   └── a11y/             Lista de verificación manual WCAG 2.2 AA
├── e2e/                  Pruebas Playwright (smoke, axe) y utilidades
├── public/               Archivos estáticos (favicon)
├── scripts/              Herramientas de calidad (check-contrast.mjs)
├── server/               API Express, acceso a datos, seguridad y semilla
├── src/
│   ├── components/       Vistas y componentes de la interfaz
│   ├── styles/theme.css  Tokens de diseño y estilos globales
│   ├── test/setup.ts     Configuración de Vitest (jest-dom)
│   ├── types/            Tipos compartidos del dominio
│   ├── App.tsx
│   └── main.tsx
├── tests/server/         Pruebas de la API (Vitest + supertest)
├── PLAN.md               Plan maestro del producto
└── *.config.*            ESLint, Vite, Vitest, Playwright, Prettier
```

## Pruebas

- **Unitarias / componentes:** `npx vitest run --project client` (jsdom + Testing Library + jest-dom).
- **API:** `npx vitest run --project server` (Node + supertest contra la app Express).
- **E2E y accesibilidad:** `npm run test:e2e`. La configuración compila el cliente, arranca `node server/index.js` con
  `PORT=4173`, `NODE_ENV=test` y `DB_PATH` en un directorio temporal, y ejecuta Chromium de escritorio y móvil
  (Pixel 7). Cada vista se analiza con axe (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`); usa
  `expectNoA11yViolations(page)` de `e2e/helpers.ts` en las pruebas nuevas.
  - `E2E_SKIP_BUILD=1` reutiliza un `dist/` ya compilado; `E2E_BASE_URL=https://…` prueba contra un servidor existente.
- **Contraste:** `npm run check:contrast` falla (código 1) si un par de tokens baja de 4,5:1 (texto) o 3:1 (texto
  grande y componentes de interfaz). Los pares se declaran en `scripts/check-contrast.mjs`.

## Despliegue

```bash
npm ci
npm run build
NODE_ENV=production PORT=3001 DB_PATH=/var/lib/rfet/rfet.sqlite TRUST_PROXY=1 npm start
```

| Variable        | Uso                                                                           | Valor por defecto  |
| --------------- | ----------------------------------------------------------------------------- | ------------------ |
| `PORT`          | Puerto HTTP de Express                                                        | `3001`             |
| `DB_PATH`       | Ruta del archivo SQLite (fuera del repositorio, con copias de respaldo)       | ver `.env.example` |
| `NODE_ENV`      | `production` activa los ajustes de seguridad y sirve `dist/`                  | `development`      |
| `TRUST_PROXY`   | Saltos de proxy confiables (p. ej. `1` detrás de Nginx); nunca `true`         | sin definir        |
| `EXAMPLE_DATA`  | `1` carga los datos de ejemplo de `server/data/db.json` si la base está vacía | sin definir        |
| `DEMO_ACCOUNTS` | `1` habilita la contraseña demo de los miembros semilla en producción         | sin definir        |

En producción la cookie de sesión lleva `Secure` y se envía HSTS automáticamente. `npm start` lee `.env` si existe.

Coloca la aplicación detrás de un proxy inverso con HTTPS (TLS 1.2+), y respalda el archivo de `DB_PATH` a diario.

## Seguridad y privacidad

- Cumplimiento de la **Ley 1581 de 2012** (habeas data) y el Decreto 1377 de 2013: finalidad explícita, consentimiento
  previo, minimización de datos, derechos de consulta, actualización y supresión, y política de tratamiento visible.
- Sin servicios de terceros en el navegador: fuentes autoalojadas, sin analítica con datos personales ni rastreadores
  publicitarios; esto permite una CSP `default-src 'self'`.
- Cabeceras de seguridad con `helmet`, límite de peticiones, validación de entrada con `zod` en el borde de la API,
  cookies de sesión `HttpOnly` y `SameSite`.
- Los secretos viven en variables de entorno (`.env`, nunca en el repositorio). Reporta vulnerabilidades en privado
  al equipo mantenedor, no en issues públicas.

## Accesibilidad

El objetivo es **WCAG 2.2 nivel AA** como piso (PLAN.md §5.3–§5.5): navegación completa por teclado, enlace "Saltar al
contenido", landmarks, foco visible, objetivos táctiles de al menos 48 × 48 px, contraste verificado en CI, estados
con icono y texto (nunca solo color) y anuncios `aria-live`. Controles automáticos: `eslint-plugin-jsx-a11y` (estricto),
axe en Playwright y `check:contrast`. Revisión manual: [`docs/a11y/checklist.md`](./docs/a11y/checklist.md).

## Hoja de ruta

1. **v1 (este repositorio):** Vite + React + Express + SQLite, módulos básicos, accesibilidad AA y CI.
2. **Migración a Supabase** según PLAN.md §2–§4: PostgreSQL con políticas RLS, Supabase Auth, Storage para medios y
   Realtime para el chat, con pruebas pgTAP en CI.
3. Voz (dictado y transcripción con glosario eléctrico colombiano), tema "Campo / Sol" de alto contraste y PWA con cola
   offline (PLAN.md §5.1, §5.3 y §5.6).
4. Verificación de matrículas COPNIA / CONTE por moderación, foros técnicos y grupos de trabajo (PLAN.md §6).

## Contribuir

Lee [`CONTRIBUTING.md`](./CONTRIBUTING.md): Conventional Commits, flujo de ramas y definición de terminado.
