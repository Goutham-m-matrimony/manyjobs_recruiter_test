// tests/enterprise-registration.spec.js
const { test, expect } = require('@playwright/test');
const { RegisterPage } = require('../pages/RegisterPage');
const testData = require('../test-data');

test.beforeEach(async ({ page }) => {
  await page.context().clearCookies();
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  }).catch(() => {});
});

test('Enterprise - Full Flow: Register → CRM Verification → Login', async ({ page }) => {
  test.setTimeout(600000); // 10 mins total
  const reg = new RegisterPage(page);
  let registeredName = testData.enterprise.name;

  // ═══════════════════════════════════════════════════════════════════════
  // PART 1: Enterprise Registration on Recruiter Portal
  // ═══════════════════════════════════════════════════════════════════════

  await test.step('Open recruiter register page', async () => {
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

  await test.step('Fill registration form', async () => {
    // Click and type name using keyboard to trigger Angular detection
    const nameInput = page.locator('ion-input[formcontrolname="name"] input.native-input');
    await nameInput.waitFor({ state: 'visible', timeout: 10000 });
    await nameInput.click();
    await page.waitForTimeout(300);
    await nameInput.fill('');
    await page.keyboard.type(testData.enterprise.name, { delay: 50 });
    await page.keyboard.press('Tab');
    await page.waitForTimeout(300);
    registeredName = testData.enterprise.name;
    console.log('Registered Name:', registeredName);

    await page.locator('ion-input[formcontrolname="email"] input.native-input').last().fill(testData.enterprise.email);
    console.log('Email:', testData.enterprise.email);

    await page.locator('ion-input[formcontrolname="mobileNumber"] input.native-input').last().fill(testData.enterprise.mobileNumber);
    console.log('Mobile:', testData.enterprise.mobileNumber);

    // Select company name with retry on enterprise admin error
    const companyInput = page.locator('ion-input[formcontrolname="companyName"] input.native-input');
    const usedIndexes = [];
    let companySelected = false;

    while (!companySelected) {
      await companyInput.click();
      await page.waitForTimeout(2000);

      const listItems = page.locator('div.list button');
      const count = await listItems.count();
      console.log('Company items found:', count);

      if (count > 0) {
        // Pick unused random index
        let random;
        let attempts = 0;
        do {
          random = Math.floor(Math.random() * count);
          attempts++;
        } while (usedIndexes.includes(random) && attempts < count);

        usedIndexes.push(random);
        await listItems.nth(random).scrollIntoViewIfNeeded();
        await listItems.nth(random).click();
        console.log('Company selected: option ' + (random + 1) + ' of ' + count);
        await page.waitForTimeout(2000);

        // Log everything about the ion-note element
        const debugInfo = await page.evaluate(() => {
          const note = document.querySelector('ion-note.custom-error-text');
          if (!note) return { exists: false };
          return {
            exists: true,
            className: note.className,
            textContent: note.textContent,
            innerText: note.innerText,
            innerHTML: note.innerHTML.substring(0, 200),
            shadowRootExists: !!note.shadowRoot,
            shadowRootText: note.shadowRoot ? note.shadowRoot.textContent : 'no shadow root',
            childNodesCount: note.childNodes.length,
            childNodesText: Array.from(note.childNodes).map(n => ({type: n.nodeType, text: n.textContent}))
          };
        });
        console.log('Debug ion-note:', JSON.stringify(debugInfo, null, 2));

        // Use textContent which should include all text
        const hasError = debugInfo.exists && (
          (debugInfo.textContent && debugInfo.textContent.includes('Please ask')) ||
          (debugInfo.innerText && debugInfo.innerText.includes('Please ask')) ||
          (debugInfo.shadowRootText && debugInfo.shadowRootText.includes('Please ask')) ||
          (debugInfo.childNodesText && JSON.stringify(debugInfo.childNodesText).includes('Please ask'))
        );

        console.log('Has enterprise error:', hasError);

        if (hasError) {
          console.log('Enterprise admin error - trying another company...');
          await companyInput.click({ clickCount: 3 });
          await page.keyboard.press('Delete');
          await page.waitForTimeout(500);
          if (usedIndexes.length >= count) {
            throw new Error('All companies have enterprise admin restriction - stopping test');
          }
        } else {
          companySelected = true;
          console.log('Company selected successfully!');
        }
      } else {
        await page.keyboard.press('ArrowDown');
        await page.waitForTimeout(300);
        await page.keyboard.press('Enter');
        companySelected = true;
      }
    }
    await page.waitForTimeout(500);
  });

  await test.step('Submit registration form and verify success', async () => {
    for (let i = 0; i < 30; i++) {
      const enabled = await page.getByRole('button', { name: 'Submit' }).isEnabled().catch(() => false);
      if (enabled) break;
      await page.waitForTimeout(1000);
    }
    // Set up MutationObserver BEFORE clicking submit to catch toast
    await page.evaluate(() => {
      window._toastMessage = null;
      const observer = new MutationObserver(() => {
        const t = document.querySelector('ion-toast');
        if (t) {
          const msg = t.message || t.getAttribute('message') || t.textContent.trim();
          if (msg) window._toastMessage = msg;
        }
      });
      observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    });

    await page.getByRole('button', { name: 'Submit' }).click({ force: true });
    await page.waitForTimeout(3000);

    // Get toast from observer
    let toastMsg = await page.evaluate(() => window._toastMessage);

    console.log('Registration toast:', toastMsg);

    // Stop test if toast contains error or no success toast
    if (!toastMsg) {
      // No toast - check if still on signup page
      const url = page.url();
      if (url.includes('/enterprise/signup')) {
        throw new Error('Registration failed - no toast and still on signup page - stopping test');
      }
    } else if (!toastMsg.includes('Form submitted') && !toastMsg.includes('submitted')) {
      throw new Error('Registration failed with message: ' + toastMsg + ' - stopping test');
    } else {
      console.log('Registration successful! Toast:', toastMsg);
    }

    console.log('Registration submitted for:', registeredName);
  });

  // ═══════════════════════════════════════════════════════════════════════
  // PART 2: CRM - Generate Verification Link
  // ═══════════════════════════════════════════════════════════════════════

  await test.step('Navigate to CRM login page', async () => {
    await page.goto(testData.crm.url);
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Support Interface Login')).toBeVisible({ timeout: 10000 });
    console.log('CRM login page loaded');
  });

  await test.step('Login to CRM', async () => {
    await page.getByLabel('Email').fill(testData.crm.email);
    await page.locator('input[formcontrolname="password"]').fill(testData.crm.password);
    await page.getByRole('button', { name: 'Login' }).click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Enterprise Management')).toBeVisible({ timeout: 15000 });
    console.log('CRM login successful');
  });

  await test.step('Navigate to Enterprises (Inbound Leads) page', async () => {
    // Scroll down to Enterprise Management section
    await page.evaluate(() => window.scrollTo(0, 500));
    await page.waitForTimeout(500);

    // Click the arrow image next to Enterprises
    const enterprisesCard = page.locator('div.recruiter').filter({ hasText: 'Enterprises' }).first();
    await enterprisesCard.locator('img').click();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    console.log('Inbound Leads page loaded');
  });

  await test.step('Search enterprise user by mobile number', async () => {
    await page.waitForTimeout(1000);

    // Select Type dropdown is already set to Mobile Number
    // Just fill the mobile number input and search
    await page.getByPlaceholder('Mobile Number').fill(testData.enterprise.mobileNumber);
    await page.getByRole('button', { name: 'Search' }).click();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    console.log('Searched for mobile:', testData.enterprise.mobileNumber);
  });

  await test.step('Find user by name and generate verification link', async () => {
    await expect(page.getByText(registeredName).first()).toBeVisible({ timeout: 10000 });
    console.log('Found user:', registeredName);

    // Click Generate verification link button on the card
    await page.getByRole('button', { name: 'Generate verification link' }).first().click();
    console.log('Generate verification link button clicked');
    await page.waitForTimeout(1500);

    // A popup appears with Mobile Number, Email ID, Company Name
    // Click the Generate verification link button inside the popup using exact class
    await expect(page.locator('button.verification-link-generate-btn')).toBeVisible({ timeout: 5000 });
    console.log('Popup appeared - clicking Generate verification link inside popup');
    await page.locator('button.verification-link-generate-btn').click();
    console.log('Verification link generated for:', registeredName);
    await page.waitForTimeout(3000);

    // Capture toast or success message
    const toastMsg = await page.evaluate(() => {
      const selectors = ['.toast', '[role="alert"]', '.notification', '.snackbar', '.success'];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el && el.textContent.trim()) return el.textContent.trim();
      }
      return null;
    });
    if (toastMsg) console.log('Verification response:', toastMsg);
    else console.log('Verification link generation complete!');
  });

  // ═══════════════════════════════════════════════════════════════════════
  // PART 3: Wait 40 seconds then Enterprise Login
  // ═══════════════════════════════════════════════════════════════════════



  await test.step('Navigate back to recruiter register page', async () => {
    await reg.goto();
    console.log('Recruiter register page loaded');
  });

  await test.step('Click Enterprise login link', async () => {
    await page.getByText('Click here for Enterprise login').click();
    await expect(page.getByText('Sign In with your Enterprise Email ID')).toBeVisible({ timeout: 10000 });
    console.log('Enterprise popup opened');
  });

  await test.step('Enter email, wait 50 secs then auto enter password and login', async () => {
    // Enter the same email used during registration
    await page.locator('input[type="email"], input[placeholder*="Email"], input[formcontrolname="email"]').first().fill(testData.enterprise.email);
    console.log('Email entered:', testData.enterprise.email);

    // Wait 50 seconds for verification link to be processed
    console.log('Waiting 50 seconds for verification link to be processed...');
    await page.waitForTimeout(50000);
    console.log('50 seconds done - entering password');

    // Auto enter password
    await page.locator('input[type="password"]').fill(testData.enterprise.password);
    console.log('Password entered:', testData.enterprise.password);

    // Click Sign In
    await page.getByRole('button', { name: 'Sign In' }).click();
    console.log('Sign In clicked');
  });

  await test.step('Verify enterprise login and handle onboarding if needed', async () => {
    // Wait for URL to change from register page
    await page.waitForURL(url => !url.toString().includes('/register'), { timeout: 20000 });
    await page.waitForTimeout(2000);
    const currentUrl = page.url();
    console.log('Redirected to:', currentUrl);

    if (currentUrl.includes('enterprise-onboarding')) {
      console.log('Enterprise onboarding required - completing...');

      // Step 1: Company Profile Details
      const companyProfileVisible = await page.getByText('Company Profile Details').isVisible({ timeout: 5000 }).catch(() => false);
      if (companyProfileVisible) {
        console.log('On Company Profile Details step');

        // Select Industry
        await page.getByRole('button', { name: 'Industry*' }).click({ force: true });
        await page.waitForTimeout(1000);
        const industryOptions = page.locator('mat-option');
        const industryCount = await industryOptions.count();
        if (industryCount > 0) {
          await industryOptions.nth(Math.floor(Math.random() * industryCount)).click();
        }

        // Select No of employees
        await page.getByRole('button', { name: 'No of employees*' }).click({ force: true });
        await page.waitForTimeout(1000);
        const empOptions = page.locator('mat-option');
        const empCount = await empOptions.count();
        if (empCount > 0) {
          await empOptions.nth(Math.floor(Math.random() * empCount)).click();
        }

        // Fill location
        await page.getByLabel('Head Office location').fill('Chennai');
        await page.waitForTimeout(1000);
        const locOptions = page.getByRole('option');
        if (await locOptions.first().isVisible({ timeout: 3000 }).catch(() => false)) {
          await locOptions.first().click();
        } else {
          await page.keyboard.press('ArrowDown');
          await page.keyboard.press('Enter');
        }

        await page.getByRole('button', { name: 'Submit' }).click();
        await page.waitForTimeout(3000);
        console.log('Company profile submitted');
      }

      // Step 2: Tell us more about yourself
      const step2Visible = await page.getByText('Tell us more about yourself').isVisible({ timeout: 5000 }).catch(() => false);
      if (step2Visible) {
        console.log('On Tell us more about yourself step');

        // Select Designation
        const desigOptions = page.locator('mat-option');
        await page.getByText('Designation').click().catch(() => {});
        await page.waitForTimeout(1000);
        const desigCount = await desigOptions.count();
        if (desigCount > 0) {
          await desigOptions.nth(Math.floor(Math.random() * desigCount)).click();
        }

        // Generate OTP
        await page.getByRole('button', { name: 'Generate OTP' }).click();
        await page.waitForTimeout(2000);
        console.log('OTP generated - type OTP in browser...');

        // Wait for OTP entry
        const otpBoxes = page.getByRole('spinbutton');
        for (let i = 0; i < 60; i++) {
          const values = await otpBoxes.evaluateAll(els => els.map(e => e.value));
          const filled = values.filter(v => v && v.trim() !== '').length;
          if (filled >= 4) break;
          await page.waitForTimeout(1000);
        }

        await page.getByRole('button', { name: 'Verify' }).click();
        await page.waitForTimeout(2000);
        await page.getByRole('button', { name: 'Submit' }).click();
        await page.waitForTimeout(3000);
        console.log('Step 2 submitted');
      }
    }

    // Verify dashboard
    await page.waitForURL(url => url.toString().includes('/home') || url.toString().includes('/dashboard'), { timeout: 20000 });
    await page.waitForLoadState('networkidle');
    console.log('Enterprise login successful - on dashboard!');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ENTERPRISE ONBOARDING FLOW
// ═══════════════════════════════════════════════════════════════════════════════

test('Enterprise - Onboarding Company Profile Details', async ({ page }) => {
  test.setTimeout(180000);

  await test.step('Navigate to enterprise onboarding page', async () => {
    await page.goto('/enterprise-onboarding');
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Company Profile Details')).toBeVisible({ timeout: 10000 });
    console.log('Enterprise onboarding page loaded');
  });

  await test.step('Optionally check Consultancy checkbox randomly', async () => {
    const checkConsultancy = Math.random() > 0.5;
    if (checkConsultancy) {
      await page.getByText('This is a Consultancy (Hiring or Staffing agency)').click();
      console.log('Consultancy checkbox checked');
    } else {
      console.log('Consultancy checkbox skipped');
    }
  });

  await test.step('Select Industry randomly', async () => {
    await page.getByRole('combobox').filter({ hasText: 'Industry' }).click().catch(async () => {
      await page.locator('select, [placeholder*="Industry"], mat-select').filter({ hasText: /industry/i }).click();
    });
    await page.waitForTimeout(1000);

    // Try ion-select options first
    const ionOptions = page.locator('ion-alert .alert-radio-button, .alert-radio-group button');
    const matOptions = page.locator('mat-option');
    const selectOptions = page.locator('option');

    let count = await ionOptions.count();
    if (count > 0) {
      const random = Math.floor(Math.random() * count);
      await ionOptions.nth(random).click();
      const okBtn = page.getByRole('button', { name: /^ok$/i });
      if (await okBtn.isVisible({ timeout: 1000 }).catch(() => false)) await okBtn.click();
    } else {
      count = await matOptions.count();
      if (count > 0) {
        const random = Math.floor(Math.random() * count);
        await matOptions.nth(random).click();
      }
    }
    console.log('Industry selected');
    await page.waitForTimeout(500);
  });

  await test.step('Select No of employees randomly', async () => {
    await page.getByRole('combobox').filter({ hasText: /employees/i }).click().catch(async () => {
      await page.locator('[placeholder*="employees"], mat-select').filter({ hasText: /employees/i }).click();
    });
    await page.waitForTimeout(1000);

    const ionOptions = page.locator('ion-alert .alert-radio-button, .alert-radio-group button');
    const matOptions = page.locator('mat-option');

    let count = await ionOptions.count();
    if (count > 0) {
      const random = Math.floor(Math.random() * count);
      await ionOptions.nth(random).click();
      const okBtn = page.getByRole('button', { name: /^ok$/i });
      if (await okBtn.isVisible({ timeout: 1000 }).catch(() => false)) await okBtn.click();
    } else {
      count = await matOptions.count();
      if (count > 0) {
        const random = Math.floor(Math.random() * count);
        await matOptions.nth(random).click();
      }
    }
    console.log('No of employees selected');
    await page.waitForTimeout(500);
  });

  await test.step('Fill Head Office location', async () => {
    await page.getByLabel('Head Office location').fill('Chennai');
    await page.waitForTimeout(1000);
    const locOptions = page.getByRole('option');
    if (await locOptions.first().isVisible({ timeout: 3000 }).catch(() => false)) {
      await locOptions.first().click();
    } else {
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
    }
    console.log('Head Office location filled: Chennai');
  });

  await test.step('Click Submit for Company Profile', async () => {
    await page.getByRole('button', { name: 'Submit' }).click();
    console.log('Submit clicked');
    await page.waitForTimeout(3000);

    // Capture toast
    const toastMsg = await page.evaluate(() => {
      const t = document.querySelector('ion-toast');
      if (!t) return null;
      return t.message || t.getAttribute('message') || null;
    });
    if (toastMsg) console.log('Toast:', toastMsg);
    console.log('Company profile submitted!');
  });

  await test.step('Verify Step 2 - Tell us more about yourself', async () => {
    await expect(page.getByText('Tell us more about yourself')).toBeVisible({ timeout: 10000 });
    console.log('Step 2 loaded - Tell us more about yourself');
  });

  await test.step('Select Designation randomly', async () => {
    await page.locator('mat-select, [placeholder*="Designation"], select').filter({ hasText: /designation/i }).click().catch(async () => {
      await page.getByText('Designation').click();
    });
    await page.waitForTimeout(1000);
    const options = page.locator('mat-option');
    const count = await options.count();
    if (count > 0) {
      const random = Math.floor(Math.random() * count);
      await options.nth(random).click();
      console.log('Designation selected: option ' + (random + 1) + ' of ' + count);
    }
    await page.waitForTimeout(500);
  });

  await test.step('Click Generate OTP for mobile verification', async () => {
    await page.getByRole('button', { name: 'Generate OTP' }).click();
    console.log('Generate OTP clicked');
    await page.waitForTimeout(2000);

    // Verify OTP Sent message
    const otpSent = await page.getByText('OTP Sent').isVisible({ timeout: 5000 }).catch(() => false);
    if (otpSent) console.log('OTP Sent confirmed!');
  });

  await test.step('Enter OTP and verify', async () => {
    console.log('Type your OTP in the browser...');
    const otpBoxes = page.getByRole('spinbutton');

    // Wait for all 4 boxes to be filled
    for (let i = 0; i < 60; i++) {
      const values = await otpBoxes.evaluateAll(els => els.map(e => e.value));
      const filled = values.filter(v => v && v.trim() !== '').length;
      if (filled >= 4) break;
      await page.waitForTimeout(1000);
    }

    // Wait for Verify button to be enabled
    for (let i = 0; i < 10; i++) {
      const enabled = await page.getByRole('button', { name: 'Verify' }).isEnabled().catch(() => false);
      if (enabled) break;
      await page.waitForTimeout(500);
    }

    await page.getByRole('button', { name: 'Verify' }).click();
    console.log('Verify clicked');
    await page.waitForTimeout(2000);
  });

  await test.step('Click Submit for Tell us more about yourself', async () => {
    await page.getByRole('button', { name: 'Submit' }).click();
    console.log('Final Submit clicked');
    await page.waitForTimeout(3000);
    console.log('Enterprise onboarding complete!');
  });
});