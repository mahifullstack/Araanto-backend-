const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const engineerChallanService = require('../services/engineerChallan.service');
const reconciliationService = require('../services/reconciliation.service');

const listOfficeChallans = asyncHandler(async (req, res) => {
  const challans = await engineerChallanService.listEngineerOfficeChallans({
    engineerId: req.user.id,
    query: req.query,
  });
  return sendSuccess(res, { message: 'Office challans fetched', data: { challans } });
});

const getOfficeChallanById = asyncHandler(async (req, res) => {
  const challan = await engineerChallanService.getEngineerOfficeChallanById({
    engineerId: req.user.id,
    id: req.params.id,
  });
  return sendSuccess(res, { message: 'Office challan fetched', data: { challan } });
});

const createEngineerChallan = asyncHandler(async (req, res) => {
  const engineerChallan = await engineerChallanService.createEngineerChallan({
    actor: req.user,
    payload: req.body,
    idempotencyKey: req.headers['idempotency-key'],
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Engineer challan draft created',
    data: { engineerChallan },
  });
});

const listMyEngineerChallans = asyncHandler(async (req, res) => {
  const result = await engineerChallanService.listEngineerChallans({
    query: req.query,
    engineerId: req.user.id,
  });
  return sendSuccess(res, {
    message: 'Engineer challans fetched',
    data: { engineerChallans: result.engineerChallans },
    meta: result.meta,
  });
});

const getMyEngineerChallanById = asyncHandler(async (req, res) => {
  const engineerChallan = await engineerChallanService.getEngineerChallanById({
    id: req.params.id,
    engineerId: req.user.id,
  });
  return sendSuccess(res, { message: 'Engineer challan fetched', data: { engineerChallan } });
});

const updateEngineerChallan = asyncHandler(async (req, res) => {
  const engineerChallan = await engineerChallanService.updateEngineerChallan({
    actor: req.user,
    id: req.params.id,
    payload: req.body,
  });
  return sendSuccess(res, { message: 'Engineer challan updated', data: { engineerChallan } });
});

const submitEngineerChallan = asyncHandler(async (req, res) => {
  const engineerChallan = await engineerChallanService.submitEngineerChallan({
    actor: req.user,
    id: req.params.id,
  });
  return sendSuccess(res, { message: 'Engineer challan submitted', data: { engineerChallan } });
});

const getMaterialBalance = asyncHandler(async (req, res) => {
  const balances = await reconciliationService.getEngineerBalances({ engineerId: req.user.id });
  return sendSuccess(res, {
    message: 'Material balance fetched',
    data: { balance: balances[0] || { engineerId: req.user.id, challanCount: 0, totalIssued: 0, totalBalance: 0, challans: [] } },
  });
});

module.exports = {
  listOfficeChallans,
  getOfficeChallanById,
  createEngineerChallan,
  listMyEngineerChallans,
  getMyEngineerChallanById,
  updateEngineerChallan,
  submitEngineerChallan,
  getMaterialBalance,
};
