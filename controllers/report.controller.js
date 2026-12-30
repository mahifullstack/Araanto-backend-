const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { ReportExportLog } = require('../models/ReportExportLog');
const { listAccessibleReports } = require('../services/reports/registry');
const { runReport, exportReport } = require('../services/reports/runner');

const listReports = asyncHandler(async (req, res) => {
  const items = listAccessibleReports(req.user);
  return sendSuccess(res, { message: 'Available reports fetched', data: { items } });
});

const getReport = asyncHandler(async (req, res) => {
  const { meta, data } = await runReport({
    key: req.params.key,
    user: req.user,
    query: req.query,
  });
  return sendSuccess(res, { message: 'Report generated', data, meta });
});

const exportReportHandler = asyncHandler(async (req, res) => {
  const { buffer, filename, contentType } = await exportReport({
    key: req.params.key,
    user: req.user,
    query: req.query,
    format: req.query.format || 'csv',
  });
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.status(200).send(buffer);
});

const listExportLogs = asyncHandler(async (_req, res) => {
  const items = await ReportExportLog.find({})
    .populate('userId', 'name role')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  return sendSuccess(res, { message: 'Report export logs fetched', data: { items } });
});

module.exports = {
  listReports,
  getReport,
  exportReportHandler,
  listExportLogs,
};
