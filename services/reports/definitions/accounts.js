const { PERMISSIONS } = require('../../../config/constants');
const { Invoice, INVOICE_STATUS } = require('../../../models/Invoice');
const { Payment } = require('../../../models/Payment');

const accountReports = [
  {
    key: 'revenue-invoices',
    title: 'Revenue & Invoices Register',
    category: 'ACCOUNTS',
    permissions: [PERMISSIONS.FINANCE_VIEW],
    dateBasis: 'Invoice.invoiceDate (IST)',
    columns: [
      { key: 'invoiceNo', label: 'Invoice No', type: 'text' },
      { key: 'billType', label: 'Bill Type', type: 'text' },
      { key: 'invoiceDate', label: 'Invoice Date', type: 'date' },
      { key: 'status', label: 'Status', type: 'text' },
      { key: 'totalPaise', label: 'Total', type: 'money' },
      { key: 'paidPaise', label: 'Paid', type: 'money' },
      { key: 'balancePaise', label: 'Balance', type: 'money' },
    ],
    async run({ filters, page = 1, limit = 50 }) {
      const q = {};
      if (!filters.includeCancelled) q.status = INVOICE_STATUS.ISSUED;
      if (filters.dateRange) {
        q.invoiceDate = { $gte: filters.dateRange.start, $lte: filters.dateRange.end };
      }
      if (filters.customerId) q.customerId = filters.customerId;
      if (filters.status) q.status = filters.status;

      const [total, docs, agg] = await Promise.all([
        Invoice.countDocuments(q),
        Invoice.find(q).sort({ invoiceDate: -1 }).skip((page - 1) * limit).limit(limit).lean(),
        Invoice.aggregate([
          { $match: q },
          {
            $group: {
              _id: null,
              totalPaise: { $sum: '$totalPaise' },
              paidPaise: { $sum: '$paidPaise' },
              creditedPaise: { $sum: '$creditedPaise' },
            },
          },
        ]),
      ]);

      const t = agg[0] || { totalPaise: 0, paidPaise: 0, creditedPaise: 0 };
      return {
        rows: docs.map((d) => ({
          invoiceNo: d.invoiceNo || '',
          billType: d.billType,
          invoiceDate: d.invoiceDate,
          status: d.status,
          totalPaise: d.totalPaise,
          paidPaise: d.paidPaise || 0,
          balancePaise: Math.max(0, (d.totalPaise || 0) - (d.paidPaise || 0) - (d.creditedPaise || 0)),
        })),
        total,
        summary: {
          invoiceCount: total,
          totalPaise: t.totalPaise,
          paidPaise: t.paidPaise,
          creditedPaise: t.creditedPaise,
          outstandingPaise: Math.max(0, t.totalPaise - t.paidPaise - t.creditedPaise),
        },
      };
    },
  },
  {
    key: 'collections-by-mode',
    title: 'Collections by Payment Mode',
    category: 'ACCOUNTS',
    permissions: [PERMISSIONS.FINANCE_VIEW],
    dateBasis: 'Payment.paymentDate (IST)',
    columns: [
      { key: 'mode', label: 'Payment Mode', type: 'text' },
      { key: 'count', label: 'Count', type: 'number' },
      { key: 'amountPaise', label: 'Amount', type: 'money' },
    ],
    async run({ filters }) {
      const q = {};
      if (!filters.includeCancelled) q.status = 'RECORDED';
      if (filters.dateRange) {
        q.paymentDate = { $gte: filters.dateRange.start, $lte: filters.dateRange.end };
      }
      if (filters.customerId) q.customerId = filters.customerId;

      const rows = await Payment.aggregate([
        { $match: q },
        { $group: { _id: '$mode', count: { $sum: 1 }, amountPaise: { $sum: '$amountPaise' } } },
        { $sort: { amountPaise: -1 } },
      ]);
      const formatted = rows.map((r) => ({ mode: r._id, count: r.count, amountPaise: r.amountPaise }));
      const totalAmountPaise = formatted.reduce((s, r) => s + r.amountPaise, 0);
      return {
        rows: formatted,
        total: formatted.length,
        summary: { totalAmountPaise },
      };
    },
  },
];

module.exports = accountReports;
