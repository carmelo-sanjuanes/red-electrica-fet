// Sustituto de node:fs para el modo demostración: la "lectura" de la semilla devuelve db.json empaquetado.
import seedJson from '../../server/data/db.json?raw';

export function readFileSync() {
  return seedJson;
}
export function mkdirSync() {}
export function existsSync() {
  return false;
}
export default { readFileSync, mkdirSync, existsSync };
