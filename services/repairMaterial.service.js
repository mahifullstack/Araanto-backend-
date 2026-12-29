const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { Repair } = require('../models/Repair');
const { CLOSED_OR_CANCELLED, isResponsibleForRepair, hasRepairManage } = require('./repairStatus.service');

function assertEditableAccess(repair, actor) {
  if (!repair) throw new AppError('Repair not found', 404, ERROR_CODES.NOT_FOUND);
  if (!hasRepairManage(actor) && !isResponsibleForRepair(repair, actor.id)) {
    throw new AppError('Repair not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if (CLOSED_OR_CANCELLED.includes(repair.status)) {
    throw new AppError(`Repair is ${repair.status} and locked`, 409, ERROR_CODES.REPAIR_LOCKED);
  }
}

async function addProgress({ actor, repairId, note }) {
  const repair = await Repair.findById(repairId);
  assertEditableAccess(repair, actor);

  const now = new Date();
  const updated = await Repair.findOneAndUpdate(
    { _id: repair._id, status: { $nin: CLOSED_OR_CANCELLED } },
    {
      $push: { progress: { note, by: actor.id, at: now } },
      $set: { lastProgressAt: now, updatedBy: actor.id },
    },
    { new: true }
  );
  if (!updated) throw new AppError('Repair is locked', 409, ERROR_CODES.REPAIR_LOCKED);
  return updated.progress[updated.progress.length - 1];
}

async function addMaterial({ actor, repairId, payload }) {
  const repair = await Repair.findById(repairId);
  assertEditableAccess(repair, actor);

  const now = new Date();
  const updated = await Repair.findOneAndUpdate(
    { _id: repair._id, status: { $nin: CLOSED_OR_CANCELLED } },
    {
      $push: {
        materials: {
          type: payload.type,
          itemName: payload.itemName,
          quantity: payload.quantity,
          unit: payload.unit || 'NOS',
          remarks: payload.remarks || '',
          by: actor.id,
          at: now,
          isVoid: false,
        },
      },
      $set: { lastProgressAt: now, updatedBy: actor.id },
    },
    { new: true }
  );
  if (!updated) throw new AppError('Repair is locked', 409, ERROR_CODES.REPAIR_LOCKED);
  return updated.materials[updated.materials.length - 1];
}

async function voidMaterial({ actor, repairId, materialId, reason }) {
  const repair = await Repair.findById(repairId);
  assertEditableAccess(repair, actor);

  const mat = repair.materials.id(materialId);
  if (!mat) throw new AppError('Material entry not found', 404, ERROR_CODES.NOT_FOUND);
  if (mat.isVoid) throw new AppError('Material entry is already void', 409, ERROR_CODES.INVALID_STATUS_CHANGE);

  mat.isVoid = true;
  mat.voidReason = reason;
  repair.updatedBy = actor.id;
  await repair.save();
  return mat;
}

module.exports = {
  addProgress,
  addMaterial,
  voidMaterial,
};
