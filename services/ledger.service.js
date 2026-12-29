const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { withTransaction } = require('../utils/transaction');
const { getIstDayBounds } = require('../utils/dates');
const { LedgerEntry } = require('../models/LedgerEntry');

/**
 * The ONLY writer of LedgerEntry.
 * Balance = sum(debitPaise) - sum(creditPaise). Negative means customer advance.
 */
async function postLedgerEntry(session, entry) {
  const existing = await LedgerEntry.findOne({ sourceKey: entry.sourceKey }).session(session);
  if (existing) return existing;
  const [created] = await LedgerEntry.create([entry], { session });
  return created;
}

async function setOpeningBalance({ actor, customerId, debitPaise = 0, creditPaise = 0, entryDate, note = '' }) {
  if ((debitPaise > 0 && creditPaise > 0) || (debitPaise === 0 && creditPaise === 0)) {
    throw new AppError('Provide either debitPaise or creditPaise (> 0)', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  return withTransaction(async (session) => {
    const exists = await LedgerEntry.exists({ customerId, type: 'OPENING' }).session(session);
    if (exists) {
      throw new AppError('Opening balance is already set for this customer', 409, ERROR_CODES.OPENING_ALREADY_SET);
    }
    return postLedgerEntry(session, {
      customerId,
      entryDate: entryDate ? new Date(entryDate) : new Date(),
      type: 'OPENING',
      debitPaise,
      creditPaise,
      note: note || 'Opening balance',
      sourceKey: `OPENING:${customerId}`,
      createdBy: actor.id,
    });
  });
}

async function postAdjustment({ actor, customerId, direction, amountPaise, entryDate, reason, idempotencyKey }) {
  if (!idempotencyKey) {
    throw new AppError('Idempotency-Key header is required', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  const isDebit = direction === 'DEBIT';
  return withTransaction(async (session) => {
    return postLedgerEntry(session, {
      customerId,
      entryDate: entryDate ? new Date(entryDate) : new Date(),
      type: isDebit ? 'DEBIT_ADJUSTMENT' : 'CREDIT_ADJUSTMENT',
      debitPaise: isDebit ? amountPaise : 0,
      creditPaise: isDebit ? 0 : amountPaise,
      note: reason,
      sourceKey: `ADJ:${idempotencyKey}`,
      createdBy: actor.id,
    });
  });
}

async function getCustomerBalance(customerId) {
  const rows = await LedgerEntry.aggregate([
    { $match: { customerId: require('mongoose').Types.ObjectId.createFromHexString(customerId.toString()) } },
    {
      $group: {
        _id: null,
        totalDebit: { $sum: '$debitPaise' },
        totalCredit: { $sum: '$creditPaise' },
      },
    },
  ]);
  const totalDebitPaise = rows[0]?.totalDebit || 0;
  const totalCreditPaise = rows[0]?.totalCredit || 0;
  return {
    totalDebitPaise,
    totalCreditPaise,
    balancePaise: totalDebitPaise - totalCreditPaise,
  };
}

async function getCustomerStatement({ customerId, from, to }) {
  const allEntries = await LedgerEntry.find({ customerId })
    .sort({ entryDate: 1, createdAt: 1, _id: 1 })
    .lean();

  const startMs = from ? getIstDayBounds(new Date(`${from}T12:00:00+05:30`)).startOfDay.getTime() : null;
  const endMs = to ? getIstDayBounds(new Date(`${to}T12:00:00+05:30`)).endOfDay.getTime() : null;

  let openingBalancePaise = 0;
  let running = 0;
  const entries = [];

  for (const e of allEntries) {
    const t = new Date(e.entryDate).getTime();
    const delta = (e.debitPaise || 0) - (e.creditPaise || 0);
    if (startMs !== null && t < startMs) {
      openingBalancePaise += delta;
      running += delta;
      continue;
    }
    if (endMs !== null && t > endMs) {
      break;
    }
    running += delta;
    entries.push({
      id: e._id.toString(),
      entryDate: e.entryDate,
      type: e.type,
      debitPaise: e.debitPaise || 0,
      creditPaise: e.creditPaise || 0,
      runningBalancePaise: running,
      billType: e.billType,
      refNo: e.refNo || '',
      note: e.note || '',
    });
  }

  return {
    openingBalancePaise,
    closingBalancePaise: running,
    entries,
  };
}

module.exports = {
  postLedgerEntry,
  setOpeningBalance,
  postAdjustment,
  getCustomerBalance,
  getCustomerStatement,
};
