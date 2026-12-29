const User = require('../../models/User');
const { Invoice } = require('../../models/Invoice');
const { ExternalMapping } = require('../../models/ExternalMapping');
const { normalizeMobile } = require('../../utils/mobile');

const SYSTEM_KEY = 'external';

async function matchCustomer({ externalCustomerRef, customerMobile }) {
  if (externalCustomerRef) {
    const map = await ExternalMapping.findOne({
      system: SYSTEM_KEY,
      entity: 'CUSTOMER',
      externalRef: externalCustomerRef,
    }).lean();
    if (map) {
      return User.findById(map.localId).lean();
    }
  }
  if (customerMobile) {
    let norm = customerMobile;
    try {
      norm = normalizeMobile(customerMobile);
    } catch (_err) {
      norm = customerMobile.trim();
    }
    return User.findOne({ role: 'CUSTOMER', mobile: norm }).lean();
  }
  return null;
}

async function matchInvoice({ externalRef, invoiceNo, billType }) {
  if (externalRef) {
    const map = await ExternalMapping.findOne({
      system: SYSTEM_KEY,
      entity: 'INVOICE',
      externalRef,
    }).lean();
    if (map) {
      const inv = await Invoice.findById(map.localId).lean();
      if (inv) return { invoice: inv, via: 'MAPPING' };
    }
    const byRef = await Invoice.findOne({ externalRef }).lean();
    if (byRef) return { invoice: byRef, via: 'EXTERNAL_REF' };
  }
  if (invoiceNo && billType) {
    const byNo = await Invoice.findOne({ invoiceNo, billType }).lean();
    if (byNo) return { invoice: byNo, via: 'INVOICE_NO' };
  }
  return { invoice: null, via: null };
}

module.exports = { SYSTEM_KEY, matchCustomer, matchInvoice };
