const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const challanService = require('../services/challan.service');

const listMyChallans = asyncHandler(async (req, res) => {
  const challans = await challanService.listMyChallans(req.user.id);
  return sendSuccess(res, {
    message: 'Challans fetched',
    data: { challans },
  });
});

const getMyChallanById = asyncHandler(async (req, res) => {
  const challan = await challanService.getMyChallanById(req.user.id, req.params.id);
  return sendSuccess(res, {
    message: 'Challan fetched',
    data: { challan },
  });
});

const getMyChallanPdf = asyncHandler(async (req, res) => {
  const { filename, buffer } = await challanService.getChallanPdf(req.params.id, req.user.id);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  res.setHeader('Content-Length', String(buffer.length));
  res.send(buffer);
});

module.exports = {
  listMyChallans,
  getMyChallanById,
  getMyChallanPdf,
};
