const request = require('supertest');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { ROLES, PERMISSIONS, USER_STATUS } = require('../../config/constants');
const User = require('../../models/User');
const { Repair } = require('../../models/Repair');
const { ALLOWED_REPAIR_TRANSITIONS } = require('../../services/repairStatus.service');
const app = require('../../server');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Repair.init();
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

describe('Module 4.19 — Status Transition Map Unit Test', () => {
  test('enforces valid transitions and treats CLOSED/CANCELLED as final', () => {
    expect(ALLOWED_REPAIR_TRANSITIONS.NEW).toEqual(['ASSIGNED', 'CANCELLED']);
    expect(ALLOWED_REPAIR_TRANSITIONS.CLOSED).toEqual([]);
    expect(ALLOWED_REPAIR_TRANSITIONS.CANCELLED).toEqual([]);
  });
});

describe('Module 4.19 — Section 16 End-to-End Acceptance Test', () => {
  test('full repair workflow with movements, challan, materials, close lock, privacy, reports', async () => {
    await createUser({
      name: 'Admin',
      mobile: '+919955000001',
      role: ROLES.ADMIN,
      loginId: 'admin419',
      password: 'Password123!',
      permissions: [
        PERMISSIONS.REPAIR_VIEW,
        PERMISSIONS.REPAIR_MANAGE,
        PERMISSIONS.CHALLAN_VIEW,
        PERMISSIONS.CHALLAN_MANAGE,
        PERMISSIONS.CUSTOMER_VIEW,
      ],
    });
    const eng = await createUser({
      name: 'Tech Lead',
      mobile: '+919955000002',
      role: ROLES.ENGINEER,
      loginId: 'eng419',
      password: 'Password123!',
    });
    const cust = await createUser({
      name: 'Cust R',
      mobile: '+919955000003',
      role: ROLES.CUSTOMER,
      loginId: 'cust419',
      password: 'Password123!',
    });

    const adminToken = await login('admin419', 'Password123!');
    const engToken = await login('eng419', 'Password123!');
    const custToken = await login('cust419', 'Password123!');

    const catRes = await request(app)
      .post('/api/v1/repair-categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Camera Repair', subcategories: [{ name: 'Lens' }] });
    expect(catRes.status).toBe(201);
    const categoryId = catRes.body.data.category.id;

    const locRes = await request(app)
      .post('/api/v1/repair-locations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'HQ Workshop', type: 'WORKSHOP', address: 'Floor 2, HQ' });
    expect(locRes.status).toBe(201);
    const workshopId = locRes.body.data.location.id;

    // 1. Admin creates repair and assigns lead
    const createRes = await request(app)
      .post('/api/v1/repairs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        source: 'ADMIN',
        customerId: cust.id,
        itemName: 'PTZ Camera',
        problemDescription: 'Motor stuck on pan axis',
        repairDate: new Date().toISOString(),
        categoryId,
      });
    expect(createRes.status).toBe(201);
    const repairId = createRes.body.data.repair.id;

    await request(app)
      .put(`/api/v1/repairs/${repairId}/assignment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userIds: [eng.id], leadId: eng.id })
      .expect(200);

    // 2. Lead receives at workshop; movement & custody recorded
    const recvRes = await request(app)
      .post(`/api/v1/staff/repairs/${repairId}/status`)
      .set('Authorization', `Bearer ${engToken}`)
      .send({
        to: 'RECEIVED',
        currentLocation: { type: 'WORKSHOP', locationId: workshopId },
        note: 'Received at workshop bench',
      });
    expect(recvRes.status).toBe(200);
    expect(recvRes.body.data.repair.movements.length).toBe(1);
    expect(recvRes.body.data.repair.currentCustodianId).toBe(eng.id);

    // 3. Admin creates repair challan (RETURNABLE)
    const chRes = await request(app)
      .post(`/api/v1/repairs/${repairId}/challans`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ items: [{ itemName: 'PTZ Camera', quantity: 1, unit: 'NOS' }] });
    expect(chRes.status).toBe(201);
    expect(chRes.body.data.challan.transactionType).toBe('RETURNABLE');

    // 4. Lead inspects, waits for parts, records material, and completes
    await request(app)
      .post(`/api/v1/staff/repairs/${repairId}/status`)
      .set('Authorization', `Bearer ${engToken}`)
      .send({ to: 'UNDER_INSPECTION' })
      .expect(200);
    await request(app)
      .post(`/api/v1/staff/repairs/${repairId}/status`)
      .set('Authorization', `Bearer ${engToken}`)
      .send({ to: 'WAITING', note: 'Waiting for pan gear part' })
      .expect(200);
    await request(app)
      .post(`/api/v1/staff/repairs/${repairId}/status`)
      .set('Authorization', `Bearer ${engToken}`)
      .send({ to: 'IN_PROGRESS' })
      .expect(200);
    await request(app)
      .post(`/api/v1/staff/repairs/${repairId}/materials`)
      .set('Authorization', `Bearer ${engToken}`)
      .send({ type: 'USED', itemName: 'Pan Gear', quantity: 1, unit: 'NOS' })
      .expect(201);
    await request(app)
      .post(`/api/v1/staff/repairs/${repairId}/status`)
      .set('Authorization', `Bearer ${engToken}`)
      .send({ to: 'COMPLETED', workDone: 'Replaced pan gear and tested 360 rotation' })
      .expect(200);

    // 5. Deliver & close; further updates return REPAIR_LOCKED
    await request(app)
      .post(`/api/v1/repairs/${repairId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ to: 'DELIVERED', receivedByName: 'Site Manager' })
      .expect(200);
    await request(app)
      .post(`/api/v1/repairs/${repairId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ to: 'CLOSED', note: 'All verified' })
      .expect(200);

    const lockedRes = await request(app)
      .patch(`/api/v1/repairs/${repairId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ priority: 'HIGH' });
    expect(lockedRes.status).toBe(409);
    expect(lockedRes.body.error.code).toBe('REPAIR_LOCKED');

    // 6. Customer sees status with no internal data; reports include repair
    const custView = await request(app)
      .get(`/api/v1/me/repairs/${repairId}`)
      .set('Authorization', `Bearer ${custToken}`);
    expect(custView.status).toBe(200);
    expect(custView.body.data.repair.status).toBe('CLOSED');
    expect(custView.body.data.repair.materials).toBeUndefined();
    expect(custView.body.data.repair.movements).toBeUndefined();

    const reportRes = await request(app)
      .get('/api/v1/repair-reports/turnaround')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.data.report.count).toBe(1);
  });
});
