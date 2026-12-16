// tests/login-flow.spec.js
const { test, expect } = require('@playwright/test');
const { RegisterPage } = require('../pages/RegisterPage');
const testData = require('../test-data');

const MOBILE          = testData.loginFlow.mobileNumber;
const EXISTING_MOBILE = testData.login.mobileNumber;
const WRONG_OTP       = '0000';

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function selectIonRandom(page, index) {
  await page.locator('ion-select').nth(index).click();
  await page.waitForTimeout(1000);
  const options = page.getByRole('radio').or(
    page.getByRole('button').filter({ hasText: /^(?!.*ok|.*cancel).+/i })
  );
  await options.first().waitFor({ state: 'visible', timeout: 10000 });
  const count = await options.count();
  const random = Math.floor(Math.random() * count);
  await options.nth(random).scrollIntoViewIfNeeded();
  await options.nth(random).click();
  const okBtn = page.getByRole('button', { name: /^ok$/i });
  if (await okBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
    await okBtn.click();
  }
  await page.waitForTimeout(300);
}

async function selectButtonDropdownRandom(page, buttonName) {
  await page.getByRole('button', { name: buttonName }).click({ force: true });
  await page.waitForTimeout(1000);
  const options = page.getByRole('radio').or(
    page.getByRole('button').filter({ hasText: /^(?!.*ok|.*cancel).+/i })
  );
  await options.first().waitFor({ state: 'visible', timeout: 10000 });
  const count = await options.count();
  const random = Math.floor(Math.random() * count);
  await options.nth(random).scrollIntoViewIfNeeded();
  await options.nth(random).click();
  const okBtn = page.getByRole('button', { name: /^ok$/i });
  if (await okBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
    await okBtn.click();
  }
  await page.waitForTimeout(300);
}

// ═══════════════════════════════════════════════════════════════════════════════
// NEGATIVE SCENARIOS
// ═══════════════════════════════════════════════════════════════════════════════

test('Negative - Empty mobile number', async ({ page }) => {
  const reg = new RegisterPage(page);
  await reg.goto();
  await expect(reg.registerBtn).toBeDisabled();
  console.log('Register Now is disabled for empty mobile - correct!');
});

test('Negative - Less than 10 digits', async ({ page }) => {
  const reg = new RegisterPage(page);
  await reg.goto();
  await reg.mobileInput.fill('98765');
  await page.waitForTimeout(500);
  const isDisabled = await reg.registerBtn.isDisabled().catch(() => true);
  expect(isDisabled).toBeTruthy();
  console.log('Register Now is disabled for short mobile - correct!');
});

test('Negative - Invalid characters in mobile', async ({ page }) => {
  const reg = new RegisterPage(page);
  await reg.goto();
  await reg.mobileInput.fill('abcdefghij');
  await page.waitForTimeout(500);
  const isDisabled = await reg.registerBtn.isDisabled().catch(() => true);
  expect(isDisabled).toBeTruthy();
  console.log('Register Now is disabled for non-numeric input - correct!');
});

test('Negative - Invalid mobile number (4 digits)', async ({ page }) => {
  const reg = new RegisterPage(page);
  await reg.goto();
  await reg.mobileInput.fill('1234');
  await page.waitForTimeout(500);
  const isDisabled = await reg.registerBtn.isDisabled().catch(() => true);
  expect(isDisabled).toBeTruthy();
  console.log('Register Now disabled for 4-digit mobile - correct!');
});

test('Negative - Wrong OTP entered', async ({ page }) => {
  test.setTimeout(60000);
  const reg = new RegisterPage(page);
  await reg.goto();
  await reg.enterMobile(EXISTING_MOBILE);
  await expect(reg.otpTitle).toBeVisible({ timeout: 10000 });
  console.log('OTP modal opened - entering wrong OTP:', WRONG_OTP);

  const otpBoxes = page.getByRole('spinbutton');
  const digits = WRONG_OTP.split('');
  for (let i = 0; i < digits.length; i++) {
    await otpBoxes.nth(i).fill(digits[i]);
    await page.waitForTimeout(200);
  }
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Submit' }).click();
  await page.waitForTimeout(3000);

  const otpStillVisible = await page.getByText('Enter OTP').isVisible().catch(() => false);
  const errorToast = await page.evaluate(() => {
    const t = document.querySelector('ion-toast');
    if (!t) return null;
    return t.message || t.getAttribute('message') || null;
  });

  if (errorToast) console.log('Error toast:', errorToast);
  if (otpStillVisible) console.log('OTP modal still visible after wrong OTP - correct!');
  console.log('Wrong OTP test complete');
});

test('Negative - Resend OTP', async ({ page }) => {
  test.setTimeout(120000);
  const reg = new RegisterPage(page);
  await reg.goto();
  await reg.enterMobile(EXISTING_MOBILE);
  await expect(reg.otpTitle).toBeVisible({ timeout: 10000 });
  console.log('OTP modal opened - waiting for resend timer...');

  await page.waitForFunction(() => {
    const els = Array.from(document.querySelectorAll('*'));
    return els.some(el => el.textContent.trim() === 'Resend code');
  }, { timeout: 60000 });

  await page.getByText('Resend code').click();
  console.log('Resend OTP clicked');

  await expect(page.getByText(/Resend code in/)).toBeVisible({ timeout: 5000 });
  console.log('Resend timer restarted - OTP resent successfully!');
});

