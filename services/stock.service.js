const { env } = require('../config/env');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { withTransaction } = require('../utils/transaction');
const { generateMovementNo } = require('../utils/sequence');
const { isWholeUnit } = require('../utils/quantity');
const { Godown } = require('../models/Godown');
const { Item } = require('../models/Item');
const Counter = require('../models/Counter');
const { StockBalance } = require('../models/StockBalance');
const { StockMovement } = require('../models/StockMovement');

async function ensureMovementCounter() {
  await Counter.updateOne(
    { key: 'stockMovement' },
    { $setOnInsert: { lastNumber: 0 } },
    { upsert: true }
  );
}

function toMilli(qty) {
  return Math.round(Number(qty) * 1000);
}

/**
 * Internal atomic balance adjustment inside a transaction session.
 */
async function adjustBalance(session, { itemId, holderType, holderId, deltaMilli }) {
  if (deltaMilli === 0) return;

  if (deltaMilli > 0) {
    await StockBalance.findOneAndUpdate(
      { itemId, holderType, holderId },
      { $inc: { quantityMilli: deltaMilli } },
      { upsert: true, new: true, session }
    );
    return;
  }

  const required = -deltaMilli;
  if (env.ALLOW_NEGATIVE_STOCK) {
    await StockBalance.findOneAndUpdate(
      { itemId, holderType, holderId },
      { $inc: { quantityMilli: deltaMilli } },
      { upsert: true, new: true, session }
    );
    return;
  }

  const updated = await StockBalance.findOneAndUpdate(
    { itemId, holderType, holderId, quantityMilli: { $gte: required } },
    { $inc: { quantityMilli: deltaMilli } },
    { new: true, session }
  );
  if (!updated) {
    throw new AppError(
      `Insufficient stock for item ${itemId} at ${holderType}`,
      409,
      ERROR_CODES.INSUFFICIENT_STOCK
    );
  }
}

async function assertActiveGodown(godownId, session) {
  const g = await Godown.findOne({ _id: godownId, isActive: true }).session(session).lean();
  if (!g) throw new AppError('Active godown not found', 404, ERROR_CODES.NOT_FOUND);
  return g;
}

async function assertItemAndUnit(itemId, quantity, session) {
  const item = await Item.findById(itemId).session(session);
  if (!item || !item.isActive) {
    throw new AppError(`Active item not found: ${itemId}`, 404, ERROR_CODES.NOT_FOUND);
  }
  if (isWholeUnit(item.unit) && !Number.isInteger(quantity)) {
    throw new AppError(
      `Quantity must be a whole number for unit ${item.unit} (${item.itemCode})`,
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }
  return item;
}

async function postMovementLines({
  session,
  actorId,
  type,
  from = null,
  to = null,
  lines,
  movementDate,
  sourceKeyPrefix,
  supplierId = null,
  reference = '',
  reason = '',
  reversesMovementId = null,
  updatePurchaseRate = false,
}) {
  const created = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const sourceKey = `${sourceKeyPrefix}:${line.itemId}`;
    const existing = await StockMovement.findOne({ sourceKey }).session(session);
    if (existing) {
      created.push(existing);
      continue;
    }

    const item = await assertItemAndUnit(line.itemId, line.quantity, session);
    const quantityMilli = toMilli(line.quantity);

    if (from) {
      await adjustBalance(session, {
        itemId: item._id,
        holderType: from.holderType,
        holderId: from.holderId,
        deltaMilli: -quantityMilli,
      });
    }
    if (to) {
      await adjustBalance(session, {
        itemId: item._id,
        holderType: to.holderType,
        holderId: to.holderId,
        deltaMilli: quantityMilli,
      });
    }

    const movementNo = await generateMovementNo();
    const [mov] = await StockMovement.create(
      [
        {
          movementNo,
          itemId: item._id,
          quantityMilli,
          type,
          from,
          to,
          movementDate: movementDate ? new Date(movementDate) : new Date(),
          ratePaise: line.ratePaise ?? null,
          supplierId,
          reference,
          reason,
          sourceKey,
          reversesMovementId,
          createdBy: actorId,
        },
      ],
      { session }
    );

    if (updatePurchaseRate && typeof line.ratePaise === 'number' && line.ratePaise >= 0) {
      item.purchaseRatePaise = line.ratePaise;
      await item.save({ session });
    }

    created.push(mov);
  }
  return created;
}

