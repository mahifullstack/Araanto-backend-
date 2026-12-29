const { env } = require('../../../config/env');
const { FileBillingAdapter } = require('./file.adapter');
const { MockBillingAdapter } = require('./mock.adapter');

let mockInstance = null;

function getBillingAdapter(overrideName = null) {
  const name = overrideName || env.BILLING_ADAPTER;
  if (name === 'mock') {
    if (env.NODE_ENV === 'production') {
      throw new Error('BILLING_ADAPTER=mock is not allowed in production');
    }
    if (!mockInstance) mockInstance = new MockBillingAdapter();
    return mockInstance;
  }
  return new FileBillingAdapter();
}

module.exports = { getBillingAdapter };
