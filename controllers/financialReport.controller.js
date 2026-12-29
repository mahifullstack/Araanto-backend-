const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const financialReportService = require('../services/financialReport.service');

const getReport = asyncHandler(async (req, res) => {
  const report = await financialReportService.getFinancialReport({ type: req.params.type, query: req.query });
  return sendSuccess(res, { message: 'Financial report fetched', data: { report } });
});

module.exports = { getReport };
