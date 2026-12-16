import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 4310);

export default defineConfig({
  testDir: './tests',
  timeout: 120_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1600, height: 900 },
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: [
    {
      command: `npm --prefix ../apps/web run build && PORT=${PORT} node ../apps/web/dist/web/server/server.mjs`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: true,
      timeout: 180_000,
    },
    {
      command: 'npm --prefix ../apps/api start',
      url: 'http://localhost:3000/health',
      reuseExistingServer: true,
      timeout: 60_000,
      env: { PORT: '3000', PUBLIC_WEB_URL: `http://localhost:${PORT}` },
    },
  ],
});
