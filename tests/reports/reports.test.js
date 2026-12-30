const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { ROLES, PERMISSIONS } = require('../../config/constants');
const User = require('../../models/User');
const Session = require('../../models/Session');
const { CustomerProfile } = require('../../models/CustomerProfile');
const { Complaint } = require('../../models/Complaint');
const { AttendanceSession } = require('../../models/AttendanceSession');
const { Invoice, INVOICE_STATUS } = require('../../models/Invoice');
const { Payment } = require('../../models/Payment');
const { ReportExportLog } = require('../../models/ReportExportLog');
const { signAccessToken } = require('../../services/token.service');
const { getIstDateKey } = require('../../utils/dates');
const app = require('../../server');

let mongoServer;
let superAdminToken;
let adminNoFinanceToken;
let engToken;
let custToken;
let custUser;
let engUser;

async function makeToken(user) {
  const familyId = `rep-fam-${user._id.toString()}`;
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
    Complaint.init(),
    AttendanceSession.init(),
    Invoice.init(),
    Payment.init(),
    ReportExportLog.init(),
  ]);

  const sa = await User.create({
    name: 'Rep SuperAdmin',
    loginMethod: 'PASSWORD',
    loginId: 'rep_sa',
    mobile: '8600000001',
    email: 'rep_sa@araanto.test',
    role: ROLES.SUPER_ADMIN,
    permissions: Object.values(PERMISSIONS),
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  const adminNoFin = await User.create({
    name: 'Rep Admin NoFin',
    loginMethod: 'PASSWORD',
    loginId: 'rep_admin',
    mobile: '8600000002',
    email: 'rep_admin@araanto.test',
    role: ROLES.ADMIN,
    permissions: [PERMISSIONS.REPORTS_VIEW, PERMISSIONS.REPORTS_EXPORT, PERMISSIONS.CUSTOMER_VIEW],
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  engUser = await User.create({
    name: 'Rep Engineer',
    loginMethod: 'PASSWORD',
    loginId: 'rep_eng',
    mobile: '8600000003',
    email: 'rep_eng@araanto.test',
    role: ROLES.ENGINEER,
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  custUser = await User.create({
    name: 'Rep Customer',
    loginMethod: 'OTP',
    mobile: '8600000004',
    email: 'rep_cust@araanto.test',
    role: ROLES.CUSTOMER,
    status: 'ACTIVE',
  });
  await CustomerProfile.create({ userId: custUser._id, source: 'ADMIN', customerType: 'NEW' });

  superAdminToken = await makeToken(sa);
  adminNoFinanceToken = await makeToken(adminNoFin);
  engToken = await makeToken(engUser);
  custToken = await makeToken(custUser);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Module 4.31 — Reports & Management Analytics E2E', () => {
  const todayKey = getIstDateKey();

  test('Full Section 13 flow: totals accuracy, CSV/XLSX export + log, source permission enforcement, dashboard', async () => {
    const now = new Date();
    await Complaint.create({
      complaintNo: 'CMP-REP-1',
      customerId: custUser._id,
      title: 'Service check',
      status: 'NEW',
      location: { type: 'MANUAL', addressText: 'Area A', area: 'North' },
    });

    await AttendanceSession.create({
      userId: engUser._id,
      roleSnapshot: ROLES.ENGINEER,
      workDate: todayKey,
      state: 'CLOSED',
      clockInAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
      clockOutAt: now,
      workedMinutes: 120,
      clockInApproval: { status: 'NOT_REQUIRED' },
      clockOutApproval: { status: 'NOT_REQUIRED' },
    });

    await Invoice.create({
      invoiceNo: 'INV-REP-1',
      billType: 'PAKKA',
      financialYear: '2026-27',
      customerId: custUser._id,
      invoiceDate: now,
      taxablePaise: 1000000,
      totalPaise: 1000000,
      paidPaise: 400000,
      creditedPaise: 0,
      status: INVOICE_STATUS.ISSUED,
    });

    await Payment.create({
      receiptNo: 'RCT-REP-1',
      customerId: custUser._id,
      paymentDate: now,
      amountPaise: 400000,
      mode: 'UPI',
      unallocatedPaise: 0,
      status: 'RECORDED',
    });

    // 1. Revenue report totals match exactly
    const revRes = await request(app)
      .get(`/api/v1/reports/revenue-invoices?from=${todayKey}&to=${todayKey}`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(revRes.status).toBe(200);
    expect(revRes.body.data.summary.totalPaise).toBe(1000000);
    expect(revRes.body.data.summary.paidPaise).toBe(400000);
    expect(revRes.body.data.summary.outstandingPaise).toBe(600000);

    // 2. Customer, tasks, attendance, collections reports
    const custRep = await request(app)
      .get('/api/v1/reports/customers-summary')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(custRep.status).toBe(200);
    expect(custRep.body.data.summary.newCount).toBe(1);
    expect(custRep.body.data.summary.totalOutstandingPaise).toBe(600000);

    const colRep = await request(app)
      .get(`/api/v1/reports/collections-by-mode?from=${todayKey}&to=${todayKey}`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(colRep.status).toBe(200);
    expect(colRep.body.data.summary.totalAmountPaise).toBe(400000);

    // 3. Export CSV & XLSX + verify export log
    const csvRes = await request(app)
      .get('/api/v1/reports/revenue-invoices/export?format=csv')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('10000.00');

    const xlsxRes = await request(app)
      .get('/api/v1/reports/revenue-invoices/export?format=xlsx')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers['content-type']).toContain('spreadsheetml.sheet');

    const logsRes = await request(app)
      .get('/api/v1/report-exports')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.data.items.length).toBe(2);

    // 4. Admin without finance.view gets 403 on revenue & doesn't see it in /reports
    const noFinList = await request(app)
      .get('/api/v1/reports')
      .set('Authorization', `Bearer ${adminNoFinanceToken}`);
    expect(noFinList.status).toBe(200);
    expect(noFinList.body.data.items.some((r) => r.key === 'revenue-invoices')).toBe(false);
    expect(noFinList.body.data.items.some((r) => r.key === 'customers-summary')).toBe(true);

    const noFinRev = await request(app)
      .get('/api/v1/reports/revenue-invoices')
      .set('Authorization', `Bearer ${adminNoFinanceToken}`);
    expect(noFinRev.status).toBe(403);

    // 5. Engineer & Customer get 403
    expect((await request(app).get('/api/v1/reports').set('Authorization', `Bearer ${engToken}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/reports').set('Authorization', `Bearer ${custToken}`)).status).toBe(403);

    // 6. Dashboard summary
    const dash = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(dash.status).toBe(200);
    const outCard = dash.body.data.cards.find((c) => c.key === 'outstandingPaise');
    expect(outCard.value).toBe(600000);
  });
});
