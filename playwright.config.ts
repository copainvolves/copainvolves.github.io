import { defineConfig, devices } from '@playwright/test';

// Ponta a ponta no build de demonstração (sem servidor), em celular e computador.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['html', { open: 'never' }], ['github']] : 'list',
  use: { baseURL: 'http://localhost:4173/copa-involves/', trace: 'retain-on-failure' },
  projects: [
    { name: 'celular', use: { ...devices['Pixel 7'] } },
    { name: 'computador', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'npm run build:demo && npx vite preview --mode demo --outDir dist-demo --port 4173 --strictPort',
    url: 'http://localhost:4173/copa-involves/',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
