const fs = require('fs');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const assetService = require('../services/asset.service');
const assetTicketService = require('../services/assetTicket.service');
const assetHistoryService = require('../services/assetHistory.service');

const createAsset = asyncHandler(async (req, res) => {
  const asset = await assetService.createAsset({ actor: req.user, payload: req.body });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Asset registered successfully',
    data: { asset },
  });
});

const listAssets = asyncHandler(async (req, res) => {
  const result = await assetService.listAssets({ query: req.query });
  return sendSuccess(res, {
    message: 'Assets fetched successfully',
    data: { assets: result.assets },
    meta: result.meta,
  });
});

const getAssetById = asyncHandler(async (req, res) => {
  const asset = await assetService.getAssetById(req.params.id);
  return sendSuccess(res, {
    message: 'Asset fetched successfully',
    data: { asset },
  });
});

const updateAsset = asyncHandler(async (req, res) => {
  const asset = await assetService.updateAsset({
    actor: req.user,
    id: req.params.id,
    payload: req.body,
  });
  return sendSuccess(res, {
    message: 'Asset updated successfully',
    data: { asset },
  });
});

const updateAssetStatus = asyncHandler(async (req, res) => {
  const asset = await assetService.updateAssetStatus({
    actor: req.user,
    id: req.params.id,
    status: req.body.status,
    reason: req.body.reason,
    replacedByAssetId: req.body.replacedByAssetId,
  });
  return sendSuccess(res, {
    message: 'Asset status updated successfully',
    data: { asset },
  });
});

const uploadFile = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError('File is required', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  const file = await assetService.addAssetFile({
    actor: req.user,
    id: req.params.id,
    file: req.file,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Asset file uploaded',
    data: { file },
  });
});

const updateFileVisibility = asyncHandler(async (req, res) => {
  const file = await assetService.updateAssetFileVisibility({
    actor: req.user,
    id: req.params.id,
    fileId: req.params.fileId,
    visibleToCustomer: req.body.visibleToCustomer,
  });
  return sendSuccess(res, {
    message: 'File visibility updated',
    data: { file },
  });
});

const deleteFile = asyncHandler(async (req, res) => {
  await assetService.removeAssetFile({
    actor: req.user,
    id: req.params.id,
    fileId: req.params.fileId,
  });
  return sendSuccess(res, {
    message: 'Asset file removed',
    data: { deleted: true },
  });
});

const getFileUrl = asyncHandler(async (req, res) => {
  const result = await assetService.getAssetFileSignedUrl({
    id: req.params.id,
    fileId: req.params.fileId,
  });
  return sendSuccess(res, {
    message: 'Signed URL generated',
    data: result,
  });
});

const serveSignedFile = asyncHandler(async (req, res) => {
  const { fullPath, mimeType, sizeBytes } = await assetService.streamAssetFile({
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

const getHistory = asyncHandler(async (req, res) => {
  const history = await assetHistoryService.getAssetHistory({
    assetId: req.params.id,
    audience: 'ADMIN',
    section: req.query.section,
    page: req.query.page,
    limit: req.query.limit,
  });
  return sendSuccess(res, {
    message: 'Asset history fetched',
    data: history,
  });
});

const linkAssetToTicket = asyncHandler(async (req, res) => {
  const result = await assetTicketService.linkAssetToTicket({
    actor: req.user,
    complaintId: req.params.id,
    assetId: req.body.assetId,
  });
  return sendSuccess(res, {
    message: 'Asset linked to ticket',
    data: result,
  });
});

const unlinkAssetFromTicket = asyncHandler(async (req, res) => {
  const result = await assetTicketService.unlinkAssetFromTicket({
    actor: req.user,
    complaintId: req.params.id,
    reason: req.body.reason,
  });
  return sendSuccess(res, {
    message: 'Asset unlinked from ticket',
    data: result,
  });
});

// Engineer job asset endpoints
const getEngineerJobAsset = asyncHandler(async (req, res) => {
  const { asset } = await assetService.getEngineerJobAsset(req.user.id, req.params.id);
  const history = await assetHistoryService.getAssetHistory({
    assetId: asset._id,
    audience: 'ENGINEER',
    section: 'tickets',
    page: 1,
    limit: 10,
  });
  return sendSuccess(res, {
    message: 'Job asset fetched',
    data: {
      asset: assetService.buildAssetSummary(asset),
      history: history.tickets,
    },
  });
});

const getEngineerJobAssetHistory = asyncHandler(async (req, res) => {
  const { asset } = await assetService.getEngineerJobAsset(req.user.id, req.params.id);
  const history = await assetHistoryService.getAssetHistory({
    assetId: asset._id,
    audience: 'ENGINEER',
    section: req.query.section,
    page: req.query.page,
    limit: req.query.limit,
  });
  return sendSuccess(res, {
    message: 'Job asset history fetched',
    data: history,
  });
});

const getEngineerJobAssetFileUrl = asyncHandler(async (req, res) => {
  const { asset } = await assetService.getEngineerJobAsset(req.user.id, req.params.id);
  const result = await assetService.getAssetFileSignedUrl({
    id: asset._id.toString(),
    fileId: req.params.fileId,
  });
  return sendSuccess(res, {
    message: 'Signed URL generated',
    data: result,
  });
});

module.exports = {
  createAsset,
  listAssets,
  getAssetById,
  updateAsset,
  updateAssetStatus,
  uploadFile,
  updateFileVisibility,
  deleteFile,
  getFileUrl,
  serveSignedFile,
  getHistory,
  linkAssetToTicket,
  unlinkAssetFromTicket,
  getEngineerJobAsset,
  getEngineerJobAssetHistory,
  getEngineerJobAssetFileUrl,
};
