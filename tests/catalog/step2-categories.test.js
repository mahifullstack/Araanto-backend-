const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../../server');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const User = require('../../models/User');
const { ROLES, LOGIN_METHODS, PERMISSIONS } = require('../../config/constants');

describe('Module 4.2 Step 2: Category management APIs', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  async function loginAs(role, permissions = [], suffix = '1') {
    const passwordHash = await bcrypt.hash('Password123', 4);
    const loginId = `${role.toLowerCase()}${suffix}`;
    await User.create({
      name: `${role} User`,
      role,
      loginId,
      mobile: `+91987654321${suffix}`,
      passwordHash,
      loginMethod: LOGIN_METHODS.PASSWORD,
      permissions,
    });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client-Type', 'mobile')
      .send({ identifier: loginId, password: 'Password123' });

    return res.body.data.accessToken;
  }

  test('ADMIN with catalog.manage creates, lists, updates, and rejects duplicate case-insensitive names', async () => {
    const token = await loginAs(ROLES.ADMIN, [PERMISSIONS.CATALOG_MANAGE], '1');

    const createRes = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Water Purifiers', description: 'RO and UV systems', sortOrder: 1 });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.category.slug).toBe('water-purifiers');
    const id = createRes.body.data.category.id;

    // Duplicate case-insensitive name -> 409
    const dupRes = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'water purifiers' });
    expect(dupRes.status).toBe(409);

    // Reject HTML tags
    const htmlRes = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: '<script>alert(1)</script>' });
    expect(htmlRes.status).toBe(422);

    const listRes = await request(app)
      .get('/api/v1/categories')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.categories).toHaveLength(1);

    const patchRes = await request(app)
      .patch(`/api/v1/categories/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isActive: false, sortOrder: 5 });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.category.isActive).toBe(false);
  });

  test('CUSTOMER receives 403 FORBIDDEN on category management APIs', async () => {
    const token = await loginAs(ROLES.CUSTOMER, [], '2');

    const res = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Accessories' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });
});