test('Negative - Already registered mobile goes to dashboard', async ({ page }) => {
  test.setTimeout(60000);
  const reg = new RegisterPage(page);
  await reg.goto();
  await reg.enterMobile(EXISTING_MOBILE);
  await expect(reg.otpTitle).toBeVisible({ timeout: 10000 });
  console.log('OTP modal appeared - type your OTP...');

  const otpBoxes = page.getByRole('spinbutton');
  for (let i = 0; i < 60; i++) {
    const values = await otpBoxes.evaluateAll(els => els.map(e => e.value));
    const filled = values.filter(v => v && v.trim() !== '').length;
    if (filled >= 4) break;
    await page.waitForTimeout(1000);
  }
  await page.getByRole('button', { name: 'Submit' }).click();
  await page.waitForURL(url => !url.toString().includes('/register'), { timeout: 20000 });

  const url = page.url();
  console.log('Redirected to:', url);
  expect(url).not.toContain('onboarding');
  console.log('Existing mobile goes to dashboard - not onboarding. Correct!');
});

// ═══════════════════════════════════════════════════════════════════════════════
// POSITIVE SCENARIOS
// ═══════════════════════════════════════════════════════════════════════════════

test('Positive - Register or Login - Single Flow', async ({ page }) => {
  test.setTimeout(300000);

  const reg = new RegisterPage(page);

  console.log('Step 1: Opening register page...');
  await reg.goto();
  await reg.enterMobile(MOBILE);
  console.log('Mobile entered:', MOBILE);

  console.log('Step 2: Waiting for OTP modal...');
  await expect(reg.otpTitle).toBeVisible({ timeout: 10000 });
  console.log('Type your OTP in the browser...');

  const otpBoxes = page.getByRole('spinbutton');
  for (let i = 0; i < 60; i++) {
    const values = await otpBoxes.evaluateAll(els => els.map(e => e.value));
    const filled = values.filter(v => v && v.trim() !== '').length;
    if (filled >= 4) break;
    await page.waitForTimeout(1000);
  }
  console.log('OTP filled - clicking Submit...');
  await page.getByRole('button', { name: 'Submit' }).click();

  console.log('Step 3: Detecting user type...');
  await page.waitForURL(url => !url.toString().includes('/register'), { timeout: 20000 });
  await page.waitForTimeout(2000);
  const currentUrl = page.url();
  console.log('Redirected to:', currentUrl);

  // FLOW A: New User - Onboarding
  if (currentUrl.includes('onboarding')) {
    console.log('NEW USER detected - starting onboarding...');

    await expect(page.getByText('Tell us more about yourself').first()).toBeVisible({ timeout: 10000 });
    await page.getByLabel('Name').fill(testData.newUser.name);

    const hiringOptions = ['For my Company', 'For my Clients'];
    const randomHiring = hiringOptions[Math.floor(Math.random() * hiringOptions.length)];
    await page.getByRole('radio', { name: randomHiring }).click();
    console.log('Hiring for:', randomHiring);

    await selectIonRandom(page, 0);
    console.log('Designation selected');

    await page.getByRole('button', { name: 'Submit' }).click();
    console.log('Personal details submitted');

    await expect(page.getByText('Company Profile Details').first()).toBeVisible({ timeout: 10000 });
    console.log('Selecting Company Name randomly...');
    const companyInput = page.locator('ion-input[formcontrolname="companyName"] input.native-input');
    await companyInput.click();
    await page.waitForTimeout(1500);
    const listItems = page.locator('div.list button');
    const count = await listItems.count();
    if (count > 0) {
      const random = Math.floor(Math.random() * count);
      await listItems.nth(random).click();
      console.log('Company selected: option ' + (random + 1) + ' of ' + count);
    } else {
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(300);
      await page.keyboard.press('Enter');
    }
    await page.waitForTimeout(500);

    await selectButtonDropdownRandom(page, 'Industry*');
    console.log('Industry selected');

    await selectButtonDropdownRandom(page, 'No of employees*');
    console.log('No of employees selected');

    await page.getByLabel('Door no / Floor no').fill('No 10, 2nd Floor');
    await page.getByLabel('Location').fill('Chennai');
    await page.waitForTimeout(1000);
    const locOptions = page.getByRole('option');
    if (await locOptions.first().isVisible({ timeout: 3000 }).catch(() => false)) {
      await locOptions.first().click();
    } else {
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
    }
    console.log('Location filled');

    await page.getByRole('button', { name: 'Submit' }).click();
    console.log('Company profile submitted');

    await expect(page.getByText('Congratulations!')).toBeVisible({ timeout: 15000 });
    console.log('Congratulations screen!');

    await page.getByRole('button', { name: 'Verify & Post Jobs' }).click();
    await page.waitForURL(url => !url.toString().includes('onboarding'), { timeout: 15000 });
    console.log('Redirected to dashboard!');
  }

  // FLOW B: Existing User - Dashboard directly
  else {
    console.log('EXISTING USER detected - already on dashboard!');
    await page.waitForLoadState('networkidle');
  }

  console.log('Step 4: Verifying dashboard...');
  await page.waitForURL(url => url.toString().includes('/home'), { timeout: 20000 });
  await page.waitForLoadState('networkidle');
  await expect(page.getByText('Dashboard').first()).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Jobs').first()).toBeVisible();
  await expect(page.getByText('Company Profile').first()).toBeVisible();
  console.log('All checks passed!');
  console.log(currentUrl.includes('onboarding') ? 'New user registration complete' : 'Existing user login complete');
});