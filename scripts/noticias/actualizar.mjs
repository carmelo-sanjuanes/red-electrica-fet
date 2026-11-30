#!/usr/bin/env node
// Actualiza public/data/noticias-sector.json con titulares reales de la UPME (y de la CREG cuando
// se active). Lo ejecuta el workflow de GitHub Pages antes del build; también se puede correr a mano:
//   node scripts/noticias/actualizar.mjs [--salida ruta.json]
// Garantías: si una fuente falla se conservan sus ítems previos, y el archivo se escribe de forma
// atómica (archivo temporal + rename), así que nunca queda a medias ni roto.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { combinar, parsearListadoCreg, parsearRssUpme } from './parsers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SALIDA_POR_DEFECTO = path.resolve(__dirname, '..', '..', 'public', 'data', 'noticias-sector.json');

export const UPME_FEED = 'https://www.upme.gov.co/feed/';
export const CREG_LISTADOS = {
  resolucion: 'https://creg.gov.co/loader.php?lServicio=Documentos&lFuncion=infoCategoriaConsumo&tipo=RE',
  consulta: 'https://creg.gov.co/loader.php?lServicio=Documentos&lFuncion=infoCategoriaConsumo&tipo=PR',
};
/** TODO(CREG): ver parsearListadoCreg en parsers.mjs. Desactivado hasta confirmar el HTML real. */
export const CREG_HABILITADO = false;

const TIEMPO_MAX_MS = 20_000;
const MAX_BYTES = 3 * 1024 * 1024;

async function descargar(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'ComunidadElectrica-Noticias/1.0 (+lector de titulares)',
      Accept: 'application/rss+xml, application/xml, text/xml, text/html;q=0.8',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(TIEMPO_MAX_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
  const texto = await res.text();
  if (texto.length > MAX_BYTES) throw new Error(`Respuesta demasiado grande en ${url}`);
  return texto;
}

async function leerPrevio(ruta) {
  try {
    const datos = JSON.parse(await fs.readFile(ruta, 'utf8'));
    return Array.isArray(datos?.items) ? datos.items : [];
  } catch {
    return [];
  }
}

/**
 * Ejecuta la actualización. `obtener` se puede inyectar en pruebas (url → texto).
 * @returns {Promise<{datos: object, errores: string[]}>}
 */
export async function actualizar({ salida = SALIDA_POR_DEFECTO, obtener = descargar, ahora = new Date() } = {}) {
  const previos = await leerPrevio(salida);
  const errores = [];
  const nuevos = {};
  const fuentes = [];

  try {
    nuevos.UPME = parsearRssUpme(await obtener(UPME_FEED));
    fuentes.push({ nombre: 'UPME', url: UPME_FEED, estado: 'ok', items: nuevos.UPME.length });
  } catch (err) {
    nuevos.UPME = null;
    errores.push(`UPME: ${err.message}`);
    fuentes.push({ nombre: 'UPME', url: UPME_FEED, estado: 'error' });
  }

  if (CREG_HABILITADO) {
    try {
      const listas = await Promise.all(
        Object.entries(CREG_LISTADOS).map(async ([tipo, url]) => parsearListadoCreg(await obtener(url), tipo)),
      );
      nuevos.CREG = listas.flat();
      fuentes.push({ nombre: 'CREG', url: 'https://creg.gov.co', estado: 'ok', items: nuevos.CREG.length });
    } catch (err) {
      nuevos.CREG = null;
      errores.push(`CREG: ${err.message}`);
      fuentes.push({ nombre: 'CREG', url: 'https://creg.gov.co', estado: 'error' });
    }
  } else {
    fuentes.push({ nombre: 'CREG', url: 'https://creg.gov.co', estado: 'desactivada' });
  }

  const datos = { generado: ahora.toISOString(), fuentes, items: combinar(previos, nuevos) };
  await fs.mkdir(path.dirname(salida), { recursive: true });
  const temporal = `${salida}.${process.pid}.tmp`;
  await fs.writeFile(temporal, `${JSON.stringify(datos, null, 2)}\n`, 'utf8');
  await fs.rename(temporal, salida);
  return { datos, errores };
}

const esPrincipal = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (esPrincipal) {
  const i = process.argv.indexOf('--salida');
  const salida = i > -1 && process.argv[i + 1] ? path.resolve(process.argv[i + 1]) : SALIDA_POR_DEFECTO;
  actualizar({ salida })
    .then(({ datos, errores }) => {
      for (const e of errores) console.warn(`Aviso: ${e} (se conservan los titulares previos de esa fuente)`);
      console.log(`Noticias del sector: ${datos.items.length} titulares en ${path.relative(process.cwd(), salida)}`);
      // Sale con 1 si alguna fuente falló, para que se vea en el workflow (allí es continue-on-error).
      process.exitCode = errores.length ? 1 : 0;
    })
    .catch((err) => {
      console.error(`No se pudo actualizar noticias-sector.json: ${err.message}`);
      process.exitCode = 1;
    });
}
