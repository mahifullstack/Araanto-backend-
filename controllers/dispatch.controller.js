const fs = require('fs');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const dispatchService = require('../services/dispatch.service');

const getChallanDispatchSummary = asyncHandler(async (req, res) => {
  const summary = await dispatchService.getChallanDispatchSummary(req.params.id);
  return sendSuccess(res, {
    message: 'Challan dispatch summary fetched',
    data: { summary },
  });
});

const createDispatch = asyncHandler(async (req, res) => {
  const result = await dispatchService.createDispatch({
    actor: req.user,
    payload: req.body,
    idempotencyKey: req.headers['idempotency-key'],
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Dispatch planned successfully',
    data: { dispatch: result.dispatch, warnings: result.warnings },
  });
});

const listDispatches = asyncHandler(async (req, res) => {
  const result = await dispatchService.listDispatches({ query: req.query });
  return sendSuccess(res, {
    message: 'Dispatches fetched',
    data: { dispatches: result.dispatches },
    meta: result.meta,
  });
});

const getDispatchById = asyncHandler(async (req, res) => {
  const dispatch = await dispatchService.getDispatchById(req.params.id);
  return sendSuccess(res, {
    message: 'Dispatch fetched',
    data: { dispatch },
  });
});

const updateDispatch = asyncHandler(async (req, res) => {
  const dispatch = await dispatchService.updateDispatch({
    actor: req.user,
    id: req.params.id,
    payload: req.body,
  });
  return sendSuccess(res, {
    message: 'Dispatch updated',
    data: { dispatch },
  });
});

const executeDispatch = asyncHandler(async (req, res) => {
  const dispatch = await dispatchService.executeDispatch({
    actor: req.user,
    id: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Dispatch executed successfully',
    data: { dispatch },
  });
});

const markDelivered = asyncHandler(async (req, res) => {
  const dispatch = await dispatchService.markDelivered({
    actor: req.user,
    id: req.params.id,
    receivedByName: req.body.receivedByName,
    receivedByMobile: req.body.receivedByMobile || '',
  });
  return sendSuccess(res, {
    message: 'Dispatch marked as delivered',
    data: { dispatch },
  });
});

const markReturned = asyncHandler(async (req, res) => {
  const dispatch = await dispatchService.markReturned({
    actor: req.user,
    id: req.params.id,
    reason: req.body.reason,
  });
  return sendSuccess(res, {
    message: 'Dispatch marked as returned',
    data: { dispatch },
  });
});

const cancelDispatch = asyncHandler(async (req, res) => {
  const dispatch = await dispatchService.cancelDispatch({
    actor: req.user,
    id: req.params.id,
    reason: req.body.reason,
  });
  return sendSuccess(res, {
    message: 'Dispatch cancelled',
    data: { dispatch },
  });
});

const uploadFile = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError('File is required', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  const file = await dispatchService.uploadProofFile({
    actor: req.user,
    id: req.params.id,
    file: req.file,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Delivery proof uploaded',
    data: { file },
  });
});

const getFileUrl = asyncHandler(async (req, res) => {
  const result = await dispatchService.getProofFileSignedUrl({
    id: req.params.id,
    fileId: req.params.fileId,
  });
  return sendSuccess(res, {
    message: 'Signed URL generated',
    data: result,
  });
});

const serveSignedFile = asyncHandler(async (req, res) => {
  const { fullPath, mimeType, sizeBytes } = await dispatchService.streamProofFile({
    id: req.params.id,
    fileId: req.params.fileId,
    exp: req.query.exp,
    sig: req.query.sig,
  });
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Content-Length', String(sizeBytes));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  fs.createReadStream(fullPath).pipe(res);
});

module.exports = {
  getChallanDispatchSummary,
  createDispatch,
  listDispatches,
  getDispatchById,
  updateDispatch,
  executeDispatch,
  markDelivered,
  markReturned,
  cancelDispatch,
  uploadFile,
  getFileUrl,
  serveSignedFile,
};
