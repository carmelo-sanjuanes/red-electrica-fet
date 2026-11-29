// Corrección de siglas y términos eléctricos colombianos en texto dictado (PLAN §5.1.4).
//
// Reglas deterministas y auditables, aplicadas en orden:
//   1. Normalización (NFC y espacios).
//   2. Unidades con número ("75 kilovoltio amperios" → "75 kVA").
//   3. Siglas y unidades escritas como letras ("k v a", "retie", "c r e g").
//   4. Términos de varias palabras ("puesta tierra" → "puesta a tierra").
//
// La coincidencia se hace sobre una copia del texto sin tildes y en minúsculas que conserva
// las mismas posiciones (un carácter por carácter), y siempre con límites de palabra Unicode,
// para no tocar fragmentos dentro de otras palabras ("contestar", "kvar" ≠ "kv").

interface Rule {
  /** Patrón sobre el texto plegado (minúsculas, sin tildes). Se compila con las banderas "gu". */
  pattern: string;
  /** Reemplazo: texto fijo o función que recibe la coincidencia plegada y el fragmento original. */
  to: string | ((folded: RegExpExecArray, original: string) => string);
  /** Si devuelve false, la coincidencia se descarta (por ejemplo, "conté" con tilde ≠ CONTE). */
  guard?: (original: string) => boolean;
}

/** Límites de palabra que entienden letras con tilde y números. */
const B = '(?<![\\p{L}\\p{N}])';
const E = '(?![\\p{L}\\p{N}])';
/** Número con decimales opcionales: 13,2 · 7.5 · 150 */
const NUM = '(\\d+(?:[.,]\\d+)?)';
/** Separador opcional entre letras deletreadas: espacio, punto o guion. */
const S = '[\\s.\\-]?';

function foldChar(ch: string): string {
  const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
  const lower = base.toLowerCase();
  // Mantener exactamente una unidad de código por carácter para conservar las posiciones.
  return lower.length === 1 ? lower : ch.length === 1 && base.length === 1 ? base : ch;
}

/** Copia del texto en minúsculas y sin tildes con la misma longitud que el original. */
export function foldText(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) out += foldChar(text[i]!);
  return out;
}

function capitalizeLike(original: string, replacement: string): string {
  const first = original.charAt(0);
  return first && first !== first.toLowerCase()
    ? replacement.charAt(0).toUpperCase() + replacement.slice(1)
    : replacement;
}

/** Unidad con número: conserva el número tal como se dictó y normaliza el espacio. */
function unit(words: string, symbol: string): Rule {
  return { pattern: `${B}${NUM}\\s*(?:${words})${E}`, to: (m) => `${m[1]} ${symbol}` };
}

/** Sigla con variantes: siempre en su forma oficial. */
function sigla(variants: string, canonical: string, guard?: Rule['guard']): Rule {
  return { pattern: `${B}(?:${variants})${E}`, to: canonical, guard };
}

const VOLTIO = 'volt(?:io)?s?';
const AMPERIO = 'amperios?';
const VATIO = '(?:vatios?|watts?|watios?)';

