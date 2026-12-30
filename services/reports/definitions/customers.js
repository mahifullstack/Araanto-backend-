const { PERMISSIONS } = require('../../../config/constants');
const User = require('../../../models/User');
const { CustomerProfile } = require('../../../models/CustomerProfile');
const { Complaint } = require('../../../models/Complaint');
const { Invoice, INVOICE_STATUS } = require('../../../models/Invoice');

const customerReports = [
  {
    key: 'customers-summary',
    title: 'Customers Summary (New vs Registered)',
    category: 'CUSTOMERS',
    permissions: [PERMISSIONS.CUSTOMER_VIEW],
    dateBasis: 'User.createdAt (IST)',
    columns: [
      { key: 'customerId', label: 'Customer ID', type: 'text' },
      { key: 'name', label: 'Name', type: 'text' },
      { key: 'mobile', label: 'Mobile', type: 'text' },
      { key: 'customerType', label: 'Type', type: 'text' },
      { key: 'openTickets', label: 'Open Tickets', type: 'number' },
      { key: 'outstandingPaise', label: 'Outstanding', type: 'money' },
      { key: 'createdAt', label: 'Created At', type: 'date' },
    ],
    async run({ filters, page = 1, limit = 50 }) {
      const userFilter = { role: 'CUSTOMER' };
      if (filters.dateRange) {
        userFilter.createdAt = { $gte: filters.dateRange.start, $lte: filters.dateRange.end };
      }
      if (filters.customerId) userFilter._id = filters.customerId;

      const allUsers = await User.find(userFilter).select('customerId name mobile createdAt').sort({ createdAt: -1 }).lean();
      const total = allUsers.length;
      const paged = allUsers.slice((page - 1) * limit, page * limit);
      const allIds = allUsers.map((u) => u._id);

      const [profiles, tickets, invoices] = await Promise.all([
        CustomerProfile.find({ userId: { $in: allIds } }).select('userId customerType').lean(),
        Complaint.aggregate([
          { $match: { customerId: { $in: allIds }, status: { $in: ['NEW', 'UNDER_REVIEW', 'ASSIGNED', 'IN_PROGRESS'] } } },
          { $group: { _id: '$customerId', count: { $sum: 1 } } },
        ]),
        Invoice.aggregate([
          { $match: { customerId: { $in: allIds }, status: INVOICE_STATUS.ISSUED } },
          {
            $group: {
              _id: '$customerId',
              bal: { $sum: { $max: [0, { $subtract: ['$totalPaise', { $add: ['$paidPaise', '$creditedPaise'] }] }] } },
            },
          },
        ]),
      ]);

      const profMap = new Map(profiles.map((p) => [String(p.userId), p.customerType || 'UNCLASSIFIED']));
      const tktMap = new Map(tickets.map((t) => [String(t._id), t.count]));
      const invMap = new Map(invoices.map((i) => [String(i._id), i.bal]));

      let newCount = 0;
      let registeredCount = 0;
      let unclassifiedCount = 0;
      let totalOutstandingPaise = 0;

      for (const u of allUsers) {
        const tp = profMap.get(String(u._id)) || 'UNCLASSIFIED';
        if (tp === 'NEW') newCount += 1;
        else if (tp === 'REGISTERED') registeredCount += 1;
        else unclassifiedCount += 1;
        totalOutstandingPaise += invMap.get(String(u._id)) || 0;
      }

      const rows = paged.map((u) => ({
        customerId: u.customerId || '',
        name: u.name,
        mobile: u.mobile,
        customerType: profMap.get(String(u._id)) || 'UNCLASSIFIED',
        openTickets: tktMap.get(String(u._id)) || 0,
        outstandingPaise: invMap.get(String(u._id)) || 0,
        createdAt: u.createdAt,
      }));

      return {
        rows,
        total,
        summary: {
          totalCustomers: total,
          newCount,
          registeredCount,
          unclassifiedCount,
          totalOutstandingPaise,
        },
      };
    },
  },
];

module.exports = customerReports;
