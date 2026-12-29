const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../../server');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const User = require('../../models/User');
const { ProductEnquiry, ENQUIRY_STATUS } = require('../../models/ProductEnquiry');
const { calculateSaleTotals, getIstDayBounds } = require('../../utils/money');
const { ROLES, LOGIN_METHODS, PERMISSIONS } = require('../../config/constants');

describe('Module 4.10: Sales Management', () => {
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

  test('money helper calculates integer paise with decimal quantity and discount', () => {
    const res = calculateSaleTotals([
      { itemName: 'Pipe', quantity: 2.5, ratePaise: 10000, discountPaise: 1000 },
      { itemName: 'Filter', quantity: 1.125, ratePaise: 4000, discountPaise: 500 },
    ]);
    expect(res.subTotalPaise).toBe(25000 + 4500);
    expect(res.discountTotalPaise).toBe(1500);
    expect(res.totalPaise).toBe(28000);
  });

  test('full sales lifecycle: idempotency, Sales scoping, enquiry conversion, locking, history & reports', async () => {
    const admin = await createAndLogin(ROLES.ADMIN, 'admins', '+919876543210', [
      PERMISSIONS.CUSTOMER_VIEW,
      PERMISSIONS.CUSTOMER_MANAGE,
      PERMISSIONS.ENQUIRY_MANAGE,
      PERMISSIONS.SALES_VIEW,
      PERMISSIONS.SALES_MANAGE,
    ]);
    const salesA = await createAndLogin(ROLES.SALES, 'salesa', '+919876543211');
    const salesB = await createAndLogin(ROLES.SALES, 'salesb', '+919876543212');
    const customerUser = await createAndLogin(ROLES.CUSTOMER, 'custrole', '+919876543213');

    // CUSTOMER gets 403 on /sales
    const custDenied = await request(app)
      .get('/api/v1/sales')
      .set('Authorization', `Bearer ${customerUser.token}`);
    expect(custDenied.status).toBe(403);

    // Sales A creates a customer
    const custRes = await request(app)
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${salesA.token}`)
      .send({ name: 'Buyer A', mobile: '9876543220' });
    const customerId = custRes.body.data.customer.id;

    // Sales B cannot sell to Sales A's customer -> 404
    const crossCustSale = await request(app)
      .post('/api/v1/sales')
      .set('Authorization', `Bearer ${salesB.token}`)
      .send({
        customerId,
        items: [{ itemName: 'RO Unit', quantity: 1, ratePaise: 1500000 }],
      });
    expect(crossCustSale.status).toBe(404);

    // Create a CONTACTED enquiry assigned to Sales A
    const enquiry = await ProductEnquiry.create({
      enquiryNo: 'ENQ-000050',
      productNameSnapshot: 'RO Unit',
      name: 'Buyer A',
      mobile: '+919876543220',
      status: ENQUIRY_STATUS.CONTACTED,
      assignedTo: salesA.user._id,
    });

    // Create sale with Idempotency-Key
    const create1 = await request(app)
      .post('/api/v1/sales')
      .set('Authorization', `Bearer ${salesA.token}`)
      .set('Idempotency-Key', 'idem-001')
      .send({
        customerId,
        enquiryId: enquiry.id,
        items: [{ itemName: 'RO Unit', quantity: 1.5, ratePaise: 100000, discountPaise: 5000 }],
      });
    expect(create1.status).toBe(201);
    expect(create1.body.data.sale.totalPaise).toBe(145000);
    const saleId = create1.body.data.sale.id;

    // Duplicate Idempotency-Key returns same sale
    const create2 = await request(app)
      .post('/api/v1/sales')
      .set('Authorization', `Bearer ${salesA.token}`)
      .set('Idempotency-Key', 'idem-001')
      .send({
        customerId,
        items: [{ itemName: 'Other', quantity: 1, ratePaise: 100 }],
      });
    expect(create2.body.data.sale.id).toBe(saleId);

    // Sales B cannot view Sales A's sale -> 404
    const bView = await request(app)
      .get(`/api/v1/sales/${saleId}`)
      .set('Authorization', `Bearer ${salesB.token}`);
    expect(bView.status).toBe(404);

    // Admin list excludes DRAFT by default
    const adminDraftList = await request(app)
      .get('/api/v1/sales')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminDraftList.body.meta.total).toBe(0);

    // Submit sale -> converts linked enquiry to CONVERTED
    const submitRes = await request(app)
      .post(`/api/v1/sales/${saleId}/submit`)
      .set('Authorization', `Bearer ${salesA.token}`);
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.sale.status).toBe('SUBMITTED');

    const freshEnq = await ProductEnquiry.findById(enquiry.id);
    expect(freshEnq.status).toBe(ENQUIRY_STATUS.CONVERTED);

    // Submitted sale cannot be edited -> 409 SALE_LOCKED
    const editLocked = await request(app)
      .patch(`/api/v1/sales/${saleId}`)
      .set('Authorization', `Bearer ${salesA.token}`)
      .send({ remarks: 'Trying to tamper' });
    expect(editLocked.status).toBe(409);
    expect(editLocked.body.error.code).toBe('SALE_LOCKED');

    // Admin returns -> Sales resubmits -> Admin reviews
    const retRes = await request(app)
      .post(`/api/v1/sales/${saleId}/return`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ reason: 'Check discount' });
    expect(retRes.status).toBe(200);

    // While RETURNED, summary report excludes its value
    const repReturned = await request(app)
      .get('/api/v1/sales-reports/summary')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(repReturned.body.data.summary.totalValuePaise).toBe(0);

    await request(app)
      .post(`/api/v1/sales/${saleId}/submit`)
      .set('Authorization', `Bearer ${salesA.token}`);
    const revRes = await request(app)
      .post(`/api/v1/sales/${saleId}/review`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(revRes.status).toBe(200);
    expect(revRes.body.data.sale.status).toBe('REVIEWED');

    // Summary report now includes REVIEWED value
    const repReviewed = await request(app)
      .get('/api/v1/sales-reports/summary')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(repReviewed.body.data.summary.totalValuePaise).toBe(145000);
    expect(repReviewed.body.data.summary.newCustomersCreated).toBe(1);

    // Customer history "sales" section is now live (available: true)
    const histRes = await request(app)
      .get(`/api/v1/customers/${customerId}/history?section=sales`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data.available).toBe(true);
    expect(histRes.body.data.items).toHaveLength(1);

    // Invalid review after already REVIEWED -> 409
    const badReview = await request(app)
      .post(`/api/v1/sales/${saleId}/review`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(badReview.status).toBe(409);
  });

  test('sales activities and IST follow-up filters (today, overdue, upcoming)', async () => {
    const sales = await createAndLogin(ROLES.SALES, 'salesact', '+919876543215');
    const cust = await request(app)
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${sales.token}`)
      .send({ name: 'Follow Cust', mobile: '9876543230' });
    const customerId = cust.body.data.customer.id;

    const { startOfDay, endOfDay } = getIstDayBounds(new Date());
    const pastActivity = new Date(startOfDay.getTime() - 2 * 24 * 60 * 60 * 1000);
    const overdueFollowUp = new Date(startOfDay.getTime() - 60 * 60 * 1000);
    const todayFollowUp = new Date(startOfDay.getTime() + 60 * 60 * 1000);
    const upcomingFollowUp = new Date(endOfDay.getTime() + 60 * 60 * 1000);

    await request(app)
      .post('/api/v1/sales-activities')
      .set('Authorization', `Bearer ${sales.token}`)
      .send({
        customerId,
        type: 'CALL',
        notes: 'Overdue call',
        activityAt: pastActivity.toISOString(),
        nextFollowUpAt: overdueFollowUp.toISOString(),
      });
    await request(app)
      .post('/api/v1/sales-activities')
      .set('Authorization', `Bearer ${sales.token}`)
      .send({
        customerId,
        type: 'VISIT',
        notes: 'Today visit',
        activityAt: pastActivity.toISOString(),
        nextFollowUpAt: todayFollowUp.toISOString(),
      });
    await request(app)
      .post('/api/v1/sales-activities')
      .set('Authorization', `Bearer ${sales.token}`)
      .send({
        customerId,
        type: 'DEMO',
        notes: 'Upcoming demo',
        activityAt: pastActivity.toISOString(),
        nextFollowUpAt: upcomingFollowUp.toISOString(),
      });

    const overdueRes = await request(app)
      .get('/api/v1/sales-activities/follow-ups?due=overdue')
      .set('Authorization', `Bearer ${sales.token}`);
    const todayRes = await request(app)
      .get('/api/v1/sales-activities/follow-ups?due=today')
      .set('Authorization', `Bearer ${sales.token}`);
    const upcomingRes = await request(app)
      .get('/api/v1/sales-activities/follow-ups?due=upcoming')
      .set('Authorization', `Bearer ${sales.token}`);

    expect(overdueRes.body.meta.total).toBe(1);
    expect(todayRes.body.meta.total).toBe(1);
    expect(upcomingRes.body.meta.total).toBe(1);
  });
});
