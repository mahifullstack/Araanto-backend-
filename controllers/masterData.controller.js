const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { listMasterTypes } = require('../services/masterData/registry');
const masterDataService = require('../services/masterData/masterData.service');

const getLookups = asyncHandler(async (req, res) => {
  const types = String(req.query.types || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  const { data, etag } = await masterDataService.getLookups({
    types,
    areaId: req.query.areaId || null,
    locationId: req.query.locationId || null,
    role: req.user.role,
  });
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'private, no-cache');
  if (req.headers['if-none-match'] && req.headers['if-none-match'] === etag) {
    return res.status(304).end();
  }
  return sendSuccess(res, { message: 'Lookups fetched', data });
});

const getMasterTypes = asyncHandler(async (_req, res) => {
  return sendSuccess(res, { message: 'Master types fetched', data: { items: listMasterTypes() } });
});

const listByType = asyncHandler(async (req, res) => {
  const { items, meta } = await masterDataService.listMasterData(req.params.type, req.query);
  return sendSuccess(res, { message: 'Master data fetched', data: { items }, meta });
});

const createByType = asyncHandler(async (req, res) => {
  const item = await masterDataService.createMasterValue({
    type: req.params.type,
    body: req.body,
    actorId: req.user.id,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Master value created', data: { item } });
});

const updateByType = asyncHandler(async (req, res) => {
  const item = await masterDataService.updateMasterValue({
    type: req.params.type,
    id: req.params.id,
    body: req.body,
    actorId: req.user.id,
  });
  return sendSuccess(res, { message: 'Master value updated', data: { item } });
});

const setStatus = asyncHandler(async (req, res) => {
  const item = await masterDataService.setMasterStatus({
    type: req.params.type,
    id: req.params.id,
    isActive: req.body.isActive,
    actorId: req.user.id,
  });
  return sendSuccess(res, { message: 'Master status updated', data: { item } });
});

const remove = asyncHandler(async (req, res) => {
  const data = await masterDataService.deleteMasterValue({
    type: req.params.type,
    id: req.params.id,
    actorId: req.user.id,
  });
  return sendSuccess(res, { message: 'Master value deleted', data });
});

const getUsage = asyncHandler(async (req, res) => {
  const usage = await masterDataService.getUsageCounts(req.params.type, req.params.id);
  return sendSuccess(res, { message: 'Master usage fetched', data: usage });
});

const getHistory = asyncHandler(async (req, res) => {
  const items = await masterDataService.getHistory(req.params.type, req.params.id);
  return sendSuccess(res, { message: 'Master history fetched', data: { items } });
});

module.exports = {
  getLookups,
  getMasterTypes,
  listByType,
  createByType,
  updateByType,
  setStatus,
  remove,
  getUsage,
  getHistory,
};
