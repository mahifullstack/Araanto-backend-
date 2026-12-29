const { ERROR_CODES, ROLES, USER_STATUS } = require('../config/constants');
const AppError = require('../utils/AppError');
const { round3 } = require('../utils/quantity');
const User = require('../models/User');
const { Complaint } = require('../models/Complaint');
const { Challan, CHALLAN_STATUS } = require('../models/Challan');

/**
 * Single source of truth for ALL reconciliation calculations on an office challan.
 */
function computeReconciliation(challan) {
  const ledger = challan.reconciliation?.ledger || [];
  const usedMap = new Map();
  const retMap = new Map();
  const dmgMap = new Map();
  const missMap = new Map();
  const pendUsedMap = new Map();
  const pendRetMap = new Map();
  const usedSerialsMap = new Map();
  const retSerialsMap = new Map();

  let hasPending = false;
  const approvedAdditional = [];
  const allAdditional = [];
  let hasDamaged = false;
  let hasMissing = false;

  for (const entry of ledger) {
    if (entry.state === 'SUBMITTED') hasPending = true;
    for (const l of entry.lines || []) {
      const k = l.officeItemId.toString();
      usedMap.set(k, round3((usedMap.get(k) || 0) + (l.used || 0)));
      retMap.set(k, round3((retMap.get(k) || 0) + (l.returned || 0)));
      dmgMap.set(k, round3((dmgMap.get(k) || 0) + (l.damaged || 0)));
      missMap.set(k, round3((missMap.get(k) || 0) + (l.missing || 0)));
      if ((l.damaged || 0) > 0) hasDamaged = true;
      if ((l.missing || 0) > 0) hasMissing = true;

      if (entry.state === 'SUBMITTED') {
        pendUsedMap.set(k, round3((pendUsedMap.get(k) || 0) + (l.used || 0)));
        pendRetMap.set(k, round3((pendRetMap.get(k) || 0) + (l.returned || 0)));
      }

      if (!usedSerialsMap.has(k)) usedSerialsMap.set(k, new Set());
      if (!retSerialsMap.has(k)) retSerialsMap.set(k, new Set());
      for (const sn of l.serialsUsed || []) usedSerialsMap.get(k).add(String(sn).toUpperCase());
      for (const sn of l.serialsReturned || []) retSerialsMap.get(k).add(String(sn).toUpperCase());
    }

    for (const a of entry.additional || []) {
      const bal = round3((a.quantityTaken || 0) - (a.used || 0) - (a.returned || 0));
      const row = {
        lineId: a.lineId.toString(),
        itemName: a.itemName,
        unit: a.unit,
        quantityTaken: round3(a.quantityTaken),
        used: round3(a.used),
        returned: round3(a.returned),
        balance: Math.max(0, bal),
        decision: a.decision,
        state: entry.state,
      };
      allAdditional.push(row);
      if (a.decision === 'APPROVED') approvedAdditional.push(row);
    }
  }

  let totalOfficeIssued = 0;
  let totalUsed = 0;
  let totalReturned = 0;
  let totalOfficeBalance = 0;

  const items = (challan.items || []).map((ci) => {
    const k = ci._id.toString();
    const issued = round3(ci.quantity);
    const used = round3(usedMap.get(k) || 0);
    const returned = round3(retMap.get(k) || 0);
    const damaged = round3(dmgMap.get(k) || 0);
    const missing = round3(missMap.get(k) || 0);
    // Per spec: damaged and missing are part of balance and do NOT reduce it
    const balance = round3(Math.max(0, issued - used - returned));

    totalOfficeIssued = round3(totalOfficeIssued + issued);
    totalUsed = round3(totalUsed + used);
    totalReturned = round3(totalReturned + returned);
    totalOfficeBalance = round3(totalOfficeBalance + balance);

    return {
      officeItemId: k,
      itemName: ci.itemName,
      unit: ci.unit,
      issued,
      used,
      returned,
      damaged,
      missing,
      balance,
      pendingApproval: round3((pendUsedMap.get(k) || 0) + (pendRetMap.get(k) || 0)),
      orderedSerialNumbers: (ci.serialNumbers || []).map((s) => String(s).toUpperCase()),
      serialsUsed: Array.from(usedSerialsMap.get(k) || []),
      serialsReturned: Array.from(retSerialsMap.get(k) || []),
    };
  });

  const additionalApprovedTotal = round3(
    approvedAdditional.reduce((s, a) => s + a.quantityTaken, 0)
  );
  const additionalBalanceTotal = round3(
    approvedAdditional.reduce((s, a) => s + a.balance, 0)
  );

  const totalIssued = round3(totalOfficeIssued + additionalApprovedTotal);
  const totalBalance = round3(totalOfficeBalance + additionalBalanceTotal);

  const mismatchFlags = [];
  if (totalBalance > 0) mismatchFlags.push('NOT_FULLY_ACCOUNTED');
  if (allAdditional.length > 0) mismatchFlags.push('ADDITIONAL_ITEM');
  if (hasDamaged) mismatchFlags.push('DAMAGED');
  if (hasMissing) mismatchFlags.push('MISSING');

  let status = 'NOT_STARTED';
  if (challan.reconciliation?.closedWithBalance?.at) {
    status = 'CLOSED_WITH_BALANCE';
  } else if (hasPending) {
    status = 'PENDING_REVIEW';
  } else if (ledger.length > 0) {
    status = totalBalance === 0 ? 'RECONCILED' : 'IN_PROGRESS';
  }

  return {
    challanId: challan._id ? challan._id.toString() : challan.id,
    challanNo: challan.challanNo || null,
    materialHolderId: challan.materialHolderId ? challan.materialHolderId.toString() : null,
    status,
    totalOfficeIssued,
    additionalApproved: additionalApprovedTotal,
    totalIssued,
    totalUsed,
    totalReturned,
    totalBalance,
    mismatchFlags,
    items,
    additionalItems: allAdditional,
    closedWithBalance: challan.reconciliation?.closedWithBalance?.at
      ? challan.reconciliation.closedWithBalance
      : null,
  };
}

