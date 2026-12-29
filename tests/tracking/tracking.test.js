const request = require('supertest');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { ROLES, PERMISSIONS, USER_STATUS } = require('../../config/constants');
const User = require('../../models/User');
const { LocationPoint } = require('../../models/LocationPoint');
const { EmployeeLastLocation } = require('../../models/EmployeeLastLocation');
const { LocationViewLog } = require('../../models/LocationViewLog');
const { DutySession } = require('../../models/DutySession');
const app = require('../../server');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([
    LocationPoint.init(),
    EmployeeLastLocation.init(),
    DutySession.init(),
  ]);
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

describe('Module 4.11 — Section 15 End-to-End Acceptance Test', () => {
  test('consent, duty start/stop, live->stale, duplicates, view log, customer 403', async () => {
    await createUser({
      name: 'Admin',
      mobile: '+919912000001',
      role: ROLES.ADMIN,
      loginId: 'admin411',
      password: 'Password123!',
      permissions: [PERMISSIONS.LOCATION_VIEW, PERMISSIONS.LOCATION_HISTORY],
    });
    const eng = await createUser({
      name: 'Field Eng',
      mobile: '+919912000002',
      role: ROLES.ENGINEER,
      loginId: 'eng411',
      password: 'Password123!',
    });
    await createUser({
      name: 'Customer',
      mobile: '+919912000003',
      role: ROLES.CUSTOMER,
      loginId: 'cust411',
      password: 'Password123!',
    });

    const adminToken = await login('admin411', 'Password123!');
    const engToken = await login('eng411', 'Password123!');
    const custToken = await login('cust411', 'Password123!');

    // 1. Engineer cannot start duty without consent
    const noConsent = await request(app)
      .post('/api/v1/me/tracking/duty/start')
      .set('Authorization', `Bearer ${engToken}`);
    expect(noConsent.status).toBe(403);
    expect(noConsent.body.error.code).toBe('CONSENT_REQUIRED');

    // 2. After consent, duty starts and points are accepted
    await request(app)
      .post('/api/v1/me/tracking/consent')
      .set('Authorization', `Bearer ${engToken}`)
      .send({ version: 1, accepted: true, deviceInfo: 'Android 14' })
      .expect(200);

    await request(app)
      .post('/api/v1/me/tracking/duty/start')
      .set('Authorization', `Bearer ${engToken}`)
      .expect(200);

    const nowIso = new Date().toISOString();
    const ptsRes = await request(app)
      .post('/api/v1/me/tracking/points')
      .set('Authorization', `Bearer ${engToken}`)
      .send({
        points: [
          { clientPointId: 'p1', latitude: 23.0225, longitude: 72.5714, accuracy: 10, capturedAt: nowIso },
        ],
      });
    expect(ptsRes.status).toBe(201);
    expect(ptsRes.body.data.accepted).toBe(1);

    // Duplicate clientPointId ignored
    const dupRes = await request(app)
      .post('/api/v1/me/tracking/points')
      .set('Authorization', `Bearer ${engToken}`)
      .send({
        points: [
          { clientPointId: 'p1', latitude: 23.0225, longitude: 72.5714, capturedAt: nowIso },
        ],
      });
    expect(dupRes.body.data.duplicates).toBe(1);
    expect(dupRes.body.data.accepted).toBe(0);

    // 3. Admin sees ON_DUTY_LIVE
    const liveList = await request(app)
      .get('/api/v1/employee-locations')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(liveList.status).toBe(200);
    expect(liveList.body.data.employees[0].status).toBe('ON_DUTY_LIVE');
    expect(liveList.body.data.employees[0].location.latitude).toBe(23.0225);

    // Simulate stale point -> ON_DUTY_STALE
    await EmployeeLastLocation.updateOne(
      { userId: eng._id },
      { $set: { capturedAt: new Date(Date.now() - 30 * 60 * 1000) } }
    );
    const staleList = await request(app)
      .get('/api/v1/employee-locations')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(staleList.body.data.employees[0].status).toBe('ON_DUTY_STALE');

    // 4. Engineer stops duty; Admin sees OFF_DUTY with no current position
    await request(app)
      .post('/api/v1/me/tracking/duty/stop')
      .set('Authorization', `Bearer ${engToken}`)
      .expect(200);

    const offList = await request(app)
      .get('/api/v1/employee-locations')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(offList.body.data.employees[0].status).toBe('OFF_DUTY');
    expect(offList.body.data.employees[0].location).toBeNull();

    // New point after duty stop is rejected
    const afterStopPts = await request(app)
      .post('/api/v1/me/tracking/points')
      .set('Authorization', `Bearer ${engToken}`)
      .send({
        points: [
          { clientPointId: 'p2', latitude: 23.03, longitude: 72.58, capturedAt: new Date().toISOString() },
        ],
      });
    expect(afterStopPts.body.data.rejectedCount).toBe(1);

    // 5. Admin opens history; a view log entry exists
    const histRes = await request(app)
      .get(`/api/v1/employee-locations/${eng.id}/history`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data.points.length).toBe(1);
    const logs = await LocationViewLog.countDocuments({ employeeId: eng._id, type: 'HISTORY' });
    expect(logs).toBe(1);

    // 6. Customer gets 403 on tracking APIs
    const custStatus = await request(app)
      .get('/api/v1/me/tracking/status')
      .set('Authorization', `Bearer ${custToken}`);
    expect(custStatus.status).toBe(403);

    const custAdmin = await request(app)
      .get('/api/v1/employee-locations')
      .set('Authorization', `Bearer ${custToken}`);
    expect(custAdmin.status).toBe(403);
  });
});
