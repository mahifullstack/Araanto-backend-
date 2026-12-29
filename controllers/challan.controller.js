const fs = require('fs');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const challanService = require('../services/challan.service');

const createDraft = asyncHandler(async (req, res) => {
  const challan = await challanService.createDraft({
    actor: req.user,
    payload: req.body,
    idempotencyKey: req.headers['idempotency-key'],
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Challan draft created',
    data: { challan },
  });
});

const listChallans = asyncHandler(async (req, res) => {
  const result = await challanService.listChallans({ query: req.query });
  return sendSuccess(res, {
    message: 'Challans fetched',
    data: { challans: result.challans },
    meta: result.meta,
  });
});

const getChallanById = asyncHandler(async (req, res) => {
  const challan = await challanService.getChallanById(req.params.id);
  return sendSuccess(res, {
    message: 'Challan fetched',
    data: { challan },
  });
});

const updateDraft = asyncHandler(async (req, res) => {
  const challan = await challanService.updateDraft({
    actor: req.user,
    id: req.params.id,
    payload: req.body,
  });
  return sendSuccess(res, {
    message: 'Challan draft updated',
    data: { challan },
  });
});

const issueChallan = asyncHandler(async (req, res) => {
  const challan = await challanService.issueChallan({
    actor: req.user,
    id: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Challan issued',
    data: { challan },
  });
});

const cancelChallan = asyncHandler(async (req, res) => {
  const challan = await challanService.cancelChallan({
    actor: req.user,
    id: req.params.id,
    reason: req.body.reason,
  });
  return sendSuccess(res, {
    message: 'Challan cancelled',
    data: { challan },
  });
});

const createReplacement = asyncHandler(async (req, res) => {
  const challan = await challanService.createReplacement({
    actor: req.user,
    id: req.params.id,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Replacement challan draft created',
    data: { challan },
  });
});

const setRelease = asyncHandler(async (req, res) => {
  const challan = await challanService.setRelease({
    actor: req.user,
    id: req.params.id,
    releasedToCustomer: req.body.releasedToCustomer,
  });
  return sendSuccess(res, {
    message: 'Challan release status updated',
    data: { challan },
  });
});

const getChallanPdf = asyncHandler(async (req, res) => {
  const { filename, buffer } = await challanService.getChallanPdf(req.params.id);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  res.setHeader('Content-Length', String(buffer.length));
  res.send(buffer);
});

const uploadFile = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError('File is required', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  const file = await challanService.uploadChallanFile({
    actor: req.user,
    id: req.params.id,
    file: req.file,
    type: req.body?.type,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Challan file uploaded',
    data: { file },
  });
});

const getFileUrl = asyncHandler(async (req, res) => {
  const result = await challanService.getChallanFileSignedUrl({
    id: req.params.id,
    fileId: req.params.fileId,
  });
  return sendSuccess(res, {
    message: 'Signed URL generated',
    data: result,
  });
});

const serveSignedFile = asyncHandler(async (req, res) => {
  const { fullPath, mimeType, sizeBytes } = await challanService.streamChallanFile({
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
  createDraft,
  listChallans,
  getChallanById,
  updateDraft,
  issueChallan,
  cancelChallan,
  createReplacement,
  setRelease,
  getChallanPdf,
  uploadFile,
  getFileUrl,
  serveSignedFile,
};
