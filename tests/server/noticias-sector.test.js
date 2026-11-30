import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import {
  MAX_ITEMS,
  combinar,
  enlaceSeguro,
  fechaISO,
  fechaLimiteDesdeTexto,
  itemValido,
  parsearListadoCreg,
  parsearRssUpme,
  textoPlano,
} from '../../scripts/noticias/parsers.mjs';
import { CREG_HABILITADO, UPME_FEED, actualizar } from '../../scripts/noticias/actualizar.mjs';
import { makeTestApp } from './helpers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'noticias', 'upme-feed.xml'), 'utf8');
const JSON_INICIAL = path.join(__dirname, '..', '..', 'public', 'data', 'noticias-sector.json');

describe('textoPlano', () => {
  it('quita HTML, CDATA, scripts y entidades', () => {
    expect(textoPlano('<![CDATA[<p>Hola &amp; <b>adiós</b></p>]]>')).toBe('Hola & adiós');
    expect(textoPlano('&lt;script&gt;alert(1)&lt;/script&gt;Texto')).toBe('Texto');
    expect(textoPlano('Circular&#8230; &#x2013; &nbsp;fin')).toBe('Circular… – fin');
    expect(textoPlano(null)).toBe('');
  });
});

describe('enlaceSeguro', () => {
  it('solo https del dominio esperado, sin utm ni fragmento', () => {
    expect(enlaceSeguro('https://www.upme.gov.co/a/?utm_source=rss&x=1#y', 'upme.gov.co')).toBe(
      'https://www.upme.gov.co/a/?x=1',
    );
    expect(enlaceSeguro('https://upme.gov.co/', 'upme.gov.co')).toBe('https://upme.gov.co/');
    expect(enlaceSeguro('http://www.upme.gov.co/', 'upme.gov.co')).toBeNull();
    expect(enlaceSeguro('https://upme.gov.co.malo.com/', 'upme.gov.co')).toBeNull();
    expect(enlaceSeguro('https://falsoupme.gov.co/', 'upme.gov.co')).toBeNull();
    expect(enlaceSeguro('https://user:pw@www.upme.gov.co/', 'upme.gov.co')).toBeNull();
    expect(enlaceSeguro('javascript:alert(1)', 'upme.gov.co')).toBeNull();
    expect(enlaceSeguro('https://creg.gov.co/x', 'upme.gov.co')).toBeNull();
  });
});

describe('fechas', () => {
  it('convierte RFC 822 y DD-MM-AAAA a ISO', () => {
    expect(fechaISO('Tue, 29 Sep 2026 15:47:17 +0000')).toBe('2026-09-29T15:47:17.000Z');
    expect(fechaISO('24-11-2026')).toBe('2026-11-24T17:00:00.000Z');
    expect(fechaISO('no es fecha')).toBeNull();
    expect(fechaISO('Mon, 01 Jan 1970 00:00:00 +0000')).toBeNull();
  });

  it('detecta una fecha límite de comentarios explícita y rechaza las imposibles', () => {
    expect(fechaLimiteDesdeTexto('Se reciben comentarios hasta el 25 de septiembre de 2026.')).toBe(
      '2026-09-26T04:59:00.000Z',
    );
    expect(fechaLimiteDesdeTexto('Plazo para comentarios: hasta el viernes 4 de diciembre de 2026')).toBe(
      '2026-12-05T04:59:00.000Z',
    );
    expect(fechaLimiteDesdeTexto('Comentarios hasta el 31 de febrero de 2026')).toBeNull();
    expect(fechaLimiteDesdeTexto('Publicada el 25 de septiembre de 2026')).toBeNull();
  });
});

describe('parsearRssUpme', () => {
  const items = parsearRssUpme(FIXTURE);

  it('extrae solo ítems válidos con enlace https de upme.gov.co', () => {
    expect(items.map((i) => i.titulo)).toEqual([
      'Circulares 094, 095 y 096 de 2026',
      'Circulares 089, 091 y 092 de 2026',
      'Caso de prueba: Resolución & aviso – texto con entidades',
    ]);
    for (const i of items) {
      expect(itemValido(i)).toBe(true);
      expect(i.fuente).toBe('UPME');
      expect(new URL(i.enlace).protocol).toBe('https:');
      expect(i.enlace).not.toMatch(/utm_/);
    }
    expect(items[0].enlace).toBe(
      'https://www.upme.gov.co/nosotros/biblioteca-juridica/biblioteca-juridica/?categoria=proyectos_normativos',
    );
    expect(items[0].fecha).toBe('2026-09-29T15:47:17.000Z');
    expect(items[2].fecha).toBe('2026-08-03T15:00:00.000Z');
  });

  it('clasifica, extrae plazo y nunca copia el cuerpo', () => {
    expect(items[0].tipo).toBe('circular');
    expect(items[1].tipo).toBe('consulta');
    expect(items[1].fechaLimiteComentarios).toBe('2026-09-26T04:59:00.000Z');
    expect(items[2].tipo).toBe('resolucion');
    expect(items[0].resumen).toBe(
      'Matriz de comentarios frente a los proyectos de Resolución que determinan el precio base…',
    );
    expect(items[2].resumen).toBe('Resumen escapado con etiquetas.');
    const json = JSON.stringify(items);
    expect(json).not.toMatch(/CUERPO COMPLETO|Vistas|appeared first|<|alert/);
    for (const i of items) if (i.resumen) expect(i.resumen.length).toBeLessThanOrEqual(180);
  });

  it('los id son estables entre ejecuciones', () => {
    expect(parsearRssUpme(FIXTURE).map((i) => i.id)).toEqual(items.map((i) => i.id));
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });

  it('rechaza lo que no es RSS', () => {
    expect(() => parsearRssUpme('<html><body>Error 503</body></html>')).toThrow(/RSS/);
    expect(() => parsearRssUpme('')).toThrow();
  });
});

