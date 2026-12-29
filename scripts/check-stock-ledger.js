/* eslint-disable no-console */
const mongoose = require('mongoose');
const { env } = require('../config/env');
const { connectDB } = require('../config/db');
const { StockBalance } = require('../models/StockBalance');
const { StockMovement } = require('../models/StockMovement');

/**
 * Compares every StockBalance with the exact sum of StockMovement ledger entries.
 * Never modifies data silently.
 */
async function checkStockLedger() {
  const [balances, movements] = await Promise.all([
    StockBalance.find().lean(),
    StockMovement.find().lean(),
  ]);

  const expected = new Map();
  const add = (itemId, holderType, holderId, delta) => {
    const key = `${itemId}:${holderType}:${holderId}`;
    expected.set(key, (expected.get(key) || 0) + delta);
  };

  for (const m of movements) {
    if (m.from) add(m.itemId.toString(), m.from.holderType, m.from.holderId.toString(), -m.quantityMilli);
    if (m.to) add(m.itemId.toString(), m.to.holderType, m.to.holderId.toString(), m.quantityMilli);
  }

  const differences = [];
  const seen = new Set();

  for (const b of balances) {
    const key = `${b.itemId}:${b.holderType}:${b.holderId}`;
    seen.add(key);
    const exp = expected.get(key) || 0;
    if (b.quantityMilli !== exp) {
      differences.push({ key, balanceMilli: b.quantityMilli, ledgerMilli: exp, diffMilli: b.quantityMilli - exp });
    }
  }

  for (const [key, exp] of expected.entries()) {
    if (!seen.has(key) && exp !== 0) {
      differences.push({ key, balanceMilli: 0, ledgerMilli: exp, diffMilli: -exp });
    }
  }

  return { balancesChecked: balances.length, movementsChecked: movements.length, differences };
}

if (require.main === module) {
  (async () => {
    try {
      await connectDB(env.MONGO_URI);
      const report = await checkStockLedger();
      console.log('Stock ledger check:', JSON.stringify(report, null, 2));
      if (report.differences.length > 0) process.exitCode = 1;
    } finally {
      await mongoose.disconnect();
    }
  })();
}

module.exports = { checkStockLedger };
