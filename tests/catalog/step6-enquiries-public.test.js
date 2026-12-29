const request = require('supertest');
const app = require('../../server');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const ProductCategory = require('../../models/ProductCategory');
const { Product, PRODUCT_STATUS } = require('../../models/Product');
const { ProductEnquiry } = require('../../models/ProductEnquiry');

describe('Module 4.2 Step 6: Public enquiry submission and spam protection', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  async function seedPublishedProduct() {
    const cat = await ProductCategory.create({ name: 'Purifiers', slug: 'purifiers', isActive: true });
    return Product.create({
      name: 'Araanto Mini',
      slug: 'araanto-mini',
      categoryId: cat._id,
      status: PRODUCT_STATUS.PUBLISHED,
      images: [
        {
          path: 'uploads/products/m.webp',
          thumbPath: 'uploads/products/m-thumb.webp',
          alt: 'Mini',
          isPrimary: true,
          sortOrder: 0,
        },
      ],
    });
  }

  test('honeypot saves nothing and returns 201', async () => {
    const res = await request(app).post('/api/v1/catalog/enquiries').send({
      name: 'Spam Bot',
      mobile: '9876543210',
      message: 'Buy now',
      website: 'https://spam.example.com',
    });
    expect(res.status).toBe(201);
    expect(await ProductEnquiry.countDocuments()).toBe(0);
  });

  test('duplicate mobile + product within window returns existing enquiryNo', async () => {
    const product = await seedPublishedProduct();

    const r1 = await request(app).post('/api/v1/catalog/enquiries').send({
      productId: product.id,
      name: 'Amit',
      mobile: '9876543210',
      quantity: 2,
    });
    const r2 = await request(app).post('/api/v1/catalog/enquiries').send({
      productId: product.id,
      name: 'Amit',
      mobile: '+919876543210',
      quantity: 2,
    });

    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
    expect(r2.body.data.enquiryNo).toBe(r1.body.data.enquiryNo);
    expect(await ProductEnquiry.countDocuments()).toBe(1);
  });

  test('returns 404 for hidden product, 401 for invalid token, and requires message without productId', async () => {
    const cat = await ProductCategory.create({ name: 'Draft Cat', slug: 'draft-cat', isActive: true });
    const draft = await Product.create({
      name: 'Secret',
      slug: 'secret',
      categoryId: cat._id,
      status: PRODUCT_STATUS.DRAFT,
    });

    const hiddenRes = await request(app).post('/api/v1/catalog/enquiries').send({
      productId: draft.id,
      name: 'User',
      mobile: '9876543210',
    });
    expect(hiddenRes.status).toBe(404);

    const badTokenRes = await request(app)
      .post('/api/v1/catalog/enquiries')
      .set('Authorization', 'Bearer invalid-token')
      .send({ name: 'User', mobile: '9876543210', message: 'Hello' });
    expect(badTokenRes.status).toBe(401);

    const noMsgRes = await request(app).post('/api/v1/catalog/enquiries').send({
      name: 'User',
      mobile: '9876543210',
    });
    expect(noMsgRes.status).toBe(422);
  });

  test('parallel enquiries with distinct mobiles get unique sequential enquiry numbers', async () => {
    const responses = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        request(app)
          .post('/api/v1/catalog/enquiries')
          .send({
            name: `Buyer ${idx}`,
            mobile: `987654320${idx}`,
            message: 'Interested in products',
          })
      )
    );

    const numbers = responses.map((r) => r.body.data.enquiryNo);
    expect(new Set(numbers).size).toBe(10);
  });
});