describe('CREG (desactivada)', () => {
  it('no inventa ítems mientras no se confirme el HTML real', () => {
    expect(CREG_HABILITADO).toBe(false);
    expect(parsearListadoCreg('<html>…</html>', 'resolucion')).toEqual([]);
  });
});

describe('combinar', () => {
  const base = (n, fuente = 'UPME') => ({
    id: `${fuente.toLowerCase()}-${n}`,
    fuente,
    titulo: `Titular ${n}`,
    enlace: `https://www.${fuente.toLowerCase()}.gov.co/${n}`,
    fecha: new Date(Date.UTC(2026, 0, 1 + n)).toISOString(),
    tipo: 'noticia',
  });

  it('conserva los ítems previos de una fuente que falló', () => {
    const previos = [base(1), base(2, 'CREG')];
    const r = combinar(previos, { UPME: null, CREG: [base(3, 'CREG')] });
    expect(r.map((i) => i.id)).toEqual(['creg-3', 'upme-1']);
  });

  it('ordena por fecha, quita duplicados, descarta inválidos y limita a 30', () => {
    const nuevos = Array.from({ length: 40 }, (_, k) => base(k));
    const malo = { ...base(99), enlace: 'https://otro.com/x' };
    const r = combinar([base(5), malo], { UPME: [...nuevos, base(5), malo] });
    expect(r).toHaveLength(MAX_ITEMS);
    expect(r[0].id).toBe('upme-39');
    expect(new Set(r.map((i) => i.id)).size).toBe(MAX_ITEMS);
    expect(r.some((i) => i.enlace.includes('otro.com'))).toBe(false);
  });

  it('las fuentes no consultadas conservan lo que había', () => {
    expect(combinar([base(1, 'CREG')], { UPME: [] }).map((i) => i.id)).toEqual(['creg-1']);
  });
});

describe('actualizar', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'noticias-'));
  const salida = path.join(dir, 'noticias-sector.json');
  afterEach(() => fs.rmSync(salida, { force: true }));

  it('escribe el JSON con la forma esperada', async () => {
    const { datos, errores } = await actualizar({
      salida,
      obtener: async (url) => (url === UPME_FEED ? FIXTURE : ''),
      ahora: new Date('2026-11-30T11:00:00Z'),
    });
    expect(errores).toEqual([]);
    const leido = JSON.parse(fs.readFileSync(salida, 'utf8'));
    expect(leido).toEqual(datos);
    expect(leido.generado).toBe('2026-11-30T11:00:00.000Z');
    expect(leido.items).toHaveLength(3);
    expect(leido.fuentes.map((f) => [f.nombre, f.estado])).toEqual([
      ['UPME', 'ok'],
      ['CREG', 'desactivada'],
    ]);
    expect(fs.readdirSync(dir).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('si la fuente falla conserva los ítems previos y el archivo sigue siendo JSON válido', async () => {
    await actualizar({ salida, obtener: async () => FIXTURE });
    const { datos, errores } = await actualizar({
      salida,
      obtener: async () => {
        throw new Error('sin red');
      },
    });
    expect(errores).toEqual(['UPME: sin red']);
    expect(datos.items).toHaveLength(3);
    expect(datos.fuentes[0].estado).toBe('error');
    expect(JSON.parse(fs.readFileSync(salida, 'utf8')).items).toHaveLength(3);
  });

  it('tolera un JSON previo roto y una respuesta que no es RSS', async () => {
    fs.writeFileSync(salida, '{ roto');
    const { datos, errores } = await actualizar({ salida, obtener: async () => '<html>Mantenimiento</html>' });
    expect(errores).toHaveLength(1);
    expect(datos.items).toEqual([]);
    expect(() => JSON.parse(fs.readFileSync(salida, 'utf8'))).not.toThrow();
  });

  it('el JSON inicial del repositorio es válido', () => {
    const datos = JSON.parse(fs.readFileSync(JSON_INICIAL, 'utf8'));
    expect(typeof datos.generado).toBe('string');
    expect(Array.isArray(datos.items)).toBe(true);
    for (const i of datos.items) expect(itemValido(i)).toBe(true);
  });
});

describe('servidor Express', () => {
  it('sirve data/noticias-sector.json desde el build (dist/)', async () => {
    const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'noticias-dist-'));
    fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>x</title>');
    fs.mkdirSync(path.join(dist, 'data'));
    fs.copyFileSync(JSON_INICIAL, path.join(dist, 'data', 'noticias-sector.json'));
    const t = makeTestApp({ distDir: dist, seed: false });
    try {
      const res = await request(t.app).get('/data/noticias-sector.json');
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(Array.isArray(res.body.items)).toBe(true);
    } finally {
      t.close();
      fs.rmSync(dist, { recursive: true, force: true });
    }
  });
});
