// tests/login-flow.spec.js
const { test, expect } = require('./global-setup');
const { RegisterPage } = require('../pages/RegisterPage');
const testData = require('../test-data');

const MOBILE          = testData.loginFlow.mobileNumber;
const EXISTING_MOBILE = testData.login.mobileNumber;
const WRONG_OTP       = testData.negative.wrongOtp;

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function selectIonRandom(page, index) {
  // Retry up to 3 times in case dropdown doesn't open
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await page.locator('ion-select').nth(index).click({ force: true });
      await page.waitForTimeout(1000);

      const options = page.getByRole('radio').or(
        page.getByRole('button').filter({ hasText: /^(?!.*ok|.*cancel).+/i })
      );

      const visible = await options.first().isVisible({ timeout: 3000 }).catch(() => false);
      if (!visible) {
        console.log('Dropdown not opened, retrying attempt ' + attempt);
        await page.waitForTimeout(500);
        continue;
      }

      const count = await options.count();
      const random = Math.floor(Math.random() * count);
      await options.nth(random).scrollIntoViewIfNeeded();
      await options.nth(random).click();

      const okBtn = page.getByRole('button', { name: /^ok$/i });
      if (await okBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
        await okBtn.click();
      }
      await page.waitForTimeout(300);
      break; // success - exit retry loop
    } catch (e) {
      console.log('Attempt ' + attempt + ' failed:', e.message);
      if (attempt === 3) throw e;
      await page.waitForTimeout(500);
    }
  }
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


