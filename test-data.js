// test-data.js
// Central file for all test data used across test files
// Update values here — changes apply to all tests automatically
// Secrets (CRM login) are read from the .env file — see .env.example

require('dotenv').config();

// ── URLs: change them here only ───────────────────────────────────────────
const urls = {
  recruiter: 'https://dev-recruiterapp.manyjobs.com',    // recruiter portal (baseURL)
  crm:       'https://dev-crmapp.manyjobs.com/login',    // CRM admin portal login
};

module.exports = {

  urls,

  // ── Login / Registration flow ─────────────────────────────────────────────
  login: {
    mobileNumber: process.env.LOGIN_MOBILE,   // existing registered mobile number (set in .env)
  },

  // login-flow.spec uses this mobile number
  loginFlow: {
    mobileNumber: process.env.LOGIN_FLOW_MOBILE,   // change in .env to a new number for new user flow
  },

  // A user who has FINISHED onboarding: login goes straight to /home/dashboard
  completedUser: {
    mobileNumber: process.env.COMPLETED_USER_MOBILE,   // set in .env
  },

  newUser: {
    mobileNumber: process.env.NEW_USER_MOBILE,   // new unregistered mobile number (set in .env)
    name:         'Gou Test',
  },

  // ── Enterprise Registration form ──────────────────────────────────────────
  enterprise: {
    name:         'Test Enterprise',
    email:        'test1@gmail.in',
    mobileNumber: process.env.ENTERPRISE_MOBILE,   // enterprise test mobile number (set in .env)
    password:     process.env.ENTERPRISE_PASSWORD,   // enterprise login password (set in .env)
  },

  // ── Change Mobile Number flow ─────────────────────────────────────────────
  changeMobile: {
    firstMobile:   process.env.CHANGE_MOBILE_FIRST,    // first mobile number entered (set in .env)
    changedMobile: process.env.CHANGE_MOBILE_CHANGED,  // new mobile number to change to (set in .env)
  },

  // ── CRM Admin Portal ─────────────────────────────────────────────────────
  crm: {
    url:      urls.crm,
    email:    process.env.CRM_EMAIL,     // set in .env
    password: process.env.CRM_PASSWORD,  // set in .env
  },

  // ── Account Verification ─────────────────────────────────────────────────
  verification: {
    email:      'test@gmail.in',    // work email for email verification
    panNumber:  'ABCDE1234F',       // valid PAN card number
    invalidPan: 'INVALID123',       // invalid PAN to test validation error
    gstNumber:  '29ABCDE1234F1Z5',  // GST number
  },

  // ── Negative Scenarios ────────────────────────────────────────────────────
  negative: {
    emptyMobile:       '',              // empty
    shortMobile:       '98765',         // less than 10 digits
    fourDigitMobile:   '1234',          // 4 digits only
    lettersMobile:     'abcdefghij',    // non-numeric
    specialCharMobile: '98765@3210',    // special characters
    mobileWithSpaces:  '98765 43210',   // with spaces
    zeroStartMobile:   '0123456789',    // starts with 0
    wrongOtp:          '0000',          // incorrect OTP
    allSameOtp:        '1111',          // all same digits
    invalidEmail:      'invalidemail',  // no @ symbol
    invalidEmail2:     'test@',         // incomplete email
    invalidEmail3:     '@gmail.com',    // missing username
  },

};