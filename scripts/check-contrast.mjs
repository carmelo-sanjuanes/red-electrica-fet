#!/usr/bin/env node
// Verificación de contraste WCAG 2.x de los tokens de color (PLAN.md §5.3).
// Lee las variables CSS de src/styles/theme.css (:root y cada [data-theme="..."]),
// calcula la razón de contraste de los pares declarados abajo y termina con código 1
// si algún par baja de su umbral (4.5:1 texto normal, 3:1 texto grande o componentes de UI).
//
// Uso: node scripts/check-contrast.mjs [ruta/al/theme.css] [--json]

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const asJson = args.includes('--json');
const cssPath = resolve(ROOT, args.find((a) => !a.startsWith('--')) ?? 'src/styles/theme.css');

const AA_TEXT = 4.5;
const AA_LARGE_OR_UI = 3;
const AAA_TEXT = 7;

/**
 * Pares a verificar. `fg` y `bg` son nombres de tokens (sin "--") o colores literales.
 * kind: 'text' (4.5:1), 'aaa' (7:1), 'large' (texto ≥ 24px o ≥ 18.66px en negrita, 3:1), 'ui' (bordes, iconos, foco: 3:1).
 * Si un token no existe en un tema, el par se informa como omitido (no falla).
 */
const PAIRS = [
  // Texto base
  { fg: 'text', bg: 'white', kind: 'text', use: 'Texto principal sobre tarjeta' },
  { fg: 'text', bg: 'surface', kind: 'text', use: 'Texto principal sobre fondo de página' },
  { fg: 'text-soft', bg: 'white', kind: 'text', use: 'Texto secundario sobre tarjeta' },
  { fg: 'text-soft', bg: 'surface', kind: 'text', use: 'Texto secundario sobre fondo' },
  { fg: 'text-muted', bg: 'white', kind: 'text', use: 'Texto atenuado (metadatos) sobre tarjeta' },
  { fg: 'text-muted', bg: 'surface', kind: 'text', use: 'Texto atenuado sobre fondo' },
  { fg: 'text-muted', bg: 'surface-2', kind: 'text', use: 'Texto atenuado sobre superficie 2' },
  { fg: 'navy', bg: 'white', kind: 'text', use: 'Títulos sobre tarjeta' },
  { fg: 'navy', bg: 'surface', kind: 'text', use: 'Títulos / hover de botón texto sobre fondo' },
  // Enlaces
  { fg: 'blue', bg: 'white', kind: 'text', use: 'Enlace sobre tarjeta' },
  { fg: 'blue', bg: 'surface', kind: 'text', use: 'Enlace sobre fondo' },
  // Botones
  { fg: 'white', bg: 'blue', kind: 'text', use: 'Botón primario' },
  { fg: 'white', bg: 'blue-strong', kind: 'text', use: 'Botón primario (hover)' },
  { fg: 'white', bg: 'navy', kind: 'text', use: 'Botón oscuro / skip link / badge-navy' },
  { fg: 'white', bg: 'navy-2', kind: 'text', use: 'Botón oscuro (hover)' },
  { fg: 'blue-strong', bg: 'blue-softer', kind: 'text', use: 'Botón suave / etiqueta (#tag)' },
  { fg: 'blue-strong', bg: 'blue-soft', kind: 'text', use: 'Botón suave (hover) / badge-blue' },
  // Insignias
  { fg: 'text-soft', bg: 'surface-2', kind: 'text', use: 'Badge neutro' },
  { fg: 'amber-strong', bg: 'amber-soft', kind: 'text', use: 'Badge ámbar / contador de navegación' },
  { fg: 'green', bg: 'green-soft', kind: 'text', use: 'Badge verde' },
  { fg: 'rose', bg: 'rose-soft', kind: 'text', use: 'Badge rosa' },
  { fg: 'rose', bg: 'white', kind: 'text', use: 'Texto de error sobre tarjeta' },
  { fg: 'navy', bg: 'blue-soft', kind: 'text', use: 'Selección de texto' },
  // Componentes de interfaz (1.4.11, 3:1)
  // --border es decorativo (tarjetas y separadores, no delimita controles): no se exige 3:1.
  // Los límites de controles usan --control-border (campos, icon-btn, btn-ghost) y --border-strong.
  { fg: 'control-border', bg: 'white', kind: 'ui', use: 'Borde de campo de formulario / icon-btn sobre tarjeta' },
  { fg: 'control-border', bg: 'surface', kind: 'ui', use: 'Borde de campo / icon-btn sobre fondo' },
  { fg: 'border-strong', bg: 'white', kind: 'ui', use: 'Borde reforzado (opciones, hover) sobre tarjeta' },
  { fg: 'border-strong', bg: 'surface', kind: 'ui', use: 'Borde reforzado sobre fondo' },
  { fg: 'focus-ring', bg: 'white', kind: 'ui', use: 'Anillo de foco sobre tarjeta' },
  { fg: 'focus-ring', bg: 'surface', kind: 'ui', use: 'Anillo de foco sobre fondo' },
  { fg: 'blue', bg: 'white', kind: 'ui', use: 'Borde de campo enfocado / acento sobre tarjeta' },
  { fg: 'amber', bg: 'white', kind: 'ui', use: 'Icono / acento ámbar sobre tarjeta' },
  // Otros textos del shell
  { fg: 'placeholder', bg: 'white', kind: 'text', use: 'Texto de ejemplo (placeholder) en campos' },
  { fg: 'amber-strong', bg: 'white', kind: 'text', use: 'Texto ámbar sobre tarjeta' },
  { fg: 'sponsor-text', bg: 'white', kind: 'aaa', use: 'Etiqueta «Patrocinado» sobre tarjeta (≥ 7:1)' },
  { fg: 'sponsor-text', bg: 'surface', kind: 'aaa', use: 'Etiqueta «Patrocinado» sobre fondo (≥ 7:1)' },
  { fg: 'text', bg: 'surface-2', kind: 'text', use: 'Texto sobre superficie 2 (opción marcada, nota demo)' },
  { fg: 'blue-strong', bg: 'white', kind: 'text', use: 'Texto de acento sobre tarjeta (menú, resultado activo)' },
  { fg: 'navy', bg: 'blue-softer', kind: 'text', use: 'Resultado de búsqueda activo / ítem de menú' },
  { fg: 'rose', bg: 'rose-soft', kind: 'text', use: 'Alerta de formulario' },
];

