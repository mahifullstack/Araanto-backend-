const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const customerAppService = require('../services/customerApp.service');

const getAppConfig = asyncHandler(async (_req, res) => {
  return sendSuccess(res, { message: 'App config fetched', data: customerAppService.getAppConfig() });
});

const getHome = asyncHandler(async (req, res) => {
  const data = await customerAppService.getHomeSummary(req.user.id);
  return sendSuccess(res, { message: 'Customer home summary fetched', data });
});

const listPayables = asyncHandler(async (req, res) => {
  const items = await customerAppService.listPayables(req.user.id);
  return sendSuccess(res, { message: 'Payable invoices fetched', data: { items } });
});

module.exports = { getAppConfig, getHome, listPayables };
