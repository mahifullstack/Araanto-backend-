const request = require('supertest');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { ROLES, PERMISSIONS, USER_STATUS } = require('../../config/constants');
const User = require('../../models/User');
const { Challan } = require('../../models/Challan');
const { EngineerChallan } = require('../../models/EngineerChallan');
const { computeReconciliation } = require('../../services/reconciliation.service');
const app = require('../../server');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Challan.init();
  await EngineerChallan.init();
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

describe('Module 4.20 — Reconciliation Formula Unit Tests', () => {
  test('damaged and missing do not reduce balance', () => {
    const itemId = new mongoose.Types.ObjectId();
    const rec = computeReconciliation({
      _id: new mongoose.Types.ObjectId(),
      challanNo: 'CH-2026-27-0001',
      items: [{ _id: itemId, itemName: 'Cam', unit: 'NOS', quantity: 10 }],
      reconciliation: {
        ledger: [
          {
            engineerChallanId: new mongoose.Types.ObjectId(),
            state: 'APPROVED',
            lines: [{ officeItemId: itemId, used: 6, returned: 2, damaged: 1, missing: 1 }],
            additional: [],
          },
        ],
      },
    });
    expect(rec.items[0].balance).toBe(2);
    expect(rec.items[0].damaged).toBe(1);
    expect(rec.items[0].missing).toBe(1);
    expect(rec.mismatchFlags).toEqual(
      expect.arrayContaining(['NOT_FULLY_ACCOUNTED', 'DAMAGED', 'MISSING'])
    );
  });
});

