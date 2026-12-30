const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { ROLES } = require('../../config/constants');
const User = require('../../models/User');
const Session = require('../../models/Session');
const { WidgetToken } = require('../../models/WidgetToken');
const { AttendanceSession } = require('../../models/AttendanceSession');
const { Complaint } = require('../../models/Complaint');
const Notification = require('../../models/Notification');
const { signAccessToken } = require('../../services/token.service');
const app = require('../../server');

let mongoServer;
let engUser;
let custUser;
let engToken;
let custToken;
let engFamilyId;

async function makeToken(user) {
  const familyId = `w433-fam-${user._id.toString()}`;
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
    WidgetToken.init(),
    AttendanceSession.init(),
    Notification.init(),
  ]);

  engUser = await User.create({
    name: 'W433 Engineer',
    loginMethod: 'PASSWORD',
    loginId: 'w433_eng',
    mobile: '8900000001',
    email: 'w433_eng@araanto.test',
    role: ROLES.ENGINEER,
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  custUser = await User.create({
    name: 'W433 Customer',
    loginMethod: 'OTP',
    mobile: '8900000002',
    email: 'w433_cust@araanto.test',
    role: ROLES.CUSTOMER,
    status: 'ACTIVE',
  });

  const e = await makeToken(engUser);
  engToken = e.token;
  engFamilyId = e.familyId;
  custToken = (await makeToken(custUser)).token;
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Module 4.33 — Mobile App Functional Widgets E2E', () => {
  let widgetToken;

  test('Full Section 11 flow: token issue, summary, ETag/304, clock-in, read-only guard, no side effects, logout invalidates, customer 403', async () => {
    // Prepare 1 unread notification & 1 assigned task
    const notif = await Notification.create({
      userId: engUser._id,
      type: 'TASK_ASSIGNED',
      title: 'New Task',
      message: 'Check site',
      dedupeKey: 'w433-n1',
    });

    await Complaint.create({
      complaintNo: 'CMP-W433-1',
      customerId: custUser._id,
      title: 'Router setup',
      status: 'ASSIGNED',
      location: { type: 'MANUAL', addressText: 'Area X' },
      assignment: {
        engineers: [{ engineerId: engUser._id, isLead: true, assignedAt: new Date(), seenAt: null }],
        scheduledStart: new Date(),
      },
    });

    // 1. Issue widget token
    const issueRes = await request(app)
      .post('/api/v1/me/widgets/token')
      .set('Authorization', `Bearer ${engToken}`)
      .send({ platform: 'ANDROID' });
    expect(issueRes.status).toBe(201);
    widgetToken = issueRes.body.data.token;
    expect(widgetToken).toBeTruthy();

    // 2. Summary using X-Widget-Token
    const sum1 = await request(app)
      .get('/api/v1/widgets/summary')
      .set('X-Widget-Token', widgetToken);
    expect(sum1.status).toBe(200);
    expect(sum1.body.data.attendance.status).toBe('NOT_CLOCKED_IN');
    expect(sum1.body.data.tasks.pending).toBe(1);
    expect(sum1.body.data.unreadNotifications).toBe(1);
    expect(sum1.headers.etag).toBeTruthy();
    expect(sum1.headers['cache-control']).toContain('private');

    // ETag 304 check
    const sum304 = await request(app)
      .get('/api/v1/widgets/summary')
      .set('X-Widget-Token', widgetToken)
      .set('If-None-Match', sum1.headers.etag);
    expect(sum304.status).toBe(304);

    // Task list endpoint works
    const tasksRes = await request(app)
      .get('/api/v1/widgets/tasks?bucket=today')
      .set('X-Widget-Token', widgetToken);
    expect(tasksRes.status).toBe(200);
    expect(tasksRes.body.data.items.length).toBe(1);

    // 3. Clock in through normal app API -> summary shows CLOCKED_IN
    const cin = await request(app)
      .post('/api/v1/me/attendance/clock-in')
      .set('Authorization', `Bearer ${engToken}`)
      .send({});
    expect(cin.status).toBe(201);

    const sum2 = await request(app)
      .get('/api/v1/widgets/summary')
      .set('X-Widget-Token', widgetToken);
    expect(sum2.status).toBe(200);
    expect(sum2.body.data.attendance.status).toBe('CLOCKED_IN');

    // 4. Widget token is REFUSED on POST clock-in and other routes
    const refused = await request(app)
      .post('/api/v1/me/attendance/clock-in')
      .set('X-Widget-Token', widgetToken)
      .send({});
    expect(refused.status).toBe(401);

    // 5. Widget reads changed NO seen or read state
    const notifAfter = await Notification.findById(notif._id).lean();
    expect(notifAfter.readAt).toBeNull();
    const taskAfter = await Complaint.findOne({ complaintNo: 'CMP-W433-1' }).lean();
    expect(taskAfter.assignment.engineers[0].seenAt).toBeNull();

    // 6. Logout (revoke session family) -> widget token fails with 401
    await Session.updateOne(
      { userId: engUser._id, familyId: engFamilyId },
      { $set: { revokedAt: new Date() } }
    );
    const afterLogout = await request(app)
      .get('/api/v1/widgets/summary')
      .set('X-Widget-Token', widgetToken);
    expect(afterLogout.status).toBe(401);
    expect(afterLogout.body.error.code).toBe('WIDGET_TOKEN_INVALID');

    // 7. Customer gets 403
    const custRes = await request(app)
      .get('/api/v1/widgets/summary')
      .set('Authorization', `Bearer ${custToken}`);
    expect(custRes.status).toBe(403);
  });
});
