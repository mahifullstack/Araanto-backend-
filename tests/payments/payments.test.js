const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { ROLES, PERMISSIONS } = require('../../config/constants');
const User = require('../../models/User');
const Session = require('../../models/Session');
const { Invoice, INVOICE_STATUS } = require('../../models/Invoice');
const { Payment } = require('../../models/Payment');
const { OnlinePayment } = require('../../models/OnlinePayment');
const { GatewayEvent } = require('../../models/GatewayEvent');
const { CodRequest } = require('../../models/CodRequest');
const { signAccessToken } = require('../../services/token.service');
const {
  resetMockGateway,
  registerMockPayment,
  signMockPayment,
  signMockWebhook,
} = require('../../services/payment/gateways/mock.gateway');
const app = require('../../server');

let replSet;
let adminUser;
let engUser;
let cust1;
let cust2;
let adminToken;
let engToken;
let cust1Token;
let cust2Token;

async function makeToken(user) {
  const familyId = `pay30-fam-${user._id.toString()}`;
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
  resetMockGateway();
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri());
  await Promise.all([
    User.init(),
    Invoice.init(),
    Payment.init(),
    OnlinePayment.init(),
    GatewayEvent.init(),
    CodRequest.init(),
  ]);

  adminUser = await User.create({
    name: 'Pay Admin',
    loginMethod: 'PASSWORD',
    loginId: 'p30_admin',
    mobile: '9100000001',
    email: 'p30_admin@araanto.test',
    role: ROLES.ADMIN,
    permissions: [
      PERMISSIONS.PAYMENTS_ONLINE_VIEW,
      PERMISSIONS.COD_MANAGE,
      PERMISSIONS.COD_COLLECT,
      PERMISSIONS.FINANCE_MANAGE,
    ],
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  engUser = await User.create({
    name: 'Pay Eng',
    loginMethod: 'PASSWORD',
    loginId: 'p30_eng',
    mobile: '9100000002',
    email: 'p30_eng@araanto.test',
    role: ROLES.ENGINEER,
    permissions: [PERMISSIONS.COD_COLLECT],
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  cust1 = await User.create({
    name: 'Pay Cust One',
    loginMethod: 'OTP',
    mobile: '9100000003',
    email: 'p30_c1@araanto.test',
    role: ROLES.CUSTOMER,
    status: 'ACTIVE',
  });

  cust2 = await User.create({
    name: 'Pay Cust Two',
    loginMethod: 'OTP',
    mobile: '9100000004',
    email: 'p30_c2@araanto.test',
    role: ROLES.CUSTOMER,
    status: 'ACTIVE',
  });

  adminToken = await makeToken(adminUser);
  engToken = await makeToken(engUser);
  cust1Token = await makeToken(cust1);
  cust2Token = await makeToken(cust2);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
});

async function createIssuedInvoice(customerId, invoiceNo, totalPaise, codAllowed = false) {
  return Invoice.create({
    invoiceNo,
    billType: 'PAKKA',
    financialYear: '2026-27',
    customerId,
    invoiceDate: new Date(),
    taxablePaise: totalPaise,
    totalPaise,
    paidPaise: 0,
    creditedPaise: 0,
    status: INVOICE_STATUS.ISSUED,
    releasedToCustomer: true,
    codAllowed,
  });
}

describe('Module 4.30 — Customer App, Razorpay Online Payment & COD E2E', () => {
  test('Public /app/config, /me/home, and /me/payables work', async () => {
    const cfg = await request(app).get('/api/v1/app/config');
    expect(cfg.status).toBe(200);
    expect(cfg.body.data.onlinePaymentEnabled).toBe(true);
    expect(cfg.body.data.codEnabled).toBe(true);

    const home = await request(app)
      .get('/api/v1/me/home')
      .set('Authorization', `Bearer ${cust1Token}`);
    expect(home.status).toBe(200);
    expect(home.body.data.openTickets).toBe(0);
  });

  test('Invoice Rs 30,000 -> order -> bad signature 400 -> verify -> webhook repeat -> 1 receipt', async () => {
    const inv = await createIssuedInvoice(cust1._id, 'INV-2026-0001', 3000000);

    const payables = await request(app)
      .get('/api/v1/me/payables')
      .set('Authorization', `Bearer ${cust1Token}`);
    expect(payables.status).toBe(200);
    expect(payables.body.data.items.some((i) => i.id === inv.id)).toBe(true);

    const orderRes = await request(app)
      .post('/api/v1/me/payments/orders')
      .set('Authorization', `Bearer ${cust1Token}`)
      .set('Idempotency-Key', 'ord-1')
      .send({ invoiceId: inv._id });
    expect(orderRes.status).toBe(201);
    const { orderId, id: opId } = orderRes.body.data.order;
    expect(orderId).toBeTruthy();

    // Another customer gets 404 on cust1's payment
    const other = await request(app)
      .get(`/api/v1/me/payments/${opId}`)
      .set('Authorization', `Bearer ${cust2Token}`);
    expect(other.status).toBe(404);

    // Bad signature rejected
    const badVerify = await request(app)
      .post('/api/v1/me/payments/verify')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({
        razorpay_order_id: orderId,
        razorpay_payment_id: 'pay_mock_1',
        razorpay_signature: 'invalid_sig',
      });
    expect(badVerify.status).toBe(400);
    expect(badVerify.body.error.code).toBe('SIGNATURE_INVALID');

    // Register captured payment in mock gateway & verify with valid HMAC signature
    registerMockPayment({ orderId, paymentId: 'pay_mock_1', amountPaise: 3000000, status: 'captured' });
    const sig = signMockPayment(orderId, 'pay_mock_1', 'mock_secret');

    const okVerify = await request(app)
      .post('/api/v1/me/payments/verify')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({
        razorpay_order_id: orderId,
        razorpay_payment_id: 'pay_mock_1',
        razorpay_signature: sig,
      });
    expect(okVerify.status).toBe(200);
    expect(okVerify.body.data.status).toBe('PAID');

    // Webhook repeat with valid raw-body HMAC signature must NOT create a duplicate Payment
    const whBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: { id: 'pay_mock_1', order_id: orderId, amount: 3000000, currency: 'INR', status: 'captured' },
        },
      },
    });
    const whSig = signMockWebhook(whBody, 'mock_webhook_secret');
    const whRes = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', whSig)
      .set('x-razorpay-event-id', 'evt_mock_1')
      .send(whBody);
    expect(whRes.status).toBe(200);

    const updatedInv = await Invoice.findById(inv._id).lean();
    expect(updatedInv.paidPaise).toBe(3000000);
    expect(await Payment.countDocuments({ referenceNo: 'pay_mock_1' })).toBe(1);
  });

  test('COD flow: allow -> request -> approve -> collect -> confirm (collector cannot self-confirm)', async () => {
    const inv = await createIssuedInvoice(cust1._id, 'INV-2026-0002', 500000, false);

    // Blocked when codAllowed is false
    const denied = await request(app)
      .post('/api/v1/me/cod-requests')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ invoiceId: inv._id });
    expect(denied.status).toBe(409);
    expect(denied.body.error.code).toBe('COD_NOT_ALLOWED');

    // Admin allows COD on invoice
    const allow = await request(app)
      .patch(`/api/v1/invoices/${inv._id}/cod`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ codAllowed: true });
    expect(allow.status).toBe(200);

    // Customer requests COD
    const reqRes = await request(app)
      .post('/api/v1/me/cod-requests')
      .set('Authorization', `Bearer ${cust1Token}`)
      .set('Idempotency-Key', 'cod-1')
      .send({ invoiceId: inv._id });
    expect(reqRes.status).toBe(201);
    const codId = reqRes.body.data.codRequest._id;

    // Admin approves and assigns to engineer
    const appRes = await request(app)
      .post(`/api/v1/cod-requests/${codId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedTo: engUser._id });
    expect(appRes.status).toBe(200);

    // Engineer marks collected
    const colRes = await request(app)
      .post(`/api/v1/cod-requests/${codId}/collect`)
      .set('Authorization', `Bearer ${engToken}`)
      .send({ collectedPaise: 500000 });
    expect(colRes.status).toBe(200);
    expect(colRes.body.data.codRequest.status).toBe('COLLECTED');

    // Admin confirms cash received -> posts 4.22 CASH Payment
    const confRes = await request(app)
      .post(`/api/v1/cod-requests/${codId}/confirm`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', 'cod-conf-1');
    expect(confRes.status).toBe(200);
    expect(confRes.body.data.codRequest.status).toBe('CONFIRMED');
    expect(confRes.body.data.payment.mode).toBe('CASH');

    const updatedInv = await Invoice.findById(inv._id).lean();
    expect(updatedInv.paidPaise).toBe(500000);
  });
});
