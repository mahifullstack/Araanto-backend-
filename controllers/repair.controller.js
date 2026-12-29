const fs = require('fs');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const repairService = require('../services/repair.service');
const repairStatusService = require('../services/repairStatus.service');

const createRepair = asyncHandler(async (req, res) => {
  const repair = await repairService.createRepair({
    actor: req.user,
    payload: req.body,
    idempotencyKey: req.headers['idempotency-key'],
  });
  return sendSuccess(res, { statusCode: 201, message: 'Repair created', data: { repair } });
});

const listRepairs = asyncHandler(async (req, res) => {
  const result = await repairService.listRepairs({ query: req.query });
  return sendSuccess(res, {
    message: 'Repairs fetched',
    data: { repairs: result.repairs },
    meta: result.meta,
  });
});

const getRepairById = asyncHandler(async (req, res) => {
  const repair = await repairService.getRepairById({ id: req.params.id, actor: req.user });
  return sendSuccess(res, { message: 'Repair fetched', data: { repair } });
});

const updateRepair = asyncHandler(async (req, res) => {
  const repair = await repairService.updateRepair({
    actor: req.user,
    id: req.params.id,
    payload: req.body,
  });
  return sendSuccess(res, { message: 'Repair updated', data: { repair } });
});

const assignRepair = asyncHandler(async (req, res) => {
  const repair = await repairService.assignRepair({
    actor: req.user,
    id: req.params.id,
    ...req.body,
  });
  return sendSuccess(res, { message: 'Repair assigned', data: { repair } });
});

const changeStatus = asyncHandler(async (req, res) => {
  const repair = await repairStatusService.transitionRepairStatus({
    actor: req.user,
    repairId: req.params.id,
    ...req.body,
  });
  return sendSuccess(res, { message: 'Repair status updated', data: { repair } });
});

const addMovement = asyncHandler(async (req, res) => {
  const repair = await repairService.addMovement({
    actor: req.user,
    repairId: req.params.id,
    ...req.body,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Movement recorded', data: { repair } });
});

const createRepairChallan = asyncHandler(async (req, res) => {
  const challan = await repairService.createRepairChallan({
    actor: req.user,
    repairId: req.params.id,
    payload: req.body,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Repair challan draft created', data: { challan } });
});

const uploadPhoto = asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError('Photo file is required', 422, ERROR_CODES.VALIDATION_ERROR);
  const photo = await repairService.uploadPhoto({
    actor: req.user,
    repairId: req.params.id,
    file: req.file,
    stage: req.body?.stage,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Photo uploaded', data: { photo } });
});

const getPhotoUrl = asyncHandler(async (req, res) => {
  const result = await repairService.getPhotoSignedUrl({
    repairId: req.params.id,
    photoId: req.params.photoId,
    actor: req.user,
  });
  return sendSuccess(res, { message: 'Signed URL generated', data: result });
});

const serveSignedPhoto = asyncHandler(async (req, res) => {
  const { fullPath, mimeType, sizeBytes } = await repairService.streamPhoto({
    repairId: req.params.id,
    photoId: req.params.photoId,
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
  createRepair,
  listRepairs,
  getRepairById,
  updateRepair,
  assignRepair,
  changeStatus,
  addMovement,
  createRepairChallan,
  uploadPhoto,
  getPhotoUrl,
  serveSignedPhoto,
};
