const fs = require('fs/promises');
const path = require('path');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const sharp = require('sharp');
const app = require('../../server');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const User = require('../../models/User');
const { ROLES, LOGIN_METHODS, PERMISSIONS } = require('../../config/constants');
const storage = require('../../services/storage');

describe('Module 4.2 Step 4: Storage service & product image upload', () => {
  const uploadedFiles = [];

  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await Promise.all(uploadedFiles.map((f) => storage.remove(f).catch(() => {})));
    uploadedFiles.length = 0;
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  async function setupProduct() {
    const passwordHash = await bcrypt.hash('Password123', 4);
    await User.create({
      name: 'Admin User',
      role: ROLES.ADMIN,
      loginId: 'adminimg',
      mobile: '+919876543210',
      passwordHash,
      loginMethod: LOGIN_METHODS.PASSWORD,
      permissions: [PERMISSIONS.CATALOG_MANAGE],
    });
    const login = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client-Type', 'mobile')
      .send({ identifier: 'adminimg', password: 'Password123' });
    const token = login.body.data.accessToken;

    const cat = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Filters' });
    const prod = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Carbon Filter', categoryId: cat.body.data.category.id });

    return { token, productId: prod.body.data.product.id };
  }

  test('uploads real PNG, converts to WEBP + thumb, sets first as primary, and deletes cleanly', async () => {
    const { token, productId } = await setupProduct();

    const pngBuffer = await sharp({
      create: { width: 800, height: 600, channels: 4, background: { r: 20, g: 120, b: 200, alpha: 1 } },
    })
      .png()
      .toBuffer();

    const upRes = await request(app)
      .post(`/api/v1/products/${productId}/images`)
      .set('Authorization', `Bearer ${token}`)
      .attach('images', pngBuffer, 'photo.png');

    expect(upRes.status).toBe(201);
    const img = upRes.body.data.product.images[0];
    expect(img.isPrimary).toBe(true);
    expect(img.path).toMatch(/^uploads\/products\/.+\.webp$/);
    expect(img.thumbPath).toMatch(/^uploads\/products\/.+-thumb\.webp$/);
    uploadedFiles.push(img.path, img.thumbPath);

    // Check file exists on disk
    const stat = await fs.stat(path.join(storage.PUBLIC_ROOT, img.path));
    expect(stat.size).toBeGreaterThan(0);

    // Delete image removes DB entry and disk file
    const delRes = await request(app)
      .delete(`/api/v1/products/${productId}/images/${img.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.product.images).toHaveLength(0);

    await expect(fs.stat(path.join(storage.PUBLIC_ROOT, img.path))).rejects.toThrow();
  });

  test('rejects fake renamed file and SVG with 415 UNSUPPORTED_FILE_TYPE', async () => {
    const { token, productId } = await setupProduct();

    const fakeBuffer = Buffer.from('this is not an image');
    const fakeRes = await request(app)
      .post(`/api/v1/products/${productId}/images`)
      .set('Authorization', `Bearer ${token}`)
      .attach('images', fakeBuffer, 'fake.jpg');
    expect(fakeRes.status).toBe(415);
    expect(fakeRes.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    const svgBuffer = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><circle r="10"/></svg>');
    const svgRes = await request(app)
      .post(`/api/v1/products/${productId}/images`)
      .set('Authorization', `Bearer ${token}`)
      .attach('images', svgBuffer, 'icon.svg');
    expect(svgRes.status).toBe(415);
    expect(svgRes.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');
  });
});
