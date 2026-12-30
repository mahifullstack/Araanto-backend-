const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const onlinePaymentService = require('../services/payment/onlinePayment.service');
const { reconcilePendingPayments } = require('../services/payment/reconcile.service');

const createOrder = asyncHandler(async (req, res) => {
  const order = await onlinePaymentService.createOrder({
    customerId: req.user.id,
    invoiceId: req.body.invoiceId,
    amountPaise: req.body.amountPaise,
    idempotencyKey: req.headers['idempotency-key'] || null,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Payment order created', data: { order } });
});

const verifyPayment = asyncHandler(async (req, res) => {
  const result = await onlinePaymentService.verifyPayment({
    customerId: req.user.id,
    orderId: req.body.razorpay_order_id,
    paymentId: req.body.razorpay_payment_id,
    signature: req.body.razorpay_signature,
  });
  return sendSuccess(res, { message: 'Payment verified', data: result });
});

const listMyPayments = asyncHandler(async (req, res) => {
  const items = await onlinePaymentService.listMyPayments(req.user.id);
  return sendSuccess(res, { message: 'My online payments fetched', data: { items } });
});

const getMyPaymentById = asyncHandler(async (req, res) => {
  const payment = await onlinePaymentService.getMyPaymentById(req.user.id, req.params.id);
  return sendSuccess(res, { message: 'Online payment fetched', data: { payment } });
});

const listStaffPayments = asyncHandler(async (req, res) => {
  const items = await onlinePaymentService.listStaffPayments(req.query);
  return sendSuccess(res, { message: 'Online payments fetched', data: { items } });
});

const recheckPayments = asyncHandler(async (_req, res) => {
  const result = await reconcilePendingPayments();
  return sendSuccess(res, { message: 'Reconciliation completed', data: result });
});

const markReviewed = asyncHandler(async (req, res) => {
  const payment = await onlinePaymentService.markReviewed({
    id: req.params.id,
    note: req.body.note,
  });
  return sendSuccess(res, { message: 'Payment marked as reviewed', data: { payment } });
});

module.exports = {
  createOrder,
  verifyPayment,
  listMyPayments,
  getMyPaymentById,
  listStaffPayments,
  recheckPayments,
  markReviewed,
};
