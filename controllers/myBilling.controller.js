const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const invoiceService = require('../services/invoice.service');
const ledgerService = require('../services/ledger.service');

const listMyInvoices = asyncHandler(async (req, res) => {
  const result = await invoiceService.listInvoices({ query: req.query, customerId: req.user.id });
  return sendSuccess(res, { message: 'Invoices fetched', data: { invoices: result.invoices }, meta: result.meta });
});
const getMyInvoiceById = asyncHandler(async (req, res) => {
  const invoice = await invoiceService.getInvoiceById(req.params.id, req.user.id);
  return sendSuccess(res, { message: 'Invoice fetched', data: { invoice } });
});
const getMyBalance = asyncHandler(async (req, res) => {
  const balance = await ledgerService.getCustomerBalance(req.user.id);
  return sendSuccess(res, { message: 'Balance fetched', data: { balance } });
});

module.exports = { listMyInvoices, getMyInvoiceById, getMyBalance };
