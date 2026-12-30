const crypto = require('crypto');

const orders = new Map();
const payments = new Map();
let seq = 1;

function resetMockGateway() {
  orders.clear();
  payments.clear();
  seq = 1;
}

async function createOrder({ amountPaise, currency = 'INR', receipt }) {
  const id = `order_mock_${seq++}`;
  const order = { id, amount: amountPaise, currency, receipt, status: 'created' };
  orders.set(id, order);
  return order;
}

async function fetchPayment(paymentId) {
  const p = payments.get(paymentId);
  if (p) return p;
  return null;
}

async function fetchOrderPayments(orderId) {
  return [...payments.values()].filter((p) => p.order_id === orderId);
}

function registerMockPayment({ orderId, paymentId, amountPaise, status = 'captured', method = 'upi' }) {
  const p = {
    id: paymentId,
    order_id: orderId,
    amount: amountPaise,
    currency: 'INR',
    status,
    method,
  };
  payments.set(paymentId, p);
  return p;
}

function signMockWebhook(rawBody, secret) {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

function signMockPayment(orderId, paymentId, secret) {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

module.exports = {
  resetMockGateway,
  createOrder,
  fetchPayment,
  fetchOrderPayments,
  registerMockPayment,
  signMockWebhook,
  signMockPayment,
};
