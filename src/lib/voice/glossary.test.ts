import { describe, expect, it } from 'vitest';
import { appendDictation, foldText, postprocessTranscript } from './glossary';

// Conjunto de oro: frases como las devuelve el reconocimiento del navegador (es-CO) → texto esperado.
const GOLDEN: [string, string][] = [
  ['el transformador es de 75 kva', 'el transformador es de 75 kVA'],
  ['necesito un transformador de 112,5 kilovoltio amperios', 'necesito un transformador de 112,5 kVA'],
  [
    'la subestación tiene 2 transformadores de 500 kilovoltios amperios',
    'la subestación tiene 2 transformadores de 500 kVA',
  ],
  ['cuántos k v a tiene la planta', 'cuántos kVA tiene la planta'],
  ['un sistema fotovoltaico de 10 kilovatios', 'un sistema fotovoltaico de 10 kW'],
  ['el consumo fue de 350 kilovatios hora este mes', 'el consumo fue de 350 kWh este mes'],
  ['la factura dice 420 kwh', 'la factura dice 420 kWh'],
  ['la granja solar de 19,9 megavatios', 'la granja solar de 19,9 MW'],
  ['la red de 13,2 kilovoltios del operador', 'la red de 13,2 kV del operador'],
  ['medimos 220 voltios entre fases', 'medimos 220 V entre fases'],
  ['el interruptor es de 100 amperios', 'el interruptor es de 100 A'],
  ['la frecuencia nominal es 60 hercios', 'la frecuencia nominal es 60 Hz'],
  ['la resistencia de puesta tierra dio 8 ohmios', 'la resistencia de puesta a tierra dio 8 Ω'],
  ['según el retie la instalación debe certificarse', 'según el RETIE la instalación debe certificarse'],
  ['lo dice el artículo 15 del re tie', 'lo dice el artículo 15 del RETIE'],
  ['Retie y retilap aplican en este proyecto', 'RETIE y RETILAP aplican en este proyecto'],
  ['la resolución de la creg sobre autogeneración', 'la resolución de la CREG sobre autogeneración'],
  ['la c r e g publicó la tarifa', 'la CREG publicó la tarifa'],
  ['el diseño cumple la ntc 2050', 'el diseño cumple la NTC 2050'],
  ['según la n t c dos mil cincuenta sección 250', 'según la NTC 2050 sección 250'],
  ['la upme publicó el plan de expansión', 'la UPME publicó el plan de expansión'],
  ['tengo matrícula del copnia', 'tengo matrícula del COPNIA'],
  ['el técnico tiene matrícula conte vigente', 'el técnico tiene matrícula CONTE vigente'],
  ['le conté al cliente que el conte exige matrícula', 'le conté al cliente que el CONTE exige matrícula'],
  ['voy a contestar la pregunta del foro', 'voy a contestar la pregunta del foro'],
  ['revisa el spt y los dps del tablero', 'revisa el SPT y los DPS del tablero'],
  ['instalamos un d p s tipo 2', 'instalamos un DPS tipo 2'],
  ['la planta de acpm respalda la carga', 'la planta de ACPM respalda la carga'],
  ['Puesta tierra de la subestación', 'Puesta a tierra de la subestación'],
  ['la malla de puesta de tierra quedó lista', 'la malla de puesta a tierra quedó lista'],
  ['curso de trabajo alturas y nfpa 70 e', 'curso de trabajo en alturas y NFPA 70E'],
  ['el banco de condensadores de 50 kilovares', 'el banco de condensadores de 50 kVAR'],
  ['   espacios   de   más   en 45kva  ', 'espacios de más en 45 kVA'],
];

// Frases que NO deben cambiar (falsos positivos dentro de palabras o palabras comunes).
const UNCHANGED = [
  'voy a contestar mañana',
  'el contenido del curso es muy bueno',
  'me retiré temprano del retiro',
  'la crema y el crecimiento',
  'el kiosko de la esquina',
  'de 10 a 20 personas',
  'el reloj marca las 5 en punto',
  'Neiva, Huila, a las 8 de la mañana',
  'la tierra del Huila es fértil',
];

describe('postprocessTranscript — conjunto de oro', () => {
  it('tiene al menos 25 frases de referencia', () => {
    expect(GOLDEN.length).toBeGreaterThanOrEqual(25);
  });

  it.each(GOLDEN)('«%s»', (input, expected) => {
    expect(postprocessTranscript(input)).toBe(expected);
  });

  it('acierta al menos el 95 % de las siglas del conjunto', () => {
    const ok = GOLDEN.filter(([i, e]) => postprocessTranscript(i) === e).length;
    expect(ok / GOLDEN.length).toBeGreaterThanOrEqual(0.95);
  });
});

describe('postprocessTranscript — sin falsos positivos', () => {
  it.each(UNCHANGED)('«%s» queda igual', (text) => {
    expect(postprocessTranscript(text)).toBe(text);
  });

  it('no distingue tildes ni mayúsculas en las siglas', () => {
    expect(postprocessTranscript('RETÍE y Creg')).toBe('RETIE y CREG');
    expect(postprocessTranscript('UPME, Upme y upme')).toBe('UPME, UPME y UPME');
  });

  it('es idempotente', () => {
    for (const [input] of GOLDEN) {
      const once = postprocessTranscript(input);
      expect(postprocessTranscript(once)).toBe(once);
    }
  });
});

describe('foldText', () => {
  it('conserva la longitud del texto', () => {
    const text = 'Árbol ÑANDÚ kVA — 🔌 ñ';
    expect(foldText(text)).toHaveLength(text.length);
    expect(foldText('Árbol')).toBe('arbol');
  });
});

describe('appendDictation', () => {
  it('agrega al final sin borrar lo escrito', () => {
    expect(appendDictation('Hola', 'mundo')).toBe('Hola mundo');
    expect(appendDictation('Hola ', ' mundo ')).toBe('Hola mundo');
    expect(appendDictation('', 'texto')).toBe('texto');
    expect(appendDictation('igual', '   ')).toBe('igual');
    expect(appendDictation('abc', 'defgh', 6)).toBe('abc de');
  });
});
