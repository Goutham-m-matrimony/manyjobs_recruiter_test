// tests/existing-user-login.spec.js
const { test, expect } = require('@playwright/test');
const { RegisterPage } = require('../pages/RegisterPage');

const testData = require('../test-data');
const EXISTING_MOBILE = testData.login.mobileNumber;

test('Existing User - Login Flow', async ({ page }) => {
  test.setTimeout(120000);

  const reg = new RegisterPage(page);

  // Step 1: Open page and enter mobile
  console.log('Step 1: Opening register page...');
  await reg.goto();
  await reg.enterMobile(EXISTING_MOBILE);
  console.log('Mobile entered');

  // Step 2: Wait for OTP modal
  console.log('Step 2: Waiting for OTP modal...');
  await expect(reg.otpTitle).toBeVisible({ timeout: 10000 });
  console.log('Type your OTP in the browser...');

  // Step 3: Poll every second until all 4 boxes are filled (up to 60s)
  const otpBoxes = page.getByRole('spinbutton');
  for (let i = 0; i < 60; i++) {
    const values = await otpBoxes.evaluateAll(els => els.map(e => e.value));
    const filled = values.filter(v => v && v.trim() !== '').length;
    if (filled >= 4) break;
    await page.waitForTimeout(1000); // wait 1 second and check again
  }
  console.log('OTP filled — clicking Submit...');

  // Step 4: Auto click Submit
  await page.getByRole('button', { name: 'Submit' }).click();

  // Step 5: Wait for dashboard
  console.log('Step 5: Waiting for dashboard...');
  await page.waitForURL(url => !url.toString().includes('/register'), { timeout: 30000 });
  await page.waitForLoadState('networkidle');

  // Step 6: Verify dashboard
  await expect(page.getByText(/Hello,/)).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Job Credits').first()).toBeVisible({ timeout: 10000 });
  await expect(page.getByText('Database Credits').first()).toBeVisible({ timeout: 10000 });
  await expect(page.getByText('Current Hiring Status').first()).toBeVisible({ timeout: 10000 });
  console.log('All checks passed! Login complete ');
});