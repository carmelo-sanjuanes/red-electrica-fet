import { describe, expect, it } from 'vitest';
import {
  CONDUCTORS,
  acPower,
  checkPositive,
  checkPowerFactor,
  currentFromPower,
  findConductor,
  formatNumber,
  ohmsLaw,
  parseDecimal,
  powerFactorCorrection,
  voltageDrop,
} from './calc';

// Los valores esperados se resolvieron a mano (calculadora) a partir de las fórmulas de calc.ts.

describe('parseDecimal', () => {
  it('acepta coma y punto decimal', () => {
    expect(parseDecimal('0,9')).toBe(0.9);
    expect(parseDecimal('0.9')).toBe(0.9);
    expect(parseDecimal(' 220 ')).toBe(220);
    expect(parseDecimal(',5')).toBe(0.5);
  });

  it('acepta punto de miles con coma decimal', () => {
    expect(parseDecimal('1.500,5')).toBe(1500.5);
    expect(parseDecimal('12.000,0')).toBe(12000);
  });

  it('rechaza texto que no es número', () => {
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
    expect(parseDecimal('12a')).toBeNull();
    expect(parseDecimal('1,2,3')).toBeNull();
    expect(parseDecimal('1e3')).toBeNull();
  });
});

describe('checkPositive / checkPowerFactor', () => {
  it('devuelve el valor si es válido', () => {
    expect(checkPositive('120', 'la tensión')).toEqual({ value: 120 });
  });

  it('pide el dato cuando está vacío', () => {
    expect(checkPositive('  ', 'la tensión').error).toBe('Escribe la tensión.');
  });

  it('explica cuando no es número o no es positivo', () => {
    expect(checkPositive('x', 'la tensión').error).toMatch(/^La tensión debe ser un número/);
    expect(checkPositive('0', 'la tensión').error).toBe('La tensión debe ser mayor que cero.');
    expect(checkPositive('-3', 'la tensión').error).toBe('La tensión debe ser mayor que cero.');
    expect(checkPositive('0', 'la tensión', { allowZero: true })).toEqual({ value: 0 });
  });

  it('limita el factor de potencia a (0, 1]', () => {
    expect(checkPowerFactor('1')).toEqual({ value: 1 });
    expect(checkPowerFactor('0,85')).toEqual({ value: 0.85 });
    expect(checkPowerFactor('1,2').error).toBe('El factor de potencia no puede ser mayor que 1.');
    expect(checkPowerFactor('0').error).toBe('El factor de potencia debe ser mayor que cero.');
  });
});

describe('tabla de conductores (NEC Cap. 9 Tabla 8, 75 °C)', () => {
  it('convierte Ω/kft publicados a Ω/km', () => {
    // 12 AWG cobre: 1,98 Ω/kft / 0,3048 = 6,4961 Ω/km
    expect(findConductor('12 AWG')?.ohmPerKm.cobre).toBeCloseTo(6.4961, 4);
    // 4/0 AWG aluminio: 0,100 Ω/kft → 0,32808 Ω/km
    expect(findConductor('4/0 AWG')?.ohmPerKm.aluminio).toBeCloseTo(0.32808, 5);
  });

  it('la resistencia baja al aumentar el calibre y el aluminio supera al cobre', () => {
    for (let i = 1; i < CONDUCTORS.length; i++) {
      expect(CONDUCTORS[i].ohmPerKm.cobre).toBeLessThan(CONDUCTORS[i - 1].ohmPerKm.cobre);
      expect(CONDUCTORS[i].ohmPerKm.aluminio).toBeLessThan(CONDUCTORS[i - 1].ohmPerKm.aluminio);
    }
    for (const c of CONDUCTORS) expect(c.ohmPerKm.aluminio).toBeGreaterThan(c.ohmPerKm.cobre);
  });

  it('devuelve undefined para un calibre desconocido', () => {
    expect(findConductor('13 AWG')).toBeUndefined();
  });
});

