const { defineConfig } = require('@playwright/test');
const testData = require('./test-data');

module.exports = defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  timeout: 120000,

  // Multiple reporters
  reporter: [
    ['html', { outputFolder: 'playwright-report', open: 'always' }],
    //['allure-playwright'],
    ['list'],
  ],

  use: {
    baseURL: testData.urls.recruiter,
    screenshot: 'on',
    video: 'on',
    trace: 'off',
    headless: false,
    viewport: null,  // null = use full screen size
    launchOptions: {
      args: ['--start-maximized'], // maximizes the browser window
    },
    actionTimeout: 30000,
    navigationTimeout: 30000,
    geolocation: { latitude: 13.0827, longitude: 80.2707 },
    permissions: ['geolocation'],
    storageState: undefined,
  },

  projects: [
    {
      name: 'chromium',
    },
  ],
});