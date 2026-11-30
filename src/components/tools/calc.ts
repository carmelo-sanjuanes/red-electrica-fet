// Cálculos eléctricos ORIENTATIVOS (funciones puras, sin dependencias de React).
// No sustituyen el diseño de un profesional matriculado ni la norma vigente (RETIE / NTC 2050).

export type PhaseSystem = 'mono' | 'tri';
export type ConductorMaterial = 'cobre' | 'aluminio';

export interface Conductor {
  /** Calibre tal como se rotula: «12 AWG», «1/0 AWG», «250 kcmil». */
  size: string;
  /** Resistencia en c.c. a 75 °C, Ω/km. */
  ohmPerKm: Record<ConductorMaterial, number>;
}

/** 1 kft = 304,8 m: 1 Ω/kft = 1000 / 304,8 Ω/km. */
const KFT_TO_KM = 1000 / 304.8;

/*
 * Resistencia en corriente continua de conductores trenzados a 75 °C.
 * Fuente: NFPA 70 (NEC), Capítulo 9, Tabla 8 «Conductor Properties», columnas de cobre sin
 * recubrimiento (uncoated) y aluminio, valores publicados en Ω/kft (la NTC 2050 reproduce la
 * misma tabla en su Capítulo 9). Se guardan los valores en Ω/kft tal como se publican y se
 * convierten a Ω/km. Son datos físicos de referencia; no se copia texto de la norma.
 * Limitación: la resistencia en c.c. no incluye la reactancia ni el efecto piel; en calibres
 * grandes (≥ 1/0) la caída real en c.a. puede ser mayor. Para diseño use la Tabla 9 (c.a.).
 */
const TABLE_OHM_PER_KFT: ReadonlyArray<readonly [string, number, number]> = [
  // [calibre, cobre, aluminio]
  ['14 AWG', 3.14, 5.06],
  ['12 AWG', 1.98, 3.18],
  ['10 AWG', 1.24, 2.0],
  ['8 AWG', 0.778, 1.26],
  ['6 AWG', 0.491, 0.808],
  ['4 AWG', 0.308, 0.508],
  ['3 AWG', 0.245, 0.403],
  ['2 AWG', 0.194, 0.319],
  ['1 AWG', 0.154, 0.253],
  ['1/0 AWG', 0.122, 0.201],
  ['2/0 AWG', 0.0967, 0.159],
  ['3/0 AWG', 0.0766, 0.126],
  ['4/0 AWG', 0.0608, 0.1],
  ['250 kcmil', 0.0515, 0.0847],
  ['300 kcmil', 0.0429, 0.0707],
  ['350 kcmil', 0.0367, 0.0605],
  ['400 kcmil', 0.0321, 0.0529],
  ['500 kcmil', 0.0258, 0.0424],
];

export const CONDUCTORS: readonly Conductor[] = TABLE_OHM_PER_KFT.map(([size, cu, al]) => ({
  size,
  ohmPerKm: { cobre: cu * KFT_TO_KM, aluminio: al * KFT_TO_KM },
}));

export function findConductor(size: string): Conductor | undefined {
  return CONDUCTORS.find((c) => c.size === size);
}

/** Recomendaciones usuales (orientativas) de caída de tensión máxima. */
export const DROP_LIMIT_BRANCH_PCT = 3;
export const DROP_LIMIT_TOTAL_PCT = 5;

export const SQRT3 = Math.sqrt(3);

// ---------------------------------------------------------------------------
// Lectura y validación de entradas
// ---------------------------------------------------------------------------

/**
 * Convierte texto escrito por la persona en número. Acepta coma o punto decimal
 * («0,9», «0.9») y punto de miles con coma decimal («1.500,5»). Devuelve null si no es un número.
 */
