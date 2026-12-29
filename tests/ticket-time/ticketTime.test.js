const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { env } = require('../../config/env');
const { ROLES, PERMISSIONS, USER_STATUS } = require('../../config/constants');
const User = require('../../models/User');
const { Complaint, COMPLAINT_STATUS } = require('../../models/Complaint');
const { ServiceCategory } = require('../../models/ServiceCategory');
const { formatAgeLabel, safeDiffMs, DAY_MS } = require('../../utils/duration');
const { computeTimeInfo } = require('../../services/ticketTime.service');
const { backfillTicketTimes } = require('../../scripts/backfill-ticket-times');
const app = require('../../server');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

afterEach(async () => {
  jest.useRealTimers();
  const collections = await mongoose.connection.db.collections();
  for (const col of collections) {
    await col.deleteMany({});
  }
});

async function createUser({ name, mobile, role, loginId, password, permissions = [] }) {
  const doc = {
    name,
    mobile,
    role,
    status: USER_STATUS.ACTIVE,
    permissions,
    loginMethod: 'PASSWORD',
  };
  if (loginId) doc.loginId = loginId;
  if (password) doc.passwordHash = await require('bcryptjs').hash(password, 4);
  return User.create(doc);
}

async function login(identifier, password) {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .set('X-Client-Type', 'mobile')
    .send({ identifier, password });
  return res.body.data.accessToken;
}

describe('Module 4.17 — Duration Utility Unit Tests', () => {
  test('23h59m yields ageDays 0; 24h yields ageDays 1', () => {
    const start = new Date('2026-01-01T00:00:00Z');
    const c1 = { createdAt: start, status: COMPLAINT_STATUS.NEW };
    const t1 = computeTimeInfo(c1, new Date(start.getTime() + DAY_MS - 60_000));
    expect(t1.ageDays).toBe(0);
    expect(t1.ageLabel).toBe('23h 59m');

    const t2 = computeTimeInfo(c1, new Date(start.getTime() + DAY_MS));
    expect(t2.ageDays).toBe(1);
    expect(t2.ageLabel).toBe('1d 0h');
  });

  test('missing or negative durations return null', () => {
    expect(safeDiffMs(null, new Date())).toBeNull();
    expect(safeDiffMs(new Date('2026-01-01T00:00:00Z'), new Date('2026-01-02T00:00:00Z'))).toBeNull();
    expect(formatAgeLabel(3 * DAY_MS + 4 * 3_600_000)).toBe('3d 4h');
    expect(formatAgeLabel(-100)).toBeNull();
  });
});

