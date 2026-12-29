const request = require('supertest');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { ROLES, PERMISSIONS, USER_STATUS } = require('../../config/constants');
const User = require('../../models/User');
const { Document } = require('../../models/Document');
const app = require('../../server');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Document.init();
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

const VALID_PDF_1 = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n');
const VALID_PDF_2 = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /V 2 >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n');
const FAKE_EXE_PDF = Buffer.from('MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00\xff\xff\x00\x00');

describe('Module 4.9 — Section 15 End-to-End Acceptance Test', () => {
  test('hidden upload, visibility toggle, customer isolation, exe rejection, replace, archive revokes link', async () => {
    await createUser({
      name: 'Admin',
      mobile: '+919988000001',
      role: ROLES.ADMIN,
      loginId: 'admin409',
      password: 'Password123!',
      permissions: [
        PERMISSIONS.DOCUMENT_VIEW,
        PERMISSIONS.DOCUMENT_MANAGE,
        PERMISSIONS.CUSTOMER_VIEW,
      ],
    });
    const custA = await createUser({
      name: 'Customer A',
      mobile: '+919988000002',
      role: ROLES.CUSTOMER,
      loginId: 'custa409',
      password: 'Password123!',
    });
    await createUser({
      name: 'Customer B',
      mobile: '+919988000003',
      role: ROLES.CUSTOMER,
      loginId: 'custb409',
      password: 'Password123!',
    });

    const adminToken = await login('admin409', 'Password123!');
    const custAToken = await login('custa409', 'Password123!');
    const custBToken = await login('custb409', 'Password123!');

    // 1. Admin uploads a PDF bill for Customer A, hidden
    const uploadRes = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('customerId', custA.id)
      .field('category', 'BILL')
      .field('title', 'Invoice March 2026')
      .field('visibleToCustomer', 'false')
      .attach('files', VALID_PDF_1, 'bill-march.pdf');
    expect(uploadRes.status).toBe(201);
    const docId = uploadRes.body.data.documents[0].id;

    // 2. Customer A cannot see it while hidden
    const hiddenView = await request(app)
      .get(`/api/v1/me/documents/${docId}`)
      .set('Authorization', `Bearer ${custAToken}`);
    expect(hiddenView.status).toBe(404);

    // Admin makes it visible; A opens it
    await request(app)
      .patch(`/api/v1/documents/${docId}/visibility`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ visibleToCustomer: true })
      .expect(200);

    const aUrlRes = await request(app)
      .get(`/api/v1/me/documents/${docId}/url`)
      .set('Authorization', `Bearer ${custAToken}`);
    expect(aUrlRes.status).toBe(200);
    const signedUrlPath = new URL(aUrlRes.body.data.url).pathname + new URL(aUrlRes.body.data.url).search;

    const streamOk = await request(app).get(signedUrlPath);
    expect(streamOk.status).toBe(200);
    expect(streamOk.headers['x-content-type-options']).toBe('nosniff');
    expect(streamOk.headers['cache-control']).toBe('private, no-store');

    // 3. Customer B gets 404
    const bView = await request(app)
      .get(`/api/v1/me/documents/${docId}`)
      .set('Authorization', `Bearer ${custBToken}`);
    expect(bView.status).toBe(404);

    // 4. Renamed executable is rejected
    const exeRes = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('customerId', custA.id)
      .field('category', 'BILL')
      .field('title', 'Fake PDF')
      .attach('files', FAKE_EXE_PDF, 'malware.pdf');
    expect(exeRes.status).toBe(415);
    expect(exeRes.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    // 5. Admin replaces file; A gets only current one
    const repRes = await request(app)
      .post(`/api/v1/documents/${docId}/replace`)
      .set('Authorization', `Bearer ${adminToken}`)
      .field('reason', 'Corrected GST number')
      .attach('file', VALID_PDF_2, 'bill-march-v2.pdf');
    expect(repRes.status).toBe(200);
    expect(repRes.body.data.document.previousFiles.length).toBe(1);

    // 6. Admin archives it; A's old signed link no longer works
    await request(app)
      .post(`/api/v1/documents/${docId}/archive`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Superseded by revised bill' })
      .expect(200);

    const revokedStream = await request(app).get(signedUrlPath);
    expect(revokedStream.status).toBe(403);
    expect(revokedStream.body.error.code).toBe('MEDIA_LINK_INVALID');

    // Customer history shows documents section as available
    const histRes = await request(app)
      .get(`/api/v1/customers/${custA.id}/history?section=documents`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data.available).toBe(true);
    expect(histRes.body.data.items.length).toBe(1);
  });
});
