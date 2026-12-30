const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../../server');
const { ROLES, PERMISSIONS } = require('../../config/constants');
const User = require('../../models/User');
const Session = require('../../models/Session');
const { Complaint } = require('../../models/Complaint');
const { Feedback } = require('../../models/Feedback');
const { Sale } = require('../../models/Sale');
const { SalesActivity } = require('../../models/SalesActivity');
const { CustomerProfile } = require('../../models/CustomerProfile');
const { AttendanceSession } = require('../../models/AttendanceSession');
const { KraTemplate } = require('../../models/KraTemplate');
const { KraAssignment } = require('../../models/KraAssignment');
const { PerformanceReview } = require('../../models/PerformanceReview');
const { signAccessToken } = require('../../services/token.service');
const { getIstDateKey } = require('../../utils/dates');

let mongoServer;
let adminUser;
let engineerUser;
let salesUser;
let customerUser;
let adminToken;
let engineerToken;
let salesToken;

async function makeToken(user) {
  const familyId = `perf-fam-${user._id.toString()}`;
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
    KraTemplate.init(),
    KraAssignment.init(),
    PerformanceReview.init(),
  ]);

  adminUser = await User.create({
    name: 'Perf Admin',
    loginMethod: 'PASSWORD',
    loginId: 'perf_admin',
    mobile: '9700000001',
    email: 'perf_admin@araanto.test',
    role: ROLES.ADMIN,
    permissions: [PERMISSIONS.PERFORMANCE_VIEW, PERMISSIONS.PERFORMANCE_MANAGE],
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  engineerUser = await User.create({
    name: 'Perf Engineer',
    loginMethod: 'PASSWORD',
    loginId: 'perf_eng',
    mobile: '9700000002',
    email: 'perf_eng@araanto.test',
    role: ROLES.ENGINEER,
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  salesUser = await User.create({
    name: 'Perf Sales',
    loginMethod: 'PASSWORD',
    loginId: 'perf_sales',
    mobile: '9700000003',
    email: 'perf_sales@araanto.test',
    role: ROLES.SALES,
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  customerUser = await User.create({
    name: 'Perf Customer',
    loginMethod: 'OTP',
    mobile: '9700000004',
    email: 'perf_cust@araanto.test',
    role: ROLES.CUSTOMER,
    status: 'ACTIVE',
  });

  adminToken = await makeToken(adminUser);
  engineerToken = await makeToken(engineerUser);
  salesToken = await makeToken(salesUser);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Module 4.13 — KRA & Performance Management E2E', () => {
  const todayKey = getIstDateKey();
  const monthStart = `${todayKey.slice(0, 7)}-01`;
  let templateId;
  let assignmentId;
  let reviewId;

  test('1. Prepare fixtures & verify metrics match exactly', async () => {
    const now = new Date();
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const threeHoursAgo = new Date(now.getTime() - 3 * 60 * 60 * 1000);

    // Completed complaint for engineer
    const completed = await Complaint.create({
      complaintNo: 'CMP-PERF-1',
      customerId: customerUser._id,
      title: 'Fix Camera',
      status: 'COMPLETED',
      location: { type: 'MANUAL', addressText: 'Site 1' },
      createdAt: threeHoursAgo,
      assignment: {
        engineers: [{ engineerId: engineerUser._id, isLead: true, assignedAt: twoHoursAgo }],
      },
      service: { startedAt: twoHoursAgo, completedAt: now },
      times: { firstAssignedAt: twoHoursAgo, startedAt: twoHoursAgo, resolvedAt: now },
    });

    // Overdue open complaint for engineer
    await Complaint.create({
      complaintNo: 'CMP-PERF-2',
      customerId: customerUser._id,
      title: 'Pending Job',
      status: 'ASSIGNED',
      location: { type: 'MANUAL', addressText: 'Site 2' },
      assignment: {
        engineers: [{ engineerId: engineerUser._id, isLead: true, assignedAt: now }],
        scheduledStart: threeHoursAgo,
      },
    });

    // Feedback for engineer
    await Feedback.create({
      complaintId: completed._id,
      cycle: 1,
      customerId: customerUser._id,
      rating: 5,
      engineerIds: [engineerUser._id],
      createdAt: now,
    });

    // Approved attendance for engineer & sales
    await AttendanceSession.create({
      userId: engineerUser._id,
      roleSnapshot: ROLES.ENGINEER,
      workDate: todayKey,
      state: 'CLOSED',
      clockInAt: threeHoursAgo,
      clockOutAt: now,
      workedMinutes: 180,
      clockInApproval: { status: 'NOT_REQUIRED' },
      clockOutApproval: { status: 'NOT_REQUIRED' },
    });
    await AttendanceSession.create({
      userId: salesUser._id,
      roleSnapshot: ROLES.SALES,
      workDate: todayKey,
      state: 'CLOSED',
      clockInAt: threeHoursAgo,
      clockOutAt: now,
      workedMinutes: 120,
      clockInApproval: { status: 'APPROVED' },
      clockOutApproval: { status: 'APPROVED' },
    });

    // Sales fixtures
    await Sale.create({
      saleNo: 'SL-PERF-1',
      customerId: customerUser._id,
      salesPersonId: salesUser._id,
      saleDate: now,
      items: [{ itemName: 'Camera', quantity: 2, ratePaise: 50000, lineTotalPaise: 100000 }],
      subTotalPaise: 100000,
      discountTotalPaise: 0,
      totalPaise: 100000,
      status: 'SUBMITTED',
    });
    await CustomerProfile.create({
      userId: customerUser._id,
      companyName: 'Acme Corp',
      source: 'SALES',
      createdBy: salesUser._id,
    });
    await SalesActivity.create({
      salesPersonId: salesUser._id,
      customerId: customerUser._id,
      type: 'CALL',
      notes: 'Follow-up call',
      activityAt: now,
    });

    // Verify metrics list
    const mRes = await request(app)
      .get('/api/v1/performance/metrics')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(mRes.status).toBe(200);
    expect(mRes.body.data.metrics.length).toBeGreaterThanOrEqual(12);

    // Verify engineer metrics
    const engRes = await request(app)
      .get(`/api/v1/performance/employees/${engineerUser._id}?from=${monthStart}&to=${todayKey}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(engRes.status).toBe(200);
    const eMap = Object.fromEntries(engRes.body.data.metrics.map((m) => [m.key, m]));
    expect(eMap.completedTasks.value).toBe(1);
    expect(eMap.pendingTasks.value).toBe(1);
    expect(eMap.overdueTasks.value).toBe(1);
    expect(eMap.avgFeedbackRating.value).toBe(5);
    expect(eMap.avgFeedbackRating.sampleSize).toBe(1);
    expect(eMap.presentDays.value).toBe(1);
    expect(eMap.workedHours.value).toBe(3);

    // Verify sales metrics
    const salesRes = await request(app)
      .get(`/api/v1/performance/employees/${salesUser._id}?from=${monthStart}&to=${todayKey}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(salesRes.status).toBe(200);
    const sMap = Object.fromEntries(salesRes.body.data.metrics.map((m) => [m.key, m]));
    expect(sMap.salesCount.value).toBe(1);
    expect(sMap.salesValuePaise.value).toBe(100000);
    expect(sMap.newCustomers.value).toBe(1);
    expect(sMap.salesActivities.value).toBe(1);
    expect(sMap.presentDays.value).toBe(1);
    expect(sMap.workedHours.value).toBe(2);

    // Activity drill-down matches count
    const actRes = await request(app)
      .get(`/api/v1/performance/employees/${engineerUser._id}/activity?type=tasks&from=${monthStart}&to=${todayKey}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(actRes.status).toBe(200);
    expect(actRes.body.meta.total).toBe(2);
  });

  test('2. Admin creates KRA template, validates role metrics, and assigns immutable copy', async () => {
    // Reject wrong-role metric
    const bad = await request(app)
      .post('/api/v1/kra-templates')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Bad Eng Template',
        role: ROLES.ENGINEER,
        items: [{ title: 'Sales target', metricKey: 'salesCount', targetValue: 5 }],
      });
    expect(bad.status).toBe(422);

    // Create valid template
    const tpl = await request(app)
      .post('/api/v1/kra-templates')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Engineer Monthly KRA',
        role: ROLES.ENGINEER,
        items: [
          {
            title: 'Monthly Completed Tasks',
            metricKey: 'completedTasks',
            targetValue: 4,
            period: 'MONTHLY',
            weightPercent: 60,
          },
          {
            title: 'Teamwork',
            period: 'MONTHLY',
            weightPercent: 40,
          },
        ],
      });
    expect(tpl.status).toBe(201);
    templateId = tpl.body.data.template._id;

    // Assign to engineer
    const assign = await request(app)
      .post('/api/v1/kra-assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        userId: engineerUser._id,
        templateId,
        periodStart: monthStart,
        periodEnd: todayKey,
      });
    expect(assign.status).toBe(201);
    assignmentId = assign.body.data.assignment._id;

    // Edit template target later -> assignment copy must NOT change
    await request(app)
      .patch(`/api/v1/kra-templates/${templateId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [
          { title: 'Monthly Completed Tasks', metricKey: 'completedTasks', targetValue: 20, weightPercent: 100 },
        ],
      });

    const savedAssign = await KraAssignment.findById(assignmentId).lean();
    expect(savedAssign.items[0].targetValue).toBe(4);
  });

  test('3. Draft review -> Publish freezes snapshot -> Revision keeps previous snapshot', async () => {
    const createRes = await request(app)
      .post('/api/v1/performance-reviews')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        userId: engineerUser._id,
        periodStart: monthStart,
        periodEnd: todayKey,
        assignmentId,
        strengths: 'Punctual and reliable',
      });
    expect(createRes.status).toBe(201);
    reviewId = createRes.body.data.review._id;

    // Publish review
    const pubRes = await request(app)
      .post(`/api/v1/performance-reviews/${reviewId}/publish`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.review.status).toBe('PUBLISHED');
    const frozenCompleted = pubRes.body.data.review.snapshot.find((m) => m.key === 'completedTasks');
    expect(frozenCompleted.value).toBe(1);
    expect(frozenCompleted.target).toBe(4);
    expect(frozenCompleted.achievement).toBe(25);

    // Editing a published review is locked
    const editLocked = await request(app)
      .patch(`/api/v1/performance-reviews/${reviewId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ strengths: 'Changed' });
    expect(editLocked.status).toBe(409);
    expect(editLocked.body.error.code).toBe('REVIEW_LOCKED');

    // Add a new completed task AFTER publish -> published snapshot must stay 1
    await Complaint.create({
      complaintNo: 'CMP-PERF-3',
      customerId: customerUser._id,
      title: 'Post-publish fix',
      status: 'COMPLETED',
      location: { type: 'MANUAL', addressText: 'Site 3' },
      assignment: {
        engineers: [{ engineerId: engineerUser._id, isLead: true, assignedAt: new Date() }],
      },
      times: { resolvedAt: new Date() },
    });

    const getPublished = await request(app)
      .get(`/api/v1/performance-reviews/${reviewId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(getPublished.status).toBe(200);
    expect(getPublished.body.data.review.snapshot.find((m) => m.key === 'completedTasks').value).toBe(1);

    // Revise review -> keeps previous snapshot (1) inside revisions[], updates current to 2
    const revRes = await request(app)
      .post(`/api/v1/performance-reviews/${reviewId}/revise`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Included late-synced ticket completion' });
    expect(revRes.status).toBe(200);
    expect(revRes.body.data.review.revisions.length).toBe(1);
    expect(
      revRes.body.data.review.revisions[0].snapshot.find((m) => m.key === 'completedTasks').value
    ).toBe(1);
    expect(
      revRes.body.data.review.snapshot.find((m) => m.key === 'completedTasks').value
    ).toBe(2);
  });

  test('4. Employee cannot view other employees data and self-view is gated by flag', async () => {
    const otherRes = await request(app)
      .get(`/api/v1/performance/employees/${salesUser._id}`)
      .set('Authorization', `Bearer ${engineerToken}`);
    expect(otherRes.status).toBe(403);

    const selfPerf = await request(app)
      .get('/api/v1/me/performance')
      .set('Authorization', `Bearer ${engineerToken}`);
    expect(selfPerf.status).toBe(403);
    expect(selfPerf.body.error.code).toBe('FEATURE_DISABLED');

    const selfReviews = await request(app)
      .get('/api/v1/me/performance-reviews')
      .set('Authorization', `Bearer ${engineerToken}`);
    expect(selfReviews.status).toBe(403);
    expect(selfReviews.body.error.code).toBe('FEATURE_DISABLED');
  });
});
