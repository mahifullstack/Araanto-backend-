const { env } = require('../../config/env');
const { ERROR_CODES } = require('../../config/constants');
const AppError = require('../../utils/AppError');
const { generateCodNo } = require('../../utils/sequence');
const { Invoice, INVOICE_STATUS } = require('../../models/Invoice');
const { OnlinePayment } = require('../../models/OnlinePayment');
const { CodRequest } = require('../../models/CodRequest');
const { recordPayment } = require('../payment.service');
const Notification = require('../../models/Notification');

async function createCodRequest({ customerId, invoiceId, idempotencyKey }) {
  if (!env.COD_ENABLED) {
    throw new AppError('Cash on Delivery is currently disabled', 403, ERROR_CODES.FEATURE_DISABLED);
  }
  const inv = await Invoice.findOne({
    _id: invoiceId,
    customerId,
    status: INVOICE_STATUS.ISSUED,
    releasedToCustomer: true,
  }).lean();
  if (!inv) throw new AppError('Invoice not found', 404, ERROR_CODES.NOT_FOUND);
  if (!inv.codAllowed) {
    throw new AppError('COD is not allowed for this invoice', 409, ERROR_CODES.COD_NOT_ALLOWED);
  }
  const balance = Math.max(0, (inv.totalPaise || 0) - (inv.paidPaise || 0) - (inv.creditedPaise || 0));
  if (balance <= 0) {
    throw new AppError('Invoice is already paid', 409, ERROR_CODES.INVOICE_NOT_PAYABLE);
  }
  if (env.COD_MAX_AMOUNT_PAISE > 0 && balance > env.COD_MAX_AMOUNT_PAISE) {
    throw new AppError('Invoice exceeds COD maximum limit', 409, ERROR_CODES.COD_NOT_ALLOWED);
  }

  const openOnline = await OnlinePayment.findOne({ openKey: String(invoiceId) }).lean();
  if (openOnline) {
    throw new AppError('An online payment is already in progress', 409, ERROR_CODES.PAYMENT_IN_PROGRESS);
  }

  const existing = await CodRequest.findOne({ openKey: String(invoiceId) });
  if (existing) return existing;

  const number = await generateCodNo();
  return CodRequest.create({
    number,
    customerId,
    invoiceId,
    amountPaise: balance,
    addressSnapshot: inv.customerSnapshot?.address || '',
    status: 'REQUESTED',
    openKey: String(invoiceId),
    idempotencyKey: idempotencyKey || null,
    history: [{ status: 'REQUESTED', by: customerId, at: new Date() }],
  });
}

async function listMyCodRequests(customerId) {
  return CodRequest.find({ customerId }).sort({ createdAt: -1 }).limit(50).lean();
}

async function cancelMyCodRequest({ id, customerId, reason = '' }) {
  const doc = await CodRequest.findOne({
    _id: id,
    customerId,
    status: { $in: ['REQUESTED', 'APPROVED'] },
  });
  if (!doc) throw new AppError('Cancellable COD request not found', 404, ERROR_CODES.NOT_FOUND);
  doc.status = 'CANCELLED';
  doc.openKey = undefined;
  doc.reason = reason;
  doc.history.push({ status: 'CANCELLED', by: customerId, at: new Date(), note: reason });
  await doc.save();
  return doc;
}

async function approveCodRequest({ id, assignedTo, actorId }) {
  const doc = await CodRequest.findOne({ _id: id, status: 'REQUESTED' });
  if (!doc) throw new AppError('Pending COD request not found', 404, ERROR_CODES.NOT_FOUND);
  doc.status = 'APPROVED';
  doc.assignedTo = assignedTo || null;
  doc.history.push({ status: 'APPROVED', by: actorId, at: new Date() });
  await doc.save();
  return doc;
}

async function rejectCodRequest({ id, reason, actorId }) {
  const doc = await CodRequest.findOne({ _id: id, status: 'REQUESTED' });
  if (!doc) throw new AppError('Pending COD request not found', 404, ERROR_CODES.NOT_FOUND);
  doc.status = 'REJECTED';
  doc.openKey = undefined;
  doc.reason = reason;
  doc.history.push({ status: 'REJECTED', by: actorId, at: new Date(), note: reason });
  await doc.save();
  return doc;
}

async function collectCod({ id, collectedPaise, actorId, actorRole }) {
  const doc = await CodRequest.findOne({ _id: id, status: 'APPROVED' });
  if (!doc) throw new AppError('Approved COD request not found', 404, ERROR_CODES.NOT_FOUND);
  if (
    ['ENGINEER', 'SALES'].includes(actorRole) &&
    String(doc.assignedTo) !== String(actorId)
  ) {
    throw new AppError('COD request is not assigned to you', 403, ERROR_CODES.FORBIDDEN);
  }
  if (collectedPaise !== doc.amountPaise) {
    throw new AppError('Collected amount must match COD request amount', 422, ERROR_CODES.AMOUNT_INVALID);
  }
  doc.status = 'COLLECTED';
  doc.collectedBy = actorId;
  doc.collectedAt = new Date();
  doc.collectedPaise = collectedPaise;
  doc.history.push({ status: 'COLLECTED', by: actorId, at: new Date() });
  await doc.save();

  await Notification.create({
    userId: doc.customerId,
    type: 'COD_COLLECTED',
    title: 'Cash Collected',
    message: `Cash of Rs. ${(collectedPaise / 100).toFixed(2)} collected for ${doc.number}. Pending confirmation.`,
    dedupeKey: `cod-col:${doc._id}`,
  }).catch(() => {});

  return doc;
}

async function confirmCod({ id, actorId, idempotencyKey }) {
  const doc = await CodRequest.findOne({ _id: id, status: 'COLLECTED' });
  if (!doc) throw new AppError('Collected COD request not found', 404, ERROR_CODES.NOT_FOUND);
  if (String(doc.collectedBy) === String(actorId)) {
    throw new AppError(
      'The collector cannot confirm their own cash collection',
      403,
      ERROR_CODES.SELF_APPROVAL_DENIED
    );
  }

  const payment = await recordPayment({
    actor: { id: actorId },
    payload: {
      customerId: doc.customerId,
      paymentDate: new Date().toISOString(),
      amountPaise: doc.collectedPaise,
      mode: 'CASH',
      referenceNo: doc.number,
      allocations: [{ invoiceId: doc.invoiceId, amountPaise: doc.collectedPaise }],
    },
    idempotencyKey: idempotencyKey || `cod-confirm:${doc._id}`,
  });

  doc.status = 'CONFIRMED';
  doc.paymentId = payment._id;
  doc.openKey = undefined;
  doc.history.push({ status: 'CONFIRMED', by: actorId, at: new Date(), note: payment.receiptNo });
  await doc.save();
  return { codRequest: doc, payment };
}

async function listStaffCodRequests(query = {}) {
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.assignedTo) filter.assignedTo = query.assignedTo;
  return CodRequest.find(filter)
    .populate('customerId', 'name mobile')
    .populate('invoiceId', 'invoiceNo totalPaise paidPaise')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
}

module.exports = {
  createCodRequest,
  listMyCodRequests,
  cancelMyCodRequest,
  approveCodRequest,
  rejectCodRequest,
  collectCod,
  confirmCod,
  listStaffCodRequests,
};
