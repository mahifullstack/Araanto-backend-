const { env } = require('../config/env');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { getFinancialYear } = require('../utils/financialYear');
const { getNextSequence } = require('../utils/sequence');
const { round3, isWholeUnit } = require('../utils/quantity');
const { Challan, CHALLAN_STATUS } = require('../models/Challan');
const { Complaint } = require('../models/Complaint');
const { EngineerChallan, ENGINEER_CHALLAN_STATUS } = require('../models/EngineerChallan');
const { computeReconciliation } = require('./reconciliation.service');

const MAX_RETRIES = 3;

async function generateEngineerChallanNo(date = new Date()) {
  const fy = getFinancialYear(date);
  const seq = await getNextSequence(`engineerChallan:${fy}`);
  return `${env.ENGINEER_CHALLAN_PREFIX}-${fy}-${String(seq).padStart(4, '0')}`;
}

async function canEngineerAccessOfficeChallan(challan, engineerId) {
  if (!challan || challan.status !== CHALLAN_STATUS.ISSUED || !challan.materialHolderId) {
    return false;
  }
  if (challan.materialHolderId.toString() === engineerId.toString()) return true;
  if (challan.links?.complaintId) {
    const comp = await Complaint.findById(challan.links.complaintId).select('assignment.engineers').lean();
    return (comp?.assignment?.engineers || []).some(
      (e) => e.engineerId.toString() === engineerId.toString()
    );
  }
  return false;
}

function stripSensitiveOfficeChallan(challan) {
  const rec = computeReconciliation(challan);
  return {
    id: challan._id.toString(),
    challanNo: challan.challanNo,
    financialYear: challan.financialYear,
    transactionType: challan.transactionType,
    challanDate: challan.challanDate,
    complaintId: challan.links?.complaintId ? challan.links.complaintId.toString() : null,
    materialHolderId: challan.materialHolderId ? challan.materialHolderId.toString() : null,
    reconciliation: rec,
  };
}

async function listEngineerOfficeChallans({ engineerId, query }) {
  const assignedComplaints = await Complaint.find({
    'assignment.engineers.engineerId': engineerId,
  })
    .select('_id')
    .lean();
  const complaintIds = assignedComplaints.map((c) => c._id);

  const filter = {
    status: CHALLAN_STATUS.ISSUED,
    materialHolderId: { $ne: null },
    $or: [
      { materialHolderId: engineerId },
      ...(complaintIds.length ? [{ 'links.complaintId': { $in: complaintIds } }] : []),
    ],
  };
  if (query.complaintId) filter['links.complaintId'] = query.complaintId;

  const docs = await Challan.find(filter).sort({ challanDate: -1 }).lean();
  let items = docs.map(stripSensitiveOfficeChallan);
  if (query.pending === 'true') {
    items = items.filter((i) => i.reconciliation.totalBalance > 0);
  }
  return items;
}

