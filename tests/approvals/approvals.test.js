const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { ROLES, PERMISSIONS } = require('../../config/constants');
const User = require('../../models/User');
const Session = require('../../models/Session');
const { Reminder } = require('../../models/Reminder');
const { ReminderAssignment } = require('../../models/ReminderAssignment');
const { ApprovalRequest } = require('../../models/ApprovalRequest');
const { WidgetToken } = require('../../models/WidgetToken');
const { signAccessToken } = require('../../services/token.service');
const app = require('../../server');

let mongoServer;
let superAdmin;
let adminA;
let adminB;
let engUser;
let superAdminToken;
let adminAToken;
let adminBToken;
const SA_PASS = 'SuperPass123!';

async function makeToken(user) {
  const familyId = `apr-fam-${user._id.toString()}`;
  await Session.create({
    userId: user._id,
    familyId,
    tokenHash: `hash-${familyId}`,
    clientType: 'mobile',
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  return { token: signAccessToken(user, familyId), familyId };
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([
    User.init(),
    Reminder.init(),
    ReminderAssignment.init(),
    ApprovalRequest.init(),
    WidgetToken.init(),
  ]);

  const saHash = await bcrypt.hash(SA_PASS, 4);
  superAdmin = await User.create({
    name: 'Apr SuperAdmin',
    loginMethod: 'PASSWORD',
    loginId: 'apr_super',
    mobile: '8700000001',
    email: 'apr_super@araanto.test',
    role: ROLES.SUPER_ADMIN,
    permissions: Object.values(PERMISSIONS),
    status: 'ACTIVE',
    passwordHash: saHash,
  });

  adminA = await User.create({
    name: 'Apr Admin A',
    loginMethod: 'PASSWORD',
    loginId: 'apr_admin_a',
    mobile: '8700000002',
    email: 'apr_a@araanto.test',
    role: ROLES.ADMIN,
    permissions: [PERMISSIONS.REMINDER_SEND, PERMISSIONS.APPROVAL_REQUEST, PERMISSIONS.TASK_MANAGE],
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  adminB = await User.create({
    name: 'Apr Admin B',
    loginMethod: 'PASSWORD',
    loginId: 'apr_admin_b',
    mobile: '8700000003',
    email: 'apr_b@araanto.test',
    role: ROLES.ADMIN,
    permissions: [PERMISSIONS.REMINDER_SEND],
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  engUser = await User.create({
    name: 'Apr Engineer',
    loginMethod: 'PASSWORD',
    loginId: 'apr_eng',
    mobile: '8700000004',
    email: 'apr_eng@araanto.test',
    role: ROLES.ENGINEER,
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  superAdminToken = (await makeToken(superAdmin)).token;
  adminAToken = (await makeToken(adminA)).token;
  adminBToken = (await makeToken(adminB)).token;
  await makeToken(engUser);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Module 4.29 — Reminders & Super Admin Approval Requests E2E', () => {
  test('1. Reminder assignment lifecycle: pending -> complete -> counts -> cancel', async () => {
    const rem = await Reminder.create({
      kind: 'CUSTOM',
      title: 'Check monthly report',
      description: 'Review all open items',
      priority: 'HIGH',
      message: 'Please review',
      recipientIds: [adminB._id],
      startAt: new Date(),
      dueAt: new Date(Date.now() + 60 * 60 * 1000),
      createdBy: adminA._id,
    });

    const assignment = await ReminderAssignment.create({
      reminderId: rem._id,
      recipientId: adminB._id,
      occurrenceAt: new Date(),
      dueAt: new Date(Date.now() + 60 * 60 * 1000),
      status: 'PENDING',
    });

    const c1 = await request(app)
      .get('/api/v1/me/reminders/counts')
      .set('Authorization', `Bearer ${adminBToken}`);
    expect(c1.status).toBe(200);
    expect(c1.body.data.pending).toBe(1);

    const comp = await request(app)
      .patch(`/api/v1/me/reminders/${assignment._id}/complete`)
      .set('Authorization', `Bearer ${adminBToken}`)
      .send({ note: 'Reviewed' });
    expect(comp.status).toBe(200);
    expect(comp.body.data.assignment.status).toBe('COMPLETED');

    const c2 = await request(app)
      .get('/api/v1/me/reminders/counts')
      .set('Authorization', `Bearer ${adminBToken}`);
    expect(c2.body.data.completed).toBe(1);

    const cancel = await request(app)
      .post(`/api/v1/reminders/${rem._id}/cancel`)
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(cancel.status).toBe(200);
    expect(cancel.body.data.reminder.status).toBe('DONE');
  });

  test('2. Approval request: duplicate open blocked, Admin cannot approve, wrong SA password 403, valid SA approve deactivates engineer & revokes sessions', async () => {
    // Cannot request removal of Super Admin
    const saTarget = await request(app)
      .post('/api/v1/approval-requests')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        targetType: 'USER',
        targetId: superAdmin._id,
        action: 'DEACTIVATE',
        reason: 'Trying invalid target removal',
      });
    expect(saTarget.status).toBe(422);
    expect(saTarget.body.error.code).toBe('TARGET_NOT_ALLOWED');

    // Admin A creates request to deactivate engineer
    const reqRes = await request(app)
      .post('/api/v1/approval-requests')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        targetType: 'USER',
        targetId: engUser._id,
        action: 'DEACTIVATE',
        reason: 'Engineer resigned effective today',
      });
    expect(reqRes.status).toBe(201);
    expect(reqRes.body.data.approvalRequest.number).toMatch(/^APR-/);
    const aprId = reqRes.body.data.approvalRequest._id;

    // Duplicate open request blocked
    const dup = await request(app)
      .post('/api/v1/approval-requests')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        targetType: 'USER',
        targetId: engUser._id,
        action: 'DEACTIVATE',
        reason: 'Second duplicate request attempt',
      });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('APPROVAL_ALREADY_OPEN');

    // Admin cannot approve
    const adminApprove = await request(app)
      .post(`/api/v1/approval-requests/${aprId}/approve`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ password: SA_PASS });
    expect(adminApprove.status).toBe(403);

    // Super Admin wrong password -> 403 PASSWORD_INCORRECT
    const badPass = await request(app)
      .post(`/api/v1/approval-requests/${aprId}/approve`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ password: 'WrongPassword!' });
    expect(badPass.status).toBe(403);
    expect(badPass.body.error.code).toBe('PASSWORD_INCORRECT');

    // Super Admin approves with valid password
    const okApprove = await request(app)
      .post(`/api/v1/approval-requests/${aprId}/approve`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ password: SA_PASS, remarks: 'Approved exit' });
    expect(okApprove.status).toBe(200);
    expect(okApprove.body.data.approvalRequest.status).toBe('EXECUTED');
    expect(okApprove.body.data.approvalRequest.history.length).toBeGreaterThanOrEqual(3);

    // Engineer is now INACTIVE, record still exists, and active sessions are revoked
    const engAfter = await User.findById(engUser._id).lean();
    expect(engAfter.status).toBe('INACTIVE');
    expect(engAfter.name).toBe('Apr Engineer');
    const activeSessions = await Session.countDocuments({ userId: engUser._id, revokedAt: null });
    expect(activeSessions).toBe(0);

    // Second approve fails with 409
    const secondApprove = await request(app)
      .post(`/api/v1/approval-requests/${aprId}/approve`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ password: SA_PASS });
    expect(secondApprove.status).toBe(409);
  });
});
