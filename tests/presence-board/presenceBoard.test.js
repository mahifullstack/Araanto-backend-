const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../../server');
const { ROLES, PERMISSIONS } = require('../../config/constants');
const User = require('../../models/User');
const Session = require('../../models/Session');
const { OfficeLocation } = require('../../models/OfficeLocation');
const { AttendanceSession } = require('../../models/AttendanceSession');
const { signAccessToken } = require('../../services/token.service');
const { getIstDateKey } = require('../../utils/dates');

let mongoServer;
let adminToken;
let engToken;
let customerToken;
let engUser;

async function makeToken(user) {
  const familyId = `pb-fam-${user._id.toString()}`;
  await Session.create({
    userId: user._id,
    familyId,
    tokenHash: `hash-${familyId}`,
    clientType: 'mobile',
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  return signAccessToken(user, familyId);
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([User.init(), OfficeLocation.init(), AttendanceSession.init()]);

  const admin = await User.create({
    name: 'PB Admin',
    loginMethod: 'PASSWORD',
    loginId: 'pb_admin',
    mobile: '9500000001',
    email: 'pb_admin@araanto.test',
    role: ROLES.ADMIN,
    permissions: [PERMISSIONS.ATTENDANCE_VIEW, PERMISSIONS.ATTENDANCE_APPROVE],
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  engUser = await User.create({
    name: 'PB Engineer',
    loginMethod: 'PASSWORD',
    loginId: 'pb_eng',
    mobile: '9500000002',
    email: 'pb_eng@araanto.test',
    role: ROLES.ENGINEER,
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  const customer = await User.create({
    name: 'PB Customer',
    loginMethod: 'OTP',
    mobile: '9500000003',
    email: 'pb_cust@araanto.test',
    role: ROLES.CUSTOMER,
    status: 'ACTIVE',
  });

  await OfficeLocation.create({
    name: 'Main HQ',
    geo: { type: 'Point', coordinates: [72.5714, 23.0225] },
    radiusMeters: 200,
    isActive: true,
  });

  adminToken = await makeToken(admin);
  engToken = await makeToken(engUser);
  customerToken = await makeToken(customer);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Module 4.25 — Master Clock, Widget & Presence Board E2E', () => {
  const todayKey = getIstDateKey();

  test('Full Section 11 flow: clock, widget ETag/304, clock-in/out, board, hours, customer 403', async () => {
    // Server time
    const nowRes = await request(app)
      .get('/api/v1/clock/now')
      .set('Authorization', `Bearer ${engToken}`);
    expect(nowRes.status).toBe(200);
    expect(nowRes.body.data.istDate).toBe(todayKey);

    // 1. Widget initially NOT_CLOCKED_IN with ETag
    const w1 = await request(app)
      .get('/api/v1/me/widgets/attendance')
      .set('Authorization', `Bearer ${engToken}`);
    expect(w1.status).toBe(200);
    expect(w1.body.data.status).toBe('NOT_CLOCKED_IN');
    expect(w1.body.data.canClockIn).toBe(true);
    expect(w1.headers.etag).toBeTruthy();

    // 304 Not Modified on matching ETag
    const w304 = await request(app)
      .get('/api/v1/me/widgets/attendance')
      .set('Authorization', `Bearer ${engToken}`)
      .set('If-None-Match', w1.headers.etag);
    expect(w304.status).toBe(304);

    // 2. Engineer clocks in near office
    const cin = await request(app)
      .post('/api/v1/me/attendance/clock-in')
      .set('Authorization', `Bearer ${engToken}`)
      .send({ location: { lat: 23.0225, lng: 72.5714, accuracyMeters: 15 } });
    expect(cin.status).toBe(201);

    // Backdate clockInAt by 60 min so duration is clearly > 0
    await AttendanceSession.updateOne(
      { _id: cin.body.data.session._id },
      { $set: { clockInAt: new Date(Date.now() - 60 * 60 * 1000) } }
    );

    const w2 = await request(app)
      .get('/api/v1/me/widgets/attendance')
      .set('Authorization', `Bearer ${engToken}`);
    expect(w2.status).toBe(200);
    expect(w2.body.data.status).toBe('CLOCKED_IN');
    expect(w2.body.data.todayWorkedMinutes).toBeGreaterThanOrEqual(59);

    // 3. Admin board shows IN_OFFICE and totals match
    const board = await request(app)
      .get(`/api/v1/presence/board?date=${todayKey}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(board.status).toBe(200);
    expect(board.body.data.items[0].presence).toBe('IN_OFFICE');
    expect(board.body.data.totals.byPresence.IN_OFFICE).toBe(1);

    const totals = await request(app)
      .get(`/api/v1/presence/totals?date=${todayKey}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(totals.status).toBe(200);
    expect(totals.body.data.byPresence.IN_OFFICE).toBe(1);

    // 4. Engineer clocks out
    const cout = await request(app)
      .post('/api/v1/me/attendance/clock-out')
      .set('Authorization', `Bearer ${engToken}`)
      .send({ location: { lat: 23.0225, lng: 72.5714, accuracyMeters: 15 } });
    expect(cout.status).toBe(200);

    const w3 = await request(app)
      .get('/api/v1/me/widgets/attendance')
      .set('Authorization', `Bearer ${engToken}`);
    expect(w3.status).toBe(200);
    expect(w3.body.data.status).toBe('CLOCKED_OUT');

    // 5. Day, week, and month summaries match
    const [dayRes, weekRes, monthRes] = await Promise.all([
      request(app)
        .get(`/api/v1/presence/hours?period=day&date=${todayKey}`)
        .set('Authorization', `Bearer ${adminToken}`),
      request(app)
        .get(`/api/v1/presence/hours?period=week&date=${todayKey}`)
        .set('Authorization', `Bearer ${adminToken}`),
      request(app)
        .get(`/api/v1/presence/hours?period=month&date=${todayKey}`)
        .set('Authorization', `Bearer ${adminToken}`),
    ]);
    expect(dayRes.status).toBe(200);
    expect(weekRes.status).toBe(200);
    expect(monthRes.status).toBe(200);
    const dayMin = dayRes.body.data.items[0].approvedMinutes;
    expect(dayMin).toBeGreaterThanOrEqual(59);
    expect(weekRes.body.data.items[0].approvedMinutes).toBe(dayMin);
    expect(monthRes.body.data.items[0].approvedMinutes).toBe(dayMin);

    const csvRes = await request(app)
      .get(`/api/v1/presence/hours/export?period=month&date=${todayKey}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');

    // 6. Customer gets 403
    const custWidget = await request(app)
      .get('/api/v1/me/widgets/attendance')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custWidget.status).toBe(403);

    const custBoard = await request(app)
      .get('/api/v1/presence/board')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custBoard.status).toBe(403);
  });
});
