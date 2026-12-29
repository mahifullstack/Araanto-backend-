const mongoose = require('mongoose');

/**
 * Executes `fn(session)` inside a MongoDB multi-document transaction.
 * Automatically retries on TransientTransactionError / UnknownTransactionCommitResult.
 */
async function withTransaction(fn, maxRetries = 3) {
  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    attempt += 1;
    const session = await mongoose.startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        result = await fn(session);
      });
      return result;
    } catch (err) {
      const labels = Array.isArray(err?.errorLabels) ? err.errorLabels : [];
      const isTransient =
        labels.includes('TransientTransactionError') ||
        labels.includes('UnknownTransactionCommitResult');
      if (isTransient && attempt < maxRetries) {
        continue;
      }
      throw err;
    } finally {
      await session.endSession();
    }
  }
}

module.exports = {
  withTransaction,
};
