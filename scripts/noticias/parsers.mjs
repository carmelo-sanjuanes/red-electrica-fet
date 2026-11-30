// Funciones puras para «Noticias del sector» (sin red ni disco): se prueban con fixtures en
// tests/server/noticias-sector.test.js. Derechos de autor: solo se guarda titular, fecha, fuente,
// enlace y, si el propio feed lo trae, un resumen corto; nunca el cuerpo de la publicación.

export const MAX_ITEMS = 30;
export const MAX_RESUMEN = 180;
export const MAX_TITULO = 220;

/** Dominios permitidos por fuente: el enlace debe ser https y de ese dominio (o un subdominio). */
export const DOMINIOS = {
  UPME: 'upme.gov.co',
  CREG: 'creg.gov.co',
};

const ENTIDADES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  laquo: '«',
  raquo: '»',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  ntilde: 'ñ',
  Ntilde: 'Ñ',
  uuml: 'ü',
  Uuml: 'Ü',
  ordm: 'º',
  ordf: 'ª',
  deg: '°',
};

/** Decodifica entidades HTML/XML con nombre y numéricas. */
export function decodificarEntidades(texto) {
  return String(texto).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, cod) => {
    if (cod[0] === '#') {
      const n = cod[1] === 'x' || cod[1] === 'X' ? parseInt(cod.slice(2), 16) : parseInt(cod.slice(1), 10);
      if (!Number.isFinite(n) || n <= 0 || n > 0x10ffff) return '';
      try {
        return String.fromCodePoint(n);
      } catch {
        return '';
      }
    }
    return Object.hasOwn(ENTIDADES, cod) ? ENTIDADES[cod] : m;
  });
}

/** Texto plano: sin CDATA, sin etiquetas, sin scripts/estilos, entidades decodificadas y espacios colapsados. */
export function textoPlano(valor) {
  if (valor == null) return '';
  let t = String(valor).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  // Dos pasadas: la segunda cubre feeds que traen HTML escapado (&lt;p&gt;…).
  for (let pasada = 0; pasada < 2; pasada++) {
    t = t.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ');
    t = t.replace(/<!--[\s\S]*?-->/g, ' ');
    t = t.replace(/<[^>]*>/g, ' ');
    t = decodificarEntidades(t);
  }
  // Restos de etiquetas sin cerrar.
  t = t.replace(/[<>]/g, ' ');
  // Quita caracteres de control salvo espacios.
  // eslint-disable-next-line no-control-regex
  t = t.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028\u2029\ufeff]/g, ' ');
  return t.replace(/\s+/g, ' ').trim();
}

/** Recorta en un límite de palabra y agrega «…». */
export function recortar(texto, max) {
  if (texto.length <= max) return texto;
  const corte = texto.slice(0, max - 1);
  const espacio = corte.lastIndexOf(' ');
  return `${(espacio > max * 0.6 ? corte.slice(0, espacio) : corte).replace(/[\s.,;:–—-]+$/, '')}…`;
}

/**
 * Devuelve el enlace normalizado si es https y del dominio esperado; si no, null.
 * Quita parámetros de seguimiento (utm_*) y el fragmento.
 */
export function enlaceSeguro(valor, dominio) {
  const crudo = textoPlano(valor);
  if (!crudo) return null;
  let url;
  try {
    url = new URL(crudo);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  if (host !== dominio && !host.endsWith(`.${dominio}`)) return null;
  for (const clave of [...url.searchParams.keys()]) {
    if (/^utm_/i.test(clave)) url.searchParams.delete(clave);
  }
  url.hash = '';
  return url.toString();
}

/** Fecha válida a ISO (UTC) o null. Acepta RFC 822 (RSS), ISO y DD-MM-AAAA / DD/MM/AAAA. */
export function fechaISO(valor) {
  const t = textoPlano(valor);
  if (!t) return null;
  const dma = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(t);
  // Fechas sin hora: mediodía en Colombia (UTC-5) para que no cambien de día al mostrarlas.
  const d = dma ? new Date(Date.UTC(+dma[3], +dma[2] - 1, +dma[1], 17)) : new Date(t);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getUTCFullYear();
  if (y < 2000 || y > 2100) return null;
  return d.toISOString();
}

const MESES = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
};