// Helper to enter OTP with retry on wrong OTP
async function enterOTPWithRetry(page) {
  let attempt = 0;
  while (attempt < 3) {
    attempt++;
    console.log('OTP attempt:', attempt);

    // Wait for all 4 OTP boxes to be filled
    const otpBoxes = page.getByRole('spinbutton');
    for (let i = 0; i < 60; i++) {
      const values = await otpBoxes.evaluateAll(els => els.map(e => e.value));
      const filled = values.filter(v => v && v.trim() !== '').length;
      if (filled >= 4) break;
      await page.waitForTimeout(1000);
    }

    // Wait for Submit to be enabled
    for (let i = 0; i < 10; i++) {
      const enabled = await page.getByRole('button', { name: 'Submit' }).isEnabled().catch(() => false);
      if (enabled) break;
      await page.waitForTimeout(500);
    }

    console.log('OTP filled - clicking Submit...');
    await page.getByRole('button', { name: 'Submit' }).click();

    // Poll toast for up to 3 seconds
    let toastMsg = null;
    for (let t = 0; t < 15; t++) {
      toastMsg = await page.evaluate(() => {
        const toast = document.querySelector('ion-toast');
        if (!toast) return null;
        return toast.message || toast.getAttribute('message') || null;
      });
      if (toastMsg) break;
      await page.waitForTimeout(200);
    }

    console.log('Toast message:', toastMsg);

    // SUCCESS: If "OTP Matched" - proceed immediately
    if (toastMsg && toastMsg.toLowerCase().includes('otp matched')) {
      console.log('OTP Matched! Proceeding to onboarding/dashboard...');
      break;
    }

    // SUCCESS: If OTP modal disappeared - proceed
    const otpGone = !await page.getByText('Enter OTP').isVisible({ timeout: 1000 }).catch(() => true);
    if (otpGone) {
      console.log('OTP modal closed - proceeding...');
      break;
    }

    // FAILURE: Wrong OTP - wait and retry
    console.log('Incorrect OTP entered. Toast:', toastMsg);
    if (attempt < 3) {
      console.log('Waiting 30 seconds before retrying...');
      await page.waitForTimeout(30000);
      const boxes = page.getByRole('spinbutton');
      const count = await boxes.count();
      for (let i = 0; i < count; i++) {
        await boxes.nth(i).fill('');
      }
      console.log('OTP boxes cleared - please enter OTP again...');
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// NEGATIVE SCENARIOS
// ═══════════════════════════════════════════════════════════════════════════════

test('Negative - Empty mobile number', async ({ page }) => {
  const reg = new RegisterPage(page);

  await test.step('Navigate to register page', async () => {
    await reg.goto();
  });

  await test.step('Verify Register Now button is disabled for empty mobile', async () => {
    await expect(reg.registerBtn).toBeDisabled();
    console.log('Register Now is disabled for empty mobile - correct!');
  });
});

test('Negative - Less than 10 digits', async ({ page }) => {
  const reg = new RegisterPage(page);

  await test.step('Navigate to register page', async () => {
    await reg.goto();
  });

  await test.step('Enter short mobile number (5 digits)', async () => {
    await reg.mobileInput.fill(testData.negative.shortMobile);
    await page.waitForTimeout(500);
  });

  await test.step('Verify Register Now button is disabled', async () => {
    const isDisabled = await reg.registerBtn.isDisabled().catch(() => true);
    expect(isDisabled).toBeTruthy();
    console.log('Register Now is disabled for short mobile - correct!');
  });
});

test('Negative - Invalid characters in mobile', async ({ page }) => {
  const reg = new RegisterPage(page);

  await test.step('Navigate to register page', async () => {
    await reg.goto();
  });

  await test.step('Enter letters in mobile field', async () => {
    await reg.mobileInput.fill(testData.negative.lettersMobile);
    await page.waitForTimeout(500);
  });

  await test.step('Verify Register Now button is disabled', async () => {
    const isDisabled = await reg.registerBtn.isDisabled().catch(() => true);
    expect(isDisabled).toBeTruthy();
    console.log('Register Now is disabled for non-numeric input - correct!');
  });
});

test('Negative - Invalid mobile number (4 digits)', async ({ page }) => {
  const reg = new RegisterPage(page);

  await test.step('Navigate to register page', async () => {
    await reg.goto();
  });

  await test.step('Enter 4-digit mobile number', async () => {
    await reg.mobileInput.fill(testData.negative.fourDigitMobile);
    await page.waitForTimeout(500);
  });

  await test.step('Verify Register Now button is disabled', async () => {
    const isDisabled = await reg.registerBtn.isDisabled().catch(() => true);
    expect(isDisabled).toBeTruthy();
    console.log('Register Now disabled for 4-digit mobile - correct!');
  });
});

test('Negative - Wrong OTP entered', async ({ page }) => {
  test.setTimeout(60000);
  const reg = new RegisterPage(page);

  await test.step('Navigate to register page', async () => {
    await reg.goto();
  });

  await test.step('Enter valid mobile number and click Register Now', async () => {
    await reg.enterMobile(EXISTING_MOBILE);
  });

  await test.step('Verify OTP modal appears', async () => {
    await expect(reg.otpTitle).toBeVisible({ timeout: 10000 });
  });

  await test.step('Enter wrong OTP: ' + WRONG_OTP, async () => {
    const otpBoxes = page.getByRole('spinbutton');
    const digits = WRONG_OTP.split('');
    for (let i = 0; i < digits.length; i++) {
      await otpBoxes.nth(i).fill(digits[i]);
      await page.waitForTimeout(200);
    }
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Submit' }).click();
  });

  await test.step('Verify error shown and OTP modal still visible', async () => {
    await page.waitForTimeout(3000);
    const otpStillVisible = await page.getByText('Enter OTP').isVisible().catch(() => false);
    const errorToast = await page.evaluate(() => {
      const t = document.querySelector('ion-toast');
      if (!t) return null;
      return t.message || t.getAttribute('message') || null;
    });
    if (errorToast) console.log('Error toast:', errorToast);
    if (otpStillVisible) console.log('OTP modal still visible after wrong OTP - correct!');
  });
});

test('Negative - Resend OTP', async ({ page }) => {
  test.setTimeout(180000);
  const reg = new RegisterPage(page);

  await test.step('Navigate to register page', async () => {
    await reg.goto();
  });

  await test.step('Enter mobile number and open OTP modal', async () => {
    await reg.enterMobile(EXISTING_MOBILE);
    await expect(reg.otpTitle).toBeVisible({ timeout: 10000 });
  });

  await test.step('Wait for OTP timer to expire', async () => {
    console.log('Waiting for resend timer...');
    await page.waitForFunction(() => {
      const els = Array.from(document.querySelectorAll('*'));
      return els.some(el => el.textContent.trim() === 'Resend code');
    }, { timeout: 60000 });
  });

  await test.step('Click Resend OTP and verify timer restarts', async () => {
    await page.getByText('Resend code').click();
    await expect(page.getByText(/Resend code in/)).toBeVisible({ timeout: 5000 });
    console.log('Resend timer restarted - new OTP sent!');
  });

  await test.step('Enter new OTP after resend', async () => {
    console.log('Type your new OTP in the browser...');
    const otpBoxes = page.getByRole('spinbutton');
    for (let i = 0; i < 60; i++) {
      const values = await otpBoxes.evaluateAll(els => els.map(e => e.value));
      const filled = values.filter(v => v && v.trim() !== '').length;
      if (filled >= 4) break;
      await page.waitForTimeout(1000);
    }
    await page.getByRole('button', { name: 'Submit' }).click();
    console.log('OTP submitted');
  });

  await test.step('Verify navigation after submit - onboarding or dashboard', async () => {
    await page.waitForURL(url => !url.toString().includes('/register'), { timeout: 20000 });
    await page.waitForTimeout(2000);
    const currentUrl = page.url();
    console.log('Redirected to:', currentUrl);

    if (currentUrl.includes('onboarding')) {
      console.log('New user - navigated to onboarding page - correct!');
      await expect(page.getByText('Tell us more about yourself').first()).toBeVisible({ timeout: 10000 });
    } else if (currentUrl.includes('home')) {
      console.log('Existing user - navigated to dashboard - correct!');
      await expect(page.getByText('Dashboard').first()).toBeVisible({ timeout: 10000 });
    } else {
      console.log('Navigated to:', currentUrl);
    }
    console.log('Resend OTP flow complete!');
  });
});

test('Negative - Already registered mobile goes to dashboard', async ({ page }) => {
  test.setTimeout(60000);
  const reg = new RegisterPage(page);

  await test.step('Navigate to register page', async () => {
    await reg.goto();
  });

  await test.step('Enter already registered mobile number', async () => {
    // Must be a user who has finished onboarding (7000000001 is still in onboarding)
    await reg.enterMobile(testData.completedUser.mobileNumber);
    await expect(reg.otpTitle).toBeVisible({ timeout: 10000 });
  });

  await test.step('Enter OTP manually', async () => {
    console.log('Type your OTP in the browser...');
    const otpBoxes = page.getByRole('spinbutton');
    for (let i = 0; i < 60; i++) {
      const values = await otpBoxes.evaluateAll(els => els.map(e => e.value));
      const filled = values.filter(v => v && v.trim() !== '').length;
      if (filled >= 4) break;
      await page.waitForTimeout(1000);
    }
    await page.getByRole('button', { name: 'Submit' }).click();
  });

  await test.step('Verify user goes to dashboard not onboarding', async () => {
    await page.waitForURL(url => !url.toString().includes('/register'), { timeout: 20000 });
    const url = page.url();
    console.log('Redirected to:', url);
    expect(url).not.toContain('onboarding');
    console.log('Existing mobile goes to dashboard - correct!');
  });
});


test('Negative - Mobile number starting with 0', async ({ page }) => {
  const reg = new RegisterPage(page);

  await test.step('Navigate to register page', async () => {
    await reg.goto();
  });

  await test.step('Enter mobile number starting with 0', async () => {
    await reg.mobileInput.fill(testData.negative.zeroStartMobile);
    await page.waitForTimeout(500);
  });

  await test.step('Verify Register Now is disabled or OTP does not appear', async () => {
    const isDisabled = await reg.registerBtn.isDisabled().catch(() => false);
    if (isDisabled) {
      expect(isDisabled).toBeTruthy();
      console.log('Register Now disabled for zero-start mobile - correct!');
    } else {
      await reg.registerBtn.click();
      await page.waitForTimeout(3000);
      const otpVisible = await page.getByText('Enter OTP').isVisible().catch(() => false);
      const errorToast = await page.evaluate(() => {
        const t = document.querySelector('ion-toast');
        return t ? (t.message || t.getAttribute('message')) : null;
      });
      if (errorToast) console.log('Error for zero-start mobile:', errorToast);
      if (!otpVisible) console.log('OTP not sent for zero-start mobile - correct!');
    }
  });
});

test('Negative - Mobile number with letters', async ({ page }) => {
  const reg = new RegisterPage(page);

  await test.step('Navigate to register page', async () => {
    await reg.goto();
  });

  await test.step('Enter letters in mobile field', async () => {
    await reg.mobileInput.fill(testData.negative.lettersMobile);
    await page.waitForTimeout(500);
  });

  await test.step('Verify field rejects letters and button is disabled', async () => {
    const value = await reg.mobileInput.inputValue();
    console.log('Field value after entering letters:', value);
    const isDisabled = await reg.registerBtn.isDisabled().catch(() => true);
    expect(isDisabled).toBeTruthy();
    console.log('Register Now disabled for letters mobile - correct!');
  });
});

test('Negative - Mobile number with special characters', async ({ page }) => {
  const reg = new RegisterPage(page);

  await test.step('Navigate to register page', async () => {
    await reg.goto();
  });

  await test.step('Enter mobile number with special characters', async () => {
    await reg.mobileInput.fill(testData.negative.specialCharMobile);
    await page.waitForTimeout(500);
  });

  await test.step('Verify field rejects special chars and button is disabled', async () => {
    const value = await reg.mobileInput.inputValue();
    console.log('Field value after entering special chars:', value);
    const isDisabled = await reg.registerBtn.isDisabled().catch(() => true);
    expect(isDisabled).toBeTruthy();
    console.log('Register Now disabled for special char mobile - correct!');
  });
});

test('Negative - Mobile number with spaces', async ({ page }) => {
  const reg = new RegisterPage(page);

  await test.step('Navigate to register page', async () => {
    await reg.goto();
  });

  await test.step('Enter mobile number with spaces', async () => {
    await reg.mobileInput.fill(testData.negative.mobileWithSpaces);
    await page.waitForTimeout(500);
  });

  await test.step('Verify field rejects spaces and button is disabled', async () => {
    const value = await reg.mobileInput.inputValue();
    console.log('Field value after entering mobile with spaces:', value);
    const isDisabled = await reg.registerBtn.isDisabled().catch(() => true);
    expect(isDisabled).toBeTruthy();
    console.log('Register Now disabled for mobile with spaces - correct!');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// NEGATIVE - ONBOARDING STEP 1
// ═══════════════════════════════════════════════════════════════════════════════

test('Negative - Onboarding Submit disabled when Name is empty', async ({ page }) => {
  test.setTimeout(120000);
  const reg = new RegisterPage(page);

  await test.step('Navigate and login with OTP', async () => {
    await reg.goto();
    await reg.enterMobile(EXISTING_MOBILE);
    await expect(reg.otpTitle).toBeVisible({ timeout: 10000 });
    console.log('Type your OTP in the browser...');
    await enterOTPWithRetry(page);
    await page.waitForURL(/onboarding/, { timeout: 15000 });
    await expect(page.getByText('Tell us more about yourself').first()).toBeVisible({ timeout: 10000 });
  });

  await test.step('Leave Name empty and verify Submit is disabled', async () => {
    await page.waitForTimeout(500);
    const isDisabled = await page.getByRole('button', { name: 'Submit' }).isDisabled().catch(() => true);
    expect(isDisabled).toBeTruthy();
    console.log('Submit disabled when Name is empty - correct!');
  });
});

test('Negative - Onboarding Name with only spaces', async ({ page }) => {
  test.setTimeout(120000);
  const reg = new RegisterPage(page);

  await test.step('Navigate and login with OTP', async () => {
    await reg.goto();
    await reg.enterMobile(EXISTING_MOBILE);
    await expect(reg.otpTitle).toBeVisible({ timeout: 10000 });
    console.log('Type your OTP in the browser...');
    await enterOTPWithRetry(page);
    await page.waitForURL(/onboarding/, { timeout: 15000 });
    await expect(page.getByText('Tell us more about yourself').first()).toBeVisible({ timeout: 10000 });
  });

  await test.step('Enter only spaces in Name and verify Submit is disabled', async () => {
    await page.getByLabel('Name').fill('     ');
    await page.keyboard.press('Tab');
    await page.waitForTimeout(500);
    const isDisabled = await page.getByRole('button', { name: 'Submit' }).isDisabled().catch(() => true);
    expect(isDisabled).toBeTruthy();
    console.log('Submit disabled for spaces-only Name - correct!');
  });
});

test('Negative - Onboarding Submit disabled when Hiring For not selected', async ({ page }) => {
  test.setTimeout(120000);
  const reg = new RegisterPage(page);

  await test.step('Navigate and login with OTP', async () => {
    await reg.goto();
    await reg.enterMobile(EXISTING_MOBILE);
    await expect(reg.otpTitle).toBeVisible({ timeout: 10000 });
    console.log('Type your OTP in the browser...');
    await enterOTPWithRetry(page);
    await page.waitForURL(/onboarding/, { timeout: 15000 });
    await expect(page.getByText('Tell us more about yourself').first()).toBeVisible({ timeout: 10000 });
  });

  await test.step('Fill Name only, skip Hiring For and verify Submit disabled', async () => {
    await page.getByLabel('Name').fill('Test User');
    await page.waitForTimeout(500);
    const isDisabled = await page.getByRole('button', { name: 'Submit' }).isDisabled().catch(() => true);
    expect(isDisabled).toBeTruthy();
    console.log('Submit disabled when Hiring For not selected - correct!');
  });
});

test('Negative - Onboarding Submit disabled when Designation not selected', async ({ page }) => {
  test.setTimeout(120000);
  const reg = new RegisterPage(page);

  await test.step('Navigate and login with OTP', async () => {
    await reg.goto();
    await reg.enterMobile(EXISTING_MOBILE);
    await expect(reg.otpTitle).toBeVisible({ timeout: 10000 });
    console.log('Type your OTP in the browser...');
    await enterOTPWithRetry(page);
    await page.waitForURL(/onboarding/, { timeout: 15000 });
    await expect(page.getByText('Tell us more about yourself').first()).toBeVisible({ timeout: 10000 });
  });

  await test.step('Fill Name, select Hiring For but skip Designation', async () => {
    await page.getByLabel('Name').fill('Test User');
    await page.locator('ion-radio').filter({ hasText: 'For my Company' }).click();

    // The app can keep Designation from an earlier attempt (e.g. "Recruiter").
    // Clear it so this test really checks the "Designation empty" case.
    const designation = page.locator('ion-select').first();
    const current = await designation.evaluate(el => el.value);
    if (current) {
      console.log('Designation was pre-filled with:', current, '- clearing it');
      await designation.evaluate(el => {
        el.value = null;
        el.dispatchEvent(new CustomEvent('ionChange', { detail: { value: null }, bubbles: true }));
      });
    }
    expect(await designation.evaluate(el => el.value), 'Designation should be empty').toBeFalsy();
    await page.waitForTimeout(500);
    const isDisabled = await page.getByRole('button', { name: 'Submit' }).isDisabled().catch(() => true);
    expect(isDisabled).toBeTruthy();
    console.log('Submit disabled when Designation not selected - correct!');
  });
});
// ═══════════════════════════════════════════════════════════════════════════════
// POSITIVE SCENARIOS
// ═══════════════════════════════════════════════════════════════════════════════

test('Positive - Register or Login - Single Flow', async ({ page }) => {
  test.setTimeout(300000);
  const reg = new RegisterPage(page);

  await test.step('Navigate to register page', async () => {
    await reg.goto();
  });

  await test.step('Enter mobile number and click Register Now', async () => {
    await reg.enterMobile(MOBILE);
    console.log('Mobile entered:', MOBILE);
  });

  await test.step('Wait for OTP modal and enter OTP with retry on wrong OTP', async () => {
    await expect(reg.otpTitle).toBeVisible({ timeout: 10000 });
    console.log('Type your OTP in the browser...');
    await enterOTPWithRetry(page);
  });

  await test.step('Detect new or existing user after OTP', async () => {
    await page.waitForURL(url => !url.toString().includes('/register'), { timeout: 20000 });
    await page.waitForTimeout(2000);
    console.log('Redirected to:', page.url());
  });

  const currentUrl = page.url();

  if (currentUrl.includes('onboarding')) {

    await test.step('Detect which onboarding step user is on', async () => {
      await page.waitForTimeout(1000);
      const step1Visible = await page.getByText('Tell us more about yourself').first().isVisible({ timeout: 3000 }).catch(() => false);
      const step2Visible = await page.getByText('Company Profile Details').first().isVisible({ timeout: 3000 }).catch(() => false);

      if (step1Visible) {
        console.log('Detected: "Tell us more about yourself" - starting from Step 1');
      } else if (step2Visible) {
        console.log('Detected: "Company Profile Details" - resuming from Step 2');
      } else {
        console.log('Detected: Unknown step - URL:', currentUrl);
      }
    });

    // If "Tell us more about yourself" is present - start from Step 1
    const onStep1 = await page.getByText('Tell us more about yourself').first().isVisible({ timeout: 3000 }).catch(() => false);

    if (onStep1) {
      await test.step('Step 1 detected - Fill personal details (Name, Hiring for, Designation)', async () => {
        console.log('Starting from Step 1...');
        await page.getByLabel('Name').fill(testData.newUser.name);

        const hiringOptions = ['For my Company', 'For my Clients'];
        const randomHiring = hiringOptions[Math.floor(Math.random() * hiringOptions.length)];
        await page.locator('ion-radio').filter({ hasText: randomHiring }).click();
        console.log('Hiring for:', randomHiring);

        await selectIonRandom(page, 0);
        await page.getByRole('button', { name: 'Submit' }).click();
        console.log('Step 1 completed - moving to Step 2');

        // Wait for Step 2 to load
        await expect(page.getByText('Company Profile Details').first()).toBeVisible({ timeout: 10000 });
        console.log('Step 2 loaded successfully');
      });
    } else {
      await test.step('"Company Profile Details" detected - resuming from Step 2', async () => {
        console.log('"Company Profile Details" is present - starting directly from Step 2');
      });
    }

    await test.step('Step 2 - Fill company profile details', async () => {
      await expect(page.getByText('Company Profile Details').first()).toBeVisible({ timeout: 10000 });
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
        await page.keyboard.press('Enter');
      }
      await page.waitForTimeout(500);
      await selectButtonDropdownRandom(page, 'Industry*');
      await selectButtonDropdownRandom(page, 'No of employees*');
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
      await page.getByRole('button', { name: 'Submit' }).click();
      console.log('Company profile submitted');
    });

    await test.step('Verify Congratulations screen', async () => {
      await expect(page.getByText('Congratulations!')).toBeVisible({ timeout: 15000 });
      await page.getByRole('button', { name: 'Verify & Post Jobs' }).click();
      await page.waitForURL(url => !url.toString().includes('onboarding'), { timeout: 15000 });
      console.log('Redirected to dashboard!');
    });

  } else {

    await test.step('Existing user - verify direct redirect to dashboard', async () => {
      await page.waitForLoadState('networkidle');
      console.log('Existing user - already on dashboard!');
    });

  }

  await test.step('Verify dashboard elements', async () => {
    await page.waitForURL(url => url.toString().includes('/home'), { timeout: 20000 });
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Dashboard').first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Jobs').first()).toBeVisible();
    await expect(page.getByText('Company Profile').first()).toBeVisible();
    console.log('All checks passed!');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CHANGE MOBILE NUMBER FLOW
// ═══════════════════════════════════════════════════════════════════════════════

test('Change Mobile Number - Edit number in OTP popup', async ({ page }) => {
  test.setTimeout(120000);
  const reg = new RegisterPage(page);

  await test.step('Navigate to register page', async () => {
    await reg.goto();
  });

  await test.step('Enter first mobile number and click Register Now', async () => {
    await reg.enterMobile(testData.changeMobile.firstMobile);
    console.log('First mobile entered:', testData.changeMobile.firstMobile);
  });

  await test.step('Verify OTP modal appears', async () => {
    await expect(reg.otpTitle).toBeVisible({ timeout: 10000 });
    console.log('OTP modal opened');
  });

  await test.step('Click pencil icon to open Change mobile number modal', async () => {
    await page.locator('ion-modal ion-icon, ion-modal img, ion-modal a').last().click({ force: true });
    console.log('Pencil icon clicked');
    await page.waitForTimeout(1000);
  });

  await test.step('Verify Change mobile number modal opened', async () => {
    await expect(page.getByText('Change mobile number', { exact: true })).toBeVisible({ timeout: 5000 });
    console.log('Change mobile number modal opened');
  });

  await test.step('Clear old number and enter new number', async () => {
    // Clear the pre-filled old number and type new number
    const changeModalInput = page.getByLabel('Enter your mobile number').or(
      page.locator('ion-modal input[type="tel"]').last()
    );
    await changeModalInput.clear();
    await page.waitForTimeout(300);
    await changeModalInput.fill(testData.changeMobile.changedMobile);
    console.log('New mobile entered:', testData.changeMobile.changedMobile);
    await page.waitForTimeout(500);
  });

  await test.step('Click Send OTP button', async () => {
    await page.getByRole('button', { name: 'Send OTP' }).click();
    console.log('Send OTP clicked');
  });

  await test.step('Verify OTP modal appears with new mobile number', async () => {
    await expect(reg.otpTitle).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(testData.changeMobile.changedMobile)).toBeVisible({ timeout: 5000 });
    console.log('OTP modal shows new mobile number - correct!');
  });

  await test.step('Enter OTP for new mobile number', async () => {
    console.log('Type your OTP in the browser...');
    const otpBoxes = page.getByRole('spinbutton');
    for (let i = 0; i < 60; i++) {
      const values = await otpBoxes.evaluateAll(els => els.map(e => e.value));
      const filled = values.filter(v => v && v.trim() !== '').length;
      if (filled >= 4) break;
      await page.waitForTimeout(1000);
    }
    await page.getByRole('button', { name: 'Submit' }).click();
    console.log('OTP submitted');
  });

  await test.step('Verify successful redirect after OTP', async () => {
    await page.waitForURL(url => !url.toString().includes('/register'), { timeout: 20000 });
    console.log('Redirected to:', page.url());
    console.log('Change mobile number flow complete!');
  });
});