const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const paymentService = require('../services/payment.service');

const recordPayment = asyncHandler(async (req, res) => {
  const payment = await paymentService.recordPayment({
    actor: req.user,
    payload: req.body,
    idempotencyKey: req.headers['idempotency-key'],
  });
  return sendSuccess(res, { statusCode: 201, message: 'Payment recorded', data: { payment } });
});
const listPayments = asyncHandler(async (req, res) => {
  const result = await paymentService.listPayments({ query: req.query });
  return sendSuccess(res, { message: 'Payments fetched', data: { payments: result.payments }, meta: result.meta });
});
const getPaymentById = asyncHandler(async (req, res) => {
  const payment = await paymentService.getPaymentById(req.params.id);
  return sendSuccess(res, { message: 'Payment fetched', data: { payment } });
});
const allocateAdvance = asyncHandler(async (req, res) => {
  const payment = await paymentService.allocateAdvance({ id: req.params.id, allocations: req.body.allocations });
  return sendSuccess(res, { message: 'Advance allocated', data: { payment } });
});
const reversePayment = asyncHandler(async (req, res) => {
  const payment = await paymentService.reversePayment({ actor: req.user, id: req.params.id, reason: req.body.reason });
  return sendSuccess(res, { message: 'Payment reversed', data: { payment } });
});

module.exports = {
  recordPayment,
  listPayments,
  getPaymentById,
  allocateAdvance,
  reversePayment,
};
