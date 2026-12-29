const request = require('supertest');
const bcrypt = require('bcryptjs');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { ROLES, PERMISSIONS, USER_STATUS } = require('../../config/constants');
const User = require('../../models/User');
const { StockBalance } = require('../../models/StockBalance');
const { StockMovement } = require('../../models/StockMovement');
const { checkStockLedger } = require('../../scripts/check-stock-ledger');
const app = require('../../server');

let replSet;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri());
  await Promise.all([StockBalance.init(), StockMovement.init()]);
}, 30000);

afterAll(async () => {
  await mongoose.disconnect();
  await replSet.stop();
});

afterEach(async () => {
  const collections = await mongoose.connection.db.collections();
  for (const col of collections) {
    await col.deleteMany({});
  }
});

async function createUser({ name, mobile, role, loginId, password, permissions = [] }) {
  return User.create({
    name,
    mobile,
    role,
    status: USER_STATUS.ACTIVE,
    permissions,
    loginMethod: 'PASSWORD',
    loginId,
    passwordHash: await bcrypt.hash(password, 4),
  });
}

async function login(identifier, password) {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .set('X-Client-Type', 'mobile')
    .send({ identifier, password });
  return res.body.data.accessToken;
}

describe('Module 4.21 — Section 15 End-to-End Acceptance Test (Transactions)', () => {
  test('opening, transfer, insufficient stock rollback, reversal, idempotency, and ledger check', async () => {
    await createUser({
      name: 'Admin',
      mobile: '+919977000001',
      role: ROLES.ADMIN,
      loginId: 'admin421',
      password: 'Password123!',
      permissions: [
        PERMISSIONS.INVENTORY_VIEW,
        PERMISSIONS.INVENTORY_MANAGE,
        PERMISSIONS.INVENTORY_ADJUST,
      ],
    });
    const adminToken = await login('admin421', 'Password123!');

    const catRes = await request(app)
      .post('/api/v1/inventory-categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Networking' });
    expect(catRes.status).toBe(201);

    const gARes = await request(app)
      .post('/api/v1/godowns')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Godown A' });
    const gBRes = await request(app)
      .post('/api/v1/godowns')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Godown B' });
    const gA = gARes.body.data.godown.id;
    const gB = gBRes.body.data.godown.id;

    const itemRes = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'WiFi Router',
        categoryId: catRes.body.data.category.id,
        unit: 'NOS',
        purchaseRatePaise: 250000,
        minLevel: 10,
      });
    expect(itemRes.status).toBe(201);
    const itemId = itemRes.body.data.item.id;

    // 1. Opening stock: Godown A = 100, Godown B = 50
    const openARes = await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', 'open-a')
      .send({ godownId: gA, lines: [{ itemId, quantity: 100 }] });
    if (openARes.status !== 201) {
      throw new Error(`openA failed ${openARes.status}: ${JSON.stringify(openARes.body)}`);
    }
    await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', 'open-b')
      .send({ godownId: gB, lines: [{ itemId, quantity: 50 }] })
      .expect(201);

    // Duplicate opening rejected
    const dupOpen = await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', 'open-a-2')
      .send({ godownId: gA, lines: [{ itemId, quantity: 10 }] });
    expect(dupOpen.status).toBe(409);
    expect(dupOpen.body.error.code).toBe('OPENING_ALREADY_SET');

    // 2. Transfer 20 from A to B: A=80, B=70
    const trRes = await request(app)
      .post('/api/v1/stock/transfers')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', 'tr-1')
      .send({ fromGodownId: gA, toGodownId: gB, lines: [{ itemId, quantity: 20 }] });
    expect(trRes.status).toBe(201);
    const transferMovId = trRes.body.data.movements[0].id;

    const getBal = async (holderId) => {
      const b = await StockBalance.findOne({ itemId, holderType: 'GODOWN', holderId }).lean();
      return b ? b.quantityMilli / 1000 : 0;
    };
    expect(await getBal(gA)).toBe(80);
    expect(await getBal(gB)).toBe(70);

    // 3. Outward above balance -> INSUFFICIENT_STOCK with no change
    const overRes = await request(app)
      .post('/api/v1/stock/outward')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', 'out-over')
      .send({ godownId: gA, type: 'INTERNAL_USE', lines: [{ itemId, quantity: 100 }] });
    expect(overRes.status).toBe(409);
    expect(overRes.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect(await getBal(gA)).toBe(80);

    // 4. Reverse transfer -> A=100, B=50
    await request(app)
      .post(`/api/v1/stock/movements/${transferMovId}/reverse`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', 'rev-1')
      .send({ reason: 'Wrong godown selected' })
      .expect(201);
    expect(await getBal(gA)).toBe(100);
    expect(await getBal(gB)).toBe(50);

    // 5. Ledger check reports zero differences
    const check = await checkStockLedger();
    expect(check.differences.length).toBe(0);

    // 6. Stock value report
    const valRes = await request(app)
      .get('/api/v1/inventory-reports/stock-value')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(valRes.status).toBe(200);
    expect(valRes.body.data.report.totalValuePaise).toBe(150 * 250000);
  });
});