describe('currentFromPower', () => {
  it('monofásico: 2.400 W, 120 V, FP 1 → 20 A', () => {
    expect(currentFromPower('mono', 2400, 120, 1)).toBeCloseTo(20, 10);
  });

  it('trifásico: 10 kW, 208 V, FP 0,9 → 30,840 A', () => {
    // √3·208·0,9 = 324,250 → 10.000 / 324,250 = 30,840
    expect(currentFromPower('tri', 10000, 208, 0.9)).toBeCloseTo(30.84, 2);
  });

  it('rechaza datos fuera de rango', () => {
    expect(() => currentFromPower('mono', 0, 120, 1)).toThrow(RangeError);
    expect(() => currentFromPower('mono', 100, 120, 1.1)).toThrow(RangeError);
    expect(() => currentFromPower('mono', 100, -1, 1)).toThrow(RangeError);
  });
});

describe('voltageDrop', () => {
  it('monofásico 120 V, 20 A, 30 m, 12 AWG Cu → 7,795 V (6,50 %)', () => {
    // ΔV = 2·20·30·0,0064961 = 7,7953 V; 7,7953/120 = 6,496 %
    const r = voltageDrop({
      system: 'mono',
      voltageV: 120,
      currentA: 20,
      lengthM: 30,
      material: 'cobre',
      size: '12 AWG',
    });
    expect(r.dropV).toBeCloseTo(7.7953, 3);
    expect(r.dropPct).toBeCloseTo(6.496, 2);
    expect(r.loadVoltageV).toBeCloseTo(112.2047, 3);
    expect(r.exceedsBranch).toBe(true);
    expect(r.exceedsTotal).toBe(true);
  });

  it('trifásico 208 V, 30,84 A, 50 m, 10 AWG Cu → 10,865 V (5,22 %)', () => {
    // R = 1,24/304,8 = 0,0040682 Ω/m; ΔV = √3·30,84·50·0,0040682 = 10,865 V
    const r = voltageDrop({
      system: 'tri',
      voltageV: 208,
      currentA: 30.84,
      lengthM: 50,
      material: 'cobre',
      size: '10 AWG',
    });
    expect(r.dropV).toBeCloseTo(10.865, 2);
    expect(r.dropPct).toBeCloseTo(5.224, 2);
  });

  it('monofásico 240 V, 10 A, 20 m, 10 AWG Cu → 1,63 V (0,68 %), dentro de 3 %', () => {
    // ΔV = 2·10·20·0,0040682 = 1,6273 V; 0,678 %
    const r = voltageDrop({
      system: 'mono',
      voltageV: 240,
      currentA: 10,
      lengthM: 20,
      material: 'cobre',
      size: '10 AWG',
    });
    expect(r.dropV).toBeCloseTo(1.6273, 3);
    expect(r.dropPct).toBeCloseTo(0.678, 2);
    expect(r.exceedsBranch).toBe(false);
    expect(r.exceedsTotal).toBe(false);
  });

  it('entre 3 % y 5 % supera solo la recomendación de ramal', () => {
    // 120 V, 10 A, 30 m, 10 AWG Cu: 2·10·30·0,0040682 = 2,4409 V → 2,03 %; con 50 m: 4,0682 V → 3,39 %
    const r = voltageDrop({
      system: 'mono',
      voltageV: 120,
      currentA: 10,
      lengthM: 50,
      material: 'cobre',
      size: '10 AWG',
    });
    expect(r.dropPct).toBeCloseTo(3.39, 2);
    expect(r.exceedsBranch).toBe(true);
    expect(r.exceedsTotal).toBe(false);
  });

  it('trifásico 480 V, 100 A, 100 m, 2/0 AWG aluminio → 9,04 V (1,88 %)', () => {
    // R = 0,159/304,8 = 0,00052165 Ω/m; ΔV = √3·100·100·0,00052165 = 9,0353 V
    const r = voltageDrop({
      system: 'tri',
      voltageV: 480,
      currentA: 100,
      lengthM: 100,
      material: 'aluminio',
      size: '2/0 AWG',
    });
    expect(r.dropV).toBeCloseTo(9.0353, 3);
    expect(r.dropPct).toBeCloseTo(1.8824, 3);
  });

  it('rechaza calibre desconocido o datos no positivos', () => {
    const base = { system: 'mono' as const, voltageV: 120, currentA: 10, lengthM: 10, material: 'cobre' as const };
    expect(() => voltageDrop({ ...base, size: '13 AWG' })).toThrow(/Calibre desconocido/);
    expect(() => voltageDrop({ ...base, size: '12 AWG', lengthM: 0 })).toThrow(RangeError);
    expect(() => voltageDrop({ ...base, size: '12 AWG', currentA: Number.NaN })).toThrow(RangeError);
  });
});

