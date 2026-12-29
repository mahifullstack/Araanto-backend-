const request = require('supertest');
const app = require('../../server');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const ProductCategory = require('../../models/ProductCategory');
const { Product, PRODUCT_STATUS } = require('../../models/Product');

describe('Module 4.2 Step 5: Public catalog APIs', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  test('exposes only PUBLISHED products in ACTIVE categories and hides price unless showPrice=true', async () => {
    const activeCat = await ProductCategory.create({
      name: 'RO Systems',
      slug: 'ro-systems',
      isActive: true,
    });
    const inactiveCat = await ProductCategory.create({
      name: 'Hidden Cat',
      slug: 'hidden-cat',
      isActive: false,
    });

    const img = [
      {
        path: 'uploads/products/a.webp',
        thumbPath: 'uploads/products/a-thumb.webp',
        alt: 'RO',
        isPrimary: true,
        sortOrder: 0,
      },
    ];

    await Product.create({
      name: 'Visible Priced',
      slug: 'visible-priced',
      categoryId: activeCat._id,
      price: 15000,
      showPrice: true,
      images: img,
      status: PRODUCT_STATUS.PUBLISHED,
    });

    await Product.create({
      name: 'Visible No Price',
      slug: 'visible-no-price',
      categoryId: activeCat._id,
      price: 18000,
      showPrice: false,
      images: img,
      status: PRODUCT_STATUS.PUBLISHED,
    });

    await Product.create({
      name: 'Draft Product',
      slug: 'draft-product',
      categoryId: activeCat._id,
      images: img,
      status: PRODUCT_STATUS.DRAFT,
    });

    await Product.create({
      name: 'In Hidden Category',
      slug: 'in-hidden-category',
      categoryId: inactiveCat._id,
      images: img,
      status: PRODUCT_STATUS.PUBLISHED,
    });

    const catRes = await request(app).get('/api/v1/catalog/categories');
    expect(catRes.status).toBe(200);
    expect(catRes.body.data.categories).toHaveLength(1);
    expect(catRes.body.data.categories[0].slug).toBe('ro-systems');

    const prodRes = await request(app).get('/api/v1/catalog/products');
    expect(prodRes.status).toBe(200);
    expect(prodRes.body.data.products).toHaveLength(2);

    const priced = prodRes.body.data.products.find((p) => p.slug === 'visible-priced');
    const unpriced = prodRes.body.data.products.find((p) => p.slug === 'visible-no-price');
    expect(priced.price).toBe(15000);
    expect(unpriced.price).toBeUndefined();
    expect(priced.showPrice).toBeUndefined();
    expect(priced.status).toBeUndefined();
    expect(priced.images[0].url).toContain('/uploads/products/a.webp');

    const draftDetail = await request(app).get('/api/v1/catalog/products/draft-product');
    expect(draftDetail.status).toBe(404);

    const hiddenCatDetail = await request(app).get('/api/v1/catalog/products/in-hidden-category');
    expect(hiddenCatDetail.status).toBe(404);
  });
});
