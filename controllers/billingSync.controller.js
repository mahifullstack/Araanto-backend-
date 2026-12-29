const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { SyncRun } = require('../models/SyncRun');
const { SyncRecord } = require('../models/SyncRecord');
const syncService = require('../services/billing/sync.service');
const { processOutboxItem } = require('../services/billing/outbox.service');
const { getBillingAdapter } = require('../services/billing/adapters');

const getStatus = asyncHandler(async (_req, res) => {
  const status = await syncService.getStatus();
  return sendSuccess(res, { message: 'Billing sync status fetched', data: status });
});

const testConnection = asyncHandler(async (_req, res) => {
  const result = await getBillingAdapter().testConnection();
  return sendSuccess(res, { message: 'Adapter test completed', data: result });
});

const getTemplate = asyncHandler(async (req, res) => {
  const entity = String(req.params.entity || 'INVOICE').toUpperCase();
  const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
  const file = await syncService.getTemplate({ entity, format });
  res.setHeader('Content-Type', file.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
  res.send(file.buffer);
});

const previewImport = asyncHandler(async (req, res) => {
  const result = await syncService.previewImport({
    actor: req.user,
    file: req.file,
    entity: String(req.body?.entity || 'INVOICE').toUpperCase(),
  });
  return sendSuccess(res, { statusCode: 201, message: 'Import preview generated', data: result });
});

const confirmImport = asyncHandler(async (req, res) => {
  const run = await syncService.confirmImport({ actor: req.user, runId: req.params.runId });
  return sendSuccess(res, { message: 'Import confirmed', data: { run } });
});

const exportData = asyncHandler(async (req, res) => {
  const entity = String(req.query.entity || 'INVOICE').toUpperCase();
  const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
  const file = await syncService.exportData({ entity, format });
  res.setHeader('Content-Type', file.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
  res.send(file.buffer);
});

const listRuns = asyncHandler(async (_req, res) => {
  const runs = await SyncRun.find().sort({ createdAt: -1 }).limit(50);
  return sendSuccess(res, { message: 'Sync runs fetched', data: { runs } });
});

const listRunRecords = asyncHandler(async (req, res) => {
  const filter = { runId: req.params.id };
  if (req.query.action) filter.action = req.query.action;
  const records = await SyncRecord.find(filter).sort({ rowNumber: 1, createdAt: 1 });
  return sendSuccess(res, { message: 'Sync records fetched', data: { records } });
});

const listUnmatched = asyncHandler(async (_req, res) => {
  const records = await SyncRecord.find({ action: 'UNMATCHED', resolvedAt: null }).sort({ createdAt: -1 });
  return sendSuccess(res, { message: 'Unmatched records fetched', data: { records } });
});

const mapUnmatched = asyncHandler(async (req, res) => {
  const result = await syncService.mapUnmatchedCustomer({
    actor: req.user,
    recordId: req.params.recordId,
    customerId: req.body.customerId,
  });
  return sendSuccess(res, { message: 'Customer mapped', data: result });
});

const resolveConflict = asyncHandler(async (req, res) => {
  const record = await syncService.resolveConflict({
    actor: req.user,
    recordId: req.params.recordId,
    decision: req.body.decision,
    reason: req.body.reason,
  });
  return sendSuccess(res, { message: 'Conflict resolved', data: { record } });
});

const retryOutbox = asyncHandler(async (req, res) => {
  const item = await processOutboxItem(req.params.id);
  return sendSuccess(res, { message: 'Outbox retry processed', data: { item } });
});

module.exports = {
  getStatus,
  testConnection,
  getTemplate,
  previewImport,
  confirmImport,
  exportData,
  listRuns,
  listRunRecords,
  listUnmatched,
  mapUnmatched,
  resolveConflict,
  retryOutbox,
};
