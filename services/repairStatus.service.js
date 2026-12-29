const { ERROR_CODES, ROLES, PERMISSIONS } = require('../config/constants');
const AppError = require('../utils/AppError');
const { Repair, REPAIR_STATUS } = require('../models/Repair');
const { Asset, ASSET_STATUS } = require('../models/Asset');
const { AssetActivity, ASSET_ACTIVITY_EVENTS } = require('../models/AssetActivity');

const CLOSED_OR_CANCELLED = [REPAIR_STATUS.CLOSED, REPAIR_STATUS.CANCELLED];

const ALLOWED_REPAIR_TRANSITIONS = Object.freeze({
  [REPAIR_STATUS.NEW]: [REPAIR_STATUS.ASSIGNED, REPAIR_STATUS.CANCELLED],
  [REPAIR_STATUS.ASSIGNED]: [
    REPAIR_STATUS.RECEIVED,
    REPAIR_STATUS.UNDER_INSPECTION, // allowed when staying at CUSTOMER_SITE
    REPAIR_STATUS.CANCELLED,
  ],
  [REPAIR_STATUS.RECEIVED]: [REPAIR_STATUS.UNDER_INSPECTION, REPAIR_STATUS.CANCELLED],
  [REPAIR_STATUS.UNDER_INSPECTION]: [
    REPAIR_STATUS.IN_PROGRESS,
    REPAIR_STATUS.WAITING,
    REPAIR_STATUS.CANCELLED,
  ],
  [REPAIR_STATUS.IN_PROGRESS]: [
    REPAIR_STATUS.WAITING,
    REPAIR_STATUS.COMPLETED,
    REPAIR_STATUS.CANCELLED,
  ],
  [REPAIR_STATUS.WAITING]: [REPAIR_STATUS.IN_PROGRESS, REPAIR_STATUS.CANCELLED],
  [REPAIR_STATUS.COMPLETED]: [
    REPAIR_STATUS.IN_PROGRESS, // rework (Admin)
    REPAIR_STATUS.DELIVERED,
    REPAIR_STATUS.CLOSED, // INTERNAL only
  ],
  [REPAIR_STATUS.DELIVERED]: [REPAIR_STATUS.CLOSED],
  [REPAIR_STATUS.CLOSED]: [],
  [REPAIR_STATUS.CANCELLED]: [],
});

function hasRepairManage(actor) {
  return (
    actor.role === ROLES.SUPER_ADMIN ||
    (actor.role === ROLES.ADMIN &&
      Array.isArray(actor.permissions) &&
      actor.permissions.includes(PERMISSIONS.REPAIR_MANAGE))
  );
}

function isLeadOfRepair(repair, userId) {
  return (
    repair.responsible?.leadId &&
    repair.responsible.leadId.toString() === userId.toString()
  );
}

function isResponsibleForRepair(repair, userId) {
  return (repair.responsible?.userIds || []).some((id) => id.toString() === userId.toString());
}

async function syncAssetOnStatusChange({ repair, toStatus, actorId }) {
  if (!repair.assetId) return;

  if (toStatus === REPAIR_STATUS.RECEIVED) {
    const updatedAsset = await Asset.findOneAndUpdate(
      { _id: repair.assetId, status: ASSET_STATUS.ACTIVE },
      { $set: { status: ASSET_STATUS.UNDER_REPAIR, updatedBy: actorId } },
      { new: true }
    );
    if (updatedAsset) {
      await Repair.updateOne({ _id: repair._id }, { $set: { assetMarkedUnderRepair: true } });
      await AssetActivity.create({
        assetId: repair.assetId,
        event: ASSET_ACTIVITY_EVENTS.STATUS_CHANGED,
        actorId,
        changes: [{ field: 'status', from: ASSET_STATUS.ACTIVE, to: ASSET_STATUS.UNDER_REPAIR }],
        note: `Repair ${repair.repairNo} received`,
      });
    }
  } else if (
    [REPAIR_STATUS.DELIVERED, REPAIR_STATUS.CLOSED, REPAIR_STATUS.CANCELLED].includes(toStatus) &&
    repair.assetMarkedUnderRepair
  ) {
    const otherOpen = await Repair.countDocuments({
      _id: { $ne: repair._id },
      assetId: repair.assetId,
      status: { $nin: [REPAIR_STATUS.DELIVERED, REPAIR_STATUS.CLOSED, REPAIR_STATUS.CANCELLED] },
    });
    if (otherOpen === 0) {
      const updatedAsset = await Asset.findOneAndUpdate(
        { _id: repair.assetId, status: ASSET_STATUS.UNDER_REPAIR },
        { $set: { status: ASSET_STATUS.ACTIVE, updatedBy: actorId } },
        { new: true }
      );
      if (updatedAsset) {
        await AssetActivity.create({
          assetId: repair.assetId,
          event: ASSET_ACTIVITY_EVENTS.STATUS_CHANGED,
          actorId,
          changes: [{ field: 'status', from: ASSET_STATUS.UNDER_REPAIR, to: ASSET_STATUS.ACTIVE }],
          note: `Repair ${repair.repairNo} ${toStatus.toLowerCase()}`,
        });
      }
    }
  }
}

