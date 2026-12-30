const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { ROLES, PERMISSIONS } = require('../../config/constants');
const User = require('../../models/User');
const Session = require('../../models/Session');
const { CustomerProfile } = require('../../models/CustomerProfile');
const { VideoSession } = require('../../models/VideoSession');
const { VideoWebhookEvent } = require('../../models/VideoWebhookEvent');
const Notification = require('../../models/Notification');
const { signAccessToken } = require('../../services/token.service');
const {
  isValidPopinJoinUrl,
  formatPopinScheduleTime,
} = require('../../services/video/providers/popin.provider');
const { expireStaleInstantSessions } = require('../../services/video/videoSession.service');
const app = require('../../server');

let mongoServer;
let adminToken;
let cust1;
let cust2;
let cust1Token;
let cust2Token;
const WEBHOOK_KEY = 'test-popin-webhook-secret';

async function makeToken(user) {
  const familyId = `vc-fam-${user._id.toString()}`;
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
    CustomerProfile.init(),
    VideoSession.init(),
    VideoWebhookEvent.init(),
  ]);

  const admin = await User.create({
    name: 'VC Admin',
    loginMethod: 'PASSWORD',
    loginId: 'vc_admin',
    mobile: '9200000001',
    email: 'vc_admin@araanto.test',
    role: ROLES.ADMIN,
    permissions: [PERMISSIONS.VIDEO_VIEW, PERMISSIONS.VIDEO_INVITE, PERMISSIONS.VIDEO_MANAGE],
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  cust1 = await User.create({
    name: 'VC Cust One',
    loginMethod: 'OTP',
    mobile: '9200000002',
    email: 'vc_cust1@araanto.test',
    role: ROLES.CUSTOMER,
    status: 'ACTIVE',
  });
  await CustomerProfile.create({
    userId: cust1._id,
    source: 'SELF',
    email: 'vc_cust1@araanto.test',
    address: { pincode: '380001' },
  });

  // cust2 intentionally missing email & pincode
  cust2 = await User.create({
    name: 'VC Cust Two',
    loginMethod: 'OTP',
    mobile: '9200000003',
    role: ROLES.CUSTOMER,
    status: 'ACTIVE',
  });
  await CustomerProfile.create({ userId: cust2._id, source: 'SELF' });

  adminToken = await makeToken(admin);
  cust1Token = await makeToken(cust1);
  cust2Token = await makeToken(cust2);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Module 4.15 — Video Call (Popin Mock) E2E', () => {
  test('Popin helpers validate join URLs and format IST schedule time exactly', () => {
    expect(isValidPopinJoinUrl('https://call.popin.to/abc')).toBe(true);
    expect(isValidPopinJoinUrl('https://popin.to/abc')).toBe(true);
    expect(isValidPopinJoinUrl('http://call.popin.to/abc')).toBe(false);
    expect(isValidPopinJoinUrl('https://evil-popin.to/abc')).toBe(false);

    // 2025-09-19 19:30 IST = 2025-09-19 14:00 UTC
    const formatted = formatPopinScheduleTime(new Date('2025-09-19T14:00:00.000Z'));
    expect(formatted).toBe('Fri, 19 Sep 2025 07:30 PM');
  });

  test('Missing email/pinCode returns 422 CONTACT_DETAILS_REQUIRED', async () => {
    const res = await request(app)
      .post('/api/v1/video/sessions/instant')
      .set('Authorization', `Bearer ${cust2Token}`)
      .send({ purpose: 'DEMO' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('CONTACT_DETAILS_REQUIRED');
  });

  test('Instant -> connected -> completed -> rated, duplicate webhook, invalid key 401', async () => {
    const createRes = await request(app)
      .post('/api/v1/video/sessions/instant')
      .set('Authorization', `Bearer ${cust1Token}`)
      .set('Idempotency-Key', 'vc-inst-1')
      .send({ purpose: 'DEMO' });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.session.status).toBe('READY');
    expect(createRes.body.data.session.joinUrl).toContain('https://call.popin.to');
    const sessionId = createRes.body.data.session.id;

    // Idempotent/open reuse
    const reuse = await request(app)
      .post('/api/v1/video/sessions/instant')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ purpose: 'DEMO' });
    expect(reuse.status).toBe(201);
    expect(reuse.body.data.session.id).toBe(sessionId);

    // Another customer gets 404
    const other = await request(app)
      .get(`/api/v1/video/sessions/${sessionId}`)
      .set('Authorization', `Bearer ${cust2Token}`);
    expect(other.status).toBe(404);

    // Invalid webhook key -> 401
    const badKey = await request(app)
      .post('/api/v1/webhooks/popin')
      .set('x-api-key', 'wrong-key')
      .send({ event: 'popin_call_guest_connected' });
    expect(badKey.status).toBe(401);

    const saved = await VideoSession.findById(sessionId).lean();
    const providerCustomerId = saved.provider.customerId;

    // Connected webhook
    const w1 = await request(app)
      .post('/api/v1/webhooks/popin')
      .set('x-api-key', WEBHOOK_KEY)
      .send({ event: 'popin_call_guest_connected', user_id: providerCustomerId });
    expect(w1.status).toBe(200);
    expect(w1.body.data.matched).toBe(true);

    // Duplicate webhook -> no-op
    const dup = await request(app)
      .post('/api/v1/webhooks/popin')
      .set('x-api-key', WEBHOOK_KEY)
      .send({ event: 'popin_call_guest_connected', user_id: providerCustomerId });
    expect(dup.status).toBe(200);
    expect(dup.body.data.duplicate).toBe(true);

    // Completed webhook
    await request(app)
      .post('/api/v1/webhooks/popin')
      .set('x-api-key', WEBHOOK_KEY)
      .send({
        event: 'popin_call_successful',
        user_id: providerCustomerId,
        duration: '05:12',
        agent_name: 'Agent A',
      });

    // Rated webhook
    await request(app)
      .post('/api/v1/webhooks/popin')
      .set('x-api-key', WEBHOOK_KEY)
      .send({
        event: 'popin_call_rated',
        user_id: providerCustomerId,
        rating: 5,
        comment: 'Great demo!',
      });

    const finalRes = await request(app)
      .get(`/api/v1/video/sessions/${sessionId}`)
      .set('Authorization', `Bearer ${cust1Token}`);
    expect(finalRes.status).toBe(200);
    expect(finalRes.body.data.session.status).toBe('COMPLETED');
    expect(finalRes.body.data.session.joinUrl).toBeNull(); // hidden after COMPLETED
    expect(finalRes.body.data.session.call.durationRaw).toBe('05:12');
    expect(finalRes.body.data.session.rating).toBe(5);
  });

  test('Schedule -> cancel warning -> staff confirms provider cancel', async () => {
    const slots = await request(app)
      .get('/api/v1/video/slots')
      .set('Authorization', `Bearer ${cust1Token}`);
    expect(slots.status).toBe(200);
    const day = slots.body.data.days[0];

    const sched = await request(app)
      .post('/api/v1/video/sessions/schedule')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ purpose: 'SUPPORT', date: day.date, slot: day.slots[0] });
    expect(sched.status).toBe(201);
    expect(sched.body.data.session.status).toBe('SCHEDULED');
    const sid = sched.body.data.session.id;

    const cancel = await request(app)
      .post(`/api/v1/video/sessions/${sid}/cancel`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ reason: 'Busy' });
    expect(cancel.status).toBe(200);
    expect(cancel.body.data.session.providerCancelMessage).toContain('Popin dashboard');

    const conf = await request(app)
      .post(`/api/v1/video/sessions/${sid}/provider-cancel-confirmed`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(conf.status).toBe(200);
    expect(conf.body.data.session.providerCancelConfirmed).toBe(true);
  });

  test('Staff invite notifies customer without joinUrl; expiry job works', async () => {
    const inv = await request(app)
      .post('/api/v1/video/sessions/invite')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ customerId: cust1._id, purpose: 'DEMO', note: 'Product tour' });
    expect(inv.status).toBe(201);
    expect(inv.body.data.session.status).toBe('READY');

    const notif = await Notification.findOne({ userId: cust1._id, type: 'VIDEO_INVITE' }).lean();
    expect(notif).toBeTruthy();
    expect(notif.message).not.toContain('https://');

    // Age session past expiry hours & run job (bypass Mongoose immutable createdAt timestamp)
    await VideoSession.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(inv.body.data.session.id) },
      { $set: { createdAt: new Date(Date.now() - 5 * 60 * 60 * 1000) } }
    );
    const expired = await expireStaleInstantSessions();
    expect(expired).toBeGreaterThanOrEqual(1);
  });
});
