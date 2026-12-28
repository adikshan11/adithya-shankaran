import { defineConfig } from '@playwright/test';

/* Quality checks against the built site (`npm run build` first). Uses the installed Chrome, so no browser download.
   Baselines are only written by `npm run check:visual:update`: a failing picture is never accepted by itself. */
export default defineConfig({
  testDir: 'tests/quality',
  outputDir: 'tests/quality/out',
  snapshotPathTemplate: '{testDir}/baselines/{platform}/{arg}{ext}',
  updateSnapshots: 'none',
  fullyParallel: true,
  workers: 2,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4331', channel: 'chrome' },
  webServer: { command: 'npx vite preview --port 4331 --strictPort', url: 'http://localhost:4331', reuseExistingServer: false },
});
