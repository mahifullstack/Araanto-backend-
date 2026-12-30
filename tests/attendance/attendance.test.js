const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../../server');
const { ROLES, PERMISSIONS } = require('../../config/constants');
const User = require('../../models/User');
const Session = require('../../models/Session');
const { AttendanceSession } = require('../../models/AttendanceSession');
const { RegularisationRequest } = require('../../models/RegularisationRequest');
const { OfficeLocation } = require('../../models/OfficeLocation');
const { TrackingConsent } = require('../../models/TrackingConsent');
const { DutySession } = require('../../models/DutySession');
const { signAccessToken } = require('../../services/token.service');
const { getIstDateKey } = require('../../utils/dates');
const workingHoursService = require('../../services/workingHours.service');
const attendanceApprovalService = require('../../services/attendanceApproval.service');

let mongoServer;
let adminUser;
let engineerUser;
let salesUser;
let adminToken;
let engineerToken;
let salesToken;

async function makeToken(user) {
  const familyId = `test-family-${user._id.toString()}`;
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
    AttendanceSession.init(),
    RegularisationRequest.init(),
    OfficeLocation.init(),
    TrackingConsent.init(),
    DutySession.init(),
  ]);

  adminUser = await User.create({
    name: 'Admin User',
    loginMethod: 'PASSWORD',
    loginId: 'att_admin',
    mobile: '9800000001',
    email: 'att_admin@araanto.test',
    role: ROLES.ADMIN,
    permissions: [PERMISSIONS.ATTENDANCE_VIEW, PERMISSIONS.ATTENDANCE_APPROVE],
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  engineerUser = await User.create({
    name: 'Engineer User',
    loginMethod: 'PASSWORD',
    loginId: 'att_eng',
    mobile: '9800000002',
    email: 'att_eng@araanto.test',
    role: ROLES.ENGINEER,
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  salesUser = await User.create({
    name: 'Sales User',
    loginMethod: 'PASSWORD',
    loginId: 'att_sales',
    mobile: '9800000003',
    email: 'att_sales@araanto.test',
    role: ROLES.SALES,
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  adminToken = await makeToken(adminUser);
  engineerToken = await makeToken(engineerUser);
  salesToken = await makeToken(salesUser);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Module 4.12 — Attendance Management E2E', () => {
  let officeId;
  let engSession1Id;
  let salesSessionId;
  let incompleteSessionId;
  let regRequestId;
  const todayKey = getIstDateKey();

  test('Admin creates office location', async () => {
    const res = await request(app)
      .post('/api/v1/office-locations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'HQ Office',
        address: 'Ahmedabad',
        lat: 23.0225,
        lng: 72.5714,
        radiusMeters: 150,
      });
    expect(res.status).toBe(201);
    expect(res.body.data.office.radiusMeters).toBe(150);
    officeId = res.body.data.office._id;
  });

  test('Engineer clocks in IN_OFFICE with no approval required and idempotency works', async () => {
    // Give engineer consent so optional 4.11 DutySession link is exercised
    await TrackingConsent.create({
      userId: engineerUser._id,
      version: 1,
      accepted: true,
      acceptedAt: new Date(),
    });

    const first = await request(app)
      .post('/api/v1/me/attendance/clock-in')
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({
        location: { lat: 23.0226, lng: 72.5715, accuracyMeters: 15 },
        note: 'Starting shift',
        clientRequestId: 'eng-in-1',
      });
    expect(first.status).toBe(201);
    expect(first.body.data.session.clockInPresence).toBe('IN_OFFICE');
    expect(first.body.data.session.clockInOfficeId).toBe(officeId);
    expect(first.body.data.session.clockInApproval.status).toBe('NOT_REQUIRED');
    expect(first.body.data.session.dutySessionId).toBeTruthy();
    engSession1Id = first.body.data.session._id;

    // Idempotent retry
    const retry = await request(app)
      .post('/api/v1/me/attendance/clock-in')
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({ clientRequestId: 'eng-in-1' });
    expect(retry.status).toBe(200);
    expect(retry.body.data.idempotent).toBe(true);
    expect(retry.body.data.session._id).toBe(engSession1Id);

    // Duplicate clock-in without same clientRequestId
    const dup = await request(app)
      .post('/api/v1/me/attendance/clock-in')
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({ note: 'Again' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('ALREADY_CLOCKED_IN');
  });

  test('Engineer clocks out and workedMinutes are calculated accurately', async () => {
    const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60 * 1000);
    await AttendanceSession.updateOne(
      { _id: engSession1Id },
      { $set: { clockInAt: fourHoursAgo } }
    );

    const out = await request(app)
      .post('/api/v1/me/attendance/clock-out')
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({
        location: { lat: 23.0225, lng: 72.5714, accuracyMeters: 10 },
        note: 'Done',
      });
    expect(out.status).toBe(200);
    expect(out.body.data.session.state).toBe('CLOSED');
    expect(out.body.data.session.clockOutApproval.status).toBe('NOT_REQUIRED');
    expect(out.body.data.session.workedMinutes).toBeGreaterThanOrEqual(239);
    expect(out.body.data.session.workedMinutes).toBeLessThanOrEqual(241);

    // Linked duty session should be ended
    const duty = await DutySession.findById(out.body.data.session.dutySessionId).lean();
    expect(duty.endedAt).toBeTruthy();
  });

  test('Poor accuracy or mocked GPS resolves to UNKNOWN presence', async () => {
    const mocked = await request(app)
      .post('/api/v1/me/attendance/clock-in')
      .set('Authorization', `Bearer ${salesToken}`)
      .send({
        location: { lat: 23.0225, lng: 72.5714, accuracyMeters: 10, isMocked: true },
      });
    expect(mocked.status).toBe(201);
    expect(mocked.body.data.session.clockInPresence).toBe('UNKNOWN');
    expect(mocked.body.data.session.clockInApproval.status).toBe('PENDING');
    salesSessionId = mocked.body.data.session._id;
  });

  test('Self-approval is denied and Admin approves Sales IN/OUT punches', async () => {
    // Route-level guard blocks Sales from admin approval endpoint
    const selfRoute = await request(app)
      .post(`/api/v1/attendance/${salesSessionId}/approve`)
      .set('Authorization', `Bearer ${salesToken}`)
      .send({ punch: 'IN', decision: 'APPROVED' });
    expect(selfRoute.status).toBe(403);

    // Service-level guard blocks self-approval even if actor had permission
    await expect(
      attendanceApprovalService.decide({
        sessionId: salesSessionId,
        punch: 'IN',
        decision: 'APPROVED',
        actorId: salesUser._id,
      })
    ).rejects.toMatchObject({ statusCode: 403, code: 'SELF_APPROVAL_DENIED' });

    // Admin approves IN
    const approveIn = await request(app)
      .post(`/api/v1/attendance/${salesSessionId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ punch: 'IN', decision: 'APPROVED', remarks: 'Verified' });
    expect(approveIn.status).toBe(200);
    expect(approveIn.body.data.session.clockInApproval.status).toBe('APPROVED');

    // Duplicate approve rejected
    const dupApprove = await request(app)
      .post(`/api/v1/attendance/${salesSessionId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ punch: 'IN', decision: 'REJECTED' });
    expect(dupApprove.status).toBe(409);
    expect(dupApprove.body.error.code).toBe('ALREADY_DECIDED');

    // Sales clocks out on field (away from office)
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    await AttendanceSession.updateOne(
      { _id: salesSessionId },
      { $set: { clockInAt: twoHoursAgo } }
    );
    const out = await request(app)
      .post('/api/v1/me/attendance/clock-out')
      .set('Authorization', `Bearer ${salesToken}`)
      .send({
        location: { lat: 23.1, lng: 72.6, accuracyMeters: 20 },
      });
    expect(out.status).toBe(200);
    expect(out.body.data.session.clockOutPresence).toBe('ON_FIELD');
    expect(out.body.data.session.clockOutApproval.status).toBe('PENDING');

    // Admin approves OUT
    const approveOut = await request(app)
      .post(`/api/v1/attendance/${salesSessionId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ punch: 'OUT', decision: 'APPROVED', remarks: 'OK' });
    expect(approveOut.status).toBe(200);
    expect(approveOut.body.data.session.clockOutApproval.status).toBe('APPROVED');
  });

  test('Open session exceeding MAX_SESSION_HOURS becomes INCOMPLETE automatically', async () => {
    const start = await request(app)
      .post('/api/v1/me/attendance/clock-in')
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({ note: 'Forgot to clock out' });
    expect(start.status).toBe(201);
    incompleteSessionId = start.body.data.session._id;

    const seventeenHoursAgo = new Date(Date.now() - 17 * 60 * 60 * 1000);
    await AttendanceSession.updateOne(
      { _id: incompleteSessionId },
      { $set: { clockInAt: seventeenHoursAgo } }
    );

    const todayRes = await request(app)
      .get('/api/v1/me/attendance/today')
      .set('Authorization', `Bearer ${engineerToken}`);
    expect(todayRes.status).toBe(200);
    expect(todayRes.body.data.isClockedIn).toBe(false);

    const stale = await AttendanceSession.findById(incompleteSessionId).lean();
    expect(stale.state).toBe('INCOMPLETE');
  });

  test('Regularisation request approval updates session and preserves original in audit', async () => {
    const orig = await AttendanceSession.findById(incompleteSessionId).lean();
    const reqOutTime = new Date(orig.clockInAt.getTime() + 3 * 60 * 60 * 1000);

    const createRes = await request(app)
      .post('/api/v1/me/regularisations')
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({
        workDate: todayKey,
        sessionId: incompleteSessionId,
        type: 'MISSED_CLOCK_OUT',
        requestedClockOutAt: reqOutTime.toISOString(),
        reason: 'Phone battery died before clocking out',
      });
    expect(createRes.status).toBe(201);
    regRequestId = createRes.body.data.request._id;

    const decideRes = await request(app)
      .post(`/api/v1/regularisations/${regRequestId}/decide`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED', remarks: 'Confirmed with manager' });
    expect(decideRes.status).toBe(200);
    expect(decideRes.body.data.request.status).toBe('APPROVED');

    const updated = await AttendanceSession.findById(incompleteSessionId).lean();
    expect(updated.state).toBe('REGULARISED');
    expect(updated.workedMinutes).toBe(180);
    const regAudit = updated.audit.find((a) => a.action === 'REGULARISED');
    expect(regAudit).toBeTruthy();
    expect(regAudit.before.state).toBe('INCOMPLETE');
  });

  test('Working hours summary, getApprovedAttendance contract, presence, and CSV export work', async () => {
    const summaryRes = await request(app)
      .get(`/api/v1/attendance/users/${engineerUser._id}/summary?from=${todayKey}&to=${todayKey}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.summary.totalSessions).toBe(2);
    expect(summaryRes.body.data.summary.approvedWorkedMinutes).toBeGreaterThanOrEqual(419);

    // Module 4.24 integration contract
    const contract = await workingHoursService.getApprovedAttendance(
      engineerUser._id,
      todayKey,
      todayKey
    );
    expect(contract.totalDays).toBe(1);
    expect(contract.totalWorkedMinutes).toBeGreaterThanOrEqual(419);

    const presenceRes = await request(app)
      .get(`/api/v1/attendance/presence?date=${todayKey}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(presenceRes.status).toBe(200);
    expect(presenceRes.body.data.totalSessions).toBe(3);

    const csvRes = await request(app)
      .get(`/api/v1/attendance/export?date=${todayKey}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('Engineer User');
  });
});
