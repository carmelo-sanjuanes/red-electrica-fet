// Sustituto mínimo de node:path para el modo demostración.
export const dirname = (p) => String(p).replace(/\/[^/]*$/, '') || '/';
export const join = (...parts) => parts.join('/').replace(/\/+/g, '/');
export const resolve = join;
export const extname = (p) => (String(p).match(/\.[^./]*$/) ?? [''])[0];
export default { dirname, join, resolve, extname };
