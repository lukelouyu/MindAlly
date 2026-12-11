import { defineConfig } from '@playwright/test';

const port = 18873;
export default defineConfig({
  testDir: './tests',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  },
  webServer: [{
    command: 'npm run start',
    url: `http://127.0.0.1:${port}/api/health`,
    env: {
      PORT: String(port), MINDALLY_DB: ':memory:', MINDALLY_DEMO: '0', MINDALLY_AI: '0',
      MINDALLY_PILOT_USER_IDS: '', ADMIN_KEYS: '', MODERATOR_KEYS: '',
    },
  }, {
    command: 'npm run start',
    url: 'http://127.0.0.1:18874/api/health',
    env: {
      PORT: '18874', MINDALLY_DB: ':memory:', MINDALLY_DEMO: '1', MINDALLY_AI: '0',
      ROUND_SECONDS: '60', ADMIN_KEYS: '', MODERATOR_KEYS: '',
    },
  }],
});
