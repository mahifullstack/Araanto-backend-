const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const ticketReportService = require('../services/ticketReport.service');

const getTimeReport = asyncHandler(async (req, res) => {
  const report = await ticketReportService.getTimeReport({ query: req.query });
  return sendSuccess(res, {
    message: 'Ticket time report fetched successfully',
    data: { report },
  });
});

module.exports = {
  getTimeReport,
};
