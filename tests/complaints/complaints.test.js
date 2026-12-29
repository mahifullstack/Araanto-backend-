const request = require('supertest');
const bcrypt = require('bcryptjs');
const sharp = require('sharp');
const app = require('../../server');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const User = require('../../models/User');
const { ROLES, LOGIN_METHODS, PERMISSIONS } = require('../../config/constants');
const attachmentService = require('../../services/attachment.service');
const fsp = require('fs/promises');
const path = require('path');

describe('Module 4.4: Customer Complaint / Problem Management', () => {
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

  async function createAndLogin(role, loginId, mobile, permissions = []) {
    const passwordHash = await bcrypt.hash('Password123', 4);
    const user = await User.create({
      name: `${role} ${loginId}`,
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

  test('customer creates complaint with text + photo, idempotency works, fake file rejected, signed URL + Range work', async () => {
    const custA = await createAndLogin(ROLES.CUSTOMER, 'cus-000101', '+919876543210');
    const custB = await createAndLogin(ROLES.CUSTOMER, 'cus-000102', '+919876543211');
    const pngBuffer = await sharp({
      create: { width: 400, height: 300, channels: 4, background: { r: 10, g: 100, b: 220, alpha: 1 } },
    })
      .png()
      .toBuffer();

    // Photos alone without description (<10) or audio/video -> 422
    const photoOnly = await request(app)
      .post('/api/v1/me/complaints')
      .set('Authorization', `Bearer ${custA.token}`)
      .field('description', 'Short')
      .field('location', JSON.stringify({ type: 'MANUAL', addressText: '123 Main Rd' }))
      .attach('photos', pngBuffer, 'leak.png');
    expect(photoOnly.status).toBe(422);

    // Fake renamed file rejected with 415
    const fakeRes = await request(app)
      .post('/api/v1/me/complaints')
      .set('Authorization', `Bearer ${custA.token}`)
      .field('description', 'Water purifier leaking continuously')
      .field('location', JSON.stringify({ type: 'MANUAL', addressText: '123 Main Rd' }))
      .attach('photos', Buffer.from('not an image'), 'fake.jpg');
    expect(fakeRes.status).toBe(415);
    expect(fakeRes.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    // Valid complaint with Idempotency-Key
    const c1 = await request(app)
      .post('/api/v1/me/complaints')
      .set('Authorization', `Bearer ${custA.token}`)
      .set('Idempotency-Key', 'cmp-idem-1')
      .field('title', 'Water leak')
      .field('description', 'Water purifier leaking continuously from base')
      .field('location', JSON.stringify({ type: 'CURRENT', latitude: 23.0225, longitude: 72.5714 }))
      .attach('photos', pngBuffer, 'leak.png');

    expect(c1.status).toBe(201);
    const complaintId = c1.body.data.complaint.id;
    const attachmentId = c1.body.data.complaint.attachments[0].id;
    expect(c1.body.data.complaint.priority).toBeUndefined();
    expect(c1.body.data.complaint.attachments[0].storageKey).toBeUndefined();

    // Retry with same Idempotency-Key returns same complaint
    const c2 = await request(app)
      .post('/api/v1/me/complaints')
      .set('Authorization', `Bearer ${custA.token}`)
      .set('Idempotency-Key', 'cmp-idem-1')
      .field('description', 'Duplicate retry attempt')
      .field('location', JSON.stringify({ type: 'MANUAL', addressText: '123 Main Rd' }));
    expect(c2.body.data.complaint.id).toBe(complaintId);

    // Customer B cannot access Customer A's complaint or media URL -> 404
    const bView = await request(app)
      .get(`/api/v1/me/complaints/${complaintId}`)
      .set('Authorization', `Bearer ${custB.token}`);
    expect(bView.status).toBe(404);

    const bMedia = await request(app)
      .get(`/api/v1/attachments/${complaintId}/${attachmentId}/url`)
      .set('Authorization', `Bearer ${custB.token}`);
    expect(bMedia.status).toBe(404);

    // Signed URL works + supports Range requests
    const urlRes = await request(app)
      .get(`/api/v1/attachments/${complaintId}/${attachmentId}/url`)
      .set('Authorization', `Bearer ${custA.token}`);
    expect(urlRes.status).toBe(200);
    const parsedUrl = new URL(urlRes.body.data.url);
    const streamPath = `${parsedUrl.pathname}${parsedUrl.search}`;

    const streamRes = await request(app).get(streamPath).set('Range', 'bytes=0-15');
    expect(streamRes.status).toBe(206);
    expect(streamRes.headers['x-content-type-options']).toBe('nosniff');
    expect(streamRes.headers['cross-origin-resource-policy']).toBe('cross-origin');

    // Tampered signature rejected -> 403 MEDIA_LINK_INVALID
    const badSig = await request(app).get(`${parsedUrl.pathname}?exp=${parsedUrl.searchParams.get('exp')}&sig=deadbeef`);
    expect(badSig.status).toBe(403);
    expect(badSig.body.error.code).toBe('MEDIA_LINK_INVALID');

    // Verify file is inside private storage, not public/
    const privateExists = await fsp.readdir(path.join(attachmentService.PRIVATE_ROOT, complaintId));
    expect(privateExists).toHaveLength(1);
  });

  test('staff FIFO queue, priority, internal note visibility, lock after review, role restrictions, and history provider', async () => {
    const admin = await createAndLogin(ROLES.ADMIN, 'admincmp', '+919876543210', [
      PERMISSIONS.COMPLAINT_VIEW,
      PERMISSIONS.COMPLAINT_MANAGE,
      PERMISSIONS.CUSTOMER_VIEW,
    ]);
    const cust = await createAndLogin(ROLES.CUSTOMER, 'cus-000103', '+919876543211');
    const sales = await createAndLogin(ROLES.SALES, 'salescmp', '+919876543212');

    // SALES gets 403 on /complaints
    const salesRes = await request(app)
      .get('/api/v1/complaints')
      .set('Authorization', `Bearer ${sales.token}`);
    expect(salesRes.status).toBe(403);

    // Create 2 complaints (both NORMAL initially)
    const r1 = await request(app)
      .post('/api/v1/me/complaints')
      .set('Authorization', `Bearer ${cust.token}`)
      .field('description', 'First complaint raised earlier')
      .field('location', JSON.stringify({ type: 'MANUAL', addressText: 'Area A' }));
    const r2 = await request(app)
      .post('/api/v1/me/complaints')
      .set('Authorization', `Bearer ${cust.token}`)
      .field('description', 'Second complaint raised later')
      .field('location', JSON.stringify({ type: 'MANUAL', addressText: 'Area B' }));

    const id1 = r1.body.data.complaint.id;
    const id2 = r2.body.data.complaint.id;

    // Raise priority of id2 to URGENT -> id2 moves to queuePosition 1
    const prioRes = await request(app)
      .patch(`/api/v1/complaints/${id2}/priority`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ priority: 'URGENT', reason: 'Commercial customer outage' });
    expect(prioRes.status).toBe(200);

    const queueRes = await request(app)
      .get('/api/v1/complaints?sort=queue')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(queueRes.body.data.complaints[0].id).toBe(id2);
    expect(queueRes.body.data.complaints[0].queuePosition).toBe(1);
    expect(queueRes.body.data.complaints[1].id).toBe(id1);
    expect(queueRes.body.data.complaints[1].queuePosition).toBe(2);

    // Add internal note -> hidden from customer
    await request(app)
      .post(`/api/v1/complaints/${id1}/notes`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ note: 'Internal technician check needed' });

    const custView = await request(app)
      .get(`/api/v1/me/complaints/${id1}`)
      .set('Authorization', `Bearer ${cust.token}`);
    expect(custView.body.data.complaint.priority).toBeUndefined();
    expect(custView.body.data.complaint.activities.every((a) => a.event !== 'NOTE_ADDED')).toBe(true);

    // Move id1 to UNDER_REVIEW -> customer cannot change location anymore (409 COMPLAINT_LOCKED)
    const revRes = await request(app)
      .patch(`/api/v1/complaints/${id1}/review`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(revRes.status).toBe(200);

    const locLocked = await request(app)
      .patch(`/api/v1/me/complaints/${id1}/location`)
      .set('Authorization', `Bearer ${cust.token}`)
      .send({ type: 'MANUAL', addressText: 'New Address' });
    expect(locLocked.status).toBe(409);
    expect(locLocked.body.error.code).toBe('COMPLAINT_LOCKED');

    // Customer history "complaints" section is now live
    const histRes = await request(app)
      .get(`/api/v1/customers/${cust.user.id}/history?section=complaints`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data.available).toBe(true);
    expect(histRes.body.data.items).toHaveLength(2);
  });
});
