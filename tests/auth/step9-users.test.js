const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../../server');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const User = require('../../models/User');
const { ROLES, LOGIN_METHODS, PERMISSIONS } = require('../../config/constants');

describe('Step 9: Authorize, requirePermission, and /users management APIs', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  async function createAndLogin(role, overrides = {}) {
    const passwordHash = await bcrypt.hash('Password123', 4);
    const user = await User.create({
      name: `${role} User`,
      role,
      loginId: `${role.toLowerCase()}1`,
      mobile: overrides.mobile || '+919876543210',
      email: overrides.email || `${role.toLowerCase()}@araanto.com`,
      passwordHash,
      loginMethod: LOGIN_METHODS.PASSWORD,
      permissions: overrides.permissions || [],
      ...overrides,
    });

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client-Type', 'mobile')
      .send({ identifier: user.loginId, password: 'Password123' });

    return { user, accessToken: loginRes.body.data.accessToken };
  }

  test('non-admin roles receive 403 FORBIDDEN on /users', async () => {
    const sales = await createAndLogin(ROLES.SALES, { mobile: '+919876543211' });
    const res = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${sales.accessToken}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  test('ADMIN gets 404 for SUPER_ADMIN and other ADMIN accounts, and cannot grant permissions they lack', async () => {
    const { user: superAdmin } = await createAndLogin(ROLES.SUPER_ADMIN, {
      mobile: '+919876543210',
      email: 'sa@araanto.com',
    });
    const { user: otherAdmin } = await createAndLogin(ROLES.ADMIN, {
      loginId: 'admin2',
      mobile: '+919876543212',
      email: 'admin2@araanto.com',
      permissions: [PERMISSIONS.USERS_MANAGE],
    });
    const admin1 = await createAndLogin(ROLES.ADMIN, {
      loginId: 'admin1',
      mobile: '+919876543213',
      email: 'admin1@araanto.com',
      permissions: [PERMISSIONS.USERS_MANAGE],
    });

    const getSuper = await request(app)
      .get(`/api/v1/users/${superAdmin.id}`)
      .set('Authorization', `Bearer ${admin1.accessToken}`);
    expect(getSuper.status).toBe(404);

    const getAdmin2 = await request(app)
      .get(`/api/v1/users/${otherAdmin.id}`)
      .set('Authorization', `Bearer ${admin1.accessToken}`);
    expect(getAdmin2.status).toBe(404);

    // ADMIN1 does not hold finance.manage, so cannot grant it to ACCOUNTANT
    const createAcc = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${admin1.accessToken}`)
      .send({
        name: 'Acc User',
        role: ROLES.ACCOUNTANT,
        loginId: 'acc01',
        mobile: '9876543214',
        email: 'acc@araanto.com',
        password: 'Password123',
        permissions: [PERMISSIONS.FINANCE_MANAGE],
      });
    expect(createAcc.status).toBe(403);
  });

  test('SUPER_ADMIN creates ADMIN/SALES, enforces mobile+email binding, and admin password reset triggers mustChangePassword', async () => {
    const sa = await createAndLogin(ROLES.SUPER_ADMIN, {
      mobile: '+919876543210',
      email: 'sa@araanto.com',
    });

    const createSales = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${sa.accessToken}`)
      .send({
        name: 'Sales Rep',
        role: ROLES.SALES,
        loginId: 'salesrep1',
        mobile: '9876543215',
        email: 'sales@araanto.com',
        password: 'Password123',
      });
    expect(createSales.status).toBe(201);
    const salesId = createSales.body.data.user.id;

    // Binding conflict: same mobile, different email -> 409
    const dupMobile = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${sa.accessToken}`)
      .send({
        name: 'Engineer Rep',
        role: ROLES.ENGINEER,
        mobile: '9876543215',
        email: 'other@araanto.com',
      });
    expect(dupMobile.status).toBe(409);

    // Admin reset password sets mustChangePassword=true and blocks other routes
    const resetRes = await request(app)
      .post(`/api/v1/users/${salesId}/reset-password`)
      .set('Authorization', `Bearer ${sa.accessToken}`)
      .send({ temporaryPassword: 'TempPassword1' });
    expect(resetRes.status).toBe(200);

    const salesLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client-Type', 'mobile')
      .send({ identifier: 'salesrep1', password: 'TempPassword1' });
    expect(salesLogin.status).toBe(200);
    expect(salesLogin.body.data.user.mustChangePassword).toBe(true);
  });
});
