const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const engineerChallanService = require('../services/engineerChallan.service');

const listEngineerChallans = asyncHandler(async (req, res) => {
  const result = await engineerChallanService.listEngineerChallans({ query: req.query });
  return sendSuccess(res, {
    message: 'Engineer challans fetched',
    data: { engineerChallans: result.engineerChallans },
    meta: result.meta,
  });
});

const getEngineerChallanById = asyncHandler(async (req, res) => {
  const engineerChallan = await engineerChallanService.getEngineerChallanById({
    id: req.params.id,
  });
  return sendSuccess(res, { message: 'Engineer challan fetched', data: { engineerChallan } });
});

const approveEngineerChallan = asyncHandler(async (req, res) => {
  const engineerChallan = await engineerChallanService.approveEngineerChallan({
    actor: req.user,
    id: req.params.id,
    additionalDecisions: req.body.additionalDecisions || [],
    remarks: req.body.remarks || '',
  });
  return sendSuccess(res, { message: 'Engineer challan approved', data: { engineerChallan } });
});

const rejectEngineerChallan = asyncHandler(async (req, res) => {
  const engineerChallan = await engineerChallanService.rejectEngineerChallan({
    actor: req.user,
    id: req.params.id,
    remarks: req.body.remarks,
  });
  return sendSuccess(res, { message: 'Engineer challan rejected', data: { engineerChallan } });
});

module.exports = {
  listEngineerChallans,
  getEngineerChallanById,
  approveEngineerChallan,
  rejectEngineerChallan,
};
