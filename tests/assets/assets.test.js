const request = require('supertest');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { ROLES, PERMISSIONS, USER_STATUS } = require('../../config/constants');
const User = require('../../models/User');
const { Asset } = require('../../models/Asset');
const { CustomerLocation } = require('../../models/CustomerLocation');
const app = require('../../server');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Asset.init();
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

describe('Module 4.28 — Section 15 End-to-End Acceptance Test', () => {
  test('full asset register, asset ticket, privacy, closure control, history, and replacement', async () => {
    await createUser({
      name: 'Admin',
      mobile: '+919922000001',
      role: ROLES.ADMIN,
      loginId: 'admin428',
      password: 'Password123!',
      permissions: [
        PERMISSIONS.ASSET_VIEW,
        PERMISSIONS.ASSET_MANAGE,
        PERMISSIONS.COMPLAINT_VIEW,
        PERMISSIONS.COMPLAINT_MANAGE,
        PERMISSIONS.ASSIGNMENT_MANAGE,
        PERMISSIONS.TICKET_CLOSE,
        PERMISSIONS.TASK_VIEW,
      ],
    });
    const eng = await createUser({
      name: 'Eng',
      mobile: '+919922000002',
      role: ROLES.ENGINEER,
      loginId: 'eng428',
      password: 'Password123!',
    });
    const custA = await createUser({
      name: 'Customer A',
      mobile: '+919922000003',
      role: ROLES.CUSTOMER,
      loginId: 'custa428',
      password: 'Password123!',
    });
    await createUser({
      name: 'Customer B',
      mobile: '+919922000004',
      role: ROLES.CUSTOMER,
      loginId: 'custb428',
      password: 'Password123!',
    });

    const adminToken = await login('admin428', 'Password123!');
    const engToken = await login('eng428', 'Password123!');
    const custAToken = await login('custa428', 'Password123!');
    const custBToken = await login('custb428', 'Password123!');

    const locA = await CustomerLocation.create({
      customerId: custA._id,
      label: 'Main Gate',
      addressText: '101 Industrial Estate, Ahmedabad',
      pincode: '380015',
      source: 'MANUAL',
    });

    // Category
    const catRes = await request(app)
      .post('/api/v1/asset-categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'CCTV', types: ['Dome', 'Bullet'] });
    expect(catRes.status).toBe(201);
    const categoryId = catRes.body.data.category.id;

    // 1. Admin registers camera for Customer A
    const assetRes = await request(app)
      .post('/api/v1/assets')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        customerId: custA.id,
        categoryId,
        name: 'Main Gate Camera 2',
        type: 'Bullet',
        brand: 'Hikvision',
        serialNumber: 'hk-001-abc',
        savedLocationId: locA.id,
        placement: 'Main gate, camera 2',
      });
    expect(assetRes.status).toBe(201);
    const assetId = assetRes.body.data.asset.id;
    expect(assetRes.body.data.asset.assetNo).toMatch(/^AST-\d{6}$/);
    expect(assetRes.body.data.asset.serialNumber).toBe('HK-001-ABC');

    // Duplicate serial number -> 409 DUPLICATE_RESOURCE
    const dupSerial = await request(app)
      .post('/api/v1/assets')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        customerId: custA.id,
        categoryId,
        name: 'Duplicate Serial Cam',
        serialNumber: 'HK-001-ABC',
      });
    expect(dupSerial.status).toBe(409);
    expect(dupSerial.body.error.code).toBe('DUPLICATE_RESOURCE');

    // Multiple assets without serial numbers allowed
    const noSerial1 = await request(app)
      .post('/api/v1/assets')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ customerId: custA.id, categoryId, name: 'Replacement Camera' });
    expect(noSerial1.status).toBe(201);
    const replacementAssetId = noSerial1.body.data.asset.id;

    const noSerial2 = await request(app)
      .post('/api/v1/assets')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ customerId: custA.id, categoryId, name: 'Spare Camera' });
    expect(noSerial2.status).toBe(201);

    // 2. Customer A raises a ticket for it without location (uses asset site snapshot)
    const t1Res = await request(app)
      .post('/api/v1/me/complaints')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        assetId,
        title: 'Blurry night vision',
        description: 'Camera image becomes very blurry after sunset',
      });
    expect(t1Res.status).toBe(201);
    const t1Id = t1Res.body.data.complaint.id;
    expect(t1Res.body.data.complaint.isAssetTicket).toBe(true);
    expect(t1Res.body.data.complaint.location.addressText).toBe(locA.addressText);

    // Customer B cannot see Customer A's asset
    const custBView = await request(app)
      .get(`/api/v1/me/assets/${assetId}`)
      .set('Authorization', `Bearer ${custBToken}`);
    expect(custBView.status).toBe(404);

    // 3. Admin assigns engineer, who sees asset history and completes
    await request(app)
      .put(`/api/v1/complaints/${t1Id}/assignment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ engineerIds: [eng.id], leadId: eng.id, assignmentVersion: 0 })
      .expect(200);

    const engAssetView = await request(app)
      .get(`/api/v1/engineer/jobs/${t1Id}/asset`)
      .set('Authorization', `Bearer ${engToken}`);
    expect(engAssetView.status).toBe(200);
    expect(engAssetView.body.data.asset.assetNo).toBe(assetRes.body.data.asset.assetNo);

    await request(app)
      .post(`/api/v1/engineer/jobs/${t1Id}/start`)
      .set('Authorization', `Bearer ${engToken}`)
      .expect(200);
    await request(app)
      .post(`/api/v1/engineer/jobs/${t1Id}/complete`)
      .set('Authorization', `Bearer ${engToken}`)
      .send({ workSummary: 'Cleaned lens', actualMinutes: 15 })
      .expect(200);

    // 4. Customer close returns ADMIN_CLOSURE_REQUIRED; Admin closes
    const blockedClose = await request(app)
      .post(`/api/v1/me/complaints/${t1Id}/close`)
      .set('Authorization', `Bearer ${custAToken}`)
      .send({});
    expect(blockedClose.status).toBe(403);
    expect(blockedClose.body.error.code).toBe('ADMIN_CLOSURE_REQUIRED');

    await request(app)
      .post(`/api/v1/tickets/${t1Id}/close`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ remarks: 'Verified lens cleaning' })
      .expect(200);

    // 5. Second ticket shows first one in history to the engineer
    const t2Res = await request(app)
      .post('/api/v1/me/complaints')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        assetId,
        title: 'No power',
        description: 'Camera completely powered off since morning',
      });
    expect(t2Res.status).toBe(201);
    const t2Id = t2Res.body.data.complaint.id;

    await request(app)
      .put(`/api/v1/complaints/${t2Id}/assignment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ engineerIds: [eng.id], leadId: eng.id, assignmentVersion: 0 })
      .expect(200);

    const engHist = await request(app)
      .get(`/api/v1/engineer/jobs/${t2Id}/asset/history`)
      .set('Authorization', `Bearer ${engToken}`);
    expect(engHist.status).toBe(200);
    expect(engHist.body.data.tickets.items.length).toBe(2);
    expect(engHist.body.data.repairs.available).toBe(false);
    expect(engHist.body.data.challans.available).toBe(false);

    // 6. Admin marks asset REPLACED; new ticket for it is rejected
    const replaceRes = await request(app)
      .patch(`/api/v1/assets/${assetId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'REPLACED',
        reason: 'Hardware failure, replaced under warranty',
        replacedByAssetId: replacementAssetId,
      });
    expect(replaceRes.status).toBe(200);

    const blockedTicket = await request(app)
      .post('/api/v1/me/complaints')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        assetId,
        title: 'Another issue',
        description: 'Trying to raise ticket on replaced asset',
      });
    expect(blockedTicket.status).toBe(409);
    expect(blockedTicket.body.error.code).toBe('ASSET_NOT_USABLE');

    const freshAsset = await Asset.findById(assetId).lean();
    expect(freshAsset.status).toBe('REPLACED');
    expect(freshAsset.replacedByAssetId.toString()).toBe(replacementAssetId);
  });
});
