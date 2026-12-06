import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  // The Node API suite runs through `npm run test:api`. Without this ignore,
  // Playwright also loads the .test.cjs files and executes them without the
  // test server, so unrelated API assertions fail.
  testIgnore: ['**/*.test.cjs', '**/*.test.mjs'],
  use: {
    browserName: 'chromium',
    headless: true,
  },
});