/**
 * Busca una fecha límite de comentarios explícita en el texto del propio feed, p. ej.
 * «comentarios … hasta el 15 de octubre de 2026». Solo si la frase es inequívoca; si no, null.
 */
export function fechaLimiteDesdeTexto(texto) {
  const t = textoPlano(texto).toLowerCase();
  if (!/comentario/.test(t)) return null;
  const m =
    /(?:hasta(?: el(?: d[ií]a)?)?|plazo(?: m[aá]ximo)?(?: para [a-záéíóúñ ]{0,40}?)?(?: es)?(?: el| del| hasta el)?|fecha l[ií]mite(?: para [a-záéíóúñ ]{0,40}?)?:?(?: el)?)\s+(?:[a-záéíóú]+,?\s+)?(\d{1,2})\s+de\s+([a-z]+)\s+(?:de|del)\s+(\d{4})/.exec(
      t,
    );
  if (!m) return null;
  const mes = MESES[m[2]];
  const dia = Number(m[1]);
  if (!mes || dia < 1 || dia > 31) return null;
  // Rechaza fechas imposibles (p. ej. 31 de febrero).
  const control = new Date(Date.UTC(Number(m[3]), mes - 1, dia));
  if (control.getUTCDate() !== dia) return null;
  // Fin del día en Colombia: 23:59 en UTC-5 equivale a las 04:59 UTC del día siguiente.
  return new Date(Date.UTC(Number(m[3]), mes - 1, dia, 28, 59)).toISOString();
}

/** Clasifica un titular según sus palabras (y categorías del feed). */
export function clasificar(titulo, categorias = [], descripcion = '') {
  const t = `${titulo} ${categorias.join(' ')}`.toLowerCase();
  const desc = String(descripcion).toLowerCase();
  if (/proyecto(s)? de resoluci[oó]n|consulta p[uú]blica|para comentarios/.test(titulo.toLowerCase()))
    return 'consulta';
  if (/\bcircular(es)?\b/.test(titulo.toLowerCase())) return 'circular';
  if (/\bresoluci[oó]n(es)?\b/.test(titulo.toLowerCase())) return 'resolucion';
  if (/invitaci[oó]n a (presentar )?comentarios|consulta p[uú]blica/.test(desc)) return 'consulta';
  if (/\bcircular(es)?\b/.test(t)) return 'circular';
  return 'noticia';
}

