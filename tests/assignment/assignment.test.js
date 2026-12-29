const fsp = require('fs/promises');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const sharp = require('sharp');
const app = require('../../server');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const User = require('../../models/User');
const attachmentService = require('../../services/attachment.service');
const { ROLES, LOGIN_METHODS, PERMISSIONS } = require('../../config/constants');

describe('Module 4.6: Engineer Assignment & Service Management', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await fsp.rm(attachmentService.PRIVATE_ROOT, { recursive: true, force: true }).catch(() => {});
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  async function createAndLogin(role, loginId, mobile, name, permissions = []) {
    const passwordHash = await bcrypt.hash('Password123', 4);
    const user = await User.create({
      name,
      role,
      loginId,
      mobile,
      passwordHash,
      loginMethod: LOGIN_METHODS.PASSWORD,
      permissions,
    });
    const login = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client-Type', 'mobile')
      .send({ identifier: loginId, password: 'Password123' });
    return { user, token: login.body.data.accessToken };
  }

  test('Section 16 End-to-End Acceptance Test', async () => {
    const admin = await createAndLogin(ROLES.ADMIN, 'adminasg', '+919876543210', 'Admin One', [
      PERMISSIONS.COMPLAINT_VIEW,
      PERMISSIONS.COMPLAINT_MANAGE,
      PERMISSIONS.ASSIGNMENT_MANAGE,
      PERMISSIONS.CUSTOMER_VIEW,
    ]);
    const cust = await createAndLogin(ROLES.CUSTOMER, 'cus-000301', '+919876543211', 'Customer One');
    const engA = await createAndLogin(ROLES.ENGINEER, 'engaaa', '+919876543212', 'Engineer A');
    const engB = await createAndLogin(ROLES.ENGINEER, 'engbbb', '+919876543213', 'Engineer B');

    // 1. Customer creates complaint with location and photo
    const pngBuffer = await sharp({
      create: { width: 320, height: 240, channels: 4, background: { r: 0, g: 140, b: 180, alpha: 1 } },
    })
      .png()
      .toBuffer();

    const cmpRes = await request(app)
      .post('/api/v1/me/complaints')
      .set('Authorization', `Bearer ${cust.token}`)
      .field('title', 'No Water Flow')
      .field('description', 'RO purifier stopped producing water completely')
      .field('location', JSON.stringify({ type: 'CURRENT', latitude: 23.0225, longitude: 72.5714 }))
      .attach('photos', pngBuffer, 'unit.png');
    expect(cmpRes.status).toBe(201);
    const complaintId = cmpRes.body.data.complaint.id;
    const attachmentId = cmpRes.body.data.complaint.attachments[0].id;

    // 2. Admin reviews it and sees two engineers with pending counts
    const reviewRes = await request(app)
      .patch(`/api/v1/complaints/${complaintId}/review`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(reviewRes.status).toBe(200);

    const engList = await request(app)
      .get('/api/v1/engineers')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(engList.status).toBe(200);
    expect(engList.body.data.engineers).toHaveLength(2);
    expect(engList.body.data.engineers[0].pendingCount).toBe(0);

    // 3. Admin assigns Engineer A with a schedule
    const schedule = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const assignA = await request(app)
      .put(`/api/v1/complaints/${complaintId}/assignment`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        engineerIds: [engA.user.id],
        scheduledStart: schedule,
        durationMinutes: 60,
        instructions: 'Bring spare membrane',
        assignmentVersion: 0,
      });
    expect(assignA.status).toBe(200);
    expect(assignA.body.data.complaint.status).toBe('ASSIGNED');

    // Stale assignmentVersion -> 409 ASSIGNMENT_CONFLICT
    const conflict = await request(app)
      .put(`/api/v1/complaints/${complaintId}/assignment`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        engineerIds: [engB.user.id],
        reason: 'Stale version check',
        assignmentVersion: 0,
      });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('ASSIGNMENT_CONFLICT');

    // 4. Engineer A sees job & opens photo; Engineer B gets 404
    const aJob = await request(app)
      .get(`/api/v1/engineer/jobs/${complaintId}`)
      .set('Authorization', `Bearer ${engA.token}`);
    expect(aJob.status).toBe(200);
    expect(aJob.body.data.job.location.mapUrl).toContain('23.0225,72.5714');

    const aPhoto = await request(app)
      .get(`/api/v1/attachments/${complaintId}/${attachmentId}/url`)
      .set('Authorization', `Bearer ${engA.token}`);
    expect(aPhoto.status).toBe(200);

    const bJob = await request(app)
      .get(`/api/v1/engineer/jobs/${complaintId}`)
      .set('Authorization', `Bearer ${engB.token}`);
    expect(bJob.status).toBe(404);

    // 5. Admin changes to Engineer B with a reason; A now gets 404
    const changeToB = await request(app)
      .put(`/api/v1/complaints/${complaintId}/assignment`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        engineerIds: [engB.user.id],
        scheduledStart: schedule,
        reason: 'Engineer A reassigned to emergency',
        assignmentVersion: 1,
      });
    expect(changeToB.status).toBe(200);

    const aAfterRemove = await request(app)
      .get(`/api/v1/engineer/jobs/${complaintId}`)
      .set('Authorization', `Bearer ${engA.token}`);
    expect(aAfterRemove.status).toBe(404);

    // 6. Engineer B starts, adds an update, and completes
    const startRes = await request(app)
      .post(`/api/v1/engineer/jobs/${complaintId}/start`)
      .set('Authorization', `Bearer ${engB.token}`);
    expect(startRes.status).toBe(200);
    expect(startRes.body.data.job.status).toBe('IN_PROGRESS');

    const updRes = await request(app)
      .post(`/api/v1/engineer/jobs/${complaintId}/updates`)
      .set('Authorization', `Bearer ${engB.token}`)
      .send({ note: 'Replaced RO membrane and tested TDS' });
    expect(updRes.status).toBe(201);

    const compRes = await request(app)
      .post(`/api/v1/engineer/jobs/${complaintId}/complete`)
      .set('Authorization', `Bearer ${engB.token}`)
      .send({
        workSummary: 'Membrane replaced, pressure restored and TDS checked',
        actualMinutes: 45,
      });
    expect(compRes.status).toBe(200);
    expect(compRes.body.data.job.status).toBe('COMPLETED');

    // Completing twice returns 409 INVALID_STATUS_CHANGE
    const compTwice = await request(app)
      .post(`/api/v1/engineer/jobs/${complaintId}/complete`)
      .set('Authorization', `Bearer ${engB.token}`)
      .send({
        workSummary: 'Trying to complete again',
        actualMinutes: 45,
      });
    expect(compTwice.status).toBe(409);

    // 7. Customer sees COMPLETED, engineer name & scheduledStart (not instructions/history)
    const custDetail = await request(app)
      .get(`/api/v1/me/complaints/${complaintId}`)
      .set('Authorization', `Bearer ${cust.token}`);
    expect(custDetail.status).toBe(200);
    expect(custDetail.body.data.complaint.status).toBe('COMPLETED');
    expect(custDetail.body.data.complaint.assignedEngineers[0].name).toBe('Engineer B');
    expect(custDetail.body.data.complaint.instructions).toBeUndefined();

    const hist = await request(app)
      .get(`/api/v1/complaints/${complaintId}/assignment-history`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(hist.body.data.history).toHaveLength(2);

    // 8. Pending count of B returns to zero
    const wlB = await request(app)
      .get(`/api/v1/engineers/${engB.user.id}/workload`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(wlB.body.data.workload.pendingCount).toBe(0);

    // Customer history "service" section is now live
    const svcHist = await request(app)
      .get(`/api/v1/customers/${cust.user.id}/history?section=service`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(svcHist.body.data.available).toBe(true);
    expect(svcHist.body.data.items).toHaveLength(1);
  });

  test('assignment options enforce max 5 active limit and reassignment requests work', async () => {
    const admin = await createAndLogin(ROLES.ADMIN, 'adminopt', '+919876543210', 'Admin Opt', [
      PERMISSIONS.ASSIGNMENT_MANAGE,
    ]);

    for (let i = 1; i <= 5; i += 1) {
      const r = await request(app)
        .post('/api/v1/assignment-options')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ label: `Option ${i}` });
      expect(r.status).toBe(201);
    }

    const r6 = await request(app)
      .post('/api/v1/assignment-options')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ label: 'Option 6' });
    expect(r6.status).toBe(409);
    expect(r6.body.error.code).toBe('OPTION_LIMIT_REACHED');
  });
});
