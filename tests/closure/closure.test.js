const request = require('supertest');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { ROLES, PERMISSIONS, USER_STATUS } = require('../../config/constants');
const User = require('../../models/User');
const { Complaint, COMPLAINT_STATUS } = require('../../models/Complaint');
const { Feedback } = require('../../models/Feedback');
const { ServiceCategory } = require('../../models/ServiceCategory');
const { evaluateClosurePolicy } = require('../../services/closurePolicy.service');
const app = require('../../server');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Feedback.init();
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

describe('Module 4.18 — Closure Policy Unit Tests', () => {
  const baseTicket = {
    status: COMPLAINT_STATUS.COMPLETED,
    customerId: 'cust-1',
    adminClosureRequired: false,
    assetId: null,
  };

  test('engineer can never close', () => {
    const res = evaluateClosurePolicy(baseTicket, { id: 'eng-1', role: ROLES.ENGINEER });
    expect(res.canClose).toBe(false);
    expect(res.closeBlockedReason).toBe('ENGINEER_CANNOT_CLOSE');
  });

  test('customer can close own eligible COMPLETED ticket', () => {
    const res = evaluateClosurePolicy(baseTicket, { id: 'cust-1', role: ROLES.CUSTOMER });
    expect(res.canClose).toBe(true);
    expect(res.closeBlockedReason).toBeNull();
  });

  test('customer blocked when adminClosureRequired or assetId present', () => {
    const r1 = evaluateClosurePolicy(
      { ...baseTicket, adminClosureRequired: true },
      { id: 'cust-1', role: ROLES.CUSTOMER }
    );
    expect(r1.canClose).toBe(false);
    expect(r1.closeBlockedReason).toBe('ADMIN_CLOSURE_REQUIRED');

    const r2 = evaluateClosurePolicy(
      { ...baseTicket, assetId: new mongoose.Types.ObjectId() },
      { id: 'cust-1', role: ROLES.CUSTOMER }
    );
    expect(r2.canClose).toBe(false);
    expect(r2.closeBlockedReason).toBe('ASSET_REQUIRES_ADMIN_CLOSURE');
  });

  test('admin requires ticket.close permission and COMPLETED status', () => {
    const r1 = evaluateClosurePolicy(baseTicket, {
      id: 'adm-1',
      role: ROLES.ADMIN,
      permissions: [PERMISSIONS.TICKET_CLOSE],
    });
    expect(r1.canClose).toBe(true);

    const r2 = evaluateClosurePolicy(baseTicket, {
      id: 'adm-1',
      role: ROLES.ADMIN,
      permissions: [],
    });
    expect(r2.canClose).toBe(false);
    expect(r2.closeBlockedReason).toBe('FORBIDDEN');

    const r3 = evaluateClosurePolicy(
      { ...baseTicket, status: COMPLAINT_STATUS.IN_PROGRESS },
      { id: 'adm-1', role: ROLES.ADMIN, permissions: [PERMISSIONS.TICKET_CLOSE] }
    );
    expect(r3.canClose).toBe(false);
  });
});

