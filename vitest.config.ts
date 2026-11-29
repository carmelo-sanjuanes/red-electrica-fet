import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Dos proyectos: API (Node) y cliente (jsdom + Testing Library).
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'server',
          environment: 'node',
          include: ['tests/server/**/*.test.js'],
          // Las pruebas de API comparten archivos temporales: se ejecutan en serie por archivo.
          fileParallelism: false,
        },
      },
      {
        plugins: [react()],
        resolve: { alias: { '@demo-server': fileURLToPath(new URL('./demo/disabled.js', import.meta.url)) } },
        test: {
          name: 'client',
          environment: 'jsdom',
          include: ['src/**/*.test.{ts,tsx}'],
          setupFiles: ['./src/test/setup.ts'],
          css: false,
          restoreMocks: true,
        },
      },
    ],
  },
});
