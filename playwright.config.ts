import { defineConfig, devices } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Pruebas E2E + accesibilidad (axe). Levanta la app real: build de Vite servido por Express.
const PORT = Number(process.env.E2E_PORT ?? 4173);
const BASE_URL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;
// Base de datos temporal y desechable para no tocar los datos de desarrollo.
const DB_PATH = process.env.E2E_DB_PATH ?? path.join(os.tmpdir(), 'rfet-e2e', `db-${Date.now()}.sqlite`);
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const isCI = !!process.env.CI;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : undefined,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: isCI ? [['github'], ['html', { open: 'never' }], ['list']] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        // E2E_SKIP_BUILD=1 reutiliza un dist/ ya compilado (útil en CI tras el paso de build).
        command: process.env.E2E_SKIP_BUILD ? 'node server/index.js' : 'npm run build && node server/index.js',
        url: `${BASE_URL}/api/health`,
        reuseExistingServer: !isCI,
        timeout: 180_000,
        stdout: 'pipe',
        stderr: 'pipe',
        env: {
          PORT: String(PORT),
          DB_PATH,
          NODE_ENV: 'test',
          EXAMPLE_DATA: '1',
          SESSION_COOKIE_SECURE: 'false',
        },
      },
});
