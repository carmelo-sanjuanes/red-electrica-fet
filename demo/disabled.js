// Build normal (con servidor Express): el modo demostración no se incluye.
export function demoFetch() {
  return Promise.reject(new Error('El modo demostración no está incluido en este build'));
}
export async function resetDemo() {}
