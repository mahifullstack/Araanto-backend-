const { env } = require('../../../config/env');
const { ERROR_CODES } = require('../../../config/constants');
const AppError = require('../../../utils/AppError');

let cachedInstance = null;

function getClient() {
  if (!cachedInstance) {
    const Razorpay = require('razorpay');
    cachedInstance = new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET,
    });
  }
  return cachedInstance;
}

async function createOrder({ amountPaise, currency = 'INR', receipt }) {
  try {
    const client = getClient();
    return await client.orders.create({
      amount: amountPaise,
      currency,
      receipt: String(receipt).slice(0, 40),
    });
  } catch {
    throw new AppError('Payment gateway is temporarily unavailable', 503, ERROR_CODES.PAYMENT_UNAVAILABLE);
  }
}

async function fetchPayment(paymentId) {
  try {
    const client = getClient();
    return await client.payments.fetch(paymentId);
  } catch {
    throw new AppError('Payment gateway is temporarily unavailable', 503, ERROR_CODES.PAYMENT_UNAVAILABLE);
  }
}

async function fetchOrderPayments(orderId) {
  try {
    const client = getClient();
    const res = await client.orders.fetchPayments(orderId);
    return Array.isArray(res?.items) ? res.items : [];
  } catch {
    throw new AppError('Payment gateway is temporarily unavailable', 503, ERROR_CODES.PAYMENT_UNAVAILABLE);
  }
}

module.exports = { createOrder, fetchPayment, fetchOrderPayments };
