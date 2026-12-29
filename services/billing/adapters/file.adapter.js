const { BaseBillingAdapter } = require('./base.adapter');

class FileBillingAdapter extends BaseBillingAdapter {
  constructor() {
    super('file');
  }
  async testConnection() {
    return { ok: true, adapter: 'file', message: 'CSV/XLSX file adapter ready' };
  }
}

module.exports = { FileBillingAdapter };
