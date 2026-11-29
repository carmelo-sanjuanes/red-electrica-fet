## Qué cambia y por qué

<!-- Resumen breve. Enlaza la issue o la sección de PLAN.md (p. ej. §6.3). -->

## Criterios de aceptación cubiertos

- [ ] CA …

## Capturas

<!-- Escritorio y móvil (320 px). Si cambia la interfaz, incluye también modo de alto contraste / tema Campo. -->

## Lista de verificación

- [ ] `npm run verify` pasa en local (tipos, lint, pruebas, contraste).
- [ ] `npm run test:e2e` pasa (incluye axe WCAG 2.2 AA sin violaciones nuevas).
- [ ] Probado solo con teclado: orden de foco lógico y foco siempre visible.
- [ ] Objetivos táctiles ≥ 48 × 48 px; textos e iconos con contraste suficiente.
- [ ] Revisión manual según `docs/a11y/checklist.md` cuando cambia la interfaz.
- [ ] Sin datos personales nuevos sin finalidad, consentimiento y minimización (Ley 1581 de 2012).
- [ ] Sin secretos en el código; variables nuevas documentadas en `.env.example`.
- [ ] Commits con Conventional Commits.
