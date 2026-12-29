const request = require('supertest');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { ROLES, PERMISSIONS, USER_STATUS } = require('../../config/constants');
const User = require('../../models/User');
const { Challan } = require('../../models/Challan');
const { Dispatch } = require('../../models/Dispatch');
const { computeChallanDispatchSummary } = require('../../services/dispatchQuantity.service');
const app = require('../../server');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Challan.init();
  await Dispatch.init();
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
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

const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

describe('Module 4.8 — Quantity Service Unit Tests', () => {
  test('computes NOT_DISPATCHED, PARTIALLY_DISPATCHED, and FULLY_DISPATCHED accurately', () => {
    const itemId = new mongoose.Types.ObjectId();
    const challan = {
      _id: new mongoose.Types.ObjectId(),
      challanNo: 'CH-2026-27-0001',
      items: [{ _id: itemId, itemName: 'Camera', unit: 'NOS', quantity: 10 }],
      dispatchLedger: [],
    };
    expect(computeChallanDispatchSummary(challan).dispatchState).toBe('NOT_DISPATCHED');

    challan.dispatchLedger.push({
      dispatchId: new mongoose.Types.ObjectId(),
      items: [{ challanItemId: itemId, quantity: 6 }],
    });
    const part = computeChallanDispatchSummary(challan);
    expect(part.dispatchState).toBe('PARTIALLY_DISPATCHED');
    expect(part.items[0].pending).toBe(4);

    challan.dispatchLedger.push({
      dispatchId: new mongoose.Types.ObjectId(),
      items: [{ challanItemId: itemId, quantity: 4 }],
    });
    const full = computeChallanDispatchSummary(challan);
    expect(full.dispatchState).toBe('FULLY_DISPATCHED');
    expect(full.items[0].pending).toBe(0);
  });
});

describe('Module 4.8 — Section 15 End-to-End Acceptance Test', () => {
  test('partial dispatch, over-dispatch block, challan cancel block, delivery proof, return, history', async () => {
    await createUser({
      name: 'Admin',
      mobile: '+919944000001',
      role: ROLES.ADMIN,
      loginId: 'admin408',
      password: 'Password123!',
      permissions: [
        PERMISSIONS.CHALLAN_VIEW,
        PERMISSIONS.CHALLAN_MANAGE,
        PERMISSIONS.DISPATCH_VIEW,
        PERMISSIONS.DISPATCH_MANAGE,
        PERMISSIONS.CUSTOMER_VIEW,
      ],
    });
    const cust = await createUser({
      name: 'Customer D',
      mobile: '+919944000002',
      role: ROLES.CUSTOMER,
      loginId: 'cust408',
      password: 'Password123!',
    });
    const adminToken = await login('admin408', 'Password123!');

    // 1. Issue a challan for 10 cameras
    const chRes = await request(app)
      .post('/api/v1/challans')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        transactionType: 'SALE_DELIVERY',
        challanDate: new Date().toISOString(),
        customerId: cust.id,
        items: [{ itemName: 'Bullet Camera', quantity: 10, unit: 'NOS' }],
      });
    expect(chRes.status).toBe(201);
    const challanId = chRes.body.data.challan.id;
    const challanItemId = chRes.body.data.challan.items[0]._id;

    await request(app)
      .post(`/api/v1/challans/${challanId}/issue`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // 2. Dispatch 6; summary shows 4 pending
    const d1Plan = await request(app)
      .post('/api/v1/dispatches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        challanId,
        items: [{ challanItemId, quantity: 6 }],
        mode: 'COURIER',
        courierName: 'BlueDart',
        trackingNo: 'BD123456',
      });
    expect(d1Plan.status).toBe(201);
    const d1Id = d1Plan.body.data.dispatch.id;

    const d1Exec = await request(app)
      .post(`/api/v1/dispatches/${d1Id}/dispatch`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(d1Exec.status).toBe(200);
    expect(d1Exec.body.data.dispatch.status).toBe('DISPATCHED');

    const sum1 = await request(app)
      .get(`/api/v1/challans/${challanId}/dispatch-summary`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(sum1.status).toBe(200);
    expect(sum1.body.data.summary.items[0].pending).toBe(4);
    expect(sum1.body.data.summary.dispatchState).toBe('PARTIALLY_DISPATCHED');

    // 3. Dispatching 5 more returns QUANTITY_EXCEEDS_PENDING
    const dOverPlan = await request(app)
      .post('/api/v1/dispatches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        challanId,
        items: [{ challanItemId, quantity: 5 }],
        mode: 'HAND_DELIVERY',
      });
    expect(dOverPlan.status).toBe(201);
    expect(dOverPlan.body.data.warnings.length).toBe(1);

    const dOverExec = await request(app)
      .post(`/api/v1/dispatches/${dOverPlan.body.data.dispatch.id}/dispatch`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dOverExec.status).toBe(409);
    expect(dOverExec.body.error.code).toBe('QUANTITY_EXCEEDS_PENDING');

    // 4. Cancelling challan returns DISPATCH_EXISTS
    const cancelCh = await request(app)
      .post(`/api/v1/challans/${challanId}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Trying to cancel dispatched challan' });
    expect(cancelCh.status).toBe(409);
    expect(cancelCh.body.error.code).toBe('DISPATCH_EXISTS');

    // 5. Mark first dispatch delivered with proof
    await request(app)
      .post(`/api/v1/dispatches/${d1Id}/deliver`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ receivedByName: 'Rajesh Patel', receivedByMobile: '9876543210' })
      .expect(200);

    const proofRes = await request(app)
      .post(`/api/v1/dispatches/${d1Id}/files`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', VALID_PNG_BUFFER, 'proof.png');
    expect(proofRes.status).toBe(201);

    // 6. Dispatch remaining 4, then return them; 4 become pending again
    const d2Plan = await request(app)
      .post('/api/v1/dispatches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        challanId,
        items: [{ challanItemId, quantity: 4 }],
        mode: 'OWN_VEHICLE',
        vehicleNo: 'GJ01AB1234',
      });
    expect(d2Plan.status).toBe(201);
    const d2Id = d2Plan.body.data.dispatch.id;

    await request(app)
      .post(`/api/v1/dispatches/${d2Id}/dispatch`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const sumFull = await request(app)
      .get(`/api/v1/challans/${challanId}/dispatch-summary`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(sumFull.body.data.summary.dispatchState).toBe('FULLY_DISPATCHED');

    await request(app)
      .post(`/api/v1/dispatches/${d2Id}/return`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Customer site closed' })
      .expect(200);

    const sumAfterReturn = await request(app)
      .get(`/api/v1/challans/${challanId}/dispatch-summary`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(sumAfterReturn.body.data.summary.items[0].pending).toBe(4);
    expect(sumAfterReturn.body.data.summary.dispatchState).toBe('PARTIALLY_DISPATCHED');

    // 7. Customer history shows dispatches
    const histRes = await request(app)
      .get(`/api/v1/customers/${cust.id}/history?section=dispatches`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data.available).toBe(true);
    expect(histRes.body.data.items.length).toBeGreaterThanOrEqual(2);
  });
});