async function setMaterialHolder({ actor, challanId, materialHolderId }) {
  const challan = await Challan.findById(challanId);
  if (!challan) throw new AppError('Challan not found', 404, ERROR_CODES.NOT_FOUND);
  if (challan.status === CHALLAN_STATUS.CANCELLED) {
    throw new AppError('Cannot assign holder to a cancelled challan', 409, ERROR_CODES.CHALLAN_LOCKED);
  }
  if (challan.status === CHALLAN_STATUS.ISSUED && challan.materialHolderId) {
    throw new AppError(
      'materialHolderId is already set on this ISSUED challan',
      409,
      ERROR_CODES.CHALLAN_LOCKED
    );
  }

  const eng = await User.findById(materialHolderId).select('role status name').lean();
  if (!eng || eng.role !== ROLES.ENGINEER || eng.status !== USER_STATUS.ACTIVE) {
    throw new AppError('materialHolderId must be an active ENGINEER', 409, ERROR_CODES.ENGINEER_NOT_AVAILABLE);
  }

  if (challan.links?.complaintId) {
    const comp = await Complaint.findById(challan.links.complaintId).select('assignment.engineers').lean();
    const isAssigned = (comp?.assignment?.engineers || []).some(
      (e) => e.engineerId.toString() === materialHolderId
    );
    if (!isAssigned) {
      throw new AppError(
        'Engineer must be assigned to the linked complaint',
        409,
        ERROR_CODES.ENGINEER_NOT_AVAILABLE
      );
    }
  }

  challan.materialHolderId = materialHolderId;
  challan.updatedBy = actor.id;
  await challan.save();
  return challan;
}

async function getChallanReconciliation(challanId) {
  const challan = await Challan.findById(challanId).lean();
  if (!challan) throw new AppError('Challan not found', 404, ERROR_CODES.NOT_FOUND);
  return computeReconciliation(challan);
}

async function listReconciliations({ query }) {
  const filter = {
    status: CHALLAN_STATUS.ISSUED,
    materialHolderId: { $ne: null },
  };
  if (query.engineerId) filter.materialHolderId = query.engineerId;

  const docs = await Challan.find(filter).sort({ challanDate: -1 }).lean();
  let rows = docs.map(computeReconciliation);
  if (query.status) rows = rows.filter((r) => r.status === query.status);

  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 20;
  const total = rows.length;
  const items = rows.slice((page - 1) * limit, page * limit);
  return {
    reconciliations: items,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function getEngineerBalances({ engineerId = null } = {}) {
  const filter = {
    status: CHALLAN_STATUS.ISSUED,
    materialHolderId: engineerId ? engineerId : { $ne: null },
  };
  const docs = await Challan.find(filter).lean();
  const byEng = new Map();

  for (const ch of docs) {
    const rec = computeReconciliation(ch);
    const key = ch.materialHolderId.toString();
    if (!byEng.has(key)) {
      byEng.set(key, { engineerId: key, challanCount: 0, totalIssued: 0, totalBalance: 0, challans: [] });
    }
    const bucket = byEng.get(key);
    bucket.challanCount += 1;
    bucket.totalIssued = round3(bucket.totalIssued + rec.totalIssued);
    bucket.totalBalance = round3(bucket.totalBalance + rec.totalBalance);
    bucket.challans.push({
      challanId: rec.challanId,
      challanNo: rec.challanNo,
      status: rec.status,
      totalBalance: rec.totalBalance,
    });
  }

  return Array.from(byEng.values());
}

async function closeWithBalance({ actor, challanId, reason }) {
  const challan = await Challan.findById(challanId).lean();
  if (!challan) throw new AppError('Challan not found', 404, ERROR_CODES.NOT_FOUND);
  if (challan.reconciliation?.closedWithBalance?.at) {
    throw new AppError('Reconciliation is already closed', 409, ERROR_CODES.RECONCILIATION_CLOSED);
  }
  const hasPending = (challan.reconciliation?.ledger || []).some((e) => e.state === 'SUBMITTED');
  if (hasPending) {
    throw new AppError(
      'Cannot close reconciliation while SUBMITTED engineer challans are pending review',
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  const now = new Date();
  const updated = await Challan.findOneAndUpdate(
    { _id: challan._id, 'reconciliation.closedWithBalance.at': null },
    {
      $set: {
        'reconciliation.closedWithBalance': { by: actor.id, at: now, reason },
        updatedBy: actor.id,
      },
    },
    { new: true }
  ).lean();

  if (!updated) throw new AppError('Reconciliation already closed', 409, ERROR_CODES.RECONCILIATION_CLOSED);
  return computeReconciliation(updated);
}

async function setChallanAmount({ actor, challanId, valuePaise, note = '' }) {
  const now = new Date();
  const updated = await Challan.findByIdAndUpdate(
    challanId,
    {
      $set: {
        amount: { valuePaise, addedBy: actor.id, addedAt: now, note },
        updatedBy: actor.id,
      },
      $push: {
        amountHistory: { valuePaise, by: actor.id, at: now, note },
      },
    },
    { new: true }
  ).select('challanNo amount amountHistory');

  if (!updated) throw new AppError('Challan not found', 404, ERROR_CODES.NOT_FOUND);
  return updated;
}

module.exports = {
  computeReconciliation,
  setMaterialHolder,
  getChallanReconciliation,
  listReconciliations,
  getEngineerBalances,
  closeWithBalance,
  setChallanAmount,
};
