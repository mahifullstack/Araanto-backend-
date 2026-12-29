const request = require('supertest');
const bcrypt = require('bcryptjs');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { ROLES, PERMISSIONS, USER_STATUS } = require('../../config/constants');
const User = require('../../models/User');
const { Invoice } = require('../../models/Invoice');
const { CreditNote } = require('../../models/CreditNote');
const { Payment } = require('../../models/Payment');
const { LedgerEntry } = require('../../models/LedgerEntry');
const { Challan } = require('../../models/Challan');
const { calculateInvoiceTotals } = require('../../services/invoiceCalculator.service');
const app = require('../../server');

let replSet;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri());
  await Promise.all([
    Invoice.init(),
    CreditNote.init(),
    Payment.init(),
    LedgerEntry.init(),
    Challan.init(),
  ]);
}, 30000);

afterAll(async () => {
  await mongoose.disconnect();
  await replSet.stop();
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

describe('Module 4.22 — Invoice Calculator Unit Tests', () => {
  test('calculates integer paise totals accurately', () => {
    const res = calculateInvoiceTotals({
      items: [
        { description: 'Camera', quantity: 2, ratePaise: 500000, discountPaise: 100000, taxRatePercent: 18 },
      ],
      roundOffPaise: 0,
      taxBreakup: { cgstPaise: 81000, sgstPaise: 81000, igstPaise: 0 },
    });
    expect(res.taxablePaise).toBe(900000);
    expect(res.taxPaise).toBe(162000);
    expect(res.totalPaise).toBe(1062000);
  });
});

describe('Module 4.22 — Section 17 End-to-End Acceptance Test', () => {
  test('opening 10k, invoice 20k, pay 15k, reject over-alloc 6k, reverse -> 30k, challan superseded once', async () => {
    await createUser({
      name: 'Admin',
      mobile: '+919999000001',
      role: ROLES.ADMIN,
      loginId: 'admin422',
      password: 'Password123!',
      permissions: [
        PERMISSIONS.FINANCE_VIEW,
        PERMISSIONS.FINANCE_MANAGE,
        PERMISSIONS.FINANCE_CANCEL,
        PERMISSIONS.CHALLAN_VIEW,
        PERMISSIONS.CHALLAN_MANAGE,
        PERMISSIONS.CUSTOMER_VIEW,
      ],
    });
    const cust = await createUser({
      name: 'Customer F',
      mobile: '+919999000002',
      role: ROLES.CUSTOMER,
      loginId: 'cust422',
      password: 'Password123!',
    });

    const adminToken = await login('admin422', 'Password123!');
    const custToken = await login('cust422', 'Password123!');

    // 1. Opening balance Rs 10,000 (1,000,000 paise)
    await request(app)
      .post(`/api/v1/customers/${cust.id}/ledger/opening`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ debitPaise: 1_000_000, note: 'FY opening' })
      .expect(201);

    // 2. Issue an invoice of Rs 20,000 (2,000,000 paise)
    const invDraft = await request(app)
      .post('/api/v1/invoices')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        billType: 'PAKKA',
        customerId: cust.id,
        invoiceDate: new Date().toISOString(),
        items: [{ description: 'Service Contract', quantity: 1, ratePaise: 2_000_000, taxRatePercent: 0 }],
      });
    expect(invDraft.status).toBe(201);
    const invId = invDraft.body.data.invoice.id;

    await request(app)
      .post(`/api/v1/invoices/${invId}/issue`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // 3. Record Rs 15,000 payment -> outstanding Rs 15,000 & invoice PARTIALLY_PAID
    const payRes = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', 'pay-15k')
      .send({
        customerId: cust.id,
        paymentDate: new Date().toISOString(),
        amountPaise: 1_500_000,
        mode: 'UPI',
        allocations: [{ invoiceId: invId, amountPaise: 1_500_000 }],
      });
    expect(payRes.status).toBe(201);
    const payId = payRes.body.data.payment.id;

    const invAfterPay = await request(app)
      .get(`/api/v1/invoices/${invId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invAfterPay.body.data.invoice.paymentStatus).toBe('PARTIALLY_PAID');
    expect(invAfterPay.body.data.invoice.balancePaise).toBe(500_000);

    const bal1 = await request(app)
      .get('/api/v1/me/balance')
      .set('Authorization', `Bearer ${custToken}`);
    expect(bal1.body.data.balance.balancePaise).toBe(1_500_000);

    // 4. Paying Rs 6,000 against that invoice -> AMOUNT_EXCEEDS_BALANCE
    const overPay = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', 'pay-6k')
      .send({
        customerId: cust.id,
        paymentDate: new Date().toISOString(),
        amountPaise: 600_000,
        mode: 'CASH',
        allocations: [{ invoiceId: invId, amountPaise: 600_000 }],
      });
    expect(overPay.status).toBe(409);
    expect(overPay.body.error.code).toBe('AMOUNT_EXCEEDS_BALANCE');

    // 5. Reverse payment -> outstanding is Rs 30,000
    await request(app)
      .post(`/api/v1/payments/${payId}/reverse`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Cheque/UPI bounced' })
      .expect(200);

    const bal2 = await request(app)
      .get('/api/v1/me/balance')
      .set('Authorization', `Bearer ${custToken}`);
    expect(bal2.body.data.balance.balancePaise).toBe(3_000_000);

    // 6. Chargeable challan of Rs 5,000 added, then invoiced -> counted ONCE (balance Rs 35,000)
    const chDraft = await request(app)
      .post('/api/v1/challans')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        transactionType: 'SALE_DELIVERY',
        challanDate: new Date().toISOString(),
        customerId: cust.id,
        items: [{ itemName: 'Adapter', quantity: 5, unit: 'NOS' }],
      });
    const challanId = chDraft.body.data.challan.id;
    await request(app).post(`/api/v1/challans/${challanId}/issue`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    await request(app)
      .put(`/api/v1/challans/${challanId}/charge`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ chargeable: true, valuePaise: 500_000 })
      .expect(200);

    const inv2Draft = await request(app)
      .post('/api/v1/invoices')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        billType: 'PAKKA',
        customerId: cust.id,
        invoiceDate: new Date().toISOString(),
        challanIds: [challanId],
        items: [{ description: 'Adapters', quantity: 5, ratePaise: 100_000, taxRatePercent: 0 }],
      });
    await request(app)
      .post(`/api/v1/invoices/${inv2Draft.body.data.invoice.id}/issue`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // 7. Ledger closing balance equals reports total (Rs 35,000 = 3,500,000 paise)
    const ledger = await request(app)
      .get(`/api/v1/customers/${cust.id}/ledger`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(ledger.body.data.statement.closingBalancePaise).toBe(3_500_000);

    const report = await request(app)
      .get(`/api/v1/financial-reports/ledger-summary?customerId=${cust.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(report.body.data.report.netBalancePaise).toBe(3_500_000);

    // Customer history payments section is now available
    const histRes = await request(app)
      .get(`/api/v1/customers/${cust.id}/history?section=payments`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data.available).toBe(true);
    expect(histRes.body.data.items.length).toBe(1);
  });
});
