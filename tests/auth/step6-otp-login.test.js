const request = require('supertest');
const app = require('../../server');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const User = require('../../models/User');
const { Otp } = require('../../models/Otp');
const smsService = require('../../services/sms');
const { ROLES, LOGIN_METHODS } = require('../../config/constants');

describe('Step 6: SMS provider, OTP service, and OTP login', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  test('ENGINEER logs in via OTP, single-use enforced, and unknown mobile returns identical generic response', async () => {
    await User.create({
      name: 'Field Engineer',
      role: ROLES.ENGINEER,
      mobile: '+919876543210',
      loginMethod: LOGIN_METHODS.OTP,
    });

    let capturedOtp;
    jest.spyOn(smsService, 'sendSms').mockImplementation(async ({ otp }) => {
      capturedOtp = otp;
      return { sent: true, provider: 'console' };
    });

    const reqKnown = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ mobile: '9876543210' });
    const reqUnknown = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ mobile: '9876543299' });

    expect(reqKnown.status).toBe(200);
    expect(reqUnknown.status).toBe(200);
    expect(reqKnown.body.message).toBe(reqUnknown.body.message);
    expect(capturedOtp).toMatch(/^\d{6}$/);

    // Verify OTP works once
    const verify1 = await request(app)
      .post('/api/v1/auth/otp/verify')
      .send({ mobile: '9876543210', otp: capturedOtp });
    expect(verify1.status).toBe(200);
    expect(verify1.body.data.accessToken).toBeTruthy();
    expect(verify1.body.data.dashboard).toBe('engineer');

    // Second use of same OTP must fail
    const verify2 = await request(app)
      .post('/api/v1/auth/otp/verify')
      .send({ mobile: '+919876543210', otp: capturedOtp });
    expect(verify2.status).toBe(401);
    expect(verify2.body.error.code).toBe('OTP_INVALID');
  });

  test('enforces resend cooldown and max attempts', async () => {
    await User.create({
      name: 'Field Engineer',
      role: ROLES.ENGINEER,
      mobile: '+919876543210',
      loginMethod: LOGIN_METHODS.OTP,
    });

    let capturedOtp;
    jest.spyOn(smsService, 'sendSms').mockImplementation(async ({ otp }) => {
      capturedOtp = otp;
      return { sent: true, provider: 'console' };
    });

    await request(app).post('/api/v1/auth/otp/request').send({ mobile: '9876543210' });

    // Immediate resend hits cooldown
    const resendRes = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ mobile: '9876543210' });
    expect(resendRes.status).toBe(429);
    expect(resendRes.body.error.code).toBe('OTP_LIMIT_REACHED');

    // 5 wrong attempts exhaust OTP
    for (let i = 0; i < 5; i += 1) {
      const wrong = await request(app)
        .post('/api/v1/auth/otp/verify')
        .send({ mobile: '9876543210', otp: '000000' === capturedOtp ? '111111' : '000000' });
      expect(wrong.status).toBe(401);
    }

    // Even the real OTP is now rejected
    const afterExhaust = await request(app)
      .post('/api/v1/auth/otp/verify')
      .send({ mobile: '9876543210', otp: capturedOtp });
    expect(afterExhaust.status).toBe(401);
  });

  test('SMS failure returns 503 SMS_SEND_FAILED and leaves no usable OTP', async () => {
    await User.create({
      name: 'Field Engineer',
      role: ROLES.ENGINEER,
      mobile: '+919876543210',
      loginMethod: LOGIN_METHODS.OTP,
    });

    jest.spyOn(smsService, 'sendSms').mockRejectedValue(new Error('Provider down'));

    const res = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ mobile: '9876543210' });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('SMS_SEND_FAILED');

    const usableOtps = await Otp.countDocuments({ mobile: '+919876543210', consumedAt: null });
    expect(usableOtps).toBe(0);
  });
});
