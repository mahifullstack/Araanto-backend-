const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../../server');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const User = require('../../models/User');
const { ROLES, LOGIN_METHODS, USER_STATUS } = require('../../config/constants');
const { clearUnknownIdentifierLockouts } = require('../../services/auth.service');

describe('Step 4: Password login, lockout, JWT authenticate, /auth/me', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    clearUnknownIdentifierLockouts();
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  async function createTestUser(overrides = {}) {
    const passwordHash = await bcrypt.hash('Password123', 4);
    return User.create({
      name: 'Admin User',
      role: ROLES.ADMIN,
      loginId: 'adminuser',
      mobile: '+919876543210',
      email: 'admin@araanto.com',
      passwordHash,
      loginMethod: LOGIN_METHODS.PASSWORD,
      permissions: ['users.manage'],
      status: USER_STATUS.ACTIVE,
      ...overrides,
    });
  }

  test('logs in with valid loginId and password (web sets httpOnly cookie), then accesses /auth/me', async () => {
    await createTestUser();

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'adminuser', password: 'Password123' });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.success).toBe(true);
    expect(loginRes.body.data.accessToken).toBeTruthy();
    expect(loginRes.body.data.refreshToken).toBeUndefined();
    expect(loginRes.body.data.dashboard).toBe('admin');
    expect(loginRes.body.data.user.passwordHash).toBeUndefined();
    expect(loginRes.headers['set-cookie']).toBeDefined();

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.data.accessToken}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.role).toBe(ROLES.ADMIN);
  });

  test('unknown user, wrong password, wrong loginMethod, and inactive user return identical 401 INVALID_CREDENTIALS', async () => {
    await createTestUser({ loginId: 'activeadmin', mobile: '+919876543211', email: 'a@araanto.com' });
    await createTestUser({
      loginId: 'inactiveadmin',
      mobile: '+919876543212',
      email: 'b@araanto.com',
      status: USER_STATUS.INACTIVE,
    });
    await createTestUser({
      loginId: 'otpsales',
      role: ROLES.SALES,
      mobile: '+919876543213',
      email: 'c@araanto.com',
      loginMethod: LOGIN_METHODS.OTP,
    });

    const r1 = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'nobody', password: 'Password123' });
    const r2 = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'activeadmin', password: 'WrongPassword1' });
    const r3 = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'inactiveadmin', password: 'Password123' });
    const r4 = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'otpsales', password: 'Password123' });

    for (const res of [r1, r2, r3, r4]) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
      expect(res.body.message).toBe('Invalid credentials');
    }
  });

  test('locks account after 5 failed attempts and returns 429 ACCOUNT_LOCKED', async () => {
    await createTestUser();

    for (let i = 0; i < 4; i += 1) {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: 'adminuser', password: 'WrongPassword1' });
      expect(res.status).toBe(401);
    }

    const lockRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'adminuser', password: 'WrongPassword1' });
    expect(lockRes.status).toBe(429);
    expect(lockRes.body.error.code).toBe('ACCOUNT_LOCKED');

    const evenCorrectRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'adminuser', password: 'Password123' });
    expect(evenCorrectRes.status).toBe(429);
    expect(evenCorrectRes.body.error.code).toBe('ACCOUNT_LOCKED');
  });

  test('deactivated user is rejected on the very next /auth/me request', async () => {
    const user = await createTestUser();

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'adminuser', password: 'Password123' });

    await User.updateOne({ _id: user._id }, { $set: { status: USER_STATUS.INACTIVE } });

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.data.accessToken}`);

    expect(meRes.status).toBe(401);
    expect(meRes.body.error.code).toBe('TOKEN_INVALID');
  });
});