// ---------- Lectura de variables CSS ----------

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** Devuelve { [nombreTema]: { token: valor } } para :root y cada [data-theme="x"]. */
function parseThemes(css) {
  const themes = {};
  const blockRe = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = blockRe.exec(css))) {
    const selector = m[1].trim();
    const body = m[2];
    const names = [];
    for (const part of selector.split(',').map((s) => s.trim())) {
      if (/^:root$/.test(part) || /^html$/.test(part)) names.push('root');
      const t = part.match(/\[data-theme\s*=\s*["']?([\w-]+)["']?\]/);
      if (t) names.push(t[1]);
    }
    if (!names.length) continue;
    const vars = {};
    for (const decl of body.matchAll(/--([\w-]+)\s*:\s*([^;]+);?/g)) vars[decl[1]] = decl[2].trim();
    if (!Object.keys(vars).length) continue;
    for (const n of names) themes[n] = { ...(themes[n] ?? {}), ...vars };
  }
  return themes;
}

function resolveValue(value, vars, depth = 0) {
  if (depth > 10) return null;
  const v = value.trim();
  const ref = v.match(/^var\(\s*--([\w-]+)\s*(?:,\s*(.+))?\)$/);
  if (ref) {
    if (vars[ref[1]] !== undefined) return resolveValue(vars[ref[1]], vars, depth + 1);
    return ref[2] ? resolveValue(ref[2], vars, depth + 1) : null;
  }
  return v;
}

// ---------- Color y contraste ----------

const NAMED = { white: '#ffffff', black: '#000000', transparent: '#00000000' };

/** Convierte hex / rgb() / rgba() a { r, g, b, a } (0–255, alfa 0–1). */
function parseColor(input) {
  if (!input) return null;
  let s = input.trim().toLowerCase();
  if (NAMED[s]) s = NAMED[s];
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
    };
  }
  m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/);
  if (m) {
    const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return { r: +m[1], g: +m[2], b: +m[3], a };
  }
  return null;
}