async function transitionRepairStatus({
  actor,
  repairId,
  to,
  note = '',
  workDone = '',
  receivedByName = '',
  currentLocation = null,
}) {
  const repair = await Repair.findById(repairId);
  if (!repair) throw new AppError('Repair not found', 404, ERROR_CODES.NOT_FOUND);

  if (CLOSED_OR_CANCELLED.includes(repair.status)) {
    throw new AppError(
      `Repair is ${repair.status} and cannot be modified`,
      409,
      ERROR_CODES.REPAIR_LOCKED
    );
  }

  const from = repair.status;
  const allowed = ALLOWED_REPAIR_TRANSITIONS[from] || [];
  if (!allowed.includes(to)) {
    throw new AppError(
      `Invalid status transition from ${from} to ${to}`,
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  const isAdmin = hasRepairManage(actor);
  const isLead = isLeadOfRepair(repair, actor.id);
  const isResp = isResponsibleForRepair(repair, actor.id);

  if (to === REPAIR_STATUS.ASSIGNED) {
    if (!isAdmin) throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
    if (!repair.categoryId || !repair.currentLocation?.type || !(repair.responsible?.userIds?.length > 0)) {
      throw new AppError(
        'Category, location, and responsible staff are required before ASSIGNED',
        422,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
  } else if (to === REPAIR_STATUS.RECEIVED || to === REPAIR_STATUS.UNDER_INSPECTION || to === REPAIR_STATUS.WAITING) {
    if (!isAdmin && !isResp) throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
    if (to === REPAIR_STATUS.WAITING && (!note || note.trim().length < 3)) {
      throw new AppError('A reason (note) is required for WAITING status', 422, ERROR_CODES.VALIDATION_ERROR);
    }
  } else if (to === REPAIR_STATUS.IN_PROGRESS) {
    if (from === REPAIR_STATUS.COMPLETED) {
      if (!isAdmin) throw new AppError('Only Admin can reopen completed repair for rework', 403, ERROR_CODES.FORBIDDEN);
      if (!note || note.trim().length < 3) {
        throw new AppError('A reason (note) is required for rework', 422, ERROR_CODES.VALIDATION_ERROR);
      }
    } else if (!isAdmin && !isResp) {
      throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
    }
  } else if (to === REPAIR_STATUS.COMPLETED) {
    if (!isAdmin && !isLead) throw new AppError('Only lead or Admin can complete repair', 403, ERROR_CODES.FORBIDDEN);
    if (!workDone || workDone.trim().length < 3) {
      throw new AppError('workDone is required to complete repair', 422, ERROR_CODES.VALIDATION_ERROR);
    }
  } else if (to === REPAIR_STATUS.DELIVERED) {
    if (!isAdmin && !isLead) throw new AppError('Only lead or Admin can mark repair delivered', 403, ERROR_CODES.FORBIDDEN);
    if (!receivedByName || receivedByName.trim().length < 2) {
      throw new AppError('receivedByName is required to mark delivered', 422, ERROR_CODES.VALIDATION_ERROR);
    }
  } else if (to === REPAIR_STATUS.CLOSED) {
    if (!isAdmin) throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
    if (from === REPAIR_STATUS.COMPLETED && repair.source !== 'INTERNAL') {
      throw new AppError(
        'Only INTERNAL repairs can be closed directly from COMPLETED',
        409,
        ERROR_CODES.INVALID_STATUS_CHANGE
      );
    }
  } else if (to === REPAIR_STATUS.CANCELLED) {
    if (!isAdmin) throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
    if (!note || note.trim().length < 3) {
      throw new AppError('A reason (note) is required to cancel repair', 422, ERROR_CODES.VALIDATION_ERROR);
    }
  }

  const now = new Date();
  const setPatch = {
    status: to,
    lastProgressAt: now,
    updatedBy: actor.id,
  };
  const pushPatch = {
    statusHistory: { from, to, by: actor.id, note: note || '', at: now },
  };

  if (to === REPAIR_STATUS.RECEIVED && currentLocation) {
    pushPatch.movements = {
      from: repair.currentLocation,
      to: currentLocation,
      fromCustodianId: repair.currentCustodianId || null,
      toCustodianId: actor.id,
      note: note || 'Received for repair',
      by: actor.id,
      at: now,
    };
    setPatch.currentLocation = currentLocation;
    setPatch.currentCustodianId = actor.id;
  }

  if (to === REPAIR_STATUS.COMPLETED) {
    setPatch.completion = { workDone, completedBy: actor.id, completedAt: now };
  }

  if (to === REPAIR_STATUS.DELIVERED) {
    setPatch.deliveredAt = now;
    setPatch.receivedByName = receivedByName;
    const deliveredLoc = { type: 'CUSTOMER_SITE', locationId: null, addressText: '' };
    pushPatch.movements = {
      from: repair.currentLocation,
      to: deliveredLoc,
      fromCustodianId: repair.currentCustodianId || null,
      toCustodianId: null,
      note: `Delivered to ${receivedByName}`,
      by: actor.id,
      at: now,
    };
    setPatch.currentLocation = deliveredLoc;
    setPatch.currentCustodianId = null;
  }

  if (to === REPAIR_STATUS.CLOSED) {
    setPatch.closedBy = actor.id;
    setPatch.closedAt = now;
    setPatch.closeRemarks = note || '';
  }

  if (to === REPAIR_STATUS.CANCELLED) {
    setPatch.cancelReason = note;
  }

  const updated = await Repair.findOneAndUpdate(
    { _id: repair._id, status: from },
    { $set: setPatch, $push: pushPatch },
    { new: true }
  );
  if (!updated) {
    throw new AppError('Repair status changed concurrently', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }

  await syncAssetOnStatusChange({ repair: updated, toStatus: to, actorId: actor.id });
  return updated;
}

module.exports = {
  ALLOWED_REPAIR_TRANSITIONS,
  CLOSED_OR_CANCELLED,
  hasRepairManage,
  isLeadOfRepair,
  isResponsibleForRepair,
  transitionRepairStatus,
};
