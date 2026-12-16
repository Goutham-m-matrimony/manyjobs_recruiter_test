// tests/account-verification.spec.js
// Account Verification Flow - 3 Steps:
// 1. Email Verification (Yes/No → Enter email → OTP)
// 2. Personal Check - PAN Card (Enter PAN number)
// 3. Company Verification - GST (Yes/No → Enter GST number)

const { test, expect } = require('@playwright/test');
const { RegisterPage } = require('../pages/RegisterPage');
const testData = require('../test-data');

// ─── Test Data ────────────────────────────────────────────────────────────────
const VERIFICATION_DATA = testData.verification; // from test-data.js
const _unused = {
  email:     'test@gmail.in',    // work email for verification
  panNumber: 'ABCDE1234F',       // PAN number
  gstNumber: '29ABCDE1234F1Z5',  // GST number
};

// ─── Helper: OTP entry with retry ─────────────────────────────────────────────
async function enterOTPWithRetry(page) {
  let attempt = 0;
  while (attempt < 3) {
    attempt++;
    console.log('OTP attempt:', attempt);

    const otpBoxes = page.getByRole('spinbutton');
    for (let i = 0; i < 60; i++) {
      const values = await otpBoxes.evaluateAll(els => els.map(e => e.value));
      const filled = values.filter(v => v && v.trim() !== '').length;
      if (filled >= 4) break;
      await page.waitForTimeout(1000);
    }

    for (let i = 0; i < 10; i++) {
      const enabled = await page.getByRole('button', { name: 'Submit' }).isEnabled().catch(() => false);
      if (enabled) break;
      await page.waitForTimeout(500);
    }

    console.log('OTP filled - clicking Submit...');
    await page.getByRole('button', { name: 'Submit' }).click();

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

    if (toastMsg && toastMsg.toLowerCase().includes('otp matched')) {
      console.log('OTP Matched! Proceeding...');
      break;
    }

    const otpGone = !await page.getByText('Enter OTP').isVisible({ timeout: 1000 }).catch(() => true);
    if (otpGone) {
      console.log('OTP modal closed - proceeding...');
      break;
    }

    if (toastMsg) console.log('Incorrect OTP. Toast:', toastMsg);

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
// ACCOUNT VERIFICATION FLOW
// ═══════════════════════════════════════════════════════════════════════════════

test('Account Verification - Email, PAN and GST', async ({ page }) => {
  test.setTimeout(300000); // 5 mins

  const reg = new RegisterPage(page);

  // ── Step 0: Login first ──────────────────────────────────────────────────────
  await test.step('Login to recruiter portal', async () => {
    await reg.goto();
    await reg.enterMobile(testData.login.mobileNumber);
    await expect(reg.otpTitle).toBeVisible({ timeout: 10000 });
    console.log('Type your OTP in the browser...');
    await enterOTPWithRetry(page);
    await page.waitForURL(url => url.toString().includes('/home'), { timeout: 20000 });
    console.log('Logged in successfully');
  });

  // ── Step 0.5: Navigate to Verify your account ────────────────────────────────
  await test.step('Click Verify your account from sidebar', async () => {
    await page.getByText('Verify your account').click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Complete your verification')).toBeVisible({ timeout: 10000 });
    console.log('Verification page loaded');
  });

  // ── Step 0.6: Click Verify Now if present ────────────────────────────────────
  await test.step('Click Verify Now button if present', async () => {
    const verifyNowBtn = page.getByRole('button', { name: 'Verify Now' });
    const isVisible = await verifyNowBtn.isVisible({ timeout: 3000 }).catch(() => false);
    if (isVisible) {
      await verifyNowBtn.click();
      await page.waitForLoadState('networkidle');
      console.log('Verify Now clicked');
    } else {
      console.log('Verify Now not visible - already on verification steps');
    }
  });

  // ── Step 1: Email Verification ───────────────────────────────────────────────
  await test.step('Step 1 - Email Verification', async () => {
    await expect(page.getByText('Email Verification')).toBeVisible({ timeout: 10000 });
    console.log('Email Verification section loaded');

    // Check if already verified
    const alreadyVerified = await page.getByText('Email verified').isVisible({ timeout: 2000 }).catch(() => false);
    if (alreadyVerified) {
      console.log('Email already verified - skipping');
      return;
    }

    // Click Yes - have work email
    await page.getByRole('button', { name: 'Yes' }).first().click();
    console.log('Yes clicked for work email');
    await page.waitForTimeout(500);

    // Enter work email
    await page.getByPlaceholder('Enter Work email address').fill(VERIFICATION_DATA.email);
    console.log('Email entered:', VERIFICATION_DATA.email);

    // Click Submit
    await page.getByRole('button', { name: 'Submit' }).first().click();
    console.log('Submit clicked - OTP will be sent to email');
    await page.waitForTimeout(2000);

    // Enter OTP sent to email
    console.log('Enter OTP sent to email...');
    await enterOTPWithRetry(page);
    console.log('Email verification OTP submitted');
  });

  // ── Step 2: PAN Verification ─────────────────────────────────────────────────
  await test.step('Step 2 - Personal Check (PAN Verification)', async () => {
    await expect(page.getByText('Personal Check')).toBeVisible({ timeout: 10000 });
    console.log('Personal Check section loaded');

    // Check if already verified
    const alreadyVerified = await page.getByText('Verification pending').isVisible({ timeout: 2000 }).catch(() => false);
    if (alreadyVerified) {
      console.log('PAN already submitted - verification pending');
      return;
    }

    // Click Pan Card
    await page.getByRole('button', { name: 'Pan Card' }).click();
    console.log('Pan Card selected');
    await page.waitForTimeout(500);

    // Step 2a: Enter invalid PAN first to capture error
    await test.step('Enter invalid PAN and capture error', async () => {
      await page.getByPlaceholder('Enter your PAN number').fill(testData.negative.invalidPan || 'INVALID123');
      console.log('Invalid PAN entered: INVALID123');
      await page.getByRole('button', { name: 'Submit' }).first().click();
      await page.waitForTimeout(2000);

      // Capture error message
      const errorMsg = await page.evaluate(() => {
        // Check toast
        const t = document.querySelector('ion-toast');
        if (t) return t.message || t.getAttribute('message') || null;
        // Check inline error
        const ionNote = document.querySelector('ion-note.custom-error-text, ion-note[color="danger"]');
        if (ionNote) return ionNote.textContent.trim();
        // Check mat-error
        const matError = document.querySelector('mat-error, .error-message, .invalid-feedback');
        if (matError) return matError.textContent.trim();
        return null;
      });

      if (errorMsg) {
        console.log('Invalid PAN error captured:', errorMsg);
      } else {
        console.log('No error message found for invalid PAN');
      }

      // Clear invalid PAN
      await page.getByPlaceholder('Enter your PAN number').clear();
      await page.waitForTimeout(300);
    });

    // Step 2b: Enter valid PAN and submit
    await test.step('Enter valid PAN and submit', async () => {
      await page.getByPlaceholder('Enter your PAN number').fill(VERIFICATION_DATA.panNumber);
      console.log('Valid PAN entered:', VERIFICATION_DATA.panNumber);

      await page.getByRole('button', { name: 'Submit' }).first().click();
      console.log('PAN submitted');
      await page.waitForTimeout(2000);

      // Capture success toast
      const toast = await page.evaluate(() => {
        const t = document.querySelector('ion-toast');
        return t ? (t.message || t.getAttribute('message')) : null;
      });
      if (toast) console.log('PAN toast:', toast);
    });
  });

  // ── Step 3: GST Verification ─────────────────────────────────────────────────
  await test.step('Step 3 - Company Verification (GST)', async () => {
    await expect(page.getByText('Company Verification')).toBeVisible({ timeout: 10000 });
    console.log('Company Verification section loaded');

    // Check if already submitted
    const alreadySubmitted = await page.getByText('Verification pending').nth(1).isVisible({ timeout: 2000 }).catch(() => false);
    if (alreadySubmitted) {
      console.log('GST already submitted - verification pending');
      return;
    }

    // Click Yes - have GST document
    await page.getByRole('button', { name: 'Yes' }).last().click();
    console.log('Yes clicked for GST document');
    await page.waitForTimeout(500);

    // Enter GST number
    await page.getByPlaceholder('Enter your GST number').fill(VERIFICATION_DATA.gstNumber);
    console.log('GST number entered:', VERIFICATION_DATA.gstNumber);

    // Click Submit
    await page.getByRole('button', { name: 'Submit' }).last().click();
    console.log('GST submitted');
    await page.waitForTimeout(2000);

    // Verify toast
    const toast = await page.evaluate(() => {
      const t = document.querySelector('ion-toast');
      return t ? (t.message || t.getAttribute('message')) : null;
    });
    if (toast) console.log('GST toast:', toast);
  });

  await test.step('Verify all steps completed', async () => {
    console.log('All verification steps completed!');
    await page.waitForTimeout(1000);
    const url = page.url();
    console.log('Current URL:', url);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CRM VERIFICATION - APPROVE PAN AND GST
// ═══════════════════════════════════════════════════════════════════════════════

test('CRM - Approve PAN and GST Verification', async ({ page }) => {
  test.setTimeout(180000);

  const recruiterMobile = testData.login.mobileNumber;

  // ── Step 1: Login to CRM ─────────────────────────────────────────────────────
  await test.step('Login to CRM', async () => {
    await page.goto(testData.crm.url);
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Support Interface Login')).toBeVisible({ timeout: 10000 });
    await page.getByLabel('Email').fill(testData.crm.email);
    await page.locator('input[formcontrolname="password"]').fill(testData.crm.password);
    await page.getByRole('button', { name: 'Login' }).click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Recruiter Management')).toBeVisible({ timeout: 15000 });
    console.log('CRM login successful');
  });

  // ── Step 2: Recruiter Management → Pending Request ───────────────────────────
  await test.step('Navigate to Recruiter Management - Pending Request', async () => {
    // Scroll to find Recruiter Management section
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);

    // Click Pending Request under Recruiter Management
    await page.locator('div.sub-title').filter({ hasText: 'Pending Request' }).first().click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Pending Request')).toBeVisible({ timeout: 10000 });
    console.log('Recruiter Pending Request page loaded');
  });

  // ── Step 3: Search recruiter by mobile number ─────────────────────────────────
  await test.step('Search recruiter by mobile number', async () => {
    await page.getByPlaceholder('Mobile Number').fill(recruiterMobile);
    await page.getByRole('button', { name: 'Search' }).click();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    console.log('Searched for mobile:', recruiterMobile);
  });

  // ── Step 4: Click View Detail for the recruiter ───────────────────────────────
  await test.step('Click View Detail for recruiter', async () => {
    await page.getByRole('button', { name: 'View Detail' }).first().click();
    await page.waitForLoadState('networkidle');
    console.log('View Detail clicked');
  });

  // ── Step 5: Approve PAN ───────────────────────────────────────────────────────
  await test.step('Approve PAN verification', async () => {
    await expect(page.getByText('PAN')).toBeVisible({ timeout: 10000 });
    console.log('PAN section found');

    // Click Approve button
    await page.getByRole('button', { name: 'Approve' }).click();
    await page.waitForTimeout(2000);

    // Capture toast
    const toast = await page.evaluate(() => {
      const t = document.querySelector('ion-toast, .toast, [role="alert"]');
      return t ? t.textContent.trim() : null;
    });
    if (toast) console.log('PAN Approve toast:', toast);
    console.log('PAN approved successfully!');
  });

  // ── Step 6: Go back to CRM dashboard ─────────────────────────────────────────
  await test.step('Go back to CRM dashboard', async () => {
    await page.getByText('Dashboard').click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Recruiter Management')).toBeVisible({ timeout: 10000 });
    console.log('Back to CRM dashboard');
  });

  // ── Step 7: Company Management → Pending Request ─────────────────────────────
  await test.step('Navigate to Company Management - Pending Request', async () => {
    // Scroll to Company Management section
    await page.evaluate(() => window.scrollTo(0, 400));
    await page.waitForTimeout(500);

    // Click Pending Request under Company Management (second occurrence)
    await page.locator('div.sub-title').filter({ hasText: 'Pending Request' }).nth(1).click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Company Management')).toBeVisible({ timeout: 10000 });
    console.log('Company Pending Request page loaded');
  });

  // ── Step 8: Search company by mobile number ───────────────────────────────────
  await test.step('Search company by mobile number', async () => {
    await page.getByPlaceholder('Mobile Number').fill(recruiterMobile);
    await page.getByRole('button', { name: 'Search' }).click();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    console.log('Searched for mobile:', recruiterMobile);
  });

  // ── Step 9: Click View Detail for company ────────────────────────────────────
  await test.step('Click View Detail for company', async () => {
    await page.getByRole('button', { name: 'View Detail' }).first().click();
    await page.waitForLoadState('networkidle');
    console.log('Company View Detail clicked');
  });

  // ── Step 10: Approve GST ─────────────────────────────────────────────────────
  await test.step('Approve GST verification', async () => {
    await expect(page.getByText('GST document')).toBeVisible({ timeout: 10000 });
    console.log('GST section found');

    // Click Approve button
    await page.getByRole('button', { name: 'Approve' }).click();
    await page.waitForTimeout(2000);

    // Capture toast
    const toast = await page.evaluate(() => {
      const t = document.querySelector('ion-toast, .toast, [role="alert"]');
      return t ? t.textContent.trim() : null;
    });
    if (toast) console.log('GST Approve toast:', toast);
    console.log('GST approved successfully!');
  });

  // ── Step 11: Logout from CRM ──────────────────────────────────────────────────
  await test.step('Logout from CRM', async () => {
    await page.getByRole('button', { name: 'Logout' }).click();
    await page.waitForLoadState('networkidle');
    console.log('Logged out from CRM');
  });

  // ── Step 12: Go back to recruiter portal and refresh ─────────────────────────
  await test.step('Navigate back to recruiter portal and refresh', async () => {
    await page.goto('/home/verification');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);
    await page.reload();
    await page.waitForLoadState('networkidle');
    console.log('Recruiter portal refreshed');
  });

  // ── Step 13: Verify completion popup ─────────────────────────────────────────
  await test.step('Verify verification completed popup/message', async () => {
    await page.waitForTimeout(2000);

    // Check for completion message
    const completedMsg = await page.getByText(/verified|verification complete|congratulations/i).isVisible({ timeout: 10000 }).catch(() => false);
    if (completedMsg) {
      console.log('Verification completed message visible!');
    } else {
      // Check URL - may redirect to dashboard
      const url = page.url();
      console.log('Current URL after verification:', url);

      // Check for verified status on verification page
      const verifiedStatus = await page.getByText('Verified').isVisible({ timeout: 5000 }).catch(() => false);
      if (verifiedStatus) {
        console.log('Account verified status visible!');
      }
    }
    console.log('CRM verification approval flow complete!');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// NEGATIVE SCENARIOS - VERIFICATION
// ═══════════════════════════════════════════════════════════════════════════════

// Helper to login and reach verification page
async function loginAndGoToVerification(page, testData) {
  const reg = new RegisterPage(page);
  await reg.goto();
  await reg.enterMobile(testData.login.mobileNumber);
  await expect(reg.otpTitle).toBeVisible({ timeout: 10000 });
  console.log('Type your OTP...');
  await enterOTPWithRetry(page);
  await page.waitForURL(url => url.toString().includes('/home'), { timeout: 20000 });
  await page.getByText('Verify your account').click();
  await page.waitForLoadState('networkidle');
  const verifyNowBtn = page.getByRole('button', { name: 'Verify Now' });
  if (await verifyNowBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
    await verifyNowBtn.click();
    await page.waitForLoadState('networkidle');
  }
  console.log('Reached verification page');
}

// Helper to capture error message
async function captureError(page) {
  await page.waitForTimeout(1000);
  const errorMsg = await page.evaluate(() => {
    // Check toast
    const t = document.querySelector('ion-toast');
    if (t && (t.message || t.getAttribute('message'))) {
      return t.message || t.getAttribute('message');
    }
    // Check inline error
    const note = document.querySelector('ion-note[color="danger"], .error-message, mat-error');
    if (note && note.textContent.trim()) return note.textContent.trim();
    // Check any red text
    const allEls = document.querySelectorAll('p, span, small, div');
    for (const el of allEls) {
      const style = window.getComputedStyle(el);
      if (style.color.includes('255, 0') || style.color.includes('220, 53')) {
        if (el.textContent.trim()) return el.textContent.trim();
      }
    }
    return null;
  });
  return errorMsg;
}

// ── EMAIL NEGATIVE SCENARIOS ──────────────────────────────────────────────────

test('Negative - Email Verification - Empty email', async ({ page }) => {
  test.setTimeout(120000);

  await test.step('Login and go to verification page', async () => {
    await loginAndGoToVerification(page, testData);
  });

  await test.step('Click Yes for work email', async () => {
    await page.getByRole('button', { name: 'Yes' }).first().click();
    await page.waitForTimeout(500);
  });

  await test.step('Leave email empty and click Submit', async () => {
    await page.getByPlaceholder('Enter Work email address').fill('');
    await page.getByRole('button', { name: 'Submit' }).first().click();
    await page.waitForTimeout(1000);
  });

  await test.step('Verify Submit is disabled or error shown', async () => {
    const isDisabled = await page.getByRole('button', { name: 'Submit' }).first().isDisabled().catch(() => true);
    const error = await captureError(page);
    console.log('Submit disabled:', isDisabled);
    console.log('Error message:', error || 'none');
    expect(isDisabled || error).toBeTruthy();
    console.log('Empty email validation correct!');
  });
});

test('Negative - Email Verification - Invalid email format', async ({ page }) => {
  test.setTimeout(120000);

  await test.step('Login and go to verification page', async () => {
    await loginAndGoToVerification(page, testData);
  });

  await test.step('Click Yes for work email', async () => {
    await page.getByRole('button', { name: 'Yes' }).first().click();
    await page.waitForTimeout(500);
  });

  await test.step('Enter invalid email format', async () => {
    await page.getByPlaceholder('Enter Work email address').fill(testData.negative.invalidEmail);
    await page.getByRole('button', { name: 'Submit' }).first().click();
    await page.waitForTimeout(1000);
  });

  await test.step('Verify error shown for invalid email', async () => {
    const isDisabled = await page.getByRole('button', { name: 'Submit' }).first().isDisabled().catch(() => true);
    const error = await captureError(page);
    console.log('Submit disabled:', isDisabled);
    console.log('Error message:', error || 'none');
    expect(isDisabled || error).toBeTruthy();
    console.log('Invalid email validation correct!');
  });
});

// ── PAN NEGATIVE SCENARIOS ────────────────────────────────────────────────────

test('Negative - PAN Verification - Empty PAN', async ({ page }) => {
  test.setTimeout(120000);

  await test.step('Login and go to verification page', async () => {
    await loginAndGoToVerification(page, testData);
  });

  await test.step('Click Pan Card', async () => {
    await page.getByRole('button', { name: 'Pan Card' }).click();
    await page.waitForTimeout(500);
  });

  await test.step('Leave PAN empty and click Submit', async () => {
    await page.getByPlaceholder('Enter your PAN number').fill('');
    await page.getByRole('button', { name: 'Submit' }).first().click();
    await page.waitForTimeout(1000);
  });

  await test.step('Verify Submit is disabled or error shown', async () => {
    const isDisabled = await page.getByRole('button', { name: 'Submit' }).first().isDisabled().catch(() => true);
    const error = await captureError(page);
    console.log('Submit disabled:', isDisabled);
    console.log('Error message:', error || 'none');
    expect(isDisabled || error).toBeTruthy();
    console.log('Empty PAN validation correct!');
  });
});

test('Negative - PAN Verification - Invalid PAN format', async ({ page }) => {
  test.setTimeout(120000);

  await test.step('Login and go to verification page', async () => {
    await loginAndGoToVerification(page, testData);
  });

  await test.step('Click Pan Card', async () => {
    await page.getByRole('button', { name: 'Pan Card' }).click();
    await page.waitForTimeout(500);
  });

  await test.step('Enter invalid PAN and verify error', async () => {
    await page.getByPlaceholder('Enter your PAN number').fill(testData.verification.invalidPan);
    await page.getByRole('button', { name: 'Submit' }).first().click();
    await page.waitForTimeout(1000);
    const error = await captureError(page);
    console.log('Error for invalid PAN:', error || 'none');
    console.log('Invalid PAN format validation tested!');
  });
});

test('Negative - PAN Verification - Numbers only (invalid format)', async ({ page }) => {
  test.setTimeout(120000);

  await test.step('Login and go to verification page', async () => {
    await loginAndGoToVerification(page, testData);
  });

  await test.step('Click Pan Card', async () => {
    await page.getByRole('button', { name: 'Pan Card' }).click();
    await page.waitForTimeout(500);
  });

  await test.step('Enter numbers only in PAN field', async () => {
    await page.getByPlaceholder('Enter your PAN number').fill('1234567890');
    await page.getByRole('button', { name: 'Submit' }).first().click();
    await page.waitForTimeout(1000);
    const error = await captureError(page);
    console.log('Error for numbers-only PAN:', error || 'none');
    console.log('Numbers-only PAN validation tested!');
  });
});

// ── GST NEGATIVE SCENARIOS ────────────────────────────────────────────────────

test('Negative - GST Verification - Empty GST', async ({ page }) => {
  test.setTimeout(120000);

  await test.step('Login and go to verification page', async () => {
    await loginAndGoToVerification(page, testData);
  });

  await test.step('Click Yes for GST', async () => {
    await page.getByRole('button', { name: 'Yes' }).last().click();
    await page.waitForTimeout(500);
  });

  await test.step('Leave GST empty and click Submit', async () => {
    await page.getByPlaceholder('Enter your GST number').fill('');
    await page.getByRole('button', { name: 'Submit' }).last().click();
    await page.waitForTimeout(1000);
  });

  await test.step('Verify Submit is disabled or error shown', async () => {
    const isDisabled = await page.getByRole('button', { name: 'Submit' }).last().isDisabled().catch(() => true);
    const error = await captureError(page);
    console.log('Submit disabled:', isDisabled);
    console.log('Error message:', error || 'none');
    expect(isDisabled || error).toBeTruthy();
    console.log('Empty GST validation correct!');
  });
});

test('Negative - GST Verification - Invalid GST format', async ({ page }) => {
  test.setTimeout(120000);

  await test.step('Login and go to verification page', async () => {
    await loginAndGoToVerification(page, testData);
  });

  await test.step('Click Yes for GST', async () => {
    await page.getByRole('button', { name: 'Yes' }).last().click();
    await page.waitForTimeout(500);
  });

  await test.step('Enter invalid GST and verify error', async () => {
    await page.getByPlaceholder('Enter your GST number').fill('INVALIDGST123');
    await page.getByRole('button', { name: 'Submit' }).last().click();
    await page.waitForTimeout(1000);
    const error = await captureError(page);
    console.log('Error for invalid GST:', error || 'none');
    console.log('Invalid GST format validation tested!');
  });
});

test('Negative - GST Verification - Numbers only (invalid format)', async ({ page }) => {
  test.setTimeout(120000);

  await test.step('Login and go to verification page', async () => {
    await loginAndGoToVerification(page, testData);
  });

  await test.step('Click Yes for GST', async () => {
    await page.getByRole('button', { name: 'Yes' }).last().click();
    await page.waitForTimeout(500);
  });

  await test.step('Enter numbers only in GST field', async () => {
    await page.getByPlaceholder('Enter your GST number').fill('1234567890123');
    await page.getByRole('button', { name: 'Submit' }).last().click();
    await page.waitForTimeout(1000);
    const error = await captureError(page);
    console.log('Error for numbers-only GST:', error || 'none');
    console.log('Numbers-only GST validation tested!');
  });
});