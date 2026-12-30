const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { ROLES, PERMISSIONS } = require('../../config/constants');
const User = require('../../models/User');
const Session = require('../../models/Session');
const Notification = require('../../models/Notification');
const { NotificationOutbox } = require('../../models/NotificationOutbox');
const { DeviceToken } = require('../../models/DeviceToken');
const { NotificationSetting } = require('../../models/NotificationSetting');
const { ReviewShare } = require('../../models/ReviewShare');
const { Complaint } = require('../../models/Complaint');
const { signAccessToken } = require('../../services/token.service');
const { notify } = require('../../services/notifications/events');
const { processOutboxBatch } = require('../../services/notifications/delivery.job');
const { clearMockLog, sentLog } = require('../../services/notifications/channels/mock');
const app = require('../../server');

let mongoServer;
let adminToken;
let eng1;
let eng2;
let cust1;
let cust2;
let eng1Token;
let eng2Token;
let cust1Token;
let cust2Token;

async function makeToken(user) {
  const familyId = `ntf-fam-${user._id.toString()}`;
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
  clearMockLog();
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([
    User.init(),
    Notification.init(),
    NotificationOutbox.init(),
    DeviceToken.init(),
    NotificationSetting.init(),
    ReviewShare.init(),
  ]);

  const admin = await User.create({
    name: 'Ntf Admin',
    loginMethod: 'PASSWORD',
    loginId: 'ntf_admin',
    mobile: '9000000001',
    email: 'ntf_admin@araanto.test',
    role: ROLES.ADMIN,
    permissions: [PERMISSIONS.NOTIFICATIONS_MANAGE, PERMISSIONS.REVIEW_MANAGE],
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  eng1 = await User.create({
    name: 'Ntf Eng One',
    loginMethod: 'PASSWORD',
    loginId: 'ntf_eng1',
    mobile: '9000000002',
    email: 'ntf_eng1@araanto.test',
    role: ROLES.ENGINEER,
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  eng2 = await User.create({
    name: 'Ntf Eng Two',
    loginMethod: 'PASSWORD',
    loginId: 'ntf_eng2',
    mobile: '9000000003',
    email: 'ntf_eng2@araanto.test',
    role: ROLES.ENGINEER,
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  cust1 = await User.create({
    name: 'Ntf Cust One',
    loginMethod: 'OTP',
    mobile: '9000000004',
    email: 'ntf_c1@araanto.test',
    role: ROLES.CUSTOMER,
    status: 'ACTIVE',
  });

  cust2 = await User.create({
    name: 'Ntf Cust Two',
    loginMethod: 'OTP',
    mobile: '9000000005',
    email: 'ntf_c2@araanto.test',
    role: ROLES.CUSTOMER,
    status: 'ACTIVE',
  });

  adminToken = await makeToken(admin);
  eng1Token = await makeToken(eng1);
  eng2Token = await makeToken(eng2);
  cust1Token = await makeToken(cust1);
  cust2Token = await makeToken(cust2);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Module 4.32 — Customer Notifications & Google Review E2E', () => {
  let complaintId;
  let reviewShareId;
  let firstNotificationId;

  test('Ticket lifecycle notifications show IST time and dedupe prevents duplicates', async () => {
    const c = await Complaint.create({
      complaintNo: 'CMP-NTF-1',
      customerId: cust1._id,
      title: 'Camera offline',
      status: 'COMPLETED',
      location: { type: 'MANUAL', addressText: 'Site A' },
      assignment: { engineers: [{ engineerId: eng1._id, isLead: true }] },
    });
    complaintId = c._id;

    await notify('TICKET_CREATED', { userId: cust1._id, number: c.complaintNo, refId: c._id });
    // Duplicate call must NOT insert a second record
    const dup = await notify('TICKET_CREATED', { userId: cust1._id, number: c.complaintNo, refId: c._id });
    expect(dup.duplicate).toBe(true);

    await notify('TICKET_ASSIGNED', {
      userId: cust1._id,
      number: c.complaintNo,
      engineerName: 'Ntf Eng One',
      refId: c._id,
    });
    await notify('TICKET_RESOLVED', {
      userId: cust1._id,
      number: c.complaintNo,
      resolvedAt: new Date(),
      refId: c._id,
    });
    await notify('TICKET_CLOSED', {
      userId: cust1._id,
      number: c.complaintNo,
      closedAt: new Date(),
      refId: c._id,
    });

    const listRes = await request(app)
      .get('/api/v1/me/notifications')
      .set('Authorization', `Bearer ${cust1Token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items.length).toBe(4);
    expect(listRes.body.data.items.some((n) => n.message.includes('IST'))).toBe(true);
    firstNotificationId = listRes.body.data.items[0]._id;

    // Another customer gets 404
    const otherRead = await request(app)
      .patch(`/api/v1/me/notifications/${firstNotificationId}/read`)
      .set('Authorization', `Bearer ${cust2Token}`);
    expect(otherRead.status).toBe(404);

    // Unread count & mark all read
    const unread = await request(app)
      .get('/api/v1/me/notifications/unread-count')
      .set('Authorization', `Bearer ${cust1Token}`);
    expect(unread.body.data.count).toBe(4);

    await request(app)
      .post('/api/v1/me/notifications/read-all')
      .set('Authorization', `Bearer ${cust1Token}`);
    const afterRead = await request(app)
      .get('/api/v1/me/notifications/unread-count')
      .set('Authorization', `Bearer ${cust1Token}`);
    expect(afterRead.body.data.count).toBe(0);
  });

  test('Device token moves to latest user and notification preferences update', async () => {
    const token = 'fcm_device_token_123456789';
    await request(app)
      .post('/api/v1/me/devices')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ token, platform: 'ANDROID' });
    await request(app)
      .post('/api/v1/me/devices')
      .set('Authorization', `Bearer ${cust2Token}`)
      .send({ token, platform: 'IOS' });

    const dev = await DeviceToken.findOne({ token }).lean();
    expect(String(dev.userId)).toBe(String(cust2._id));
    expect(dev.platform).toBe('IOS');

    const prefs = await request(app)
      .patch('/api/v1/me/notification-preferences')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ push: false });
    expect(prefs.status).toBe(200);
    expect(prefs.body.data.notifyPrefs.push).toBe(false);
  });

  test('Google review URL validation, share cooldown (24h), unassigned block, and openedAt', async () => {
    // Reject non-Google or http URL
    const bad = await request(app)
      .put('/api/v1/review-settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ googleReviewUrl: 'http://evil.example.com/review' });
    expect(bad.status).toBe(422);

    const good = await request(app)
      .put('/api/v1/review-settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ googleReviewUrl: 'https://g.page/r/araanto/review' });
    expect(good.status).toBe(200);

    // Unassigned engineer blocked
    const unassigned = await request(app)
      .post(`/api/v1/complaints/${complaintId}/review-share`)
      .set('Authorization', `Bearer ${eng2Token}`);
    expect(unassigned.status).toBe(403);

    // Assigned engineer shares review link
    const share1 = await request(app)
      .post(`/api/v1/complaints/${complaintId}/review-share`)
      .set('Authorization', `Bearer ${eng1Token}`);
    expect(share1.status).toBe(201);
    reviewShareId = share1.body.data.reviewShare._id;

    // Immediate second share refused (24h cooldown)
    const share2 = await request(app)
      .post(`/api/v1/complaints/${complaintId}/review-share`)
      .set('Authorization', `Bearer ${eng1Token}`);
    expect(share2.status).toBe(429);
    expect(share2.body.error.code).toBe('REVIEW_SHARE_LIMIT');

    // Customer marks opened
    const opened = await request(app)
      .post(`/api/v1/me/review-shares/${reviewShareId}/opened`)
      .set('Authorization', `Bearer ${cust1Token}`);
    expect(opened.status).toBe(200);
    expect(opened.body.data.reviewShare.openedAt).toBeTruthy();
  });

  test('Outbox worker processes queued delivery with mock channel', async () => {
    await NotificationOutbox.create({
      notificationId: firstNotificationId,
      userId: cust1._id,
      eventKey: 'TICKET_CREATED',
      channel: 'PUSH',
      title: 'Test',
      body: 'Safe lock screen text',
      status: 'PENDING',
      dedupeKey: 'test-outbox-mock-1',
    });

    const result = await processOutboxBatch({ limit: 5, useMock: true });
    expect(result.sent).toBe(1);
    expect(sentLog.length).toBe(1);
  });
});
