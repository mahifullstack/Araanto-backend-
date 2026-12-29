const request = require('supertest');
const bcrypt = require('bcryptjs');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { ROLES, PERMISSIONS, USER_STATUS } = require('../../config/constants');
const User = require('../../models/User');
const { Invoice } = require('../../models/Invoice');
const { SyncRecord } = require('../../models/SyncRecord');
const { ExternalMapping } = require('../../models/ExternalMapping');
const { LedgerEntry } = require('../../models/LedgerEntry');
const { rupeesTextToPaise, neutraliseCell } = require('../../utils/spreadsheet');
const { getBillingAdapter } = require('../../services/billing/adapters');
const { enqueueOutboxEvent, processOutboxItem } = require('../../services/billing/outbox.service');
const app = require('../../server');

let replSet;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri());
  await Promise.all([
    Invoice.init(),
    SyncRecord.init(),
    ExternalMapping.init(),
    LedgerEntry.init(),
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

describe('Module 4.23 — Spreadsheet Helper Unit Tests', () => {
  test('converts rupee text exactly to paise and neutralises formulas', () => {
    expect(rupeesTextToPaise('100.50')).toBe(10050);
    expect(rupeesTextToPaise('19.99')).toBe(1999);
    expect(rupeesTextToPaise('-0.25')).toBe(-25);
    expect(neutraliseCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(neutraliseCell('Normal')).toBe('Normal');
  });
});

describe('Module 4.23 — Section 14 End-to-End Acceptance Test', () => {
  test('preview/confirm import, map unmatched, conflict detection, and mock adapter push retry', async () => {
    await createUser({
      name: 'Admin',
      mobile: '+919901000001',
      role: ROLES.ADMIN,
      loginId: 'admin423',
      password: 'Password123!',
      permissions: [
        PERMISSIONS.BILLING_SYNC_VIEW,
        PERMISSIONS.BILLING_SYNC_MANAGE,
        PERMISSIONS.FINANCE_VIEW,
        PERMISSIONS.FINANCE_MANAGE,
      ],
    });
    const cust = await createUser({
      name: 'Gujarati Cust ગુજરાતી',
      mobile: '+919876543210',
      role: ROLES.CUSTOMER,
      loginId: 'cust423',
      password: 'Password123!',
    });
    const adminToken = await login('admin423', 'Password123!');

    // 1. CSV with 3 invoices: 1 valid, 1 unknown customer, 1 bad amount
    const csv1 = Buffer.from(
      '\uFEFFexternalRef,invoiceNo,billType,invoiceDate,dueDate,externalCustomerRef,customerMobile,taxable,discount,tax,roundOff,total,status\n' +
        'EXT-1,TALLY-001,PAKKA,01-04-2026,,CUST-1,+919876543210,1000.00,0,180.00,0,1180.00,ISSUED\n' +
        'EXT-2,TALLY-002,PAKKA,02-04-2026,,CUST-UNKNOWN,+919000000099,500.00,0,0,0,500.00,ISSUED\n' +
        'EXT-3,TALLY-003,PAKKA,03-04-2026,,CUST-1,+919876543210,abc,0,0,0,bad,ISSUED\n',
      'utf8'
    );

    const preview1 = await request(app)
      .post('/api/v1/billing-sync/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('entity', 'INVOICE')
      .attach('file', csv1, 'invoices.csv');
    expect(preview1.status).toBe(201);
    expect(preview1.body.data.failedPreviewCount).toBe(1);
    expect(await Invoice.countDocuments()).toBe(0); // preview changes nothing

    // 2. Confirm creates exactly 1
    const run1Id = preview1.body.data.run.id;
    const confirm1 = await request(app)
      .post(`/api/v1/billing-sync/import/${run1Id}/confirm`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(confirm1.status).toBe(200);
    expect(confirm1.body.data.run.counts.created).toBe(1);
    expect(confirm1.body.data.run.counts.unmatched).toBe(1);
    expect(confirm1.body.data.run.counts.failed).toBe(1);
    expect(await Invoice.countDocuments()).toBe(1);

    // Repeating confirm returns 409 IMPORT_ALREADY_CONFIRMED
    const dupConfirm = await request(app)
      .post(`/api/v1/billing-sync/import/${run1Id}/confirm`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dupConfirm.status).toBe(409);
    expect(dupConfirm.body.error.code).toBe('IMPORT_ALREADY_CONFIRMED');

    // 3. Map unknown customer and re-import -> 1 more created, 1 skipped (no duplicate)
    const unmatchedRes = await request(app)
      .get('/api/v1/billing-sync/unmatched')
      .set('Authorization', `Bearer ${adminToken}`);
    const unmatchedRecId = unmatchedRes.body.data.records[0].id;

    await request(app)
      .post(`/api/v1/billing-sync/unmatched/${unmatchedRecId}/map`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ customerId: cust.id })
      .expect(200);

    const preview2 = await request(app)
      .post('/api/v1/billing-sync/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('entity', 'INVOICE')
      .attach('file', csv1, 'invoices.csv');
    const confirm2 = await request(app)
      .post(`/api/v1/billing-sync/import/${preview2.body.data.run.id}/confirm`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(confirm2.body.data.run.counts.created).toBe(1);
    expect(confirm2.body.data.run.counts.skipped).toBe(1);

    // 4. Changed total -> CONFLICT and invoice unchanged
    const csvConflict = Buffer.from(
      'externalRef,invoiceNo,billType,invoiceDate,dueDate,externalCustomerRef,customerMobile,taxable,discount,tax,roundOff,total,status\n' +
        'EXT-1,TALLY-001,PAKKA,01-04-2026,,CUST-1,+919876543210,1200.00,0,180.00,0,1380.00,ISSUED\n',
      'utf8'
    );
    const prevConf = await request(app)
      .post('/api/v1/billing-sync/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('entity', 'INVOICE')
      .attach('file', csvConflict, 'conflict.csv');
    const confRes = await request(app)
      .post(`/api/v1/billing-sync/import/${prevConf.body.data.run.id}/confirm`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(confRes.body.data.run.counts.conflict).toBe(1);
    const unchanged = await Invoice.findOne({ externalRef: 'EXT-1' }).lean();
    expect(unchanged.totalPaise).toBe(118000);

    // 5. Mock adapter push retry -> fails once, then succeeds with one externalRef
    const localInv = await Invoice.create({
      invoiceNo: 'INV-2026-27-0001',
      billType: 'PAKKA',
      financialYear: '2026-27',
      source: 'CREATED',
      customerId: cust._id,
      invoiceDate: new Date(),
      taxablePaise: 50000,
      totalPaise: 50000,
      status: 'ISSUED',
    });
    const outbox = await enqueueOutboxEvent({ entity: 'INVOICE', localId: localInv._id, event: 'ISSUED', version: 1 });
    const mockAdapter = getBillingAdapter('mock');
    mockAdapter.failNextPush = true;

    const failAttempt = await processOutboxItem(outbox._id, 'mock');
    expect(failAttempt.status).toBe('FAILED');
    expect(failAttempt.attempts).toBe(1);

    const okAttempt = await processOutboxItem(outbox._id, 'mock');
    expect(okAttempt.status).toBe('SENT');
    expect(okAttempt.externalRef).toMatch(/^EXT-INV-/);
  });
});
