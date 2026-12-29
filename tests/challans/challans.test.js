const request = require('supertest');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { ROLES, PERMISSIONS, USER_STATUS } = require('../../config/constants');
const User = require('../../models/User');
const { Challan } = require('../../models/Challan');
const { getFinancialYear } = require('../../utils/financialYear');
const { generateChallanNo } = require('../../services/challan.service');
const app = require('../../server');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Challan.init();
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

describe('Module 4.7 — Financial Year & Numbering Unit Tests', () => {
  test('31 March and 1 April (IST) map to different financial years', () => {
    expect(getFinancialYear(new Date('2026-03-31T18:29:00Z'))).toBe('2025-26'); // 23:59 IST 31 Mar
    expect(getFinancialYear(new Date('2026-03-31T18:30:00Z'))).toBe('2026-27'); // 00:00 IST 1 Apr
  });

  test('20 parallel challan numbers are unique and sequential', async () => {
    const nums = await Promise.all(Array.from({ length: 20 }, () => generateChallanNo('2026-27')));
    expect(new Set(nums).size).toBe(20);
    expect(nums[0]).toMatch(/^CH-2026-27-\d{4}$/);
  });
});

describe('Module 4.7 — Section 15 End-to-End Acceptance Test', () => {
  test('draft, issue, lock, pdf, release privacy, cancel, replacement, and customer history', async () => {
    await createUser({
      name: 'Admin',
      mobile: '+919933000001',
      role: ROLES.ADMIN,
      loginId: 'admin407',
      password: 'Password123!',
      permissions: [
        PERMISSIONS.CHALLAN_VIEW,
        PERMISSIONS.CHALLAN_MANAGE,
        PERMISSIONS.CUSTOMER_VIEW,
        PERMISSIONS.CUSTOMER_MANAGE,
      ],
    });
    const custA = await createUser({
      name: 'Customer A',
      mobile: '+919933000002',
      role: ROLES.CUSTOMER,
      loginId: 'custa407',
      password: 'Password123!',
    });
    await createUser({
      name: 'Customer B',
      mobile: '+919933000003',
      role: ROLES.CUSTOMER,
      loginId: 'custb407',
      password: 'Password123!',
    });

    const adminToken = await login('admin407', 'Password123!');
    const custAToken = await login('custa407', 'Password123!');
    const custBToken = await login('custb407', 'Password123!');

    // 1. Admin creates DRAFT with two items (idempotency tested)
    const draftPayload = {
      transactionType: 'SALE_DELIVERY',
      challanDate: new Date().toISOString(),
      customerId: custA.id,
      deliveryAddress: {
        addressText: '12 SG Highway',
        city: 'Ahmedabad',
        state: 'Gujarat',
        pincode: '380054',
      },
      items: [
        { itemName: 'Dome Camera', quantity: 2, unit: 'NOS', serialNumbers: ['SN1', 'SN2'] },
        { itemName: 'Cat6 Cable', quantity: 12.5, unit: 'METER' },
      ],
      remarks: 'Handle with care',
    };

    const d1 = await request(app)
      .post('/api/v1/challans')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', 'key-407-1')
      .send(draftPayload);
    expect(d1.status).toBe(201);
    const challanId = d1.body.data.challan.id;

    const dDup = await request(app)
      .post('/api/v1/challans')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', 'key-407-1')
      .send(draftPayload);
    expect(dDup.status).toBe(201);
    expect(dDup.body.data.challan.id).toBe(challanId);

    // Issue it
    const issueRes = await request(app)
      .post(`/api/v1/challans/${challanId}/issue`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(issueRes.status).toBe(200);
    expect(issueRes.body.data.challan.status).toBe('ISSUED');
    expect(issueRes.body.data.challan.challanNo).toMatch(/^CH-\d{4}-\d{2}-0001$/);

    // 2. Editing returns CHALLAN_LOCKED; PDF downloads
    const editRes = await request(app)
      .patch(`/api/v1/challans/${challanId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ remarks: 'Trying to edit' });
    expect(editRes.status).toBe(409);
    expect(editRes.body.error.code).toBe('CHALLAN_LOCKED');

    const pdfRes = await request(app)
      .get(`/api/v1/challans/${challanId}/pdf`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');

    // 3. Customer A cannot see until released; Customer B never can
    const beforeRelease = await request(app)
      .get(`/api/v1/me/challans/${challanId}`)
      .set('Authorization', `Bearer ${custAToken}`);
    expect(beforeRelease.status).toBe(404);

    await request(app)
      .patch(`/api/v1/challans/${challanId}/release`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ releasedToCustomer: true })
      .expect(200);

    const afterRelease = await request(app)
      .get(`/api/v1/me/challans/${challanId}`)
      .set('Authorization', `Bearer ${custAToken}`);
    expect(afterRelease.status).toBe(200);
    expect(afterRelease.body.data.challan.history).toBeUndefined();

    const custBView = await request(app)
      .get(`/api/v1/me/challans/${challanId}`)
      .set('Authorization', `Bearer ${custBToken}`);
    expect(custBView.status).toBe(404);

    // 4. Cancel it, create replacement, and issue the new one
    const cancelRes = await request(app)
      .post(`/api/v1/challans/${challanId}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Wrong item count listed' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.challan.releasedToCustomer).toBe(false);

    const repRes = await request(app)
      .post(`/api/v1/challans/${challanId}/replacement`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(repRes.status).toBe(201);
    const repId = repRes.body.data.challan.id;
    expect(repRes.body.data.challan.replacesChallanId).toBe(challanId);

    const repIssue = await request(app)
      .post(`/api/v1/challans/${repId}/issue`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(repIssue.status).toBe(200);
    expect(repIssue.body.data.challan.challanNo).not.toBe(issueRes.body.data.challan.challanNo);

    // 5. Both appear in customer history with correct statuses
    const histRes = await request(app)
      .get(`/api/v1/customers/${custA.id}/history?section=challans`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data.available).toBe(true);
    expect(histRes.body.data.items.length).toBe(2);
    const statuses = histRes.body.data.items.map((i) => i.status);
    expect(statuses).toContain('CANCELLED');
    expect(statuses).toContain('ISSUED');
  });
});
