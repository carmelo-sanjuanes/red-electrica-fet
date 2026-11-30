// Sustituto de node:fs para el modo demostración (la versión publicada no lee archivos).
export function readFileSync() {
  return '{}';
}
export function mkdirSync() {}
export function existsSync() {
  return false;
}
export default { readFileSync, mkdirSync, existsSync };
