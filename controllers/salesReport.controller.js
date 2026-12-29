const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const salesReportService = require('../services/salesReport.service');

const getSummary = asyncHandler(async (req, res) => {
  const summary = await salesReportService.getSalesSummary({
    actor: req.user,
    query: req.query,
  });

  return sendSuccess(res, {
    message: 'Sales summary report fetched successfully',
    data: { summary },
  });
});

module.exports = {
  getSummary,
};
