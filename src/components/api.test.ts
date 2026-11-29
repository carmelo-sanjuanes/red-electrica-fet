import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initials, splitTags, timeAgo } from './api';

describe('initials', () => {
  it('toma la inicial del nombre y del primer apellido', () => {
    expect(initials('Ana María Rojas')).toBe('AM');
    expect(initials('carmelo lópez')).toBe('CL');
  });

  it('ignora títulos profesionales al inicio', () => {
    expect(initials('Ing. Laura Gómez')).toBe('LG');
    expect(initials('Dra. Paula Ortiz')).toBe('PO');
    expect(initials('MSc. Jorge Pérez')).toBe('JP');
  });

  it('funciona con una sola palabra y con espacios extra', () => {
    expect(initials('Electrohuila')).toBe('E');
    expect(initials('   Juan    Díaz  ')).toBe('JD');
  });

  it('devuelve un marcador cuando no hay texto', () => {
    expect(initials('')).toBe('·');
    expect(initials('   ')).toBe('·');
  });
});

describe('timeAgo', () => {
  const NOW = new Date('2026-03-15T12:00:00-05:00');

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const ago = (seconds: number) => new Date(NOW.getTime() - seconds * 1000).toISOString();

  it('describe tiempos recientes en español', () => {
    expect(timeAgo(ago(10))).toBe('hace un momento');
    expect(timeAgo(ago(5 * 60))).toBe('hace 5 min');
    expect(timeAgo(ago(3 * 3600))).toBe('hace 3 h');
  });

  it('usa "ayer" y días para la última semana', () => {
    expect(timeAgo(ago(86400))).toBe('ayer');
    expect(timeAgo(ago(3 * 86400))).toBe('hace 3 días');
  });

  it('muestra la fecha completa para fechas antiguas', () => {
    const text = timeAgo('2025-12-01T15:00:00Z');
    expect(text).toMatch(/2025/);
    expect(text).not.toMatch(/^hace/);
  });

  it('devuelve cadena vacía para fechas inválidas', () => {
    expect(timeAgo('no-es-fecha')).toBe('');
  });
});

describe('splitTags', () => {
  it('separa por comas, numerales y saltos de línea, y recorta espacios', () => {
    expect(splitTags('RETIE, #NTC2050\n fotovoltaica ')).toEqual(['RETIE', 'NTC2050', 'fotovoltaica']);
  });

  it('descarta etiquetas vacías', () => {
    expect(splitTags(',, # ,\n')).toEqual([]);
  });

  it('limita a 8 etiquetas', () => {
    const many = Array.from({ length: 12 }, (_, i) => `t${i}`).join(',');
    expect(splitTags(many)).toHaveLength(8);
  });
});
