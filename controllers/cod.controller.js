const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const AppError = require('../utils/AppError');
const { ERROR_CODES } = require('../config/constants');
const { Invoice } = require('../models/Invoice');
const codService = require('../services/payment/cod.service');

const setInvoiceCodAllowed = asyncHandler(async (req, res) => {
  const inv = await Invoice.findByIdAndUpdate(
    req.params.id,
    { $set: { codAllowed: req.body.codAllowed } },
    { new: true }
  );
  if (!inv) throw new AppError('Invoice not found', 404, ERROR_CODES.NOT_FOUND);
  return sendSuccess(res, { message: 'Invoice COD setting updated', data: { invoiceId: inv._id, codAllowed: inv.codAllowed } });
});

const createMyCod = asyncHandler(async (req, res) => {
  const codRequest = await codService.createCodRequest({
    customerId: req.user.id,
    invoiceId: req.body.invoiceId,
    idempotencyKey: req.headers['idempotency-key'] || null,
  });
  return sendSuccess(res, { statusCode: 201, message: 'COD request created', data: { codRequest } });
});

const listMyCod = asyncHandler(async (req, res) => {
  const items = await codService.listMyCodRequests(req.user.id);
  return sendSuccess(res, { message: 'My COD requests fetched', data: { items } });
});

const cancelMyCod = asyncHandler(async (req, res) => {
  const codRequest = await codService.cancelMyCodRequest({
    id: req.params.id,
    customerId: req.user.id,
    reason: req.body.reason,
  });
  return sendSuccess(res, { message: 'COD request cancelled', data: { codRequest } });
});

const listStaffCod = asyncHandler(async (req, res) => {
  const items = await codService.listStaffCodRequests(req.query);
  return sendSuccess(res, { message: 'COD requests fetched', data: { items } });
});

const approveCod = asyncHandler(async (req, res) => {
  const codRequest = await codService.approveCodRequest({
    id: req.params.id,
    assignedTo: req.body.assignedTo,
    actorId: req.user.id,
  });
  return sendSuccess(res, { message: 'COD request approved', data: { codRequest } });
});

const rejectCod = asyncHandler(async (req, res) => {
  const codRequest = await codService.rejectCodRequest({
    id: req.params.id,
    reason: req.body.reason,
    actorId: req.user.id,
  });
  return sendSuccess(res, { message: 'COD request rejected', data: { codRequest } });
});

const collectCod = asyncHandler(async (req, res) => {
  const codRequest = await codService.collectCod({
    id: req.params.id,
    collectedPaise: req.body.collectedPaise,
    actorId: req.user.id,
    actorRole: req.user.role,
  });
  return sendSuccess(res, { message: 'COD cash marked collected', data: { codRequest } });
});

const confirmCod = asyncHandler(async (req, res) => {
  const data = await codService.confirmCod({
    id: req.params.id,
    actorId: req.user.id,
    idempotencyKey: req.headers['idempotency-key'] || null,
  });
  return sendSuccess(res, { message: 'COD payment confirmed', data });
});

module.exports = {
  setInvoiceCodAllowed,
  createMyCod,
  listMyCod,
  cancelMyCod,
  listStaffCod,
  approveCod,
  rejectCod,
  collectCod,
  confirmCod,
};
