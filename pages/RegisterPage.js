// pages/RegisterPage.js
class RegisterPage {
  constructor(page) {
    this.page = page;

    // Mobile input and register button
    this.mobileInput   = page.locator('input[placeholder="Enter your mobile number"]').first();
    this.registerBtn   = page.getByRole('button', { name: 'Register Now' }).first();

    // Header
    this.loginLink      = page.getByRole('link', { name: 'LOGIN' });
    this.enterpriseLink = page.getByText('Click here for Enterprise login').first();

    // OTP modal
    this.otpTitle      = page.getByText('Enter OTP');
    this.otpBoxes      = page.getByRole('spinbutton');
    this.submitOtpBtn  = page.getByRole('button', { name: 'Submit' });
    this.resendTimer   = page.getByText(/Resend code in/);
    this.whatsappChk   = page.getByText(/Would you like to get updates on whatsapp/i);

    // Dashboard
    this.helloText     = page.getByText(/Hello,/);
  }

  async goto() {
    await this.page.goto('/register', { timeout: 60000 });
    // Wait for the mobile field, not 'networkidle': the register page keeps
    // making background requests, so 'networkidle' can time out on a loaded page.
    await this.mobileInput.waitFor({ state: 'visible', timeout: 30000 });
  }

  async enterMobile(number) {
    await this.mobileInput.fill(number);
    await this.registerBtn.click();
  }

  async enterOTP(otp) {
    const digits = otp.toString().split('');
    for (let i = 0; i < digits.length; i++) {
      await this.otpBoxes.nth(i).click();
      await this.otpBoxes.nth(i).fill(digits[i]);
      await this.page.waitForTimeout(300);
    }
    await this.submitOtpBtn.click();
  }
}

module.exports = { RegisterPage };