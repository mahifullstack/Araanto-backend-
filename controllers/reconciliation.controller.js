const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const reconciliationService = require('../services/reconciliation.service');

const setMaterialHolder = asyncHandler(async (req, res) => {
  const challan = await reconciliationService.setMaterialHolder({
    actor: req.user,
    challanId: req.params.id,
    materialHolderId: req.body.materialHolderId,
  });
  return sendSuccess(res, { message: 'Material holder assigned', data: { challan } });
});

const getChallanReconciliation = asyncHandler(async (req, res) => {
  const reconciliation = await reconciliationService.getChallanReconciliation(req.params.id);
  return sendSuccess(res, { message: 'Reconciliation fetched', data: { reconciliation } });
});

const listReconciliations = asyncHandler(async (req, res) => {
  const result = await reconciliationService.listReconciliations({ query: req.query });
  return sendSuccess(res, {
    message: 'Reconciliations fetched',
    data: { reconciliations: result.reconciliations },
    meta: result.meta,
  });
});

const getEngineerBalances = asyncHandler(async (_req, res) => {
  const balances = await reconciliationService.getEngineerBalances();
  return sendSuccess(res, { message: 'Engineer balances fetched', data: { balances } });
});

const closeWithBalance = asyncHandler(async (req, res) => {
  const reconciliation = await reconciliationService.closeWithBalance({
    actor: req.user,
    challanId: req.params.id,
    reason: req.body.reason,
  });
  return sendSuccess(res, { message: 'Reconciliation closed with balance', data: { reconciliation } });
});

const setChallanAmount = asyncHandler(async (req, res) => {
  const challan = await reconciliationService.setChallanAmount({
    actor: req.user,
    challanId: req.params.id,
    valuePaise: req.body.valuePaise,
    note: req.body.note || '',
  });
  return sendSuccess(res, { message: 'Challan amount updated', data: { challan } });
});

module.exports = {
  setMaterialHolder,
  getChallanReconciliation,
  listReconciliations,
  getEngineerBalances,
  closeWithBalance,
  setChallanAmount,
};