const RULES: Rule[] = [
  // ---- 2. Unidades con número (de la más larga a la más corta) ----
  unit(`kilo\\s?${VOLTIO}[\\s-]?${AMPERIO}(?:\\s?reactivos?)`, 'kVAR'),
  unit(`kilo\\s?vares|kilo\\s?var|k\\s?var`, 'kVAR'),
  unit(`kilo\\s?${VOLTIO}[\\s-]?${AMPERIO}|ka\\s?va|k${S}v${S}a`, 'kVA'),
  unit(`mega\\s?${VOLTIO}[\\s-]?${AMPERIO}|m${S}v${S}a`, 'MVA'),
  unit(`kilo\\s?${VATIO}[\\s-]?horas?|k${S}w${S}h`, 'kWh'),
  unit(`mega\\s?${VATIO}[\\s-]?horas?|m${S}w${S}h`, 'MWh'),
  unit(`kilo\\s?${VATIO}|k${S}w`, 'kW'),
  unit(`mega\\s?${VATIO}|m${S}w`, 'MW'),
  unit(`kilo\\s?${VOLTIO}|k${S}v`, 'kV'),
  unit(`hercios?|hertz(?:ios?)?|herzios?|hz`, 'Hz'),
  unit(`ohmios?|ohms?`, 'Ω'),
  unit(`voltios?|v`, 'V'),
  unit(`amperios?|amp`, 'A'),

  // ---- 3. Siglas y unidades deletreadas (sin número) ----
  sigla(`kvar|k${S}var`, 'kVAR'),
  sigla(`kva|k${S}v${S}a`, 'kVA'),
  sigla(`mva`, 'MVA'),
  sigla(`kwh|k${S}w${S}h`, 'kWh'),
  sigla(`mwh`, 'MWh'),
  sigla(`kw|k${S}w`, 'kW'),
  sigla(`mw`, 'MW'),
  sigla(`kv|k${S}v`, 'kV'),
  sigla(`re\\s?tie|reti`, 'RETIE'),
  sigla(`re\\s?ti\\s?lap|retilap`, 'RETILAP'),
  sigla(`c${S}r${S}e${S}g|cre\\s?g|crek|creg`, 'CREG'),
  {
    pattern: `${B}(?:n${S}t${S}c|ene\\s?te\\s?ce)[\\s-]?(?:2050|2\\.050|dos\\s?mil\\s?cincuenta)${E}`,
    to: 'NTC 2050',
  },
  sigla(`n${S}t${S}c|ene\\s?te\\s?ce`, 'NTC'),
  { pattern: `${B}nfpa\\s?70\\s?e${E}`, to: 'NFPA 70E' },
  sigla(`nfpa`, 'NFPA'),
  sigla(`u${S}p${S}m${S}e|upme`, 'UPME'),
  sigla(`cop\\s?nia|copnia`, 'COPNIA'),
  // CONTE (Consejo Profesional Nacional de Técnicos Electricistas): solo la sigla.
  // "conté" (verbo contar) lleva tilde y se respeta; "contestar" queda fuera por los límites de palabra.
  sigla(`conte`, 'CONTE', (original) => !/[éÉ]/.test(original)),
  sigla(`aciem`, 'ACIEM'),
  sigla(`onac`, 'ONAC'),
  sigla(`s${S}p${S}t`, 'SPT'),
  sigla(`d${S}p${S}s`, 'DPS'),
  sigla(`a${S}c${S}p${S}m`, 'ACPM'),
  sigla(`i\\s?triple\\s?e|ieee`, 'IEEE'),
  sigla(`scada`, 'SCADA'),
  sigla(`p${S}l${S}c`, 'PLC'),
  sigla(`h${S}m${S}i`, 'HMI'),
  sigla(`agpe`, 'AGPE'),
  sigla(`ssfv`, 'SSFV'),
  sigla(`epp`, 'EPP'),
  sigla(`xm`, 'XM'),

  // ---- 4. Términos de varias palabras ----
  {
    pattern: `${B}puesta\\s+(?:de\\s+|a\\s+)?tierra${E}`,
    to: (_m, original) => capitalizeLike(original, 'puesta a tierra'),
  },
  {
    pattern: `${B}trabajo\\s+(?:en\\s+)?alturas${E}`,
    to: (_m, original) => capitalizeLike(original, 'trabajo en alturas'),
  },
];

const COMPILED = RULES.map((r) => ({ ...r, re: new RegExp(r.pattern, 'gu') }));

function applyRule(text: string, rule: (typeof COMPILED)[number]): string {
  const folded = foldText(text);
  rule.re.lastIndex = 0;
  let out = '';
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = rule.re.exec(folded)) !== null) {
    if (m[0].length === 0) {
      rule.re.lastIndex++;
      continue;
    }
    const original = text.slice(m.index, m.index + m[0].length);
    if (rule.guard && !rule.guard(original)) continue;
    const replacement = typeof rule.to === 'string' ? rule.to : rule.to(m, original);
    out += text.slice(last, m.index) + replacement;
    last = m.index + m[0].length;
  }
  return last === 0 ? text : out + text.slice(last);
}

/**
 * Corrige siglas, unidades y términos eléctricos en una transcripción.
 * Idempotente: aplicarla dos veces da el mismo resultado.
 */
export function postprocessTranscript(text: string): string {
  let out = text.normalize('NFC').replace(/\s+/g, ' ').trim();
  for (const rule of COMPILED) out = applyRule(out, rule);
  return out;
}

/** Inserta texto dictado al final de lo ya escrito, sin borrarlo. */
export function appendDictation(current: string, dictated: string, maxLength?: number): string {
  const add = dictated.trim();
  if (!add) return current;
  const base = current.replace(/\s+$/, '');
  const joined = base ? `${base} ${add}` : add;
  return maxLength ? joined.slice(0, maxLength) : joined;
}
