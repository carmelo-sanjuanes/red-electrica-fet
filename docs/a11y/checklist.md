# Lista de verificación manual de accesibilidad (WCAG 2.2 AA)

Complementa las pruebas automáticas (`jsx-a11y`, axe en Playwright, `check:contrast`), que solo detectan una parte de
los problemas. Hazla en cada PR que cambie la interfaz y, completa, antes de cada versión. Registra los hallazgos en el
PR o en un informe por módulo en `docs/a11y/` (PLAN.md §8).

**Vista o módulo:** ……………… **Fecha:** ……………… **Responsable:** ……………… **Dispositivos:** ………………

## 1. Teclado (2.1.1, 2.1.2, 2.4.3)

- [ ] Todo lo que se hace con el ratón o el dedo se puede hacer con `Tab`, `Shift+Tab`, `Enter`, `Espacio`, flechas y `Esc`.
- [ ] El orden de tabulación sigue el orden visual y lógico (navegación → contenido → panel lateral).
- [ ] No hay trampas de foco; los diálogos se cierran con `Esc` y devuelven el foco al botón que los abrió.
- [ ] El primer `Tab` muestra "Saltar al contenido" y al activarlo el foco queda en `<main>`.
- [ ] Las regiones con desplazamiento propio (lista de mensajes del chat) se pueden recorrer con teclado.
- [ ] Los atajos de una sola tecla, si existen, se pueden desactivar o reasignar (2.1.4).

## 2. Foco visible (2.4.7, 2.4.11, 2.4.13)

- [ ] Cada control enfocado muestra un indicador claro, con contraste ≥ 3:1 frente al fondo adyacente.
- [ ] El elemento enfocado nunca queda oculto bajo barras fijas (barra superior o navegación inferior en móvil).
- [ ] Al cambiar de vista el foco va al contenido nuevo (título o `<main>`) y no se pierde en `<body>`.

## 3. Objetivos táctiles (2.5.8 y requisito del proyecto)

- [ ] Todo botón, enlace, campo, casilla y elemento de la navegación mide **al menos 48 × 48 px** de área activa
      (aunque el icono sea menor), con **8 px** de separación. Los botones principales en campo, ≥ 56 px.
- [ ] Se puede operar con guantes de trabajo o con el pulgar en un móvil de 360 px de ancho.
- [ ] Ninguna acción depende de gestos complejos (arrastrar, pellizcar) sin alternativa de un toque (2.5.1, 2.5.7).

## 4. Contraste y uso en campo bajo el sol (1.4.3, 1.4.11, 1.4.1)

- [ ] `npm run check:contrast` en verde (texto ≥ 4,5:1; texto grande y bordes de controles ≥ 3:1).
- [ ] Insignias, avatares con iniciales, logotipos de aliados y textos atenuados también cumplen (axe `color-contrast`).
- [ ] **Prueba física a pleno sol**: móvil de gama media, brillo al máximo, a mediodía. Se leen los textos secundarios,
      los bordes de los campos y el estado de los botones (activo, deshabilitado, seleccionado).
- [ ] Ninguna información depende solo del color: los estados llevan icono y texto ("Verificado", "Patrocinado",
      "No leído", errores).
- [ ] Funciona con Windows Alto Contraste (`forced-colors: active`) y con simulación de daltonismo
      (deuteranopía y protanopía).

## 5. Texto, zoom y reflujo (1.4.4, 1.4.10, 1.4.12)

- [ ] A 200 % de zoom no se pierde contenido ni funcionalidad.
- [ ] A 320 px de ancho (equivale a 400 %) no hay desplazamiento horizontal salvo en tablas o mapas.
- [ ] Aumentar interlineado (1,5), espaciado entre párrafos (2×), letras (0,12 em) y palabras (0,16 em) no corta texto.

## 6. Lectores de pantalla

Probar como mínimo **NVDA + Firefox o Chrome (Windows)** y **TalkBack + Chrome (Android)**; idealmente también
VoiceOver en iOS.

- [ ] El idioma se anuncia en español (`lang="es"`) y los términos en inglés se marcan con `lang="en"`.
- [ ] Los landmarks (`header`, `nav`, `main`, `aside`) aparecen con nombres claros en la lista de regiones.
- [ ] Hay un solo `h1` por vista y la jerarquía de títulos no salta niveles.
- [ ] Los botones de icono tienen nombre accesible ("Publicar algo", "Enviar mensaje a Ana").
- [ ] Cada campo anuncia su etiqueta, si es obligatorio, su ayuda y su error (`aria-describedby`, `aria-invalid`).
- [ ] Los enlaces tienen texto descriptivo fuera de contexto ("Ver vacante: Ingeniero de diseño", no "Ver más").
- [ ] Las imágenes informativas tienen `alt`; las decorativas, `alt=""` o `aria-hidden="true"`.
- [ ] Los avisos de aliados se anuncian como "Patrocinado".

## 7. Mensajes de estado y regiones vivas (4.1.3)

- [ ] Las notificaciones breves (toast) se anuncian con `role="status"` sin robar el foco; los errores, con `role="alert"`.
- [ ] La lista de mensajes del chat usa `role="log"` y anuncia los mensajes nuevos de forma educada (`aria-live="polite"`).
- [ ] **Transcripciones de voz:** al grabar se anuncia "Grabando"; al procesar, "Procesando transcripción…"; al
      terminar, **"Transcripción lista"** (`aria-live="polite"`, `aria-atomic="true"`); si falla, un `role="alert"`
      con la opción de reintentar. El texto transcrito queda visible y editable antes de enviar.
- [ ] Los resultados de búsqueda y filtros anuncian la cantidad ("12 resultados").
- [ ] El estado de conexión se anuncia ("Sin conexión. Los mensajes se enviarán al reconectar").
- [ ] Los avisos temporales duran al menos 8 s o se pueden cerrar, y se pausan al enfocarlos (2.2.1).

## 8. Formularios y errores (3.3.1–3.3.4, 3.3.7, 3.3.8)

- [ ] Las etiquetas son visibles (el `placeholder` no reemplaza la etiqueta).
- [ ] Los campos usan `autocomplete` adecuado (`name`, `email`, `tel`, `organization`).
- [ ] Al fallar, se muestra un resumen de errores con enlaces a cada campo y no se borra lo escrito.
- [ ] No se piden datos ya ingresados en el mismo proceso (3.3.7) y el inicio de sesión no exige pruebas cognitivas (3.3.8).
- [ ] Las acciones irreversibles piden confirmación.

## 9. Movimiento y tiempo (2.2.2, 2.3.1, 2.3.3)

- [ ] Con `prefers-reduced-motion: reduce` no hay animaciones de entrada ni desplazamientos suaves.
- [ ] No hay carruseles automáticos ni contenido que parpadee más de 3 veces por segundo.

## 10. Ayuda y consistencia (3.2.3, 3.2.4, 3.2.6)

- [ ] La navegación y el enlace de ayuda están en el mismo lugar y orden en todas las vistas.
- [ ] Los mismos controles tienen los mismos nombres en toda la aplicación.

---

**Resultado:** ☐ Aprobado ☐ Aprobado con observaciones ☐ Rechazado — **Observaciones:** ……………………………………
