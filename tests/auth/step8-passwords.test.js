const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../../server');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const User = require('../../models/User');
const smsService = require('../../services/sms');
const { ROLES, LOGIN_METHODS } = require('../../config/constants');

describe('Step 8: Change password and forgot password flows', () => {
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

  test('change-password revokes old sessions and issues fresh token', async () => {
    const passwordHash = await bcrypt.hash('Password123', 4);
    await User.create({
      name: 'Accountant User',
      role: ROLES.ACCOUNTANT,
      loginId: 'acc01',
      mobile: '+919876543210',
      email: 'acc01@araanto.com',
      passwordHash,
      loginMethod: LOGIN_METHODS.PASSWORD,
    });

    const login1 = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client-Type', 'mobile')
      .send({ identifier: 'acc01', password: 'Password123' });

    const oldToken = login1.body.data.accessToken;

    const changeRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${oldToken}`)
      .set('X-Client-Type', 'mobile')
      .send({ currentPassword: 'Password123', newPassword: 'NewPassword456' });

    expect(changeRes.status).toBe(200);
    const newToken = changeRes.body.data.accessToken;
    expect(newToken).toBeTruthy();

    // Old token invalidated immediately
    const oldMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${oldToken}`);
    expect(oldMe.status).toBe(401);

    // New token works
    const newMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${newToken}`);
    expect(newMe.status).toBe(200);
  });

  test('forgot-password works for SALES and does not send OTP for ADMIN', async () => {
    const passwordHash = await bcrypt.hash('Password123', 4);
    await User.create({
      name: 'Sales User',
      role: ROLES.SALES,
      loginId: 'sales01',
      mobile: '+919876543210',
      passwordHash,
      loginMethod: LOGIN_METHODS.PASSWORD,
    });
    await User.create({
      name: 'Admin User',
      role: ROLES.ADMIN,
      loginId: 'admin01',
      mobile: '+919876543211',
      passwordHash,
      loginMethod: LOGIN_METHODS.PASSWORD,
    });

    let sentOtp = null;
    const smsSpy = jest.spyOn(smsService, 'sendSms').mockImplementation(async ({ otp }) => {
      sentOtp = otp;
      return { sent: true, provider: 'console' };
    });

    // ADMIN request returns 200 generic message, but does NOT send SMS
    const adminReq = await request(app)
      .post('/api/v1/auth/forgot-password/request-otp')
      .send({ mobile: '9876543211' });
    expect(adminReq.status).toBe(200);
    expect(smsSpy).not.toHaveBeenCalled();

    // SALES request sends SMS
    const salesReq = await request(app)
      .post('/api/v1/auth/forgot-password/request-otp')
      .send({ mobile: '9876543210' });
    expect(salesReq.status).toBe(200);
    expect(smsSpy).toHaveBeenCalledTimes(1);

    const resetRes = await request(app)
      .post('/api/v1/auth/forgot-password/reset')
      .send({ mobile: '9876543210', otp: sentOtp, newPassword: 'ResetPassword9' });
    expect(resetRes.status).toBe(200);

    const loginNew = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'sales01', password: 'ResetPassword9' });
    expect(loginNew.status).toBe(200);
  });
});
