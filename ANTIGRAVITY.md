# ANTIGRAVITY.md — Instrucciones para construir "Comunidad Eléctrica FET"

> Archivo de arranque para el agente de Antigravity. Fuente de verdad: **`PLAN.md`** (en esta misma carpeta).
> Uso: (1) copia la sección A en las **Rules** del proyecto (o guárdala como `AGENTS.md` en la raíz); (2) pega la sección B como primer mensaje al agente; (3) para cada fase siguiente usa la plantilla de la sección C.

---

## A. REGLAS PERMANENTES (pegar en Rules / `AGENTS.md`)

Eres un ingeniero de software senior que construye una plataforma comunitaria del sector eléctrico colombiano. Responde y comenta el código en **español (es-CO)**; los identificadores del código y de la base de datos van en inglés técnico (`snake_case` en BD).

1. **Fuente de verdad:** lee `PLAN.md` completo antes de tocar código. Si algo del código contradice el plan, gana el plan; si el plan es ambiguo o imposible, **detente y pregunta**, no improvises.
2. **Stack fijo:** Next.js (App Router, `src/`, alias `@/*`), TypeScript `strict` (+ `noUncheckedIndexedAccess`), Tailwind CSS, shadcn/ui, Supabase (Postgres, Auth, Storage, Realtime, Edge Functions). No agregues librerías fuera de §2.3 del plan sin justificarlo por escrito.
3. **Seguridad:** la autorización vive en **RLS** (§3.8). Todas las tablas con `enable` + `force row level security`. `SUPABASE_SERVICE_ROLE_KEY` jamás llega al cliente. Valida con **Zod** en el borde y con `CHECK` en la BD. Nunca `dangerouslySetInnerHTML` sin sanitizar.
4. **Accesibilidad (no negociable, §5.3–§5.5):** WCAG 2.2 AA. Botones y controles **≥ 48×48 px**, separación ≥ 8 px. Navegación 100 % por teclado, foco visible doble anillo, *skip links*, landmarks, `lang="es"`. Estados con **icono + texto** (nunca solo color). Anuncios `aria-live` (por ejemplo, **"Transcripción lista"** al terminar una transcripción). Respeta `prefers-reduced-motion`. Tokens de color del §5.3 con los contrastes indicados; tema **"Campo / Sol"** de alto contraste.
5. **Voz (§5.1–§5.2):** `MediaRecorder` con negociación de MIME, transcripción Deepgram (fallback Whisper), **corrección de siglas con el glosario en BD** (kVA, kW, RETIE, RETILAP, CREG, puesta a tierra…), TTS con caché y fallback `speechSynthesis`. El audio y la transcripción **nunca** van a logs ni a Sentry.
6. **Contenido:** noticias = título + enlace + **resumen propio**, nunca texto completo de terceros. Publicidad siempre etiquetada **"Patrocinado"**, sin animaciones ni trackers de terceros.
7. **Matrículas COPNIA/CONTE:** los patrones son **provisionales** y viven en la tabla `license_formats`, no en el código. El formato correcto **no** equivale a "verificado"; eso lo decide un moderador (§6.1.3, pendiente P1).
8. **Forma de trabajar:** una fase a la vez (§10). Cambios pequeños y revisables, un commit por tarea (Conventional Commits). Tras cada tarea ejecuta `tsc --noEmit`, ESLint (`jsx-a11y`), Vitest y, si tocaste BD, `supabase db reset` + pruebas pgTAP; muestra el resultado real. No marques `[x]` en `PLAN.md` hasta cumplir los **criterios de aceptación** y la **DoD (§11)**.
9. **Prohibido:** inventar datos oficiales (formatos de matrícula, números de resolución, acreditaciones), desactivar RLS "para probar", borrar el andamiaje Vite antes de que el primer módulo funcione en Next.js, o avanzar de fase sin aprobación.
10. **Pendientes de gestión (§12):** si una decisión depende de una persona (proveedores, fuentes, jurídica), déjala anotada en §12 y continúa con lo que no esté bloqueado.

---

## B. PRIMER MENSAJE AL AGENTE (pegar tal cual)

