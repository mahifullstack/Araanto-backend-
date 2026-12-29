const User = require('../../models/User');
const { CustomerProfile } = require('../../models/CustomerProfile');

async function fetchRegistration(customerUserId) {
  const [user, profile] = await Promise.all([
    User.findById(customerUserId).select('customerId name status createdAt'),
    CustomerProfile.findOne({ userId: customerUserId }).select('source customerType createdAt'),
  ]);

  if (!user) {
    return {
      items: [],
      meta: { total: 0, page: 1, limit: 20, totalPages: 1 },
    };
  }

  return {
    items: [
      {
        type: 'registration',
        refId: user.customerId || user._id.toString(),
        title: `Customer registered via ${profile?.source || 'UNKNOWN'}`,
        status: user.status,
        date: user.createdAt,
      },
    ],
    meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
  };
}

module.exports = {
  section: 'registration',
  roles: ['SUPER_ADMIN', 'ADMIN', 'SALES', 'ACCOUNTANT'],
  fetch: fetchRegistration,
};
