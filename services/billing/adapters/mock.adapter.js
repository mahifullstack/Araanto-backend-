const crypto = require('crypto');
const { BaseBillingAdapter } = require('./base.adapter');

class MockBillingAdapter extends BaseBillingAdapter {
  constructor() {
    super('mock');
    this.failNextPush = false;
    this.pushedInvoices = new Map();
    this.pushedPayments = new Map();
  }

  async testConnection() {
    return { ok: true, adapter: 'mock', message: 'Mock API adapter connected' };
  }

  async pushInvoice(invoice) {
    if (this.failNextPush) {
      this.failNextPush = false;
      throw new Error('Simulated external billing outage');
    }
    const existing = this.pushedInvoices.get(invoice._id.toString());
    if (existing) return { externalRef: existing };
    const externalRef = `EXT-INV-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    this.pushedInvoices.set(invoice._id.toString(), externalRef);
    return { externalRef };
  }

  async pushPayment(payment) {
    if (this.failNextPush) {
      this.failNextPush = false;
      throw new Error('Simulated external billing outage');
    }
    const existing = this.pushedPayments.get(payment._id.toString());
    if (existing) return { externalRef: existing };
    const externalRef = `EXT-PAY-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    this.pushedPayments.set(payment._id.toString(), externalRef);
    return { externalRef };
  }
}

module.exports = { MockBillingAdapter };