function requireIdempotencyKey(key) {
  if (!key || String(key).trim().length === 0) {
    throw new AppError('Idempotency-Key header is required', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  return String(key).trim();
}

async function postOpening({ actor, payload, idempotencyKey }) {
  const idem = requireIdempotencyKey(idempotencyKey);
  const holderType = payload.holderType || 'GODOWN';
  const holderId = payload.holderId || payload.godownId;
  if (!holderId) throw new AppError('godownId or holderId is required', 422, ERROR_CODES.VALIDATION_ERROR);
  await ensureMovementCounter();

  return withTransaction(async (session) => {
    if (holderType === 'GODOWN') await assertActiveGodown(holderId, session);

    for (const line of payload.lines) {
      const exists = await StockMovement.exists({
        itemId: line.itemId,
        type: 'OPENING',
        'to.holderType': holderType,
        'to.holderId': holderId,
      }).session(session);
      if (exists) {
        throw new AppError(
          `Opening stock already set for item ${line.itemId}`,
          409,
          ERROR_CODES.OPENING_ALREADY_SET
        );
      }
    }

    return postMovementLines({
      session,
      actorId: actor.id,
      type: 'OPENING',
      from: null,
      to: { holderType, holderId },
      lines: payload.lines,
      movementDate: payload.movementDate,
      sourceKeyPrefix: `OPENING:${idem}`,
      reference: payload.reference || 'Opening stock',
    });
  });
}

async function postInward({ actor, payload, idempotencyKey }) {
  const idem = requireIdempotencyKey(idempotencyKey);
  await ensureMovementCounter();
  return withTransaction(async (session) => {
    await assertActiveGodown(payload.godownId, session);
    return postMovementLines({
      session,
      actorId: actor.id,
      type: payload.type,
      from: null,
      to: { holderType: 'GODOWN', holderId: payload.godownId },
      lines: payload.lines,
      movementDate: payload.movementDate,
      sourceKeyPrefix: `INWARD:${idem}`,
      supplierId: payload.supplierId || null,
      reference: payload.reference || '',
      reason: payload.reason || '',
      updatePurchaseRate: payload.type === 'PURCHASE',
    });
  });
}

async function postOutward({ actor, payload, idempotencyKey }) {
  const idem = requireIdempotencyKey(idempotencyKey);
  await ensureMovementCounter();
  return withTransaction(async (session) => {
    await assertActiveGodown(payload.godownId, session);
    const to =
      payload.type === 'ENGINEER_ISSUE' && payload.engineerId
        ? { holderType: 'ENGINEER', holderId: payload.engineerId }
        : null;
    return postMovementLines({
      session,
      actorId: actor.id,
      type: payload.type,
      from: { holderType: 'GODOWN', holderId: payload.godownId },
      to,
      lines: payload.lines,
      movementDate: payload.movementDate,
      sourceKeyPrefix: `OUTWARD:${idem}`,
      reference: payload.reference || '',
      reason: payload.reason || '',
    });
  });
}

async function postTransfer({ actor, payload, idempotencyKey }) {
  const idem = requireIdempotencyKey(idempotencyKey);
  await ensureMovementCounter();
  return withTransaction(async (session) => {
    await assertActiveGodown(payload.fromGodownId, session);
    await assertActiveGodown(payload.toGodownId, session);
    return postMovementLines({
      session,
      actorId: actor.id,
      type: 'GODOWN_TRANSFER',
      from: { holderType: 'GODOWN', holderId: payload.fromGodownId },
      to: { holderType: 'GODOWN', holderId: payload.toGodownId },
      lines: payload.lines,
      movementDate: payload.movementDate,
      sourceKeyPrefix: `TRANSFER:${idem}`,
      reference: payload.reference || '',
      reason: payload.reason || '',
    });
  });
}

async function postAdjustment({ actor, payload, idempotencyKey }) {
  const idem = requireIdempotencyKey(idempotencyKey);
  const isIn = payload.direction === 'IN';
  await ensureMovementCounter();
  return withTransaction(async (session) => {
    await assertActiveGodown(payload.godownId, session);
    return postMovementLines({
      session,
      actorId: actor.id,
      type: isIn ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT',
      from: isIn ? null : { holderType: 'GODOWN', holderId: payload.godownId },
      to: isIn ? { holderType: 'GODOWN', holderId: payload.godownId } : null,
      lines: payload.lines,
      movementDate: payload.movementDate,
      sourceKeyPrefix: `ADJ:${idem}`,
      reason: payload.reason,
    });
  });
}

async function reverseMovement({ actor, movementId, reason, idempotencyKey }) {
  const idem = idempotencyKey ? String(idempotencyKey).trim() : `REV:${movementId}`;
  return withTransaction(async (session) => {
    const orig = await StockMovement.findById(movementId).session(session);
    if (!orig) throw new AppError('Stock movement not found', 404, ERROR_CODES.NOT_FOUND);

    const alreadyRev = await StockMovement.exists({ reversesMovementId: orig._id }).session(session);
    if (alreadyRev) {
      throw new AppError('Movement has already been reversed', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
    }

    const revType = orig.from && orig.to ? 'GODOWN_TRANSFER' : orig.to ? 'ADJUSTMENT_OUT' : 'ADJUSTMENT_IN';
    const [mov] = await postMovementLines({
      session,
      actorId: actor.id,
      type: revType,
      from: orig.to || null,
      to: orig.from || null,
      lines: [{ itemId: orig.itemId.toString(), quantity: orig.quantityMilli / 1000 }],
      movementDate: new Date(),
      sourceKeyPrefix: `REV:${idem}:${orig._id}`,
      reason: `Reversal of ${orig.movementNo}: ${reason}`,
      reversesMovementId: orig._id,
    });
    return mov;
  });
}

async function listBalances({ query = {} }) {
  const filter = {};
  if (query.itemId) filter.itemId = query.itemId;
  if (query.holderType) filter.holderType = query.holderType;
  if (query.holderId) filter.holderId = query.holderId;

  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 20;
  const [docs, total] = await Promise.all([
    StockBalance.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit),
    StockBalance.countDocuments(filter),
  ]);
  return {
    balances: docs.map((d) => d.toJSON()),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function listMovements({ query = {} }) {
  const filter = {};
  if (query.itemId) filter.itemId = query.itemId;
  if (query.type) filter.type = query.type;
  if (query.challanNo) filter.challanNo = query.challanNo;

  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 20;
  const [docs, total] = await Promise.all([
    StockMovement.find(filter).sort({ movementDate: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    StockMovement.countDocuments(filter),
  ]);
  return {
    movements: docs.map((d) => d.toJSON()),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

module.exports = {
  postOpening,
  postInward,
  postOutward,
  postTransfer,
  postAdjustment,
  reverseMovement,
  listBalances,
  listMovements,
};
