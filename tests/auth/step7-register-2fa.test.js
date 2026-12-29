const request = require('supertest');
const app = require('../../server');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const { Otp } = require('../../models/Otp');
const smsService = require('../../services/sms');

describe('Step 7: Customer self-registration, mobile-email binding, and optional 2FA', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    delete process.env.CUSTOMER_LOGIN_OTP_REQUIRED;
    jest.restoreAllMocks();
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  async function requestOtpFor(mobile) {
    let capturedOtp;
    jest.spyOn(smsService, 'sendSms').mockImplementation(async ({ otp }) => {
      capturedOtp = otp;
      return { sent: true, provider: 'console' };
    });

    await request(app).post('/api/v1/auth/register/request-otp').send({ mobile });
    return capturedOtp;
  }

  test('registers customer with CUS-000001 and rejects role/permissions in body', async () => {
    const otp = await requestOtpFor('9876543210');

    // Sending role or permissions must be rejected by strict validation
    const badRes = await request(app).post('/api/v1/auth/register/verify').send({
      mobile: '9876543210',
      email: 'cust1@example.com',
      otp,
      name: 'Customer One',
      password: 'Password1',
      role: 'SUPER_ADMIN',
    });
    expect(badRes.status).toBe(422);
    expect(badRes.body.error.code).toBe('VALIDATION_ERROR');

    const okRes = await request(app).post('/api/v1/auth/register/verify').send({
      mobile: '9876543210',
      email: 'cust1@example.com',
      otp,
      name: 'Customer One',
      password: 'Password1',
    });
    expect(okRes.status).toBe(201);
    expect(okRes.body.data.user.customerId).toBe('CUS-000001');
    expect(okRes.body.data.user.role).toBe('CUSTOMER');
    expect(okRes.body.data.user.email).toBe('cust1@example.com');
    expect(okRes.body.data.accessToken).toBeTruthy();
  });

  test('enforces strict mobile + email binding: same mobile + different email OR different mobile + same email returns 409', async () => {
    const otp1 = await requestOtpFor('9876543210');
    const reg1 = await request(app).post('/api/v1/auth/register/verify').send({
      mobile: '9876543210',
      email: 'bound@example.com',
      otp: otp1,
      name: 'Bound User',
      password: 'Password1',
    });
    expect(reg1.status).toBe(201);

    // Clear OTP docs so cooldown doesn't block test
    await Otp.deleteMany({});

    // Case A: same mobile, different email -> 409 DUPLICATE_RESOURCE
    const otp2 = await requestOtpFor('9876543210');
    const sameMobileDiffEmail = await request(app).post('/api/v1/auth/register/verify').send({
      mobile: '9876543210',
      email: 'different@example.com',
      otp: otp2,
      name: 'Another Name',
      password: 'Password1',
    });
    expect(sameMobileDiffEmail.status).toBe(409);
    expect(sameMobileDiffEmail.body.error.code).toBe('DUPLICATE_RESOURCE');

    await Otp.deleteMany({});

    // Case B: different mobile, same email -> 409 DUPLICATE_RESOURCE
    const otp3 = await requestOtpFor('9876543211');
    const diffMobileSameEmail = await request(app).post('/api/v1/auth/register/verify').send({
      mobile: '9876543211',
      email: 'bound@example.com',
      otp: otp3,
      name: 'Another Name',
      password: 'Password1',
    });
    expect(diffMobileSameEmail.status).toBe(409);
    expect(diffMobileSameEmail.body.error.code).toBe('DUPLICATE_RESOURCE');
  });

  test('supports CUSTOMER_LOGIN_OTP_REQUIRED=true 2FA flow', async () => {
    const otp = await requestOtpFor('9876543210');
    const reg = await request(app).post('/api/v1/auth/register/verify').send({
      mobile: '9876543210',
      email: 'cust2fa@example.com',
      otp,
      name: 'Customer 2FA',
      password: 'Password1',
    });
    const customerId = reg.body.data.user.customerId;

    await Otp.deleteMany({});
    process.env.CUSTOMER_LOGIN_OTP_REQUIRED = 'true';

    let twoFaOtp;
    jest.spyOn(smsService, 'sendSms').mockImplementation(async ({ otp: sent }) => {
      twoFaOtp = sent;
      return { sent: true, provider: 'console' };
    });

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: customerId, password: 'Password1' });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.otpRequired).toBe(true);
    expect(loginRes.body.data.challengeToken).toBeTruthy();

    const verify2fa = await request(app)
      .post('/api/v1/auth/customer/verify-2fa')
      .send({
        challengeToken: loginRes.body.data.challengeToken,
        otp: twoFaOtp,
      });

    expect(verify2fa.status).toBe(200);
    expect(verify2fa.body.data.accessToken).toBeTruthy();
    expect(verify2fa.body.data.user.customerId).toBe(customerId);
  });
});
