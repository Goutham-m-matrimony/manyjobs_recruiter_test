// tests/crm-verification.spec.js
// Full flow:
// 1. Register enterprise user on recruiter portal
// 2. Login to CRM admin
// 3. Search by mobile number
// 4. Match by name and generate verification link

const { test, expect } = require('@playwright/test');
const { RegisterPage } = require('../pages/RegisterPage');
const testData = require('../test-data');

test('Enterprise - Register and Generate Verification Link', async ({ page, context }) => {
  test.setTimeout(300000);

  let registeredName = testData.enterprise.name; // track the name entered during registration

  // ═══════════════════════════════════════════════════════════════════════
  // PART 1: Register Enterprise User on Recruiter Portal
  // ═══════════════════════════════════════════════════════════════════════

  await test.step('Open recruiter register page', async () => {
    const reg = new RegisterPage(page);
    await reg.goto();
    console.log('Recruiter register page loaded');
  });

  await test.step('Click Enterprise login link', async () => {
    await page.getByText('Click here for Enterprise login').click();
    await expect(page.getByText('Sign In with your Enterprise Email ID')).toBeVisible({ timeout: 10000 });
    console.log('Enterprise popup opened');
  });

  await test.step('Click New User Registration', async () => {
    await page.getByRole('button', { name: 'New User Registration' }).click();
    await page.waitForURL(/enterprise/, { timeout: 10000 });
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Enter your details')).toBeVisible({ timeout: 10000 });
    console.log('Enterprise signup page loaded');
  });

  await test.step('Fill enterprise registration form', async () => {
    // Fill Name and note it
    const nameInput = page.locator('ion-input[formcontrolname="name"] input.native-input');
    await nameInput.waitFor({ state: 'visible', timeout: 10000 });
    await nameInput.fill(testData.enterprise.name);
    registeredName = testData.enterprise.name;
    console.log('Registered Name:', registeredName);

    // Fill Email
    await page.locator('ion-input[formcontrolname="email"] input.native-input').last().fill(testData.enterprise.email);
    console.log('Email:', testData.enterprise.email);

    // Fill Mobile
    await page.locator('ion-input[formcontrolname="mobileNumber"] input.native-input').last().fill(testData.enterprise.mobileNumber);
    console.log('Mobile:', testData.enterprise.mobileNumber);

    // Select Company name from dropdown
    const companyInput = page.locator('ion-input[formcontrolname="companyName"] input.native-input');
    await companyInput.click();
    await page.waitForTimeout(1500);
    const listItems = page.locator('div.list button');
    const count = await listItems.count();
    if (count > 0) {
      const random = Math.floor(Math.random() * count);
      await listItems.nth(random).scrollIntoViewIfNeeded();
      await listItems.nth(random).click();
      console.log('Company selected: option ' + (random + 1) + ' of ' + count);
    } else {
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
    }
    await page.waitForTimeout(500);
  });

  await test.step('Submit enterprise registration form', async () => {
    for (let i = 0; i < 30; i++) {
      const enabled = await page.getByRole('button', { name: 'Submit' }).isEnabled().catch(() => false);
      if (enabled) break;
      await page.waitForTimeout(1000);
    }
    await page.getByRole('button', { name: 'Submit' }).click({ force: true });
    console.log('Submit clicked');
    await page.waitForTimeout(3000);

    // Capture toast
    const toastMsg = await page.evaluate(() => {
      const t = document.querySelector('ion-toast');
      if (!t) return null;
      const msg = t.shadowRoot ? t.shadowRoot.querySelector('.toast-message') : t.querySelector('.toast-message');
      return msg ? msg.textContent.trim() : (t.message || t.getAttribute('message') || null);
    });
    if (toastMsg) console.log('Registration toast:', toastMsg);
    console.log('Enterprise registration submitted for:', registeredName);
  });

  // ═══════════════════════════════════════════════════════════════════════
  // PART 2: Login to CRM and Generate Verification Link
  // ═══════════════════════════════════════════════════════════════════════

  await test.step('Navigate to CRM login page', async () => {
    await page.goto(testData.crm.url);
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Support Interface Login')).toBeVisible({ timeout: 10000 });
    console.log('CRM login page loaded');
  });

  await test.step('Login to CRM with admin credentials', async () => {
    await page.getByLabel('Email').fill(testData.crm.email);
    await page.locator('input[formcontrolname="password"]').fill(testData.crm.password);
    await page.getByRole('button', { name: 'Login' }).click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Enterprise Management')).toBeVisible({ timeout: 15000 });
    console.log('CRM login successful');
  });

  await test.step('Navigate to Inbound Leads', async () => {
    await page.getByText('Inbound Leads').click();
    await page.waitForLoadState('networkidle');
    console.log('Inbound Leads page loaded');
  });

  await test.step('Search enterprise user by mobile number', async () => {
    // Select Mobile Number from dropdown
    await page.locator('select').first().selectOption({ label: 'Mobile Number' }).catch(async () => {
      await page.getByText('Mobile Number').first().click();
    });
    await page.getByPlaceholder('Mobile Number').fill(testData.enterprise.mobileNumber);
    await page.getByRole('button', { name: 'Search' }).click();
    await page.waitForLoadState('networkidle');
    console.log('Searched for mobile:', testData.enterprise.mobileNumber);
  });

  await test.step('Find user by name and generate verification link', async () => {
    // Look for the registered name in the results
    const userCard = page.locator('div').filter({ hasText: registeredName }).first();
    await userCard.waitFor({ state: 'visible', timeout: 10000 });
    console.log('Found user:', registeredName);

    // Click Generate verification link for this user
    const generateBtn = userCard.locator('..').getByRole('button', { name: 'Generate verification link' })
      .or(page.getByRole('button', { name: 'Generate verification link' }).first());

    await generateBtn.click();
    console.log('Generate verification link clicked for:', registeredName);
    await page.waitForTimeout(3000);
  });

  await test.step('Capture and log verification link response', async () => {
    const toastMsg = await page.evaluate(() => {
      const selectors = ['.toast', '[role="alert"]', '.notification', '.snackbar', '.success'];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el && el.textContent.trim()) return el.textContent.trim();
      }
      return null;
    });

    if (toastMsg) {
      console.log('Verification link response:', toastMsg);
    } else {
      console.log('Verification link generated for:', registeredName);
    }
    console.log('Full flow complete!');
  });
});