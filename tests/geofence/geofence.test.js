const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../../server');
const { ROLES, PERMISSIONS } = require('../../config/constants');
const User = require('../../models/User');
const Session = require('../../models/Session');
const { Geofence } = require('../../models/Geofence');
const { GeofenceState } = require('../../models/GeofenceState');
const { GeofenceEvent } = require('../../models/GeofenceEvent');
const { DutySession } = require('../../models/DutySession');
const { EmployeeLastLocation } = require('../../models/EmployeeLastLocation');
const { TrackingConsent } = require('../../models/TrackingConsent');
const { Complaint } = require('../../models/Complaint');
const Notification = require('../../models/Notification');
const { signAccessToken } = require('../../services/token.service');
const { evaluatePoints } = require('../../services/geofenceEvaluator.service');

let mongoServer;
let adminUser;
let salesUser;
let engUser;
let custUser;
let adminToken;
let salesToken;
let engToken;

async function makeToken(user) {
  const familyId = `gf-fam-${user._id.toString()}`;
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
  await Promise.all([
    User.init(),
    Geofence.init(),
    GeofenceState.init(),
    GeofenceEvent.init(),
    DutySession.init(),
    EmployeeLastLocation.init(),
    TrackingConsent.init(),
  ]);

  adminUser = await User.create({
    name: 'GF Admin',
    loginMethod: 'PASSWORD',
    loginId: 'gf_admin',
    mobile: '9400000001',
    email: 'gf_admin@araanto.test',
    role: ROLES.ADMIN,
    permissions: [PERMISSIONS.LOCATION_VIEW, PERMISSIONS.GEOFENCE_MANAGE],
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  salesUser = await User.create({
    name: 'GF Sales',
    loginMethod: 'PASSWORD',
    loginId: 'gf_sales',
    mobile: '9400000002',
    email: 'gf_sales@araanto.test',
    role: ROLES.SALES,
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  engUser = await User.create({
    name: 'GF Engineer',
    loginMethod: 'PASSWORD',
    loginId: 'gf_eng',
    mobile: '9400000003',
    email: 'gf_eng@araanto.test',
    role: ROLES.ENGINEER,
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  custUser = await User.create({
    name: 'GF Customer',
    loginMethod: 'OTP',
    mobile: '9400000004',
    email: 'gf_cust@araanto.test',
    role: ROLES.CUSTOMER,
    status: 'ACTIVE',
  });

  adminToken = await makeToken(adminUser);
  salesToken = await makeToken(salesUser);
  engToken = await makeToken(engUser);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Module 4.26 — Geofencing & Area Monitoring E2E', () => {
  let homeFenceId;
  let areaFenceId;
  let jobId;

  test('1. Rejects (0,0), creates HOME_BASE & AREA fences, Sales acknowledges', async () => {
    const zero = await request(app)
      .post('/api/v1/geofences')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Bad', type: 'AREA', latitude: 0, longitude: 0, radiusMeters: 500 });
    expect(zero.status).toBe(422);

    const home = await request(app)
      .post('/api/v1/geofences')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Sales Home Base',
        type: 'HOME_BASE',
        latitude: 23.0225,
        longitude: 72.5714,
        radiusMeters: 200,
        userId: salesUser._id,
        alertOnEnter: true,
        alertRecipientIds: [adminUser._id],
      });
    expect(home.status).toBe(201);
    homeFenceId = home.body.data.geofence._id;

    const area = await request(app)
      .post('/api/v1/geofences')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Central Zone',
        type: 'AREA',
        latitude: 23.03,
        longitude: 72.58,
        radiusMeters: 3000,
        areaCode: 'CENTRAL',
      });
    expect(area.status).toBe(201);
    areaFenceId = area.body.data.geofence._id;

    const ack = await request(app)
      .post(`/api/v1/me/geofences/${homeFenceId}/acknowledge`)
      .set('Authorization', `Bearer ${salesToken}`);
    expect(ack.status).toBe(200);
    expect(ack.body.data.geofence.acknowledgedVersion).toBe(1);
  });

  test('2. Confirm points (2) required for ENTER, jitter ignored, EXIT after buffer, alert flag off sends nothing', async () => {
    const t0 = new Date();
    // 1st point inside -> no event
    const r1 = await evaluatePoints(
      salesUser._id,
      [{ latitude: 23.0225, longitude: 72.5714, accuracy: 20, isMocked: false, capturedAt: new Date(t0.getTime() - 10000) }],
      t0
    );
    expect(r1.eventsCreated).toBe(0);

    // 2nd point inside -> ENTER event recorded on both overlapping fences (HOME_BASE + AREA); alert flag is false by default so alertsSent = 0
    const r2 = await evaluatePoints(
      salesUser._id,
      [{ latitude: 23.02255, longitude: 72.57145, accuracy: 20, isMocked: false, capturedAt: new Date(t0.getTime() - 8000) }],
      t0
    );
    expect(r2.eventsCreated).toBe(2);
    expect(r2.alertsSent).toBe(0);
    expect(await Notification.countDocuments({ userId: adminUser._id })).toBe(0);
    expect(await GeofenceEvent.countDocuments({ userId: salesUser._id, geofenceId: homeFenceId, type: 'ENTER' })).toBe(1);

    // Jitter at edge (inside radius + buffer ~220m) -> no EXIT event on HOME_BASE
    await evaluatePoints(
      salesUser._id,
      [
        { latitude: 23.0244, longitude: 72.5714, accuracy: 20, isMocked: false, capturedAt: new Date(t0.getTime() - 6000) },
        { latitude: 23.0244, longitude: 72.5714, accuracy: 20, isMocked: false, capturedAt: new Date(t0.getTime() - 4000) },
      ],
      t0
    );
    expect(await GeofenceEvent.countDocuments({ userId: salesUser._id, geofenceId: homeFenceId, type: 'EXIT' })).toBe(0);

    // Clearly outside (2 consecutive points) -> EXIT event on HOME_BASE
    await evaluatePoints(
      salesUser._id,
      [
        { latitude: 23.05, longitude: 72.6, accuracy: 20, isMocked: false, capturedAt: new Date(t0.getTime() - 2000) },
        { latitude: 23.05, longitude: 72.6, accuracy: 20, isMocked: false, capturedAt: t0 },
      ],
      t0
    );
    expect(await GeofenceEvent.countDocuments({ userId: salesUser._id, geofenceId: homeFenceId, type: 'EXIT' })).toBe(1);

    const eventsRes = await request(app)
      .get(`/api/v1/me/geofence-events?geofenceId=${homeFenceId}`)
      .set('Authorization', `Bearer ${salesToken}`);
    expect(eventsRes.status).toBe(200);
    expect(eventsRes.body.data.items.length).toBe(2);
  });

  test('3. Engineer job distance works on-duty and returns OFF_DUTY when off-duty', async () => {
    const job = await Complaint.create({
      complaintNo: 'CMP-GF-1',
      customerId: custUser._id,
      title: 'Site Visit',
      status: 'ASSIGNED',
      location: { type: 'MANUAL', addressText: 'CENTRAL site', latitude: 23.03, longitude: 72.58 },
      assignment: { engineers: [{ engineerId: engUser._id, isLead: true }] },
    });
    jobId = job._id;

    // Off duty -> null with OFF_DUTY
    const offRes = await request(app)
      .get(`/api/v1/engineer/jobs/${jobId}/distance`)
      .set('Authorization', `Bearer ${engToken}`);
    expect(offRes.status).toBe(200);
    expect(offRes.body.data.distanceKm).toBeNull();
    expect(offRes.body.data.reason).toBe('OFF_DUTY');

    // On duty with fresh location -> approximate distance returned
    await DutySession.create({ userId: engUser._id, startedAt: new Date() });
    await EmployeeLastLocation.create({
      userId: engUser._id,
      geo: { type: 'Point', coordinates: [72.5714, 23.0225] },
      accuracy: 20,
      capturedAt: new Date(),
      permissionStatus: 'GRANTED_WHILE_USING',
    });

    const onRes = await request(app)
      .get(`/api/v1/engineer/jobs/${jobId}/distance`)
      .set('Authorization', `Bearer ${engToken}`);
    expect(onRes.status).toBe(200);
    expect(onRes.body.data.distanceKm).toBeGreaterThan(0);
    expect(onRes.body.data.approximate).toBe(true);

    // Nearby jobs, area monitor, permissions overview
    const nearbyRes = await request(app)
      .get('/api/v1/engineer/jobs/nearby')
      .set('Authorization', `Bearer ${engToken}`);
    expect(nearbyRes.status).toBe(200);
    expect(nearbyRes.body.data.items.length).toBe(1);

    const monitorRes = await request(app)
      .get('/api/v1/area-monitor')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(monitorRes.status).toBe(200);
    expect(monitorRes.body.data.items.find((i) => i.geofenceId === areaFenceId).liveOnDutyStaff).toBe(1);

    const permRes = await request(app)
      .get('/api/v1/employee-locations/permissions')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(permRes.status).toBe(200);
    expect(permRes.body.data.items.length).toBe(1);
  });
});
