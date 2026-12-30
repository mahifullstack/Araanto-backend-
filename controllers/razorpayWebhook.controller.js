const crypto = require('crypto');
const { env } = require('../config/env');
const { GatewayEvent } = require('../models/GatewayEvent');
const { OnlinePayment } = require('../models/OnlinePayment');
const { settle } = require('../services/payment/settlement.service');
const { timingSafeHexEqual } = require('../services/payment/onlinePayment.service');

async function handleRazorpayWebhook(req, res) {
  try {
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
    const sig = req.headers['x-razorpay-signature'];
    const secret = env.RAZORPAY_WEBHOOK_SECRET || (env.PAYMENT_GATEWAY === 'mock' ? 'mock_webhook_secret' : '');

    if (!secret || !sig) {
      return res.status(400).json({ success: false, error: { code: 'SIGNATURE_INVALID' } });
    }

    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    if (!timingSafeHexEqual(expected, sig)) {
      return res.status(400).json({ success: false, error: { code: 'SIGNATURE_INVALID' } });
    }

    const payload = JSON.parse(rawBody.toString('utf8'));
    const eventId = String(req.headers['x-razorpay-event-id'] || `${payload.event}:${Date.now()}`);
    const event = String(payload.event || '');
    const payEntity = payload?.payload?.payment?.entity || null;
    const orderEntity = payload?.payload?.order?.entity || null;
    const refundEntity = payload?.payload?.refund?.entity || null;
    const orderId = payEntity?.order_id || orderEntity?.id || null;
    const paymentId = payEntity?.id || refundEntity?.payment_id || null;

    let gwEvent = await GatewayEvent.findOne({ eventId });
    if (gwEvent?.processedAt) {
      return res.status(200).json({ success: true, duplicate: true });
    }
    if (!gwEvent) {
      gwEvent = await GatewayEvent.create({
        eventId,
        event,
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
      });
    }

    if (event === 'payment.captured' || event === 'order.paid') {
      if (orderId && payEntity) {
        const op = await OnlinePayment.findOne({ razorpayOrderId: orderId });
        if (op) {
          await settle({ onlinePaymentId: op._id, gatewayPayment: payEntity });
        }
      }
    } else if (event === 'payment.authorized' && orderId) {
      await OnlinePayment.updateOne(
        { razorpayOrderId: orderId, status: 'CREATED' },
        { $set: { status: 'PENDING', razorpayPaymentId: paymentId } }
      );
    } else if (event === 'payment.failed' && orderId) {
      await OnlinePayment.updateOne(
        { razorpayOrderId: orderId, status: { $ne: 'PAID' } },
        {
          $set: {
            status: 'FAILED',
            failureReason: payEntity?.error_description || 'payment_failed',
          },
          $unset: { openKey: '' },
        }
      );
    } else if ((event === 'refund.processed' || event === 'refund.failed') && paymentId) {
      const op = await OnlinePayment.findOne({ razorpayPaymentId: paymentId });
      if (op) {
        if (event === 'refund.processed') {
          const refundAmt = Number(refundEntity?.amount || 0);
          op.status = refundAmt >= op.amountPaise ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
        }
        op.needsReview = true;
        op.reviewReason = `Webhook ${event} received`;
        op.history.push({ status: op.status, at: new Date(), note: event });
        await op.save();
      }
    }

    gwEvent.processedAt = new Date();
    gwEvent.error = null;
    await gwEvent.save();
    return res.status(200).json({ success: true, duplicate: false });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Webhook processing error' });
  }
}

module.exports = { handleRazorpayWebhook };