function blend(fg, bg) {
  if (fg.a >= 1) return fg;
  const a = fg.a;
  return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
}

function luminance({ r, g, b }) {
  const lin = (c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(fg, bg) {
  const base = bg.a < 1 ? blend(bg, { r: 255, g: 255, b: 255, a: 1 }) : bg;
  const front = blend(fg, base);
  const l1 = luminance(front);
  const l2 = luminance(base);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

// ---------- Ejecución ----------

function lookup(name, vars) {
  const raw = vars[name] !== undefined ? vars[name] : /^(#|rgb|white|black)/.test(name) ? name : undefined;
  if (raw === undefined) return { missing: true };
  const resolved = resolveValue(raw, vars);
  const color = parseColor(resolved);
  return color ? { color, text: resolved } : { unparsable: resolved ?? raw };
}

function run() {
  const css = stripComments(readFileSync(cssPath, 'utf8'));
  const themes = parseThemes(css);
  if (!themes.root) {
    console.error(`No se encontró un bloque :root con variables en ${cssPath}`);
    process.exit(2);
  }
  const results = [];
  for (const [theme, own] of Object.entries(themes)) {
    // Los temas heredan de :root.
    const vars = theme === 'root' ? own : { ...themes.root, ...own };
    for (const pair of PAIRS) {
      const fg = lookup(pair.fg, vars);
      const bg = lookup(pair.bg, vars);
      const min = pair.kind === 'aaa' ? AAA_TEXT : pair.kind === 'text' ? AA_TEXT : AA_LARGE_OR_UI;
      if (!fg.color || !bg.color) {
        results.push({
          theme,
          ...pair,
          min,
          status: 'skip',
          note: fg.missing || bg.missing ? 'token inexistente' : 'color no interpretable',
        });
        continue;
      }
      const ratio = contrastRatio(fg.color, bg.color);
      results.push({
        theme,
        ...pair,
        min,
        fgValue: fg.text,
        bgValue: bg.text,
        ratio: Math.round(ratio * 100) / 100,
        status: ratio + 1e-9 >= min ? 'pass' : 'fail',
      });
    }
  }

  const failures = results.filter((r) => r.status === 'fail');
  if (asJson) {
    console.log(JSON.stringify({ file: cssPath, themes: Object.keys(themes), results }, null, 2));
  } else {
    const rel = cssPath.replace(ROOT + '/', '');
    console.log(`Contraste WCAG 2.x — ${rel} — temas: ${Object.keys(themes).join(', ')}\n`);
    const pad = (s, n) => String(s).padEnd(n);
    for (const r of results) {
      const mark = r.status === 'pass' ? 'OK  ' : r.status === 'fail' ? 'FALLA' : 'OMITE';
      const ratio = r.ratio !== undefined ? `${r.ratio.toFixed(2)}:1` : '—';
      console.log(
        `${pad(mark, 6)} ${pad(r.theme, 8)} ${pad(`${r.fg} / ${r.bg}`, 30)} ${pad(ratio, 9)} (mín ${r.min}:1) ${r.use}${r.note ? ` [${r.note}]` : ''}`,
      );
    }
    const passed = results.filter((r) => r.status === 'pass').length;
    console.log(
      `\n${passed} correctos, ${failures.length} fallan, ${results.length - passed - failures.length} omitidos.`,
    );
  }
  if (failures.length) process.exitCode = 1;
}

run();
