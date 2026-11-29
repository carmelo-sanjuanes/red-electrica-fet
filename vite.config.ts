import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const shim = (name: string) => fileURLToPath(new URL(`./demo/shims/${name}.js`, import.meta.url));

// Build de demostración (GitHub Pages): VITE_DEMO=1 y VITE_BASE=/<repo>/.
// Las rutas de server/ se empaquetan para el navegador con sustitutos de los módulos de Node.
const isDemo = process.env.VITE_DEMO === '1';

export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
  resolve: {
    alias: isDemo
      ? {
          '@demo-server': fileURLToPath(new URL('./demo/server.js', import.meta.url)),
          'better-sqlite3': shim('better-sqlite3'),
          express: shim('express'),
          'node:crypto': shim('crypto'),
          'node:util': shim('util'),
          'node:fs': shim('fs'),
          'node:path': shim('path'),
        }
      : { '@demo-server': fileURLToPath(new URL('./demo/disabled.js', import.meta.url)) },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
