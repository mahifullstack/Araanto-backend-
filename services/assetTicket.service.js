const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { Asset, ASSET_STATUS } = require('../models/Asset');
const { AssetActivity, ASSET_ACTIVITY_EVENTS } = require('../models/AssetActivity');
const { Complaint, COMPLAINT_STATUS } = require('../models/Complaint');

const UNUSABLE_STATUSES = [ASSET_STATUS.REPLACED, ASSET_STATUS.REMOVED];
const OPEN_STATUSES = [
  COMPLAINT_STATUS.NEW,
  COMPLAINT_STATUS.UNDER_REVIEW,
  COMPLAINT_STATUS.ASSIGNED,
  COMPLAINT_STATUS.IN_PROGRESS,
];

/**
 * Validates that an asset exists, belongs to customerId, and is usable for new tickets.
 * Returns { asset, openTicketWarning }.
 */
async function validateAssetForTicket({ assetId, customerId }) {
  const asset = await Asset.findById(assetId).lean();
  if (!asset) {
    throw new AppError('Asset not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if (asset.customerId.toString() !== customerId.toString()) {
    throw new AppError(
      'Asset does not belong to this customer',
      409,
      ERROR_CODES.ASSET_CUSTOMER_MISMATCH
    );
  }
  if (UNUSABLE_STATUSES.includes(asset.status)) {
    throw new AppError(
      `Cannot create or link a ticket for a ${asset.status} asset`,
      409,
      ERROR_CODES.ASSET_NOT_USABLE
    );
  }

  const openTicket = await Complaint.findOne({
    assetId: asset._id,
    status: { $in: OPEN_STATUSES },
  })
    .select('complaintNo status')
    .lean();

  return {
    asset,
    openTicketWarning: openTicket
      ? {
          message: `Asset already has an open ticket: ${openTicket.complaintNo}`,
          complaintNo: openTicket.complaintNo,
          status: openTicket.status,
        }
      : null,
  };
}

/**
 * Links an asset to an existing non-CLOSED ticket atomically.
 * Sets assetId AND adminClosureRequired=true in ONE atomic update.
 */
async function linkAssetToTicket({ actor, complaintId, assetId }) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    throw new AppError('Ticket not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if (complaint.status === COMPLAINT_STATUS.CLOSED) {
    throw new AppError(
      'Cannot link an asset to a CLOSED ticket',
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  const { asset, openTicketWarning } = await validateAssetForTicket({
    assetId,
    customerId: complaint.customerId,
  });

  const updated = await Complaint.findOneAndUpdate(
    { _id: complaint._id, status: { $ne: COMPLAINT_STATUS.CLOSED } },
    {
      $set: {
        assetId: asset._id,
        adminClosureRequired: true,
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError('Ticket was closed concurrently', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }

  await AssetActivity.create({
    assetId: asset._id,
    event: ASSET_ACTIVITY_EVENTS.TICKET_LINKED,
    actorId: actor.id,
    note: `Linked to ticket ${updated.complaintNo}`,
  });

  return {
    complaintId: updated.id,
    complaintNo: updated.complaintNo,
    assetId: asset._id.toString(),
    adminClosureRequired: updated.adminClosureRequired,
    isAssetTicket: true,
    openTicketWarning,
  };
}

/**
 * Unlinks an asset from a non-CLOSED ticket.
 * Per spec, adminClosureRequired stays true until Admin explicitly changes it.
 */
async function unlinkAssetFromTicket({ actor, complaintId, reason }) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    throw new AppError('Ticket not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if (complaint.status === COMPLAINT_STATUS.CLOSED) {
    throw new AppError(
      'Cannot unlink an asset from a CLOSED ticket',
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }
  if (!complaint.assetId) {
    throw new AppError('Ticket has no linked asset', 404, ERROR_CODES.NOT_FOUND);
  }

  const oldAssetId = complaint.assetId;
  const updated = await Complaint.findOneAndUpdate(
    { _id: complaint._id, status: { $ne: COMPLAINT_STATUS.CLOSED }, assetId: oldAssetId },
    { $set: { assetId: null } },
    { new: true }
  );
  if (!updated) {
    throw new AppError('Ticket changed concurrently', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }

  await AssetActivity.create({
    assetId: oldAssetId,
    event: ASSET_ACTIVITY_EVENTS.TICKET_UNLINKED,
    actorId: actor.id,
    note: `Unlinked from ticket ${updated.complaintNo}: ${reason}`,
  });

  return {
    complaintId: updated.id,
    complaintNo: updated.complaintNo,
    assetId: null,
    adminClosureRequired: updated.adminClosureRequired,
  };
}

module.exports = {
  validateAssetForTicket,
  linkAssetToTicket,
  unlinkAssetFromTicket,
};
