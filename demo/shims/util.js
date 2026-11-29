// Sustituto de node:util (solo promisify) para el modo demostración.
export function promisify(fn) {
  return (...args) =>
    new Promise((resolve, reject) => fn(...args, (err, value) => (err ? reject(err) : resolve(value))));
}
export default { promisify };