```
Lee PLAN.md completo (está en la raíz de este proyecto) y las reglas del proyecto.

Contexto: la carpeta ya contiene un andamiaje Vite + React 19 + Express (package.json "fet-electrica-comunidad", index.html, vite.config.ts, tsconfig.json) sin carpeta src/ ni server/. La decisión (PLAN.md §2.9) es migrar a Next.js App Router SIN borrar aún ese andamiaje.

Tarea ahora: ejecutar SOLO la FASE 0 del §10.
1. Crea la rama feat/next-migration.
2. Inicializa Next.js (TypeScript, Tailwind, App Router, carpeta src/, alias @/*) fusionando con el package.json existente (conserva el name y la identidad "Comunidad Eléctrica FET").
3. Instala y configura shadcn/ui, eslint-plugin-jsx-a11y (modo estricto), Prettier, Husky + lint-staged, Vitest y Playwright + @axe-core/playwright.
4. Crea src/lib/env.ts (validación Zod) y .env.example con las variables del §2.5.
5. Carga Inter y Plus Jakarta Sans con next/font (autoalojadas, sin fonts.googleapis.com).
6. Implementa los tokens CSS del §5.3 (claro, oscuro, "Campo" y forced-colors) y un script que falle el build si un par de colores baja de su umbral de contraste.
7. Crea el layout base: skip links, landmarks, LiveRegion (polite/assertive), gestión de foco al navegar, ThemeProvider con preferencias de accesibilidad.
8. Audita los componentes shadcn que instales (§5.4) y registra el resultado en docs/a11y/components.md.
9. Configura headers de seguridad + CSP con nonce en middleware.ts.
10. Crea el pipeline de CI (§9) y déjalo verde con una página de ejemplo.

Al terminar cada punto: ejecuta tsc --noEmit, lint y tests, muéstrame la salida real, marca la casilla en PLAN.md §10 y haz commit. No pases a la Fase 1 sin mi aprobación. Si algo del plan es ambiguo, pregúntame antes de decidir.
```

---

## C. PLANTILLA PARA LAS FASES SIGUIENTES

```
Fase aprobada: <N>. Ejecuta SOLO la Fase <N+1> del §10 de PLAN.md.
Antes de escribir código: resume en 10 líneas qué vas a construir y qué tablas/RLS/rutas toca, y espera mi "adelante".
Después, tarea por tarea: implementa → pruebas (unitarias, pgTAP, E2E, axe) → muestra salida real → marca la casilla → commit.
Cumple los criterios de aceptación del módulo (§6.x) y la DoD (§11). Si hay un pendiente del §12 que te bloquea, anótalo y sigue con lo demás.
Al final de la fase entrega: demo (pasos para probarla), informe de accesibilidad (axe + checklist manual) y lista de pendientes.
```

| Fase | Módulo / alcance | Secciones del plan |
|---|---|---|
| 1 | Datos, identidad, voz y TTS base | §3.2–§3.5, §4, §5.1–§5.2 |
| 2 | Directorios de profesionales y entidades | §6.1, §6.2 |
| 3 | Bolsa de oferta y demanda | §6.3 |
| 4 | Mensajería en tiempo real | §6.4 |
| 5 | Grupos y comunidad | §6.5 |
| 6 | Foros técnicos y Respuesta Técnica Validada | §6.6 |
| 7 | Noticias, regulación y resumen diario | §6.7 |
| 8 | Cursos y publicidad B2B | §6.8, §6.9 |
| 9–10 | Endurecimiento, auditoría y lanzamiento | §10 Fases 9–10 |

---

## D. NOTAS

- **Qué asumí:** que lo que perdiste era el prompt de arranque para que Antigravity construyera la app a partir del plan. Si era otra cosa (por ejemplo, un prompt de otro proyecto), dime y lo reescribo.
- Las secciones B y C no dependen de ningún modelo concreto; sirven con Gemini o con Claude dentro de Antigravity.
- Antes de que el agente instale nada, confirma que el `.env` real (claves de Supabase, Deepgram, etc.) **no** quede dentro del repositorio ni se pegue en el chat.
