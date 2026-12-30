const { env } = require('../../config/env');
const { OnlinePayment } = require('../../models/OnlinePayment');
const { getGateway } = require('./gateways');
const { settle } = require('./settlement.service');

async function reconcilePendingPayments(now = new Date()) {
  const olderThan = new Date(now.getTime() - env.PAYMENT_RECONCILE_MINUTES * 60 * 1000);
  const expireBefore = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const candidates = await OnlinePayment.find({
    status: { $in: ['CREATED', 'PENDING'] },
    createdAt: { $lte: olderThan },
    razorpayOrderId: { $type: 'string' },
  }).limit(50);

  let settledCount = 0;
  let expiredCount = 0;

  for (const op of candidates) {
    const payments = await getGateway().fetchOrderPayments(op.razorpayOrderId);
    const captured = payments.find((p) => p.status === 'captured' && p.amount === op.amountPaise);
    if (captured) {
      await settle({ onlinePaymentId: op._id, gatewayPayment: captured });
      settledCount += 1;
    } else if (op.createdAt <= expireBefore) {
      op.status = 'EXPIRED';
      op.openKey = undefined;
      op.history.push({ status: 'EXPIRED', at: now, note: 'reconcile_24h_expiry' });
      await op.save();
      expiredCount += 1;
    }
  }

  return { checked: candidates.length, settledCount, expiredCount };
}

module.exports = { reconcilePendingPayments };
