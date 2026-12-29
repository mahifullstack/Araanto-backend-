class BaseBillingAdapter {
  constructor(name) {
    this.name = name;
  }
  async testConnection() {
    throw new Error('testConnection not implemented');
  }
  async fetchInvoices() {
    return { items: [], nextCursor: null };
  }
  async fetchPayments() {
    return { items: [], nextCursor: null };
  }
  async pushInvoice() {
    throw new Error('pushInvoice not implemented for this adapter');
  }
  async pushPayment() {
    throw new Error('pushPayment not implemented for this adapter');
  }
}

module.exports = { BaseBillingAdapter };
