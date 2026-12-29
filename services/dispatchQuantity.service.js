const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');

const WHOLE_UNITS = new Set(['NOS', 'PCS', 'SET']);

function round3(n) {
  return Math.round(Number(n) * 1000) / 1000;
}

/**
 * Computes ordered, dispatched, and pending quantities per item from challan.dispatchLedger.
 * Also returns overall dispatchState: NOT_DISPATCHED | PARTIALLY_DISPATCHED | FULLY_DISPATCHED.
 */
function computeChallanDispatchSummary(challan) {
  const dispatchedByItem = new Map();
  const dispatchedSerialsByItem = new Map();

  for (const entry of challan.dispatchLedger || []) {
    for (const item of entry.items || []) {
      const key = item.challanItemId.toString();
      dispatchedByItem.set(key, round3((dispatchedByItem.get(key) || 0) + item.quantity));
      if (!dispatchedSerialsByItem.has(key)) dispatchedSerialsByItem.set(key, new Set());
      const sSet = dispatchedSerialsByItem.get(key);
      for (const sn of item.serialNumbers || []) {
        sSet.add(String(sn).toUpperCase());
      }
    }
  }

  let totalOrdered = 0;
  let totalDispatched = 0;
  let allFull = true;

  const items = (challan.items || []).map((ci) => {
    const key = ci._id.toString();
    const ordered = round3(ci.quantity);
    const dispatched = round3(dispatchedByItem.get(key) || 0);
    const pending = round3(Math.max(0, ordered - dispatched));
    totalOrdered = round3(totalOrdered + ordered);
    totalDispatched = round3(totalDispatched + dispatched);
    if (pending > 0) allFull = false;

    return {
      challanItemId: key,
      itemName: ci.itemName,
      unit: ci.unit,
      ordered,
      dispatched,
      pending,
      orderedSerialNumbers: ci.serialNumbers || [],
      dispatchedSerialNumbers: Array.from(dispatchedSerialsByItem.get(key) || []),
    };
  });

  let dispatchState = 'NOT_DISPATCHED';
  if (totalDispatched > 0) {
    dispatchState = allFull && items.length > 0 ? 'FULLY_DISPATCHED' : 'PARTIALLY_DISPATCHED';
  }

  return {
    challanId: challan._id ? challan._id.toString() : challan.id,
    challanNo: challan.challanNo || null,
    dispatchState,
    totalOrdered,
    totalDispatched,
    totalPending: round3(Math.max(0, totalOrdered - totalDispatched)),
    items,
  };
}

/**
 * Validates requested dispatch items against a challan's current pending quantities & serial numbers.
 * When strict=false (PLANNED), returns warnings instead of throwing QUANTITY_EXCEEDS_PENDING.
 */
function validateDispatchItemsAgainstChallan(challan, requestedItems, { strict = true } = {}) {
  const summary = computeChallanDispatchSummary(challan);
  const itemMap = new Map(summary.items.map((i) => [i.challanItemId, i]));
  const warnings = [];
  const normalizedItems = [];

  for (const reqItem of requestedItems) {
    const key = reqItem.challanItemId.toString();
    const ci = itemMap.get(key);
    if (!ci) {
      throw new AppError(
        `Challan item ${key} not found on this challan`,
        422,
        ERROR_CODES.VALIDATION_ERROR
      );
    }

    const qty = round3(reqItem.quantity);
    if (WHOLE_UNITS.has(ci.unit) && !Number.isInteger(qty)) {
      throw new AppError(
        `Quantity must be a whole number for unit ${ci.unit}`,
        422,
        ERROR_CODES.VALIDATION_ERROR
      );
    }

    if (qty > ci.pending) {
      if (strict) {
        throw new AppError(
          `Requested quantity (${qty}) exceeds pending quantity (${ci.pending}) for item "${ci.itemName}"`,
          409,
          ERROR_CODES.QUANTITY_EXCEEDS_PENDING
        );
      }
      warnings.push({
        challanItemId: key,
        itemName: ci.itemName,
        requested: qty,
        pending: ci.pending,
        message: `Planned quantity (${qty}) exceeds currently pending (${ci.pending})`,
      });
    }

    const reqSerials = (reqItem.serialNumbers || []).map((s) => String(s).trim().toUpperCase());
    if (reqSerials.length > 0) {
      if (reqSerials.length > qty) {
        throw new AppError(
          `Serial numbers count exceeds quantity for item "${ci.itemName}"`,
          422,
          ERROR_CODES.VALIDATION_ERROR
        );
      }
      const allowedSet = new Set((ci.orderedSerialNumbers || []).map((s) => String(s).toUpperCase()));
      const alreadySentSet = new Set(ci.dispatchedSerialNumbers || []);
      for (const sn of reqSerials) {
        if (allowedSet.size > 0 && !allowedSet.has(sn)) {
          throw new AppError(
            `Serial number ${sn} does not belong to challan item "${ci.itemName}"`,
            422,
            ERROR_CODES.VALIDATION_ERROR
          );
        }
        if (strict && alreadySentSet.has(sn)) {
          throw new AppError(
            `Serial number ${sn} has already been dispatched`,
            409,
            ERROR_CODES.QUANTITY_EXCEEDS_PENDING
          );
        }
      }
    }

    normalizedItems.push({
      challanItemId: key,
      itemName: ci.itemName,
      unit: ci.unit,
      quantity: qty,
      serialNumbers: reqSerials,
    });
  }

  return { normalizedItems, warnings, summary };
}

module.exports = {
  round3,
  computeChallanDispatchSummary,
  validateDispatchItemsAgainstChallan,
};
