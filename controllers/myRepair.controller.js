const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const repairService = require('../services/repair.service');

const listMyRepairs = asyncHandler(async (req, res) => {
  const repairs = await repairService.listMyRepairs(req.user.id);
  return sendSuccess(res, { message: 'Repairs fetched', data: { repairs } });
});

const getMyRepairById = asyncHandler(async (req, res) => {
  const repair = await repairService.getMyRepairById(req.user.id, req.params.id);
  return sendSuccess(res, { message: 'Repair fetched', data: { repair } });
});

module.exports = { listMyRepairs, getMyRepairById };