describe('Module 4.17 — E2E Ticket Time Tracking & Acceptance Flow', () => {
  test('full lifecycle with accept/visit, milestones, timeline, aging filters, report, and backfill', async () => {
    const admin = await createUser({
      name: 'Admin',
      mobile: '+919900000001',
      role: ROLES.ADMIN,
      loginId: 'admin417',
      password: 'Password123!',
      permissions: [
        PERMISSIONS.TASK_VIEW,
        PERMISSIONS.TASK_MANAGE,
        PERMISSIONS.COMPLAINT_VIEW,
        PERMISSIONS.COMPLAINT_MANAGE,
        PERMISSIONS.ASSIGNMENT_MANAGE,
      ],
    });
    const eng1 = await createUser({
      name: 'Eng One',
      mobile: '+919900000002',
      role: ROLES.ENGINEER,
      loginId: 'eng1',
      password: 'Password123!',
    });
    const eng2 = await createUser({
      name: 'Eng Two',
      mobile: '+919900000003',
      role: ROLES.ENGINEER,
      loginId: 'eng2',
      password: 'Password123!',
    });
    const customer = await createUser({
      name: 'Cust One',
      mobile: '+919900000004',
      role: ROLES.CUSTOMER,
      loginId: 'cust1',
      password: 'Password123!',
    });
    const cat = await ServiceCategory.create({ name: 'CCTV', color: '#112233', iconKey: 'cctv' });

    const adminToken = await login('admin417', 'Password123!');
    const eng1Token = await login('eng1', 'Password123!');
    const eng2Token = await login('eng2', 'Password123!');
    const custToken = await login('cust1', 'Password123!');

    // 1. Customer raises complaint
    const createRes = await request(app)
      .post('/api/v1/me/complaints')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        title: 'Camera offline',
        description: 'Main gate camera is not recording video since morning',
        location: { type: 'MANUAL', addressText: '123 MG Road, Ahmedabad', pincode: '380001' },
      });
    expect(createRes.status).toBe(201);
    const complaintId = createRes.body.data.complaint.id;
    expect(createRes.body.data.complaint.timeInfo.isOpen).toBe(true);
    expect(createRes.body.data.complaint.timeInfo.resolutionMs).toBeNull();

    // Update category for report breakdown
    await Complaint.updateOne({ _id: complaintId }, { $set: { serviceCategoryId: cat._id } });

    // 2. Admin assigns Eng One
    const assignRes = await request(app)
      .put(`/api/v1/complaints/${complaintId}/assignment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        engineerIds: [eng1.id],
        leadId: eng1.id,
        assignmentVersion: 0,
      });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.complaint.times.firstAssignedAt).toBeTruthy();

    // 3. Accept disabled by default => 403 FEATURE_DISABLED
    const acceptDisabled = await request(app)
      .post(`/api/v1/engineer/jobs/${complaintId}/accept`)
      .set('Authorization', `Bearer ${eng1Token}`);
    expect(acceptDisabled.status).toBe(403);
    expect(acceptDisabled.body.error.code).toBe('FEATURE_DISABLED');

    // Enable accept via fresh module load (env is frozen), reusing connected Mongoose models
    const prevEnvFlag = process.env.ENABLE_ENGINEER_ACCEPT;
    process.env.ENABLE_ENGINEER_ACCEPT = 'true';
    try {
      let enabledService;
      const connectedComplaintModule = require('../../models/Complaint');
      const connectedActivityModule = require('../../models/ComplaintActivity');
      jest.isolateModules(() => {
        jest.doMock('../../models/Complaint', () => connectedComplaintModule);
        jest.doMock('../../models/ComplaintActivity', () => connectedActivityModule);
        enabledService = require('../../services/engineerJob.service');
      });
      const acceptRes1 = await enabledService.acceptJob({
        actor: { id: eng1.id },
        complaintId,
      });
      expect(acceptRes1.acceptedAt).toBeTruthy();
      expect(acceptRes1.alreadyRecorded).toBe(false);

      // Idempotent accept returns original time
      const acceptRes2 = await enabledService.acceptJob({
        actor: { id: eng1.id },
        complaintId,
      });
      expect(acceptRes2.alreadyRecorded).toBe(true);
      expect(new Date(acceptRes2.acceptedAt).getTime()).toBe(
        new Date(acceptRes1.acceptedAt).getTime()
      );
    } finally {
      if (prevEnvFlag === undefined) delete process.env.ENABLE_ENGINEER_ACCEPT;
      else process.env.ENABLE_ENGINEER_ACCEPT = prevEnvFlag;
    }

    // 4. Changing lead clears acceptedAt
    const changeLeadRes = await request(app)
      .put(`/api/v1/complaints/${complaintId}/assignment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        engineerIds: [eng2.id],
        leadId: eng2.id,
        assignmentVersion: 1,
        reason: 'Lead engineer unavailable today',
      });
    expect(changeLeadRes.status).toBe(200);
    const afterLeadChange = await Complaint.findById(complaintId).lean();
    expect(afterLeadChange.times.acceptedAt).toBeNull();

    // 5. Engineer visits (idempotent)
    const visit1 = await request(app)
      .post(`/api/v1/engineer/jobs/${complaintId}/visit`)
      .set('Authorization', `Bearer ${eng2Token}`);
    expect(visit1.status).toBe(200);
    const visit2 = await request(app)
      .post(`/api/v1/engineer/jobs/${complaintId}/visit`)
      .set('Authorization', `Bearer ${eng2Token}`);
    expect(visit2.status).toBe(200);
    expect(visit2.body.data.alreadyRecorded).toBe(true);
    expect(visit2.body.data.visitedAt).toBe(visit1.body.data.visitedAt);

    // 6. Start & complete
    const startRes = await request(app)
      .post(`/api/v1/engineer/jobs/${complaintId}/start`)
      .set('Authorization', `Bearer ${eng2Token}`);
    expect(startRes.status).toBe(200);

    const completeRes = await request(app)
      .post(`/api/v1/engineer/jobs/${complaintId}/complete`)
      .set('Authorization', `Bearer ${eng2Token}`)
      .send({ workSummary: 'Replaced power adapter', actualMinutes: 30 });
    expect(completeRes.status).toBe(200);

    // 7. Customer simplified timeline hides internal notes / removed engineer names
    const custTimeline = await request(app)
      .get(`/api/v1/me/complaints/${complaintId}/timeline`)
      .set('Authorization', `Bearer ${custToken}`);
    expect(custTimeline.status).toBe(200);
    const types = custTimeline.body.data.timeline.map((e) => e.type);
    expect(types).toContain('CREATED');
    expect(types).toContain('VISITED');
    expect(types).toContain('COMPLETED');
    expect(types).not.toContain('ACCEPTED');
    expect(types).not.toContain('PRIORITY_CHANGED');

    // 8. Admin timeline & time report
    const adminTimeline = await request(app)
      .get(`/api/v1/tickets/${complaintId}/timeline`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminTimeline.status).toBe(200);
    expect(adminTimeline.body.data.timeline.length).toBeGreaterThanOrEqual(4);

    const reportRes = await request(app)
      .get('/api/v1/tickets/time-report')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.data.report.overall.count).toBe(1);
    expect(reportRes.body.data.report.byCategory[0].categoryName).toBe('CCTV');

    // 9. Aging summary & list
    const agingSummary = await request(app)
      .get('/api/v1/tickets/aging/summary?ageState=resolved')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(agingSummary.status).toBe(200);
    expect(agingSummary.body.data.summary.total).toBe(1);

    const agingList = await request(app)
      .get('/api/v1/tickets/aging?ageState=resolved&agePreset=0-1')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(agingList.status).toBe(200);
    expect(agingList.body.data.tickets.length).toBe(1);

    // 10. Backfill script is idempotent
    const bf1 = await backfillTicketTimes({ dryRun: false });
    expect(bf1.scanned).toBe(1);
    const bf2 = await backfillTicketTimes({ dryRun: false });
    expect(bf2.updated).toBe(0);
  });
});