/** Identificador estable a partir de la fuente y el enlace (FNV-1a de 32 bits, sin dependencias). */
export function idEstable(fuente, clave) {
  let h = 0x811c9dc5;
  for (const ch of `${fuente}|${clave}`) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${fuente.toLowerCase()}-${h.toString(36)}`;
}

function etiqueta(bloque, nombre) {
  const re = new RegExp(`<${nombre}(?:\\s[^>]*)?>([\\s\\S]*?)</${nombre}\\s*>`, 'i');
  const m = re.exec(bloque);
  return m ? m[1] : '';
}

function etiquetas(bloque, nombre) {
  const re = new RegExp(`<${nombre}(?:\\s[^>]*)?>([\\s\\S]*?)</${nombre}\\s*>`, 'gi');
  return [...bloque.matchAll(re)].map((m) => textoPlano(m[1])).filter(Boolean);
}

/**
 * RSS 2.0 de la UPME (WordPress). Devuelve ítems válidos; descarta los que no tengan titular,
 * fecha o enlace https de upme.gov.co.
 */
export function parsearRssUpme(xml) {
  const texto = String(xml ?? '');
  if (!/<rss[\s>]/i.test(texto) || !/<channel[\s>]/i.test(texto)) {
    throw new Error('La respuesta de la UPME no parece un RSS 2.0');
  }
  const items = [];
  for (const m of texto.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item\s*>/gi)) {
    const bloque = m[1];
    const titulo = recortar(textoPlano(etiqueta(bloque, 'title')), MAX_TITULO);
    const enlace = enlaceSeguro(etiqueta(bloque, 'link'), DOMINIOS.UPME);
    const fecha = fechaISO(etiqueta(bloque, 'pubDate'));
    if (!titulo || !enlace || !fecha) continue;
    const descripcion = textoPlano(etiqueta(bloque, 'description'))
      .replace(/\s*(The post|La entrada)\b.*$/i, '')
      .replace(/\s*\[(…|&hellip;|\.\.\.)\]\s*$/, '…');
    const categorias = etiquetas(bloque, 'category');
    const guid = textoPlano(etiqueta(bloque, 'guid'));
    const item = {
      id: idEstable('UPME', guid || `${enlace}|${titulo}`),
      fuente: 'UPME',
      titulo,
      enlace,
      fecha,
      tipo: clasificar(titulo, categorias, descripcion),
    };
    if (descripcion) item.resumen = recortar(descripcion, MAX_RESUMEN);
    const limite = fechaLimiteDesdeTexto(descripcion);
    if (limite) {
      item.fechaLimiteComentarios = limite;
      item.tipo = 'consulta';
    }
    items.push(item);
  }
  return items;
}

/**
 * CREG — DESACTIVADO.
 *
 * TODO(CREG): los listados reales son
 *   https://creg.gov.co/loader.php?lServicio=Documentos&lFuncion=infoCategoriaConsumo&tipo=RE  (resoluciones)
 *   https://creg.gov.co/loader.php?lServicio=Documentos&lFuncion=infoCategoriaConsumo&tipo=PR  (proyectos de resolución)
 * Por el texto renderizado se sabe que cada entrada trae un titular («RESOLUCIÓN No. 101 136 A DE 2026»),
 * un enlace «Descargar» por archivo y campos «Fecha Publicación DD-MM-AAAA», «Fecha Expedición» y «Descripción»,
 * pero NO se pudo confirmar el marcado HTML (etiquetas, clases ni href) porque el proxy de desarrollo bloquea
 * .gov.co, y la página no muestra fecha límite de comentarios. Para activarlo:
 *   1. Guardar el HTML real de ambos listados en tests/fixtures/noticias/creg-*.html.
 *   2. Implementar aquí el parseo con esos fixtures (usar textoPlano, enlaceSeguro(…, DOMINIOS.CREG) y fechaISO).
 *   3. Poner CREG_HABILITADO = true en scripts/noticias/actualizar.mjs y agregar las pruebas.
 * Mientras tanto devuelve [] y no inventa nada.
 */
export function parsearListadoCreg(_html, _tipo) {
  return [];
}

/**
 * Une los ítems nuevos por fuente con los previos: si una fuente falló (null), conserva sus ítems previos.
 * Quita duplicados (por id y por enlace), ordena por fecha descendente y deja como máximo MAX_ITEMS.
 */
export function combinar(previos, nuevosPorFuente, max = MAX_ITEMS) {
  const lista = [];
  const anteriores = Array.isArray(previos) ? previos.filter(itemValido) : [];
  for (const [fuente, nuevos] of Object.entries(nuevosPorFuente)) {
    if (Array.isArray(nuevos)) lista.push(...nuevos.filter(itemValido));
    else lista.push(...anteriores.filter((i) => i.fuente === fuente));
  }
  // Fuentes que no se consultaron esta vez (p. ej. desactivadas) conservan lo que hubiera.
  const consultadas = new Set(Object.keys(nuevosPorFuente));
  lista.push(...anteriores.filter((i) => !consultadas.has(i.fuente)));
  const vistos = new Set();
  const unicos = [];
  for (const item of lista.sort((a, b) => b.fecha.localeCompare(a.fecha))) {
    if (vistos.has(item.id) || vistos.has(item.enlace)) continue;
    vistos.add(item.id);
    vistos.add(item.enlace);
    unicos.push(item);
  }
  return unicos.slice(0, max);
}

const TIPOS = new Set(['resolucion', 'circular', 'noticia', 'consulta']);

/** Valida un ítem ya construido (también los leídos del JSON previo). */
export function itemValido(i) {
  return (
    i != null &&
    typeof i === 'object' &&
    typeof i.id === 'string' &&
    Object.hasOwn(DOMINIOS, i.fuente) &&
    typeof i.titulo === 'string' &&
    i.titulo.length > 0 &&
    typeof i.enlace === 'string' &&
    enlaceSeguro(i.enlace, DOMINIOS[i.fuente]) != null &&
    typeof i.fecha === 'string' &&
    fechaISO(i.fecha) != null &&
    TIPOS.has(i.tipo) &&
    (i.fechaLimiteComentarios === undefined || fechaISO(i.fechaLimiteComentarios) != null)
  );
}
