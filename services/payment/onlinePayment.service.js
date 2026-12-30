const crypto = require('crypto');
const { env } = require('../../config/env');
const { ERROR_CODES } = require('../../config/constants');
const AppError = require('../../utils/AppError');
const { Invoice, INVOICE_STATUS } = require('../../models/Invoice');
const { OnlinePayment } = require('../../models/OnlinePayment');
const { CodRequest } = require('../../models/CodRequest');
const { getGateway } = require('./gateways');
const { settle } = require('./settlement.service');

function assertEnabled() {
  if (!env.ONLINE_PAYMENT_ENABLED) {
    throw new AppError('Online payment is currently disabled', 403, ERROR_CODES.FEATURE_DISABLED);
  }
}

function timingSafeHexEqual(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function serializeOnlinePayment(op) {
  const obj = typeof op.toObject === 'function' ? op.toObject() : op;
  return {
    id: String(obj._id),
    customerId: String(obj.customerId),
    invoiceId: String(obj.invoiceId),
    amountPaise: obj.amountPaise,
    currency: obj.currency,
    orderId: obj.razorpayOrderId || null,
    razorpayPaymentId: obj.razorpayPaymentId || null,
    status: obj.status,
    paymentId: obj.paymentId || null,
    method: obj.method || '',
    needsReview: Boolean(obj.needsReview),
    reviewReason: obj.reviewReason || '',
    keyId: env.PAYMENT_GATEWAY === 'mock' ? 'rzp_test_mock' : env.RAZORPAY_KEY_ID,
    createdAt: obj.createdAt,
  };
}

async function createOrder({ customerId, invoiceId, amountPaise, idempotencyKey }) {
  assertEnabled();
  const inv = await Invoice.findOne({
    _id: invoiceId,
    customerId,
    status: INVOICE_STATUS.ISSUED,
    releasedToCustomer: true,
  }).lean();
  if (!inv) {
    throw new AppError('Payable invoice not found', 409, ERROR_CODES.INVOICE_NOT_PAYABLE);
  }

  const balance = Math.max(0, (inv.totalPaise || 0) - (inv.paidPaise || 0) - (inv.creditedPaise || 0));
  if (balance < 100) {
    throw new AppError('Invoice balance must be at least 100 paise', 409, ERROR_CODES.INVOICE_NOT_PAYABLE);
  }

  let finalAmount = balance;
  if (amountPaise !== undefined && amountPaise !== null) {
    if (!env.PAYMENT_ALLOW_PARTIAL) {
      if (amountPaise !== balance) {
        throw new AppError('Partial payment is not enabled', 422, ERROR_CODES.AMOUNT_INVALID);
      }
    } else if (amountPaise < 100 || amountPaise > balance) {
      throw new AppError('Invalid payment amount', 422, ERROR_CODES.AMOUNT_INVALID);
    }
    finalAmount = amountPaise;
  }

  const openCod = await CodRequest.findOne({ openKey: String(invoiceId) }).lean();
  if (openCod) {
    throw new AppError('A COD request is already open on this invoice', 409, ERROR_CODES.PAYMENT_IN_PROGRESS);
  }

  // Reuse open attempt of same amount; expire different amount
  const existingOpen = await OnlinePayment.findOne({ openKey: String(invoiceId) });
  if (existingOpen) {
    if (existingOpen.amountPaise === finalAmount && existingOpen.razorpayOrderId) {
      return serializeOnlinePayment(existingOpen);
    }
    existingOpen.status = 'EXPIRED';
    existingOpen.openKey = undefined;
    existingOpen.history.push({ status: 'EXPIRED', at: new Date(), note: 'Replaced by new amount' });
    await existingOpen.save();
  }

  const op = await OnlinePayment.create({
    customerId,
    invoiceId,
    amountPaise: finalAmount,
    currency: 'INR',
    status: 'CREATING',
    openKey: String(invoiceId),
    idempotencyKey: idempotencyKey || null,
    history: [{ status: 'CREATING', at: new Date() }],
  });

  try {
    const receipt = `INV-${String(op._id).slice(-20)}`;
    const order = await getGateway().createOrder({
      amountPaise: finalAmount,
      currency: 'INR',
      receipt,
    });
    op.razorpayOrderId = order.id;
    op.status = 'CREATED';
    op.history.push({ status: 'CREATED', at: new Date(), note: order.id });
    await op.save();
    return serializeOnlinePayment(op);
  } catch (err) {
    op.status = 'FAILED';
    op.openKey = undefined;
    op.failureReason = 'order_creation_failed';
    op.history.push({ status: 'FAILED', at: new Date(), note: 'order_creation_failed' });
    await op.save();
    throw err;
  }
}

async function verifyPayment({ customerId, orderId, paymentId, signature }) {
  assertEnabled();
  const op = await OnlinePayment.findOne({ razorpayOrderId: orderId, customerId });
  if (!op) throw new AppError('Payment order not found', 404, ERROR_CODES.NOT_FOUND);

  const secret = env.PAYMENT_GATEWAY === 'mock' ? 'mock_secret' : env.RAZORPAY_KEY_SECRET;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${op.razorpayOrderId}|${paymentId}`)
    .digest('hex');

  if (!timingSafeHexEqual(expected, signature)) {
    throw new AppError('Invalid payment signature', 400, ERROR_CODES.SIGNATURE_INVALID);
  }

  const gwPayment = await getGateway().fetchPayment(paymentId);
  if (
    !gwPayment ||
    gwPayment.order_id !== op.razorpayOrderId ||
    gwPayment.amount !== op.amountPaise ||
    gwPayment.currency !== 'INR'
  ) {
    throw new AppError('Gateway payment does not match order', 400, ERROR_CODES.SIGNATURE_INVALID);
  }

  if (gwPayment.status === 'authorized') {
    op.status = 'PENDING';
    op.razorpayPaymentId = gwPayment.id;
    op.history.push({ status: 'PENDING', at: new Date(), note: 'authorized' });
    await op.save();
    return { status: 'PENDING', onlinePayment: serializeOnlinePayment(op) };
  }

  if (gwPayment.status !== 'captured') {
    throw new AppError(`Payment status is ${gwPayment.status}`, 409, ERROR_CODES.INVOICE_NOT_PAYABLE);
  }

  const result = await settle({
    onlinePaymentId: op._id,
    gatewayPayment: gwPayment,
    actorId: customerId,
  });

  return {
    status: 'PAID',
    alreadyPaid: result.alreadyPaid,
    onlinePayment: serializeOnlinePayment(result.onlinePayment),
    payment: result.payment,
  };
}

async function listMyPayments(customerId) {
  const items = await OnlinePayment.find({ customerId }).sort({ createdAt: -1 }).limit(50).lean();
  return items.map(serializeOnlinePayment);
}

async function getMyPaymentById(customerId, id) {
  const op = await OnlinePayment.findOne({ _id: id, customerId }).lean();
  if (!op) throw new AppError('Payment not found', 404, ERROR_CODES.NOT_FOUND);
  return serializeOnlinePayment(op);
}

async function listStaffPayments(query = {}) {
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.needsReview === 'true') filter.needsReview = true;
  if (query.customerId) filter.customerId = query.customerId;
  const items = await OnlinePayment.find(filter)
    .populate('customerId', 'name mobile')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  return items.map(serializeOnlinePayment);
}

async function markReviewed({ id, note }) {
  const op = await OnlinePayment.findByIdAndUpdate(
    id,
    { $set: { needsReview: false, reviewNote: note || '' } },
    { new: true }
  );
  if (!op) throw new AppError('Online payment not found', 404, ERROR_CODES.NOT_FOUND);
  return serializeOnlinePayment(op);
}

module.exports = {
  createOrder,
  verifyPayment,
  listMyPayments,
  getMyPaymentById,
  listStaffPayments,
  markReviewed,
  timingSafeHexEqual,
};