describe('powerFactorCorrection', () => {
  it('trifásico 100 kW, FP 0,70 → 0,95, 480 V, 60 Hz', () => {
    // tan φ1 = 0,714143/0,70 = 1,020204; tan φ2 = 0,312250/0,95 = 0,328684
    // Qc = 100·(1,020204 − 0,328684) = 69,152 kVAR
    // ω = 376,991; C_Y = 69.152 / (376,991·480²) = 796,14 µF; C_Δ = 265,38 µF
    // I1 = 100.000/(√3·480·0,70) = 171,83 A; I2 = 100.000/(√3·480·0,95) = 126,61 A
    const r = powerFactorCorrection({
      system: 'tri',
      powerKW: 100,
      pfCurrent: 0.7,
      pfTarget: 0.95,
      voltageV: 480,
      frequencyHz: 60,
    });
    expect(r.qBeforeKVAR).toBeCloseTo(102.0204, 3);
    expect(r.qAfterKVAR).toBeCloseTo(32.8684, 3);
    expect(r.bankKVAR).toBeCloseTo(69.152, 2);
    expect(r.sBeforeKVA).toBeCloseTo(142.857, 2);
    expect(r.sAfterKVA).toBeCloseTo(105.263, 2);
    expect(r.capacitanceStarUF).toBeCloseTo(796.14, 1);
    expect(r.capacitanceDeltaUF).toBeCloseTo(265.38, 1);
    expect(r.capacitanceDeltaUF! * 3).toBeCloseTo(r.capacitanceStarUF!, 8);
    expect(r.capacitanceSingleUF).toBeUndefined();
    expect(r.currentBeforeA).toBeCloseTo(171.83, 1);
    expect(r.currentAfterA).toBeCloseTo(126.61, 1);
  });

  it('monofásico 5 kW, FP 0,80 → 1, 220 V, 60 Hz', () => {
    // Qc = 5·0,75 = 3,75 kVAR; C = 3.750/(376,991·220²) = 205,52 µF
    // I1 = 5.000/(220·0,8) = 28,409 A; I2 = 5.000/220 = 22,727 A
    const r = powerFactorCorrection({
      system: 'mono',
      powerKW: 5,
      pfCurrent: 0.8,
      pfTarget: 1,
      voltageV: 220,
      frequencyHz: 60,
    });
    expect(r.bankKVAR).toBeCloseTo(3.75, 6);
    expect(r.qAfterKVAR).toBeCloseTo(0, 10);
    expect(r.capacitanceSingleUF).toBeCloseTo(205.52, 1);
    expect(r.capacitanceStarUF).toBeUndefined();
    expect(r.currentBeforeA).toBeCloseTo(28.409, 2);
    expect(r.currentAfterA).toBeCloseTo(22.727, 2);
  });

  it('exige FP deseado mayor que el actual y datos válidos', () => {
    const base = { system: 'tri' as const, powerKW: 10, voltageV: 220, frequencyHz: 60 };
    expect(() => powerFactorCorrection({ ...base, pfCurrent: 0.9, pfTarget: 0.9 })).toThrow(/mayor que el actual/);
    expect(() => powerFactorCorrection({ ...base, pfCurrent: 0.9, pfTarget: 0.8 })).toThrow(RangeError);
    expect(() => powerFactorCorrection({ ...base, pfCurrent: 0, pfTarget: 0.9 })).toThrow(RangeError);
    expect(() => powerFactorCorrection({ ...base, pfCurrent: 0.8, pfTarget: 1.01 })).toThrow(RangeError);
    expect(() => powerFactorCorrection({ ...base, frequencyHz: 0, pfCurrent: 0.8, pfTarget: 0.9 })).toThrow(RangeError);
  });
});

