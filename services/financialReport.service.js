const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { Invoice, INVOICE_STATUS } = require('../models/Invoice');
const { CreditNote } = require('../models/CreditNote');
const { Payment } = require('../models/Payment');
const { LedgerEntry } = require('../models/LedgerEntry');

async function getFinancialReport({ type, query = {} }) {
  const custFilter = query.customerId ? { customerId: query.customerId } : {};

  if (type === 'revenue') {
    const [invoices, creditNotes] = await Promise.all([
      Invoice.find({ ...custFilter, status: INVOICE_STATUS.ISSUED }).lean(),
      CreditNote.find({ ...custFilter, status: 'ISSUED' }).lean(),
    ]);
    const totalInvoicePaise = invoices.reduce((s, i) => s + (i.totalPaise || 0), 0);
    const totalCreditNotePaise = creditNotes.reduce((s, c) => s + (c.amountPaise || 0), 0);
    return {
      type,
      totalInvoicePaise,
      totalCreditNotePaise,
      netRevenuePaise: totalInvoicePaise - totalCreditNotePaise,
    };
  }

  if (type === 'receivables') {
    const invoices = await Invoice.find({ ...custFilter, status: INVOICE_STATUS.ISSUED }).lean();
    const now = Date.now();
    const ageing = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
    let totalReceivablePaise = 0;

    for (const inv of invoices) {
      const bal = Math.max(0, (inv.totalPaise || 0) - (inv.paidPaise || 0) - (inv.creditedPaise || 0));
      if (bal === 0) continue;
      totalReceivablePaise += bal;
      const days = Math.floor((now - new Date(inv.invoiceDate).getTime()) / 86_400_000);
      if (days <= 30) ageing['0-30'] += bal;
      else if (days <= 60) ageing['31-60'] += bal;
      else if (days <= 90) ageing['61-90'] += bal;
      else ageing['90+'] += bal;
    }
    return { type, totalReceivablePaise, ageing };
  }

  if (type === 'collections') {
    const payments = await Payment.find({ ...custFilter, status: 'RECORDED' }).lean();
    const byMode = {};
    let totalCollectedPaise = 0;
    for (const p of payments) {
      totalCollectedPaise += p.amountPaise;
      byMode[p.mode] = (byMode[p.mode] || 0) + p.amountPaise;
    }
    return { type, totalCollectedPaise, byMode };
  }

  if (type === 'kacha-pakka') {
    const invoices = await Invoice.find({ ...custFilter, status: INVOICE_STATUS.ISSUED }).lean();
    const result = { PAKKA: 0, KACHA: 0 };
    for (const inv of invoices) {
      result[inv.billType] = (result[inv.billType] || 0) + (inv.totalPaise || 0);
    }
    return { type, ...result };
  }

  if (type === 'ledger-summary') {
    const rows = await LedgerEntry.aggregate([
      ...(query.customerId ? [{ $match: { customerId: require('mongoose').Types.ObjectId.createFromHexString(query.customerId) } }] : []),
      { $group: { _id: null, debit: { $sum: '$debitPaise' }, credit: { $sum: '$creditPaise' } } },
    ]);
    const debit = rows[0]?.debit || 0;
    const credit = rows[0]?.credit || 0;
    return { type, totalDebitPaise: debit, totalCreditPaise: credit, netBalancePaise: debit - credit };
  }

  throw new AppError(`Unknown financial report type: ${type}`, 422, ERROR_CODES.VALIDATION_ERROR);
}

module.exports = { getFinancialReport };
