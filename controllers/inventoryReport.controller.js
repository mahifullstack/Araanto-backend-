const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const inventoryReportService = require('../services/inventoryReport.service');

const getReport = asyncHandler(async (req, res) => {
  const report = await inventoryReportService.getInventoryReport({
    type: req.params.type,
    query: req.query,
  });
  return sendSuccess(res, { message: 'Inventory report fetched', data: { report } });
});

module.exports = { getReport };
