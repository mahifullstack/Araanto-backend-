const { env } = require('../config/env');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { withTransaction } = require('../utils/transaction');
const { getFinancialYear } = require('../utils/financialYear');
const { getNextSequence } = require('../utils/sequence');
const Counter = require('../models/Counter');
const { Invoice, INVOICE_STATUS } = require('../models/Invoice');
const { Payment } = require('../models/Payment');
const { postLedgerEntry } = require('./ledger.service');

async function ensureReceiptCounter(fy) {
  await Counter.updateOne(
    { key: `receipt:${fy}` },
    { $setOnInsert: { lastNumber: 0 } },
    { upsert: true }
  );
}

async function generateReceiptNo(date) {
  const fy = getFinancialYear(date);
  const seq = await getNextSequence(`receipt:${fy}`);
  return `${env.RECEIPT_PREFIX}-${fy}-${String(seq).padStart(4, '0')}`;
}

async function applyAllocationsInSession(session, customerId, allocations) {
  let totalAllocated = 0;
  for (const alloc of allocations) {
    const inv = await Invoice.findOne({
      _id: alloc.invoiceId,
      customerId,
      status: INVOICE_STATUS.ISSUED,
    }).session(session);
    if (!inv) {
      throw new AppError(`ISSUED invoice ${alloc.invoiceId} not found for this customer`, 404, ERROR_CODES.NOT_FOUND);
    }
    const balance = (inv.totalPaise || 0) - (inv.paidPaise || 0) - (inv.creditedPaise || 0);
    if (alloc.amountPaise > balance) {
      throw new AppError(
        `Allocation (${alloc.amountPaise}) exceeds invoice balance (${balance})`,
        409,
        ERROR_CODES.AMOUNT_EXCEEDS_BALANCE
      );
    }
    inv.paidPaise = (inv.paidPaise || 0) + alloc.amountPaise;
    await inv.save({ session });
    totalAllocated += alloc.amountPaise;
  }
  return totalAllocated;
}

async function recordPayment({ actor, payload, idempotencyKey }) {
  if (!idempotencyKey) {
    throw new AppError('Idempotency-Key header is required', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  const idem = String(idempotencyKey).trim();
  const paymentDate = new Date(payload.paymentDate);
  await ensureReceiptCounter(getFinancialYear(paymentDate));

  return withTransaction(async (session) => {
    const existing = await Payment.findOne({ createdBy: actor.id, idempotencyKey: idem }).session(session);
    if (existing) return existing;

    const allocSum = (payload.allocations || []).reduce((s, a) => s + a.amountPaise, 0);
    if (allocSum > payload.amountPaise) {
      throw new AppError(
        'Total allocations exceed payment amount',
        409,
        ERROR_CODES.AMOUNT_EXCEEDS_BALANCE
      );
    }

    await applyAllocationsInSession(session, payload.customerId, payload.allocations || []);

    const receiptNo = await generateReceiptNo(paymentDate);
    const [payment] = await Payment.create(
      [
        {
          receiptNo,
          customerId: payload.customerId,
          paymentDate,
          amountPaise: payload.amountPaise,
          mode: payload.mode,
          referenceNo: payload.referenceNo || '',
          allocations: payload.allocations || [],
          unallocatedPaise: payload.amountPaise - allocSum,
          status: 'RECORDED',
          idempotencyKey: idem,
          createdBy: actor.id,
        },
      ],
      { session }
    );

    await postLedgerEntry(session, {
      customerId: payment.customerId,
      entryDate: paymentDate,
      type: 'PAYMENT',
      debitPaise: 0,
      creditPaise: payment.amountPaise,
      refModel: 'Payment',
      refId: payment._id,
      refNo: receiptNo,
      note: `Payment ${receiptNo} (${payment.mode})`,
      sourceKey: `PAYMENT:${payment._id}`,
      createdBy: actor.id,
    });

    return payment;
  });
}

async function allocateAdvance({ id, allocations }) {
  return withTransaction(async (session) => {
    const payment = await Payment.findById(id).session(session);
    if (!payment) throw new AppError('Payment not found', 404, ERROR_CODES.NOT_FOUND);
    if (payment.status !== 'RECORDED') {
      throw new AppError('Reversed payment cannot be allocated', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
    }
    const allocSum = allocations.reduce((s, a) => s + a.amountPaise, 0);
    if (allocSum > payment.unallocatedPaise) {
      throw new AppError(
        `Allocation (${allocSum}) exceeds unallocated advance (${payment.unallocatedPaise})`,
        409,
        ERROR_CODES.AMOUNT_EXCEEDS_BALANCE
      );
    }
    await applyAllocationsInSession(session, payment.customerId, allocations);
    payment.allocations.push(...allocations);
    payment.unallocatedPaise -= allocSum;
    await payment.save({ session });
    return payment;
  });
}

async function reversePayment({ actor, id, reason }) {
  return withTransaction(async (session) => {
    const payment = await Payment.findById(id).session(session);
    if (!payment) throw new AppError('Payment not found', 404, ERROR_CODES.NOT_FOUND);
    if (payment.status === 'REVERSED') return payment;

    for (const alloc of payment.allocations || []) {
      await Invoice.updateOne(
        { _id: alloc.invoiceId },
        { $inc: { paidPaise: -alloc.amountPaise } },
        { session }
      );
    }

    payment.status = 'REVERSED';
    payment.reverseReason = reason;
    await payment.save({ session });

    await postLedgerEntry(session, {
      customerId: payment.customerId,
      entryDate: new Date(),
      type: 'REVERSAL',
      debitPaise: payment.amountPaise,
      creditPaise: 0,
      refModel: 'Payment',
      refId: payment._id,
      refNo: payment.receiptNo,
      note: `Payment reversed: ${reason}`,
      sourceKey: `PAYMENT_REV:${payment._id}`,
      createdBy: actor.id,
    });

    return payment;
  });
}

async function listPayments({ query = {} }) {
  const filter = {};
  if (query.customerId) filter.customerId = query.customerId;
  if (query.status) filter.status = query.status;
  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 20;
  const [docs, total] = await Promise.all([
    Payment.find(filter).sort({ paymentDate: -1 }).skip((page - 1) * limit).limit(limit),
    Payment.countDocuments(filter),
  ]);
  return {
    payments: docs.map((d) => d.toJSON()),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function getPaymentById(id) {
  const doc = await Payment.findById(id);
  if (!doc) throw new AppError('Payment not found', 404, ERROR_CODES.NOT_FOUND);
  return doc;
}

module.exports = {
  recordPayment,
  allocateAdvance,
  reversePayment,
  listPayments,
  getPaymentById,
};
