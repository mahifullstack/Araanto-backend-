const { env } = require('../config/env');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { COMPLAINT_STATUS } = require('../models/Complaint');

/**
 * The SINGLE source of truth deciding whether a given user may close a ticket.
 * Returns { canClose: boolean, closeBlockedReason: string | null }.
 */
function evaluateClosurePolicy(complaint, actor) {
  if (!complaint || !actor) {
    return { canClose: false, closeBlockedReason: 'NOT_AUTHORIZED' };
  }

  if (complaint.status !== COMPLAINT_STATUS.COMPLETED) {
    return {
      canClose: false,
      closeBlockedReason: `Ticket must be COMPLETED before closing (current: ${complaint.status})`,
    };
  }

  if (actor.role === ROLES.ENGINEER) {
    return {
      canClose: false,
      closeBlockedReason: 'ENGINEER_CANNOT_CLOSE',
    };
  }

  if (actor.role === ROLES.CUSTOMER) {
    const ownerId = complaint.customerId?._id
      ? complaint.customerId._id.toString()
      : complaint.customerId?.toString();

    if (!ownerId || ownerId !== actor.id) {
      return { canClose: false, closeBlockedReason: 'NOT_OWNER' };
    }

    if (!env.CUSTOMER_CLOSE_ENABLED) {
      return { canClose: false, closeBlockedReason: 'CUSTOMER_CLOSE_DISABLED' };
    }

    if (complaint.adminClosureRequired === true) {
      return { canClose: false, closeBlockedReason: 'ADMIN_CLOSURE_REQUIRED' };
    }

    if (complaint.assetId) {
      return { canClose: false, closeBlockedReason: 'ASSET_REQUIRES_ADMIN_CLOSURE' };
    }

    return { canClose: true, closeBlockedReason: null };
  }

  const isSuperAdmin = actor.role === ROLES.SUPER_ADMIN;
  const hasClosePerm =
    isSuperAdmin ||
    (actor.role === ROLES.ADMIN &&
      Array.isArray(actor.permissions) &&
      actor.permissions.includes(PERMISSIONS.TICKET_CLOSE));

  if (hasClosePerm) {
    return { canClose: true, closeBlockedReason: null };
  }

  return { canClose: false, closeBlockedReason: 'FORBIDDEN' };
}

module.exports = {
  evaluateClosurePolicy,
};
