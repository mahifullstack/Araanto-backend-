const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const repairReportService = require('../services/repairReport.service');

const getReport = asyncHandler(async (req, res) => {
  const report = await repairReportService.getRepairReport({
    type: req.params.type,
    query: req.query,
  });
  return sendSuccess(res, { message: 'Repair report fetched', data: { report } });
});

module.exports = { getReport };