async function getEngineerOfficeChallanById({ engineerId, id }) {
  const challan = await Challan.findById(id).lean();
  if (!challan || !(await canEngineerAccessOfficeChallan(challan, engineerId))) {
    throw new AppError('Office challan not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return stripSensitiveOfficeChallan(challan);
}

function normalizeAndMapLines(challan, rawLines = []) {
  const officeItemMap = new Map((challan.items || []).map((ci) => [ci._id.toString(), ci]));
  return rawLines.map((l) => {
    const oi = officeItemMap.get(l.officeItemId.toString());
    if (!oi) {
      throw new AppError(`officeItemId ${l.officeItemId} not found on office challan`, 422, ERROR_CODES.VALIDATION_ERROR);
    }
    if (isWholeUnit(oi.unit)) {
      for (const f of ['used', 'returned', 'damaged', 'missing']) {
        if (!Number.isInteger(l[f] || 0)) {
          throw new AppError(`${f} must be a whole number for unit ${oi.unit}`, 422, ERROR_CODES.VALIDATION_ERROR);
        }
      }
    }
    return {
      officeItemId: oi._id,
      itemName: oi.itemName,
      unit: oi.unit,
      used: round3(l.used || 0),
      returned: round3(l.returned || 0),
      damaged: round3(l.damaged || 0),
      missing: round3(l.missing || 0),
      serialsUsed: (l.serialsUsed || []).map((s) => s.toUpperCase()),
      serialsReturned: (l.serialsReturned || []).map((s) => s.toUpperCase()),
      remarks: l.remarks || '',
    };
  });
}

async function createEngineerChallan({ actor, payload, idempotencyKey }) {
  const normalizedKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim().length > 0
      ? idempotencyKey.trim()
      : null;
  if (normalizedKey) {
    const existing = await EngineerChallan.findOne({ engineerId: actor.id, idempotencyKey: normalizedKey });
    if (existing) return existing;
  }

  const challan = await Challan.findById(payload.officeChallanId).lean();
  if (!challan || !(await canEngineerAccessOfficeChallan(challan, actor.id))) {
    throw new AppError('Office challan not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if (challan.reconciliation?.closedWithBalance?.at) {
    throw new AppError('Office challan reconciliation is closed', 409, ERROR_CODES.RECONCILIATION_CLOSED);
  }

  const lines = normalizeAndMapLines(challan, payload.lines || []);
  const additionalItems = (payload.additionalItems || []).map((a) => ({
    ...a,
    decision: 'PENDING',
  }));

  return EngineerChallan.create({
    officeChallanId: challan._id,
    complaintId: challan.links?.complaintId || null,
    customerId: challan.customerId,
    engineerId: actor.id,
    visitDate: new Date(payload.visitDate),
    lines,
    additionalItems,
    remarks: payload.remarks || '',
    status: ENGINEER_CHALLAN_STATUS.DRAFT,
    idempotencyKey: normalizedKey,
  });
}

async function updateEngineerChallan({ actor, id, payload }) {
  const ec = await EngineerChallan.findOne({ _id: id, engineerId: actor.id });
  if (!ec) throw new AppError('Engineer challan not found', 404, ERROR_CODES.NOT_FOUND);
  if (![ENGINEER_CHALLAN_STATUS.DRAFT, ENGINEER_CHALLAN_STATUS.REJECTED].includes(ec.status)) {
    throw new AppError('Only DRAFT or REJECTED engineer challans can be edited', 409, ERROR_CODES.CHALLAN_LOCKED);
  }

  const challan = await Challan.findById(ec.officeChallanId).lean();
  if (payload.visitDate !== undefined) ec.visitDate = new Date(payload.visitDate);
  if (payload.lines !== undefined) ec.lines = normalizeAndMapLines(challan, payload.lines);
  if (payload.additionalItems !== undefined) {
    ec.additionalItems = payload.additionalItems.map((a) => ({ ...a, decision: 'PENDING' }));
  }
  if (payload.remarks !== undefined) ec.remarks = payload.remarks;
  await ec.save();
  return ec;
}

function validateSubmissionAgainstLedger(challan, ec) {
  const rec = computeReconciliation(challan);
  const itemMap = new Map(rec.items.map((i) => [i.officeItemId, i]));

  // Exclude this EC's previous entry if resubmitting
  const existingLedger = (challan.reconciliation?.ledger || []).find(
    (e) => e.engineerChallanId.toString() === ec._id.toString()
  );

  let anyPositive = false;
  for (const l of ec.lines || []) {
    const k = l.officeItemId.toString();
    const ri = itemMap.get(k);
    if (!ri) throw new AppError('Invalid officeItemId', 422, ERROR_CODES.VALIDATION_ERROR);
    if (l.used > 0 || l.returned > 0 || l.damaged > 0 || l.missing > 0) anyPositive = true;

    const prevLine = existingLedger?.lines?.find((pl) => pl.officeItemId.toString() === k);
    const prevUsedRet = round3((prevLine?.used || 0) + (prevLine?.returned || 0));
    const currentAvailable = round3(ri.balance + prevUsedRet);
    if (round3(l.used + l.returned) > currentAvailable) {
      throw new AppError(
        `used + returned (${round3(l.used + l.returned)}) exceeds available balance (${currentAvailable}) for "${ri.itemName}"`,
        409,
        ERROR_CODES.QUANTITY_EXCEEDS_ISSUED
      );
    }
    const newBalance = round3(currentAvailable - l.used - l.returned);
    if (round3(l.damaged + l.missing) > newBalance) {
      throw new AppError(
        `damaged + missing cannot exceed remaining balance (${newBalance}) for "${ri.itemName}"`,
        409,
        ERROR_CODES.QUANTITY_EXCEEDS_ISSUED
      );
    }

    // Serial checks
    const allSerials = [...(l.serialsUsed || []), ...(l.serialsReturned || [])];
    const allowedSet = new Set(ri.orderedSerialNumbers || []);
    const alreadyUsedSet = new Set([...ri.serialsUsed, ...ri.serialsReturned]);
    for (const sn of allSerials) {
      if (allowedSet.size > 0 && !allowedSet.has(sn)) {
        throw new AppError(`Serial ${sn} not valid for item "${ri.itemName}"`, 409, ERROR_CODES.SERIAL_NOT_VALID);
      }
      if (alreadyUsedSet.has(sn)) {
        throw new AppError(`Serial ${sn} already used or returned`, 409, ERROR_CODES.SERIAL_NOT_VALID);
      }
    }
  }

  for (const a of ec.additionalItems || []) {
    if (a.quantityTaken > 0) anyPositive = true;
  }

  if (!anyPositive) {
    throw new AppError('At least one quantity above 0 is required before submit', 422, ERROR_CODES.VALIDATION_ERROR);
  }
}

async function submitEngineerChallan({ actor, id }) {
  const ec = await EngineerChallan.findOne({ _id: id, engineerId: actor.id });
  if (!ec) throw new AppError('Engineer challan not found', 404, ERROR_CODES.NOT_FOUND);
  if (ec.status === ENGINEER_CHALLAN_STATUS.SUBMITTED) return ec;
  if (![ENGINEER_CHALLAN_STATUS.DRAFT, ENGINEER_CHALLAN_STATUS.REJECTED].includes(ec.status)) {
    throw new AppError('Only DRAFT or REJECTED engineer challans can be submitted', 409, ERROR_CODES.CHALLAN_LOCKED);
  }

  const now = new Date();
  let reserved = false;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt += 1) {
    const challan = await Challan.findById(ec.officeChallanId).lean();
    if (!challan) throw new AppError('Office challan not found', 404, ERROR_CODES.NOT_FOUND);
    if (challan.status !== CHALLAN_STATUS.ISSUED) {
      throw new AppError('Office challan is not ISSUED', 409, ERROR_CODES.CHALLAN_NOT_ISSUED);
    }
    if (challan.reconciliation?.closedWithBalance?.at) {
      throw new AppError('Reconciliation is closed', 409, ERROR_CODES.RECONCILIATION_CLOSED);
    }

    validateSubmissionAgainstLedger(challan, ec);

    const newEntry = {
      engineerChallanId: ec._id,
      lines: ec.lines.map((l) => ({
        officeItemId: l.officeItemId,
        used: l.used,
        returned: l.returned,
        damaged: l.damaged,
        missing: l.missing,
        serialsUsed: l.serialsUsed || [],
        serialsReturned: l.serialsReturned || [],
      })),
      additional: ec.additionalItems.map((a) => ({
        lineId: a._id,
        itemName: a.itemName,
        unit: a.unit,
        quantityTaken: a.quantityTaken,
        used: a.used,
        returned: a.returned,
        decision: 'PENDING',
      })),
      state: 'SUBMITTED',
      at: now,
    };

    const nextLedger = (challan.reconciliation?.ledger || []).filter(
      (e) => e.engineerChallanId.toString() !== ec._id.toString()
    );
    nextLedger.push(newEntry);

    const updatedChallan = await Challan.findOneAndUpdate(
      {
        _id: challan._id,
        status: CHALLAN_STATUS.ISSUED,
        'reconciliation.version': challan.reconciliation?.version || 0,
        'reconciliation.closedWithBalance.at': null,
      },
      {
        $set: { 'reconciliation.ledger': nextLedger },
        $inc: { 'reconciliation.version': 1 },
      },
      { new: true }
    );

    if (updatedChallan) {
      reserved = true;
      break;
    }
  }

  if (!reserved) {
    throw new AppError(
      'Concurrent reconciliation conflict. Please retry.',
      409,
      ERROR_CODES.QUANTITY_EXCEEDS_ISSUED
    );
  }

  if (!ec.engineerChallanNo) {
    ec.engineerChallanNo = await generateEngineerChallanNo(now);
  }
  ec.status = ENGINEER_CHALLAN_STATUS.SUBMITTED;
  ec.versions.push({
    version: ec.versions.length + 1,
    lines: ec.lines.map((l) => l.toObject()),
    additionalItems: ec.additionalItems.map((a) => a.toObject()),
    status: ENGINEER_CHALLAN_STATUS.SUBMITTED,
    by: actor.id,
    at: now,
    remarks: ec.remarks || '',
  });
  await ec.save();
  return ec;
}

async function approveEngineerChallan({ actor, id, additionalDecisions = [], remarks = '' }) {
  const ec = await EngineerChallan.findById(id);
  if (!ec) throw new AppError('Engineer challan not found', 404, ERROR_CODES.NOT_FOUND);
  if (ec.status !== ENGINEER_CHALLAN_STATUS.SUBMITTED) {
    throw new AppError('Only SUBMITTED engineer challans can be approved', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }
  if (ec.engineerId.toString() === actor.id.toString()) {
    throw new AppError('Cannot approve an engineer challan you created', 403, ERROR_CODES.FORBIDDEN);
  }

  const decisionMap = new Map(additionalDecisions.map((d) => [d.lineId, d.decision]));
  for (const a of ec.additionalItems || []) {
    const dec = decisionMap.get(a._id.toString());
    if (!dec) {
      throw new AppError(
        `Decision required for additional item "${a.itemName}"`,
        422,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
    a.decision = dec;
  }

  const now = new Date();
  ec.status = ENGINEER_CHALLAN_STATUS.APPROVED;
  ec.reviewedBy = actor.id;
  ec.reviewedAt = now;
  ec.reviewRemarks = remarks;
  await ec.save();

  // Update ledger entry state -> APPROVED and persist additional item decisions
  const challan = await Challan.findById(ec.officeChallanId).lean();
  if (challan) {
    const nextLedger = (challan.reconciliation?.ledger || []).map((e) => {
      if (e.engineerChallanId.toString() !== ec._id.toString()) return e;
      return {
        ...e,
        state: 'APPROVED',
        additional: (e.additional || []).map((a) => ({
          ...a,
          decision: decisionMap.get(a.lineId.toString()) || a.decision,
        })),
      };
    });
    await Challan.updateOne(
      { _id: challan._id },
      { $set: { 'reconciliation.ledger': nextLedger }, $inc: { 'reconciliation.version': 1 } }
    );
  }

  return ec;
}

async function rejectEngineerChallan({ actor, id, remarks }) {
  const ec = await EngineerChallan.findById(id);
  if (!ec) throw new AppError('Engineer challan not found', 404, ERROR_CODES.NOT_FOUND);
  if (ec.status !== ENGINEER_CHALLAN_STATUS.SUBMITTED) {
    throw new AppError('Only SUBMITTED engineer challans can be rejected', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }

  const now = new Date();
  ec.status = ENGINEER_CHALLAN_STATUS.REJECTED;
  ec.reviewedBy = actor.id;
  ec.reviewedAt = now;
  ec.reviewRemarks = remarks;
  await ec.save();

  // Remove rejected entry from ledger
  await Challan.updateOne(
    { _id: ec.officeChallanId },
    {
      $pull: { 'reconciliation.ledger': { engineerChallanId: ec._id } },
      $inc: { 'reconciliation.version': 1 },
    }
  );

  return ec;
}

async function listEngineerChallans({ query, engineerId = null }) {
  const filter = {};
  if (engineerId) filter.engineerId = engineerId;
  else if (query.engineerId) filter.engineerId = query.engineerId;
  if (query.status) filter.status = query.status;
  if (query.complaintId) filter.complaintId = query.complaintId;

  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 20;
  const skip = (page - 1) * limit;

  const [docs, total] = await Promise.all([
    EngineerChallan.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    EngineerChallan.countDocuments(filter),
  ]);
  return {
    engineerChallans: docs.map((d) => d.toJSON()),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function getEngineerChallanById({ id, engineerId = null }) {
  const filter = { _id: id };
  if (engineerId) filter.engineerId = engineerId;
  const doc = await EngineerChallan.findOne(filter);
  if (!doc) throw new AppError('Engineer challan not found', 404, ERROR_CODES.NOT_FOUND);
  return doc;
}

module.exports = {
  listEngineerOfficeChallans,
  getEngineerOfficeChallanById,
  createEngineerChallan,
  updateEngineerChallan,
  submitEngineerChallan,
  approveEngineerChallan,
  rejectEngineerChallan,
  listEngineerChallans,
  getEngineerChallanById,
};