describe('Module 4.18 — Section 15 End-to-End Acceptance Test', () => {
  test('complete closure, feedback, review link share, reopen cycle 2, adminClosureRequired', async () => {
    await createUser({
      name: 'Admin',
      mobile: '+919911000001',
      role: ROLES.ADMIN,
      loginId: 'admin418',
      password: 'Password123!',
      permissions: [
        PERMISSIONS.COMPLAINT_VIEW,
        PERMISSIONS.COMPLAINT_MANAGE,
        PERMISSIONS.ASSIGNMENT_MANAGE,
        PERMISSIONS.TASK_VIEW,
        PERMISSIONS.TICKET_CLOSE,
        PERMISSIONS.FEEDBACK_VIEW,
      ],
    });
    const eng = await createUser({
      name: 'Eng Lead',
      mobile: '+919911000002',
      role: ROLES.ENGINEER,
      loginId: 'eng418',
      password: 'Password123!',
    });
    await createUser({
      name: 'Cust',
      mobile: '+919911000003',
      role: ROLES.CUSTOMER,
      loginId: 'cust418',
      password: 'Password123!',
    });
    const cat = await ServiceCategory.create({ name: 'Intercom', color: '#224466', iconKey: 'intercom' });

    const adminToken = await login('admin418', 'Password123!');
    const engToken = await login('eng418', 'Password123!');
    const custToken = await login('cust418', 'Password123!');

    // Create & assign complaint
    const createRes = await request(app)
      .post('/api/v1/me/complaints')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        title: 'Intercom silent',
        description: 'No sound coming from main intercom receiver unit',
        location: { type: 'MANUAL', addressText: '45 Ring Road, Surat', pincode: '395002' },
      });
    expect(createRes.status).toBe(201);
    const complaintId = createRes.body.data.complaint.id;
    await Complaint.updateOne({ _id: complaintId }, { $set: { serviceCategoryId: cat._id } });

    await request(app)
      .put(`/api/v1/complaints/${complaintId}/assignment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ engineerIds: [eng.id], leadId: eng.id, assignmentVersion: 0 })
      .expect(200);

    // 1. Lead engineer starts & completes ticket
    await request(app)
      .post(`/api/v1/engineer/jobs/${complaintId}/start`)
      .set('Authorization', `Bearer ${engToken}`)
      .expect(200);
    await request(app)
      .post(`/api/v1/engineer/jobs/${complaintId}/complete`)
      .set('Authorization', `Bearer ${engToken}`)
      .send({ workSummary: 'Fixed loose wire', actualMinutes: 20 })
      .expect(200);

    // Engineer has no way to close it
    const engCloseRes = await request(app)
      .post(`/api/v1/tickets/${complaintId}/close`)
      .set('Authorization', `Bearer ${engToken}`)
      .send({ remarks: 'Trying to close' });
    expect(engCloseRes.status).toBe(403);

    // Review link not configured yet -> 409 REVIEW_LINK_NOT_CONFIGURED
    const noLinkRes = await request(app)
      .get(`/api/v1/engineer/jobs/${complaintId}/review-link`)
      .set('Authorization', `Bearer ${engToken}`);
    expect(noLinkRes.status).toBe(409);
    expect(noLinkRes.body.error.code).toBe('REVIEW_LINK_NOT_CONFIGURED');

    // Configure Google Review URL (reject non-google / http)
    const badUrl = await request(app)
      .put('/api/v1/settings/google-review-url')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ url: 'https://evil.example.com/review' });
    expect(badUrl.status).toBe(422);

    const goodUrl = 'https://g.page/r/araanto-review/review';
    await request(app)
      .put('/api/v1/settings/google-review-url')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ url: goodUrl })
      .expect(200);

    // 2. Customer closes ticket, gives rating 4, and sees review link
    const custCloseRes = await request(app)
      .post(`/api/v1/me/complaints/${complaintId}/close`)
      .set('Authorization', `Bearer ${custToken}`)
      .send({ remarks: 'Resolved properly' });
    expect(custCloseRes.status).toBe(200);
    expect(custCloseRes.body.data.complaint.status).toBe('CLOSED');

    const fb1Res = await request(app)
      .post(`/api/v1/me/complaints/${complaintId}/feedback`)
      .set('Authorization', `Bearer ${custToken}`)
      .send({ rating: 4, remarks: 'Good service' });
    expect(fb1Res.status).toBe(201);
    expect(fb1Res.body.data.googleReviewUrl).toBe(goodUrl);

    // Duplicate feedback for same cycle -> 409 DUPLICATE_RESOURCE
    const dupFb = await request(app)
      .post(`/api/v1/me/complaints/${complaintId}/feedback`)
      .set('Authorization', `Bearer ${custToken}`)
      .send({ rating: 5 });
    expect(dupFb.status).toBe(409);
    expect(dupFb.body.error.code).toBe('DUPLICATE_RESOURCE');

    // 3. Engineer shares the link; share is recorded
    const shareRes = await request(app)
      .post(`/api/v1/engineer/jobs/${complaintId}/review-link/shared`)
      .set('Authorization', `Bearer ${engToken}`);
    expect(shareRes.status).toBe(200);
    expect(shareRes.body.data.url).toBe(goodUrl);
    expect(shareRes.body.data.review.shareCount).toBe(1);

    // 4. Admin reopens it -> returns to ASSIGNED with cycle 2 and history kept
    const reopenRes = await request(app)
      .post(`/api/v1/tickets/${complaintId}/reopen`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Issue recurred next morning' });
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.data.complaint.status).toBe('ASSIGNED');
    expect(reopenRes.body.data.complaint.cycle).toBe(2);
    expect(reopenRes.body.data.complaint.closureHistory.length).toBe(1);

    // 5. Completed again with adminClosureRequired=true
    await request(app)
      .patch(`/api/v1/tickets/${complaintId}/closure-control`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ adminClosureRequired: true })
      .expect(200);
    await request(app)
      .post(`/api/v1/engineer/jobs/${complaintId}/start`)
      .set('Authorization', `Bearer ${engToken}`)
      .expect(200);
    await request(app)
      .post(`/api/v1/engineer/jobs/${complaintId}/complete`)
      .set('Authorization', `Bearer ${engToken}`)
      .send({ workSummary: 'Replaced entire receiver unit', actualMinutes: 45 })
      .expect(200);

    // 6. Customer close returns ADMIN_CLOSURE_REQUIRED; Admin closes it
    const blockedClose = await request(app)
      .post(`/api/v1/me/complaints/${complaintId}/close`)
      .set('Authorization', `Bearer ${custToken}`)
      .send({});
    expect(blockedClose.status).toBe(403);
    expect(blockedClose.body.error.code).toBe('ADMIN_CLOSURE_REQUIRED');

    const adminClose = await request(app)
      .post(`/api/v1/tickets/${complaintId}/close`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ remarks: 'Verified asset replacement and closed' });
    expect(adminClose.status).toBe(200);
    expect(adminClose.body.data.complaint.status).toBe('CLOSED');

    // 7. Customer gives feedback for cycle 2; both feedbacks appear in reports
    const fb2Res = await request(app)
      .post(`/api/v1/me/complaints/${complaintId}/feedback`)
      .set('Authorization', `Bearer ${custToken}`)
      .send({ rating: 5, remarks: 'Excellent replacement' });
    expect(fb2Res.status).toBe(201);

    const summaryRes = await request(app)
      .get('/api/v1/feedback/summary')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.summary.count).toBe(2);
    expect(summaryRes.body.data.summary.averageRating).toBe(4.5);
    expect(summaryRes.body.data.summary.reviewLinkSharedCount).toBe(1);

    const totalFb = await Feedback.countDocuments({ complaintId });
    expect(totalFb).toBe(2);
  });
});
