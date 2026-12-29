const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../../server');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const User = require('../../models/User');
const { Product } = require('../../models/Product');
const { ROLES, LOGIN_METHODS, PERMISSIONS } = require('../../config/constants');

describe('Module 4.2 Step 3: Product APIs, slug collision, and status rules', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  async function loginAdmin() {
    const passwordHash = await bcrypt.hash('Password123', 4);
    await User.create({
      name: 'Admin User',
      role: ROLES.ADMIN,
      loginId: 'admincat',
      mobile: '+919876543210',
      passwordHash,
      loginMethod: LOGIN_METHODS.PASSWORD,
      permissions: [PERMISSIONS.CATALOG_MANAGE],
    });
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client-Type', 'mobile')
      .send({ identifier: 'admincat', password: 'Password123' });
    return res.body.data.accessToken;
  }

  test('same product name generates unique slugs (-2) and publishing requires an image', async () => {
    const token = await loginAdmin();

    const catRes = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Purifiers' });
    const categoryId = catRes.body.data.category.id;

    const p1 = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Araanto RO Pro', categoryId, price: 12000 });
    const p2 = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Araanto RO Pro', categoryId });

    expect(p1.status).toBe(201);
    expect(p2.status).toBe(201);
    expect(p1.body.data.product.slug).toBe('araanto-ro-pro');
    expect(p2.body.data.product.slug).toBe('araanto-ro-pro-2');

    // Cannot publish without an image -> 409 INVALID_STATUS_CHANGE
    const pubFail = await request(app)
      .patch(`/api/v1/products/${p1.body.data.product.id}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'PUBLISHED' });
    expect(pubFail.status).toBe(409);
    expect(pubFail.body.error.code).toBe('INVALID_STATUS_CHANGE');

    // Attach an image directly to test publish + immutable slug after publishing
    await Product.updateOne(
      { _id: p1.body.data.product.id },
      {
        $set: {
          images: [
            {
              path: 'uploads/products/test.webp',
              thumbPath: 'uploads/products/test-thumb.webp',
              alt: 'Test',
              isPrimary: true,
              sortOrder: 0,
            },
          ],
        },
      }
    );

    const pubOk = await request(app)
      .patch(`/api/v1/products/${p1.body.data.product.id}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'PUBLISHED' });
    expect(pubOk.status).toBe(200);
    expect(pubOk.body.data.product.status).toBe('PUBLISHED');

    // Updating name after publishing keeps slug unchanged
    const rename = await request(app)
      .patch(`/api/v1/products/${p1.body.data.product.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Araanto RO Ultra' });
    expect(rename.status).toBe(200);
    expect(rename.body.data.product.name).toBe('Araanto RO Ultra');
    expect(rename.body.data.product.slug).toBe('araanto-ro-pro');
  });
});
