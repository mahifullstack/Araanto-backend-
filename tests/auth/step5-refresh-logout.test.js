const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../../server');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const User = require('../../models/User');
const { AuthAuditLog, AUDIT_EVENTS } = require('../../models/AuthAuditLog');
const { ROLES, LOGIN_METHODS } = require('../../config/constants');

describe('Step 5: Refresh token rotation, reuse detection, logout, logout-all', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  async function createAndLoginMobile() {
    const passwordHash = await bcrypt.hash('Password123', 4);
    await User.create({
      name: 'Mobile Sales',
      role: ROLES.SALES,
      loginId: 'sales01',
      mobile: '+919876543210',
      email: 'sales01@araanto.com',
      passwordHash,
      loginMethod: LOGIN_METHODS.PASSWORD,
    });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client-Type', 'mobile')
      .send({ identifier: 'sales01', password: 'Password123' });

    return res.body.data;
  }

  test('rotates refresh token and revokes entire family on reuse', async () => {
    const { refreshToken: token1 } = await createAndLoginMobile();
    expect(token1).toBeTruthy();

    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: token1 });

    expect(refreshRes.status).toBe(200);
    const token2 = refreshRes.body.data.refreshToken;
    expect(token2).toBeTruthy();
    expect(token2).not.toBe(token1);

    // Reusing token1 must fail and revoke the whole family (including token2)
    const reuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: token1 });
    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body.error.code).toBe('TOKEN_INVALID');

    const token2Res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: token2 });
    expect(token2Res.status).toBe(401);

    const audit = await AuthAuditLog.findOne({ event: AUDIT_EVENTS.REFRESH_REUSE_DETECTED });
    expect(audit).toBeTruthy();
  });

  test('logout immediately invalidates current access and refresh tokens', async () => {
    const { accessToken, refreshToken } = await createAndLoginMobile();

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(logoutRes.status).toBe(200);

    const meAfter = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(meAfter.status).toBe(401);

    const refreshAfter = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken });
    expect(refreshAfter.status).toBe(401);
  });

  test('logout-all invalidates all device sessions immediately', async () => {
    const s1 = await createAndLoginMobile();
    const s2Res = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client-Type', 'mobile')
      .send({ identifier: 'sales01', password: 'Password123' });
    const s2 = s2Res.body.data;

    const logoutAllRes = await request(app)
      .post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${s1.accessToken}`);
    expect(logoutAllRes.status).toBe(200);

    const me1 = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${s1.accessToken}`);
    const me2 = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${s2.accessToken}`);

    expect(me1.status).toBe(401);
    expect(me2.status).toBe(401);
  });
});
