# Cómo contribuir a Comunidad Eléctrica FET

Gracias por ayudar a construir la comunidad. Este documento resume el flujo de trabajo; el detalle del producto está
en [`PLAN.md`](./PLAN.md).

## Flujo de trabajo

1. Crea una rama desde `develop`: `feat/<tema>`, `fix/<tema>`, `docs/<tema>`, `chore/<tema>`.
2. Haz cambios pequeños y revisables (un commit por tarea).
3. Antes de abrir el PR ejecuta:
   ```bash
   npm run verify      # typecheck + lint + test + check:contrast
   npm run test:e2e    # Playwright + axe
   npm run format      # Prettier
   ```
4. Abre el PR contra `develop` usando la plantilla. `main` solo recibe fusiones desde `develop` con aprobación.
5. Ningún PR se fusiona con tipos, lint (`jsx-a11y` estricto), pruebas, contraste o axe en rojo (PLAN.md §8).

## Conventional Commits

Formato: `tipo(alcance opcional): descripción en español, en imperativo y minúsculas`.

| Tipo       | Uso                                          |
| ---------- | -------------------------------------------- |
| `feat`     | Nueva funcionalidad                          |
| `fix`      | Corrección de un error                       |
| `a11y`     | Mejora de accesibilidad sin cambio funcional |
| `docs`     | Solo documentación                           |
| `style`    | Formato, sin cambio de lógica                |
| `refactor` | Cambio interno sin alterar el comportamiento |
| `perf`     | Rendimiento                                  |
| `test`     | Pruebas nuevas o corregidas                  |
| `build`    | Dependencias, empaquetado                    |
| `ci`       | Integración continua                         |
| `chore`    | Mantenimiento                                |

Ejemplos:

```
feat(bolsa): permitir filtrar ofertas por departamento
fix(chat): conservar el borrador al perder la conexión
a11y(nav): anunciar la vista cargada en la región aria-live
```

Un cambio incompatible se marca con `!` (`feat(api)!: …`) y se explica en el cuerpo con `BREAKING CHANGE:`.

## Estilo de código

- TypeScript estricto; evita `any` (si es inevitable, justifícalo en un comentario).
- Comentarios y textos de interfaz en español (es-CO); identificadores en inglés técnico.
- Prettier: 120 columnas, comillas simples, coma final. `.editorconfig` fija UTF-8, LF y 2 espacios.
- Usa elementos nativos (`button`, `a`, `label`) antes que roles ARIA; nada de `div` clicables.
- Selectores de pruebas por rol y nombre accesible (`getByRole('button', { name: 'Publicar' })`).

## Definición de terminado (DoD)

Una tarea está terminada cuando:

1. Cumple sus criterios de aceptación y no rompe los anteriores (E2E en verde).
2. Tipado estricto sin `any` injustificados y sin errores ni advertencias de ESLint (incluido `jsx-a11y`).
3. Tiene pruebas: unitarias para la lógica y E2E para el flujo principal.
4. **Accesibilidad:** axe sin violaciones serias ni críticas; operable solo con teclado; foco visible; objetivos
   táctiles ≥ 48 × 48 px; anuncios `aria-live` donde corresponde; revisada con al menos un lector de pantalla siguiendo
   [`docs/a11y/checklist.md`](./docs/a11y/checklist.md).
5. Contraste dentro de los umbrales (`npm run check:contrast` en verde).
6. Funciona en un móvil de gama media (Chrome Android y Safari iOS) y con señal intermitente cuando aplica.
7. Sin secretos en el cliente; entradas validadas con `zod` en la API; salidas escapadas.
8. Datos personales conforme a la Ley 1581 de 2012: finalidad, consentimiento, minimización y sin datos personales en
   los registros (logs).
9. Textos en español claro; cifras en COP y fechas en la zona horaria America/Bogota.
10. Documentación actualizada (README, `docs/API.md`, `.env.example`) cuando el cambio lo requiere.