describe('Module 4.20 — Section 15 End-to-End Acceptance Test', () => {
  test('issue 10, used 7 returned 2, additional 2 cables, approve, reject over-return, reconcile to 0', async () => {
    await createUser({
      name: 'Admin',
      mobile: '+919966000001',
      role: ROLES.ADMIN,
      loginId: 'admin420',
      password: 'Password123!',
      permissions: [
        PERMISSIONS.CHALLAN_VIEW,
        PERMISSIONS.CHALLAN_MANAGE,
        PERMISSIONS.RECONCILIATION_VIEW,
        PERMISSIONS.RECONCILIATION_APPROVE,
        PERMISSIONS.CHALLAN_AMOUNT,
      ],
    });
    const engA = await createUser({
      name: 'Engineer A',
      mobile: '+919966000002',
      role: ROLES.ENGINEER,
      loginId: 'enga420',
      password: 'Password123!',
    });
    const cust = await createUser({
      name: 'Customer R',
      mobile: '+919966000003',
      role: ROLES.CUSTOMER,
      loginId: 'cust420',
      password: 'Password123!',
    });

    const adminToken = await login('admin420', 'Password123!');
    const engToken = await login('enga420', 'Password123!');

    // 1. Office issues 10 cameras to Engineer A
    const chRes = await request(app)
      .post('/api/v1/challans')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        transactionType: 'INSTALLATION',
        challanDate: new Date().toISOString(),
        customerId: cust.id,
        items: [{ itemName: 'IP Camera', quantity: 10, unit: 'NOS' }],
      });
    expect(chRes.status).toBe(201);
    const challanId = chRes.body.data.challan.id;
    const officeItemId = chRes.body.data.challan.items[0]._id;

    await request(app)
      .post(`/api/v1/challans/${challanId}/issue`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    await request(app)
      .put(`/api/v1/challans/${challanId}/material-holder`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ materialHolderId: engA.id })
      .expect(200);

    // 2. A submits: used 7, returned 2 -> balance is 1
    const ec1Create = await request(app)
      .post('/api/v1/engineer/challans')
      .set('Authorization', `Bearer ${engToken}`)
      .send({
        officeChallanId: challanId,
        visitDate: new Date().toISOString(),
        lines: [{ officeItemId, used: 7, returned: 2 }],
      });
    expect(ec1Create.status).toBe(201);
    const ec1Id = ec1Create.body.data.engineerChallan.id;

    await request(app)
      .post(`/api/v1/engineer/challans/${ec1Id}/submit`)
      .set('Authorization', `Bearer ${engToken}`)
      .expect(200);

    // 3. A adds 2 cables as additional item in second challan
    const ec2Create = await request(app)
      .post('/api/v1/engineer/challans')
      .set('Authorization', `Bearer ${engToken}`)
      .send({
        officeChallanId: challanId,
        visitDate: new Date().toISOString(),
        lines: [],
        additionalItems: [
          {
            itemName: 'Patch Cable',
            unit: 'NOS',
            quantityTaken: 2,
            used: 1,
            returned: 0,
            reason: 'Extra run needed at gate',
            source: 'EXTRA_ISSUE',
          },
        ],
      });
    expect(ec2Create.status).toBe(201);
    const ec2Id = ec2Create.body.data.engineerChallan.id;
    const cableLineId = ec2Create.body.data.engineerChallan.additionalItems[0]._id;

    await request(app)
      .post(`/api/v1/engineer/challans/${ec2Id}/submit`)
      .set('Authorization', `Bearer ${engToken}`)
      .expect(200);

    // 4. Office approves both, approving the cables
    await request(app)
      .post(`/api/v1/engineer-challans/${ec1Id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({})
      .expect(200);
    await request(app)
      .post(`/api/v1/engineer-challans/${ec2Id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ additionalDecisions: [{ lineId: cableLineId, decision: 'APPROVED' }] })
      .expect(200);

    const midRec = await request(app)
      .get(`/api/v1/challans/${challanId}/reconciliation`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(midRec.status).toBe(200);
    expect(midRec.body.data.reconciliation.items[0].balance).toBe(1);
    expect(midRec.body.data.reconciliation.status).toBe('IN_PROGRESS');

    // 5. Returning 2 more cameras -> QUANTITY_EXCEEDS_ISSUED
    const overEc = await request(app)
      .post('/api/v1/engineer/challans')
      .set('Authorization', `Bearer ${engToken}`)
      .send({
        officeChallanId: challanId,
        visitDate: new Date().toISOString(),
        lines: [{ officeItemId, returned: 2 }],
      });
    const overSubmit = await request(app)
      .post(`/api/v1/engineer/challans/${overEc.body.data.engineerChallan.id}/submit`)
      .set('Authorization', `Bearer ${engToken}`);
    expect(overSubmit.status).toBe(409);
    expect(overSubmit.body.error.code).toBe('QUANTITY_EXCEEDS_ISSUED');

    // 6. A returns 1 camera -> cameras balanced, cable still has balance 1 so NOT reconciled
    const ec3Create = await request(app)
      .post('/api/v1/engineer/challans')
      .set('Authorization', `Bearer ${engToken}`)
      .send({
        officeChallanId: challanId,
        visitDate: new Date().toISOString(),
        lines: [{ officeItemId, returned: 1 }],
      });
    const ec3Id = ec3Create.body.data.engineerChallan.id;
    await request(app)
      .post(`/api/v1/engineer/challans/${ec3Id}/submit`)
      .set('Authorization', `Bearer ${engToken}`)
      .expect(200);
    await request(app)
      .post(`/api/v1/engineer-challans/${ec3Id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({})
      .expect(200);

    const recAfterCam = await request(app)
      .get(`/api/v1/challans/${challanId}/reconciliation`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(recAfterCam.body.data.reconciliation.items[0].balance).toBe(0);
    expect(recAfterCam.body.data.reconciliation.status).toBe('IN_PROGRESS');

    // 7. Set amount & verify hidden from engineer view
    await request(app)
      .put(`/api/v1/challans/${challanId}/amount`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ valuePaise: 150000, note: 'Internal valuation' })
      .expect(200);
    const engView = await request(app)
      .get(`/api/v1/engineer/office-challans/${challanId}`)
      .set('Authorization', `Bearer ${engToken}`);
    expect(engView.status).toBe(200);
    expect(engView.body.data.challan.amount).toBeUndefined();
  });
});
