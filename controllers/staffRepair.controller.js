const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const repairService = require('../services/repair.service');
const repairStatusService = require('../services/repairStatus.service');
const repairMaterialService = require('../services/repairMaterial.service');

const listStaffRepairs = asyncHandler(async (req, res) => {
  const result = await repairService.listRepairs({ query: req.query, staffUserId: req.user.id });
  return sendSuccess(res, {
    message: 'Assigned repairs fetched',
    data: { repairs: result.repairs },
    meta: result.meta,
  });
});

const getStaffRepairById = asyncHandler(async (req, res) => {
  const repair = await repairService.getRepairById({
    id: req.params.id,
    actor: req.user,
    staffOnly: true,
  });
  return sendSuccess(res, { message: 'Repair fetched', data: { repair } });
});

const changeStatus = asyncHandler(async (req, res) => {
  const repair = await repairStatusService.transitionRepairStatus({
    actor: req.user,
    repairId: req.params.id,
    ...req.body,
  });
  return sendSuccess(res, { message: 'Repair status updated', data: { repair } });
});

const addProgress = asyncHandler(async (req, res) => {
  const progress = await repairMaterialService.addProgress({
    actor: req.user,
    repairId: req.params.id,
    note: req.body.note,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Progress added', data: { progress } });
});

const addMaterial = asyncHandler(async (req, res) => {
  const material = await repairMaterialService.addMaterial({
    actor: req.user,
    repairId: req.params.id,
    payload: req.body,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Material recorded', data: { material } });
});

const voidMaterial = asyncHandler(async (req, res) => {
  const material = await repairMaterialService.voidMaterial({
    actor: req.user,
    repairId: req.params.id,
    materialId: req.params.materialId,
    reason: req.body.reason,
  });
  return sendSuccess(res, { message: 'Material entry voided', data: { material } });
});

const addMovement = asyncHandler(async (req, res) => {
  const repair = await repairService.addMovement({
    actor: req.user,
    repairId: req.params.id,
    ...req.body,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Movement recorded', data: { repair } });
});

module.exports = {
  listStaffRepairs,
  getStaffRepairById,
  changeStatus,
  addProgress,
  addMaterial,
  voidMaterial,
  addMovement,
};
