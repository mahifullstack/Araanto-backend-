const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../../server');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const User = require('../../models/User');
const { CustomerProfile } = require('../../models/CustomerProfile');
const { ProductEnquiry } = require('../../models/ProductEnquiry');
const { Otp } = require('../../models/Otp');
const smsService = require('../../services/sms');
const { backfillCustomerProfiles } = require('../../scripts/backfill-customer-profiles');
const { ROLES, LOGIN_METHODS, PERMISSIONS } = require('../../config/constants');

describe('Module 4.3: Customer Management', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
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

  test('Sales-created and self-registered customers both appear for Admin; Sales scoping enforced', async () => {
    const admin = await createAndLogin(ROLES.ADMIN, 'adminc', '+919876543210', [
      PERMISSIONS.CUSTOMER_VIEW,
      PERMISSIONS.CUSTOMER_MANAGE,
    ]);
    const salesA = await createAndLogin(ROLES.SALES, 'salesa', '+919876543211');
    const salesB = await createAndLogin(ROLES.SALES, 'salesb', '+919876543212');

    // Sales A creates a customer
    const cSales = await request(app)
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${salesA.token}`)
      .send({
        name: 'Biz Customer',
        mobile: '9876543220',
        companyName: 'Apex Water Corp',
        address: { city: 'Ahmedabad', pincode: '380001' },
      });
    expect(cSales.status).toBe(201);
    const salesCustId = cSales.body.data.customer.id;
    expect(cSales.body.data.customer.source).toBe('SALES');

    // Duplicate mobile rejected without leaking details
    const dupRes = await request(app)
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${salesB.token}`)
      .send({ name: 'Dup', mobile: '9876543220' });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.message).not.toMatch(/Biz Customer|Apex/i);

    // Sales B cannot view or edit Sales A's customer -> 404
    const bView = await request(app)
      .get(`/api/v1/customers/${salesCustId}`)
      .set('Authorization', `Bearer ${salesB.token}`);
    expect(bView.status).toBe(404);

    // Self-registration also creates CustomerProfile (source SELF)
    let regOtp;
    jest.spyOn(smsService, 'sendSms').mockImplementation(async ({ otp }) => {
      regOtp = otp;
      return { sent: true, provider: 'console' };
    });
    await request(app).post('/api/v1/auth/register/request-otp').send({ mobile: '9876543221' });
    const reg = await request(app).post('/api/v1/auth/register/verify').send({
      mobile: '9876543221',
      email: 'self@example.com',
      otp: regOtp,
      name: 'Self User',
      password: 'Password1',
    });
    expect(reg.status).toBe(201);
    const selfCustId = reg.body.data.user.id;
    const selfToken = reg.body.data.accessToken;

    // Customer sees own profile without notes, customerType, or createdBy
    const myProf = await request(app)
      .get('/api/v1/me/customer-profile')
      .set('Authorization', `Bearer ${selfToken}`);
    expect(myProf.status).toBe(200);
    expect(myProf.body.data.profile.notes).toBeUndefined();
    expect(myProf.body.data.profile.customerType).toBeUndefined();
    expect(myProf.body.data.profile.createdBy).toBeUndefined();

    // Admin sees both customers and can filter UNCLASSIFIED
    const listAll = await request(app)
      .get('/api/v1/customers?customerType=UNCLASSIFIED')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(listAll.status).toBe(200);
    expect(listAll.body.meta.total).toBe(2);

    // Admin searches by companyName (cross-collection aggregation)
    const searchRes = await request(app)
      .get('/api/v1/customers?search=Apex')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(searchRes.body.meta.total).toBe(1);
    expect(searchRes.body.data.customers[0].id).toBe(salesCustId);

    // Sales A only sees their own customer even if passing createdBy filter
    const salesList = await request(app)
      .get(`/api/v1/customers?createdBy=${admin.user.id}`)
      .set('Authorization', `Bearer ${salesA.token}`);
    expect(salesList.body.meta.total).toBe(1);
    expect(salesList.body.data.customers[0].id).toBe(salesCustId);

    // Summary endpoint works
    const summaryRes = await request(app)
      .get('/api/v1/customers/summary')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.summary.total).toBe(2);
    expect(summaryRes.body.data.summary.bySource.SELF).toBe(1);
    expect(summaryRes.body.data.summary.bySource.SALES).toBe(1);

    // Sales cannot change type, mobile, or status -> 403
    const salesType = await request(app)
      .patch(`/api/v1/customers/${salesCustId}/type`)
      .set('Authorization', `Bearer ${salesA.token}`)
      .send({ customerType: 'NEW' });
    expect(salesType.status).toBe(403);

    // Admin sets type, updates mobile (revoking self customer session)
    const adminType = await request(app)
      .patch(`/api/v1/customers/${selfCustId}/type`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ customerType: 'REGISTERED' });
    expect(adminType.status).toBe(200);
    expect(adminType.body.data.customer.customerType).toBe('REGISTERED');

    const mobileChange = await request(app)
      .patch(`/api/v1/customers/${selfCustId}/mobile`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ mobile: '9876543299' });
    expect(mobileChange.status).toBe(200);

    const oldTokenMe = await request(app)
      .get('/api/v1/me/customer-profile')
      .set('Authorization', `Bearer ${selfToken}`);
    expect(oldTokenMe.status).toBe(401);
  });

  test('history framework returns built sections, labels unverified mobile matches, and returns available:false for reserved sections', async () => {
    const admin = await createAndLogin(ROLES.ADMIN, 'adminh', '+919876543210', [
      PERMISSIONS.CUSTOMER_VIEW,
      PERMISSIONS.CUSTOMER_MANAGE,
    ]);

    const c = await request(app)
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ name: 'Lead Cust', mobile: '9876543230' });
    const custId = c.body.data.customer.id;

    await ProductEnquiry.create({
      enquiryNo: 'ENQ-000099',
      productNameSnapshot: 'RO Max',
      name: 'Lead Cust',
      mobile: '+919876543230',
      message: 'Price?',
    });

    const regHist = await request(app)
      .get(`/api/v1/customers/${custId}/history?section=registration`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(regHist.body.data.available).toBe(true);
    expect(regHist.body.data.items).toHaveLength(1);

    const enqHist = await request(app)
      .get(`/api/v1/customers/${custId}/history?section=enquiries`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(enqHist.body.data.available).toBe(true);
    expect(enqHist.body.data.items[0].title).toContain('matched by mobile');

    const reserved = await request(app)
      .get(`/api/v1/customers/${custId}/history?section=complaints`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(reserved.body.data.available).toBe(false);
    expect(reserved.body.data.items).toEqual([]);
  });

  test('backfill script is idempotent and creates no duplicates', async () => {
    await User.create({
      name: 'Legacy Customer',
      role: ROLES.CUSTOMER,
      loginId: 'cus-000999',
      customerId: 'CUS-000999',
      mobile: '+919876543288',
      loginMethod: LOGIN_METHODS.PASSWORD,
    });

    const r1 = await backfillCustomerProfiles();
    const r2 = await backfillCustomerProfiles();

    expect(r1.createdProfiles).toBe(1);
    expect(r2.createdProfiles).toBe(0);
    expect(await CustomerProfile.countDocuments()).toBe(1);
  });

  test('Sales-created customer can activate via forgot-password OTP flow', async () => {
    const admin = await createAndLogin(ROLES.ADMIN, 'adminfp', '+919876543210', [
      PERMISSIONS.CUSTOMER_MANAGE,
    ]);

    const c = await request(app)
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ name: 'No Pass Cust', mobile: '9876543240' });
    const customerId = c.body.data.customer.customerId;

    await Otp.deleteMany({});
    let resetOtp;
    jest.spyOn(smsService, 'sendSms').mockImplementation(async ({ otp }) => {
      resetOtp = otp;
      return { sent: true, provider: 'console' };
    });

    await request(app)
      .post('/api/v1/auth/forgot-password/request-otp')
      .send({ mobile: '9876543240' });

    const reset = await request(app)
      .post('/api/v1/auth/forgot-password/reset')
      .send({ mobile: '9876543240', otp: resetOtp, newPassword: 'Activated1' });
    expect(reset.status).toBe(200);

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: customerId, password: 'Activated1' });
    expect(login.status).toBe(200);
  });
});
