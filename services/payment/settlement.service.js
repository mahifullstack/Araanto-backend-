const { OnlinePayment } = require('../../models/OnlinePayment');
const { Invoice, INVOICE_STATUS } = require('../../models/Invoice');
const { Payment } = require('../../models/Payment');
const { recordPayment } = require('../payment.service');
const Notification = require('../../models/Notification');

/**
 * Idempotent settlement called by verify, webhook, and reconciliation job.
 * Calling it multiple times for the same Razorpay payment always yields exactly ONE 4.22 Payment.
 */
async function settle({ onlinePaymentId, gatewayPayment, actorId = null }) {
  const op = await OnlinePayment.findById(onlinePaymentId);
  if (!op) return null;

  // Already settled with this exact payment id -> idempotent no-op
  if (op.status === 'PAID' && op.paymentId) {
    const existing = await Payment.findById(op.paymentId).lean();
    return { alreadyPaid: true, onlinePayment: op, payment: existing };
  }

  const idemKey = `rzp:${gatewayPayment.id}`;
  const existingPay = await Payment.findOne({ idempotencyKey: idemKey }).lean();
  if (existingPay) {
    op.status = 'PAID';
    op.razorpayPaymentId = gatewayPayment.id;
    op.paymentId = existingPay._id;
    op.method = gatewayPayment.method || op.method;
    op.openKey = undefined;
    await op.save();
    return { alreadyPaid: true, onlinePayment: op, payment: existingPay };
  }

  const inv = await Invoice.findById(op.invoiceId).lean();
  const balance = inv && inv.status === INVOICE_STATUS.ISSUED
    ? Math.max(0, (inv.totalPaise || 0) - (inv.paidPaise || 0) - (inv.creditedPaise || 0))
    : 0;

  const allocAmount = Math.min(gatewayPayment.amount, balance);
  const excess = gatewayPayment.amount - allocAmount;
  const allocations = allocAmount > 0 ? [{ invoiceId: op.invoiceId, amountPaise: allocAmount }] : [];

  const payment = await recordPayment({
    actor: { id: actorId || op.customerId },
    payload: {
      customerId: op.customerId,
      paymentDate: new Date().toISOString(),
      amountPaise: gatewayPayment.amount,
      mode: 'RAZORPAY',
      referenceNo: gatewayPayment.id,
      allocations,
    },
    idempotencyKey: idemKey,
  });

  op.status = 'PAID';
  op.razorpayPaymentId = gatewayPayment.id;
  op.paymentId = payment._id;
  op.method = gatewayPayment.method || '';
  op.openKey = undefined;
  if (excess > 0) {
    op.needsReview = true;
    op.reviewReason = `Excess amount ${excess} paise kept as customer advance`;
  }
  op.history.push({ status: 'PAID', at: new Date(), note: `Settled ${gatewayPayment.id}` });
  await op.save();

  // Notify customer after commit (best-effort)
  await Notification.create({
    userId: op.customerId,
    type: 'PAYMENT_RECEIVED',
    title: 'Payment Received',
    message: `Payment of Rs. ${(gatewayPayment.amount / 100).toFixed(2)} received (${payment.receiptNo}).`,
    dedupeKey: `pay-ok:${gatewayPayment.id}`,
  }).catch(() => {});

  return { alreadyPaid: false, onlinePayment: op, payment };
}

module.exports = { settle };
