// Estructura mínima con la que arranca una comunidad nueva (sin datos de ejemplo):
// los canales temáticos del chat. Lo usan el servidor y la demo de GitHub Pages.

export const STARTER_CHANNELS = [
  ['general-fet', 'Anuncios y conversación general de la comunidad FET.', 'hash'],
  ['retie-y-diseno', 'Dudas de RETIE, NTC 2050, diseño y legalización de instalaciones.', 'zap'],
  ['semilleros-e-investigacion', 'Proyectos de semilleros, opciones de grado y publicaciones.', 'flask-conical'],
  ['oportunidades-regionales', 'Empleo, prácticas, contratos y proveedores en el sur del país.', 'briefcase'],
];

/** Crea los canales si la base no tiene ninguno. */
export function seedStarter(db) {
  if (db.prepare('SELECT COUNT(*) FROM channels').pluck().get() > 0) return;
  const insert = db.prepare('INSERT INTO channels (id, name, description, icon, position) VALUES (?, ?, ?, ?, ?)');
  db.transaction(() =>
    STARTER_CHANNELS.forEach(([id, description, icon], i) => insert.run(id, id, description, icon, i)),
  )();
}