export function parseDecimal(raw: string): number | null {
  let s = raw.trim().replace(/\s+/g, '');
  if (!s) return null;
  if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(',', '.');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export type FieldCheck = { value: number; error?: undefined } | { value?: undefined; error: string };

interface CheckOptions {
  /** Permite cero (por defecto se exige > 0). */
  allowZero?: boolean;
  max?: number;
  /** Texto del máximo en el mensaje (p. ej. «1»). */
  maxLabel?: string;
}

/** Valida un campo numérico positivo y devuelve el valor o un mensaje claro en español. */
export function checkPositive(raw: string, label: string, opts: CheckOptions = {}): FieldCheck {
  if (!raw.trim()) return { error: `Escribe ${label}.` };
  const n = parseDecimal(raw);
  if (n === null) return { error: `${capitalizeFirst(label)} debe ser un número (usa coma o punto decimal).` };
  if (opts.allowZero ? n < 0 : n <= 0)
    return { error: `${capitalizeFirst(label)} debe ser mayor ${opts.allowZero ? 'o igual a' : 'que'} cero.` };
  if (opts.max !== undefined && n > opts.max)
    return { error: `${capitalizeFirst(label)} no puede ser mayor que ${opts.maxLabel ?? String(opts.max)}.` };
  return { value: n };
}

/** Factor de potencia: 0 < FP ≤ 1. */
export function checkPowerFactor(raw: string, label = 'el factor de potencia'): FieldCheck {
  return checkPositive(raw, label, { max: 1, maxLabel: '1' });
}

export type Validation<K extends string> =
  { ok: true; values: Record<K, number> } | { ok: false; errors: Partial<Record<K, string>> };

/** Reúne varias validaciones: o todos los valores, o los mensajes de error por campo. */
export function collectChecks<K extends string>(checks: Record<K, FieldCheck>): Validation<K> {
  const errors: Partial<Record<K, string>> = {};
  const values = {} as Record<K, number>;
  let ok = true;
  for (const key of Object.keys(checks) as K[]) {
    const c = checks[key];
    if (c.error !== undefined) {
      errors[key] = c.error;
      ok = false;
    } else values[key] = c.value;
  }
  return ok ? { ok, values } : { ok, errors };
}

function capitalizeFirst(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function assertPositive(name: string, n: number): void {
  if (!Number.isFinite(n) || n <= 0) throw new RangeError(`${name} debe ser un número mayor que cero`);
}

function assertPowerFactor(name: string, fp: number): void {
  if (!Number.isFinite(fp) || fp <= 0 || fp > 1) throw new RangeError(`${name} debe estar entre 0 (excluido) y 1`);
}

// ---------------------------------------------------------------------------
// Corriente a partir de potencia
// ---------------------------------------------------------------------------

/** Corriente de línea: mono I = P / (V·FP); tri I = P / (√3·V_L·FP). */
export function currentFromPower(system: PhaseSystem, powerW: number, voltageV: number, pf: number): number {
  assertPositive('La potencia', powerW);
  assertPositive('La tensión', voltageV);
  assertPowerFactor('El factor de potencia', pf);
  return powerW / ((system === 'tri' ? SQRT3 : 1) * voltageV * pf);
}

// ---------------------------------------------------------------------------
// Caída de tensión
// ---------------------------------------------------------------------------

export interface VoltageDropInput {
  system: PhaseSystem;
  /** Tensión nominal: fase-neutro en monofásico, línea-línea en trifásico (V). */
  voltageV: number;
  /** Corriente de carga (A). */
  currentA: number;
  /** Longitud de un solo sentido del circuito (m). */
  lengthM: number;
  material: ConductorMaterial;
  size: string;
}

export interface VoltageDropResult {
  dropV: number;
  dropPct: number;
  /** Tensión estimada en la carga (V). */
  loadVoltageV: number;
  /** Resistencia usada (Ω/km). */
  ohmPerKm: number;
  /** Supera la recomendación usual de 3 % para circuito ramal. */
  exceedsBranch: boolean;
  /** Supera la recomendación usual de 5 % total (alimentador + ramal). */
  exceedsTotal: boolean;
}

/**
 * Caída de tensión por resistencia (método simplificado, conservador frente a R·cos φ):
 * monofásico ΔV = 2·I·R·L (ida y vuelta); trifásico equilibrado ΔV = √3·I·R·L (línea-línea).
 */
export function voltageDrop(input: VoltageDropInput): VoltageDropResult {
  const { system, voltageV, currentA, lengthM, material, size } = input;
  assertPositive('La tensión', voltageV);
  assertPositive('La corriente', currentA);
  assertPositive('La longitud', lengthM);
  const conductor = findConductor(size);
  if (!conductor) throw new RangeError(`Calibre desconocido: ${size}`);
  const ohmPerKm = conductor.ohmPerKm[material];
  const k = system === 'tri' ? SQRT3 : 2;
  const dropV = (k * currentA * ohmPerKm * lengthM) / 1000;
  const dropPct = (dropV / voltageV) * 100;
  return {
    dropV,
    dropPct,
    loadVoltageV: voltageV - dropV,
    ohmPerKm,
    exceedsBranch: dropPct > DROP_LIMIT_BRANCH_PCT,
    exceedsTotal: dropPct > DROP_LIMIT_TOTAL_PCT,
  };
}

// ---------------------------------------------------------------------------
// Corrección del factor de potencia
// ---------------------------------------------------------------------------

export interface PfCorrectionInput {
  system: PhaseSystem;
  /** Potencia activa (kW). */
  powerKW: number;
  pfCurrent: number;
  pfTarget: number;
  /** Tensión: fase-neutro en monofásico, línea-línea en trifásico (V). */
  voltageV: number;
  /** Frecuencia (Hz). En Colombia, 60 Hz. */
  frequencyHz: number;
}

export interface PfCorrectionResult {
  /** Potencia reactiva antes y después (kVAR). */
  qBeforeKVAR: number;
  qAfterKVAR: number;
  /** Potencia del banco de condensadores (kVAR). */
  bankKVAR: number;
  /** Potencia aparente antes y después (kVA). */
  sBeforeKVA: number;
  sAfterKVA: number;
  /** Corriente de línea antes y después (A). */
  currentBeforeA: number;
  currentAfterA: number;
  /** Monofásico: capacitancia única (µF). */
  capacitanceSingleUF?: number;
  /** Trifásico, condensadores en estrella: por fase (µF), cada uno a V_L/√3. */
  capacitanceStarUF?: number;
  /** Trifásico, condensadores en delta: por fase (µF), cada uno a V_L. */
  capacitanceDeltaUF?: number;
}

const tanFromPf = (pf: number) => Math.sqrt(1 - pf * pf) / pf;

/**
 * Qc = P·(tan φ1 − tan φ2).
 * Monofásico: C = Qc / (ω·V²). Trifásico estrella: C = Qc / (ω·V_L²) por fase;
 * trifásico delta: C = Qc / (3·ω·V_L²) por fase (cada rama ve la tensión de línea).
 */
export function powerFactorCorrection(input: PfCorrectionInput): PfCorrectionResult {
  const { system, powerKW, pfCurrent, pfTarget, voltageV, frequencyHz } = input;
  assertPositive('La potencia', powerKW);
  assertPositive('La tensión', voltageV);
  assertPositive('La frecuencia', frequencyHz);
  assertPowerFactor('El factor de potencia actual', pfCurrent);
  assertPowerFactor('El factor de potencia deseado', pfTarget);
  if (pfTarget <= pfCurrent) throw new RangeError('El factor de potencia deseado debe ser mayor que el actual');

  const qBeforeKVAR = powerKW * tanFromPf(pfCurrent);
  const qAfterKVAR = powerKW * tanFromPf(pfTarget);
  const bankKVAR = qBeforeKVAR - qAfterKVAR;
  const omega = 2 * Math.PI * frequencyHz;
  const qVAR = bankKVAR * 1000;
  const v2 = voltageV * voltageV;
  const pW = powerKW * 1000;
  const result: PfCorrectionResult = {
    qBeforeKVAR,
    qAfterKVAR,
    bankKVAR,
    sBeforeKVA: powerKW / pfCurrent,
    sAfterKVA: powerKW / pfTarget,
    currentBeforeA: currentFromPower(system, pW, voltageV, pfCurrent),
    currentAfterA: currentFromPower(system, pW, voltageV, pfTarget),
  };
  if (system === 'mono') {
    result.capacitanceSingleUF = (qVAR / (omega * v2)) * 1e6;
  } else {
    result.capacitanceStarUF = (qVAR / (omega * v2)) * 1e6;
    result.capacitanceDeltaUF = (qVAR / (3 * omega * v2)) * 1e6;
  }
  return result;
}

// ---------------------------------------------------------------------------
// Ley de Ohm y potencia
// ---------------------------------------------------------------------------

export interface OhmInput {
  voltageV?: number;
  currentA?: number;
  resistanceOhm?: number;
}

export interface OhmResult {
  voltageV: number;
  currentA: number;
  resistanceOhm: number;
  /** Potencia disipada en la resistencia (W). */
  powerW: number;
}

/** Ley de Ohm (V = I·R) con exactamente dos de los tres datos; P = V·I. */
export function ohmsLaw(input: OhmInput): OhmResult {
  const given = (['voltageV', 'currentA', 'resistanceOhm'] as const).filter((k) => input[k] !== undefined);
  if (given.length !== 2) throw new RangeError('Escribe exactamente dos de los tres valores: V, I o R');
  for (const k of given) assertPositive(k, input[k] as number);
  let { voltageV, currentA, resistanceOhm } = input;
  if (voltageV === undefined) voltageV = (currentA as number) * (resistanceOhm as number);
  else if (currentA === undefined) currentA = voltageV / (resistanceOhm as number);
  else resistanceOhm = voltageV / currentA;
  return {
    voltageV,
    currentA: currentA as number,
    resistanceOhm: resistanceOhm as number,
    powerW: voltageV * (currentA as number),
  };
}

export interface AcPowerInput {
  system: PhaseSystem;
  /** Tensión: fase-neutro en monofásico, línea-línea en trifásico (V). */
  voltageV: number;
  currentA: number;
  pf: number;
}

export interface AcPowerResult {
  /** Potencia aparente (VA), activa (W) y reactiva (VAR). */
  apparentVA: number;
  activeW: number;
  reactiveVAR: number;
}

/** S = k·V·I (k = 1 mono, √3 tri); P = S·FP; Q = S·sen φ. */
export function acPower(input: AcPowerInput): AcPowerResult {
  const { system, voltageV, currentA, pf } = input;
  assertPositive('La tensión', voltageV);
  assertPositive('La corriente', currentA);
  assertPowerFactor('El factor de potencia', pf);
  const apparentVA = (system === 'tri' ? SQRT3 : 1) * voltageV * currentA;
  return { apparentVA, activeW: apparentVA * pf, reactiveVAR: apparentVA * Math.sqrt(1 - pf * pf) };
}

// ---------------------------------------------------------------------------
// Formato numérico es-CO
// ---------------------------------------------------------------------------

const formatters = new Map<number, Intl.NumberFormat>();

/** Formatea con separadores de Colombia: «1.234,57». */
export function formatNumber(n: number, maxDecimals = 2): string {
  let f = formatters.get(maxDecimals);
  if (!f) {
    f = new Intl.NumberFormat('es-CO', { maximumFractionDigits: maxDecimals, minimumFractionDigits: 0 });
    formatters.set(maxDecimals, f);
  }
  const out = f.format(n);
  // Evita «-0» cuando el valor redondea a cero.
  return /^[-−]0(,0+)?$/.test(out) ? out.slice(1) : out;
}
