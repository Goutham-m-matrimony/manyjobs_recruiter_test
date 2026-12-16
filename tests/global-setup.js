// tests/global-setup.js
// Shows current test name as a banner on the browser screen

const { test: base } = require('@playwright/test');

// Override the test function to show banner before each test
exports.test = base.extend({
  page: async ({ page }, use, testInfo) => {
    // Show test name banner before test starts
    page.on('load', async () => {
      await page.evaluate((testName) => {
        // Remove existing banner if any
        const existing = document.getElementById('pw-test-banner');
        if (existing) existing.remove();

        // Create banner
        const banner = document.createElement('div');
        banner.id = 'pw-test-banner';
        banner.style.cssText = `
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          z-index: 999999;
          background: #1a1a2e;
          color: #00d4ff;
          font-family: monospace;
          font-size: 13px;
          padding: 6px 16px;
          text-align: center;
          border-bottom: 2px solid #00d4ff;
          pointer-events: none;
        `;
        banner.textContent = 'Running: ' + testName;
        document.body.prepend(banner);
      }, testInfo.title);
    });

    await use(page);
  },
});

exports.expect = base.expect;