const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const invoiceService = require('../services/invoice.service');
const creditNoteService = require('../services/creditNote.service');

const createDraft = asyncHandler(async (req, res) => {
  const invoice = await invoiceService.createDraft({ actor: req.user, payload: req.body });
  return sendSuccess(res, { statusCode: 201, message: 'Invoice draft created', data: { invoice } });
});
const listInvoices = asyncHandler(async (req, res) => {
  const result = await invoiceService.listInvoices({ query: req.query });
  return sendSuccess(res, { message: 'Invoices fetched', data: { invoices: result.invoices }, meta: result.meta });
});
const getInvoiceById = asyncHandler(async (req, res) => {
  const invoice = await invoiceService.getInvoiceById(req.params.id);
  return sendSuccess(res, { message: 'Invoice fetched', data: { invoice } });
});
const updateDraft = asyncHandler(async (req, res) => {
  const invoice = await invoiceService.updateDraft({ actor: req.user, id: req.params.id, payload: req.body });
  return sendSuccess(res, { message: 'Invoice draft updated', data: { invoice } });
});
const issueInvoice = asyncHandler(async (req, res) => {
  const invoice = await invoiceService.issueInvoice({ actor: req.user, id: req.params.id });
  return sendSuccess(res, { message: 'Invoice issued', data: { invoice } });
});
const cancelInvoice = asyncHandler(async (req, res) => {
  const invoice = await invoiceService.cancelInvoice({ actor: req.user, id: req.params.id, reason: req.body.reason });
  return sendSuccess(res, { message: 'Invoice cancelled', data: { invoice } });
});
const setRelease = asyncHandler(async (req, res) => {
  const invoice = await invoiceService.setRelease({ actor: req.user, id: req.params.id, releasedToCustomer: req.body.releasedToCustomer });
  return sendSuccess(res, { message: 'Invoice release updated', data: { invoice } });
});
const issueCreditNote = asyncHandler(async (req, res) => {
  const creditNote = await creditNoteService.issueCreditNote({ actor: req.user, invoiceId: req.params.id, payload: req.body });
  return sendSuccess(res, { statusCode: 201, message: 'Credit note issued', data: { creditNote } });
});
const listCreditNotes = asyncHandler(async (_req, res) => {
  const creditNotes = await creditNoteService.listCreditNotes();
  return sendSuccess(res, { message: 'Credit notes fetched', data: { creditNotes } });
});
const setChallanCharge = asyncHandler(async (req, res) => {
  const challan = await invoiceService.setChallanCharge({
    actor: req.user,
    challanId: req.params.id,
    chargeable: req.body.chargeable,
    valuePaise: req.body.valuePaise,
  });
  return sendSuccess(res, { message: 'Challan charge updated', data: { challan } });
});

module.exports = {
  createDraft,
  listInvoices,
  getInvoiceById,
  updateDraft,
  issueInvoice,
  cancelInvoice,
  setRelease,
  issueCreditNote,
  listCreditNotes,
  setChallanCharge,
};
