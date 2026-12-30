const { env } = require('../../../config/env');
const mockGateway = require('./mock.gateway');
const razorpayGateway = require('./razorpay.gateway');

function getGateway() {
  if (env.PAYMENT_GATEWAY === 'mock') return mockGateway;
  return razorpayGateway;
}

module.exports = { getGateway };