describe('ohmsLaw', () => {
  it('V e I → R y P: 120 V, 10 A → 12 Ω, 1.200 W', () => {
    expect(ohmsLaw({ voltageV: 120, currentA: 10 })).toEqual({
      voltageV: 120,
      currentA: 10,
      resistanceOhm: 12,
      powerW: 1200,
    });
  });

  it('V y R → I: 220 V, 44 Ω → 5 A, 1.100 W', () => {
    const r = ohmsLaw({ voltageV: 220, resistanceOhm: 44 });
    expect(r.currentA).toBeCloseTo(5, 10);
    expect(r.powerW).toBeCloseTo(1100, 8);
  });

  it('I y R → V: 2,5 A, 48 Ω → 120 V, 300 W', () => {
    const r = ohmsLaw({ currentA: 2.5, resistanceOhm: 48 });
    expect(r.voltageV).toBeCloseTo(120, 10);
    expect(r.powerW).toBeCloseTo(300, 8);
  });

  it('exige exactamente dos datos positivos', () => {
    expect(() => ohmsLaw({ voltageV: 120 })).toThrow(/exactamente dos/);
    expect(() => ohmsLaw({ voltageV: 120, currentA: 1, resistanceOhm: 120 })).toThrow(/exactamente dos/);
    expect(() => ohmsLaw({ voltageV: 120, currentA: 0 })).toThrow(RangeError);
  });
});

describe('acPower', () => {
  it('monofásico 120 V, 10 A, FP 0,8 → 1.200 VA, 960 W, 720 VAR', () => {
    const r = acPower({ system: 'mono', voltageV: 120, currentA: 10, pf: 0.8 });
    expect(r.apparentVA).toBeCloseTo(1200, 8);
    expect(r.activeW).toBeCloseTo(960, 8);
    expect(r.reactiveVAR).toBeCloseTo(720, 8);
  });

  it('trifásico 220 V, 10 A, FP 0,8 → 3.810,5 VA, 3.048,4 W, 2.286,3 VAR', () => {
    const r = acPower({ system: 'tri', voltageV: 220, currentA: 10, pf: 0.8 });
    expect(r.apparentVA).toBeCloseTo(3810.51, 1);
    expect(r.activeW).toBeCloseTo(3048.41, 1);
    expect(r.reactiveVAR).toBeCloseTo(2286.31, 1);
  });

  it('rechaza FP inválido', () => {
    expect(() => acPower({ system: 'mono', voltageV: 120, currentA: 10, pf: 1.5 })).toThrow(RangeError);
  });
});

describe('formatNumber (es-CO)', () => {
  it('usa punto de miles y coma decimal', () => {
    expect(formatNumber(1234.567)).toBe('1.234,57');
    expect(formatNumber(0.5)).toBe('0,5');
    expect(formatNumber(12, 3)).toBe('12');
    expect(formatNumber(796.1549, 1)).toBe('796,2');
  });

  it('no muestra «-0»', () => {
    expect(formatNumber(-0)).toBe('0');
    expect(formatNumber(-0.0001)).toBe('0');
  });
});
