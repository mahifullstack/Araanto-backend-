const { env } = require('../config/env');
const { Complaint } = require('../models/Complaint');
const { Invoice, INVOICE_STATUS } = require('../models/Invoice');
const { Feedback } = require('../models/Feedback');
const Notification = require('../models/Notification');

function getAppConfig() {
  return {
    onlinePaymentEnabled: Boolean(env.ONLINE_PAYMENT_ENABLED),
    codEnabled: Boolean(env.COD_ENABLED),
    allowPartialPayment: Boolean(env.PAYMENT_ALLOW_PARTIAL),
    codMaxAmountPaise: env.COD_MAX_AMOUNT_PAISE || 0,
    supportPhone: env.COMPANY_PHONE || env.CHATBOT_SUPPORT_PHONE || '',
    minAppVersion: '1.0.0',
  };
}

async function getHomeSummary(customerId) {
  const now = new Date();
  const [openTickets, closedTickets, feedbacks, invoices, unreadNotifications] = await Promise.all([
    Complaint.countDocuments({
      customerId,
      status: { $in: ['NEW', 'UNDER_REVIEW', 'ASSIGNED', 'IN_PROGRESS'] },
    }),
    Complaint.countDocuments({ customerId, status: { $in: ['COMPLETED', 'CLOSED'] } }),
    Feedback.countDocuments({ customerId }),
    Invoice.find({
      customerId,
      status: INVOICE_STATUS.ISSUED,
      releasedToCustomer: true,
    })
      .select('totalPaise paidPaise creditedPaise dueDate')
      .lean(),
    Notification.countDocuments({ userId: customerId, readAt: null }),
  ]);

  let outstandingPaise = 0;
  let overdueCount = 0;
  for (const inv of invoices) {
    const bal = Math.max(0, (inv.totalPaise || 0) - (inv.paidPaise || 0) - (inv.creditedPaise || 0));
    outstandingPaise += bal;
    if (bal > 0 && inv.dueDate && new Date(inv.dueDate) < now) overdueCount += 1;
  }

  return {
    openTickets,
    pendingFeedback: Math.max(0, closedTickets - feedbacks),
    outstandingPaise,
    overdueCount,
    unreadNotifications,
  };
}

async function listPayables(customerId) {
  const invoices = await Invoice.find({
    customerId,
    status: INVOICE_STATUS.ISSUED,
    releasedToCustomer: true,
  })
    .select('invoiceNo invoiceDate dueDate totalPaise paidPaise creditedPaise discountPaise codAllowed billType')
    .sort({ invoiceDate: -1 })
    .lean();

  return invoices
    .map((inv) => ({
      id: String(inv._id),
      invoiceNo: inv.invoiceNo,
      billType: inv.billType,
      invoiceDate: inv.invoiceDate,
      dueDate: inv.dueDate,
      totalPaise: inv.totalPaise,
      paidPaise: inv.paidPaise || 0,
      creditedPaise: inv.creditedPaise || 0,
      discountPaise: inv.discountPaise || 0,
      balancePaise: Math.max(0, (inv.totalPaise || 0) - (inv.paidPaise || 0) - (inv.creditedPaise || 0)),
      codAllowed: Boolean(inv.codAllowed),
    }))
    .filter((i) => i.balancePaise > 0);
}

module.exports = { getAppConfig, getHomeSummary, listPayables };
