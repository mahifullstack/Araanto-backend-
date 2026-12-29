const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../../server');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const User = require('../../models/User');
const { ProductEnquiry } = require('../../models/ProductEnquiry');
const { ROLES, LOGIN_METHODS, PERMISSIONS } = require('../../config/constants');

describe('Module 4.2 Step 7: Enquiry management and SALES access control', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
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

  test('ADMIN assigns enquiry, SALES sees only assigned enquiries, and status transitions are enforced', async () => {
    const admin = await createAndLogin(ROLES.ADMIN, 'adminenq', '+919876543210', [
      PERMISSIONS.ENQUIRY_MANAGE,
    ]);
    const sales1 = await createAndLogin(ROLES.SALES, 'salesenq1', '+919876543211');
    const sales2 = await createAndLogin(ROLES.SALES, 'salesenq2', '+919876543212');
    const customer = await createAndLogin(ROLES.CUSTOMER, 'custenq', '+919876543213');

    await request(app).post('/api/v1/catalog/enquiries').send({
      name: 'Lead One',
      mobile: '9876543220',
      message: 'Need RO quote',
    });
    const enquiry = await ProductEnquiry.findOne({ mobile: '+919876543220' });

    // CUSTOMER gets 403
    const custList = await request(app)
      .get('/api/v1/enquiries')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(custList.status).toBe(403);

    // ADMIN assigns to sales1
    const assignRes = await request(app)
      .patch(`/api/v1/enquiries/${enquiry.id}/assign`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ assignedTo: sales1.user.id });
    expect(assignRes.status).toBe(200);

    // sales1 sees it, sales2 gets 404
    const s1View = await request(app)
      .get(`/api/v1/enquiries/${enquiry.id}`)
      .set('Authorization', `Bearer ${sales1.token}`);
    expect(s1View.status).toBe(200);

    const s2View = await request(app)
      .get(`/api/v1/enquiries/${enquiry.id}`)
      .set('Authorization', `Bearer ${sales2.token}`);
    expect(s2View.status).toBe(404);

    // Invalid jump NEW -> CONVERTED -> 409
    const badJump = await request(app)
      .patch(`/api/v1/enquiries/${enquiry.id}/status`)
      .set('Authorization', `Bearer ${sales1.token}`)
      .send({ status: 'CONVERTED' });
    expect(badJump.status).toBe(409);
    expect(badJump.body.error.code).toBe('INVALID_STATUS_CHANGE');

    // Valid NEW -> CONTACTED -> CONVERTED
    const sContacted = await request(app)
      .patch(`/api/v1/enquiries/${enquiry.id}/status`)
      .set('Authorization', `Bearer ${sales1.token}`)
      .send({ status: 'CONTACTED', note: 'Called customer' });
    expect(sContacted.status).toBe(200);

    const sConverted = await request(app)
      .patch(`/api/v1/enquiries/${enquiry.id}/status`)
      .set('Authorization', `Bearer ${sales1.token}`)
      .send({ status: 'CONVERTED' });
    expect(sConverted.status).toBe(200);

    // Final state cannot transition again
    const sAfterFinal = await request(app)
      .patch(`/api/v1/enquiries/${enquiry.id}/status`)
      .set('Authorization', `Bearer ${sales1.token}`)
      .send({ status: 'CLOSED' });
    expect(sAfterFinal.status).toBe(409);
  });
});
