const User = require('../../models/User');
const { CustomerProfile, CUSTOMER_SOURCES } = require('../../models/CustomerProfile');
const { ProductEnquiry } = require('../../models/ProductEnquiry');

async function fetchEnquiries(customerUserId, page = 1, limit = 20) {
  const [user, profile] = await Promise.all([
    User.findById(customerUserId).select('mobile'),
    CustomerProfile.findOne({ userId: customerUserId }).select('source'),
  ]);

  if (!user) {
    return {
      items: [],
      meta: { total: 0, page, limit, totalPages: 1 },
    };
  }

  const filter = {
    $or: [{ customerUserId: user._id }, { mobile: user.mobile }],
  };

  const skip = (page - 1) * limit;
  const [docs, total] = await Promise.all([
    ProductEnquiry.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ProductEnquiry.countDocuments(filter),
  ]);

  const isVerifiedSelf = profile?.source === CUSTOMER_SOURCES.SELF;

  return {
    items: docs.map((doc) => {
      const matchedByUserId =
        doc.customerUserId && doc.customerUserId.toString() === user._id.toString();
      const matchedOnlyByMobile = !matchedByUserId;
      const label =
        matchedOnlyByMobile && !isVerifiedSelf ? ' (matched by mobile)' : '';

      return {
        type: 'enquiry',
        refId: doc.enquiryNo,
        title: `${doc.productNameSnapshot || 'General enquiry'}${label}`,
        status: doc.status,
        date: doc.createdAt,
      };
    }),
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

module.exports = {
  section: 'enquiries',
  roles: ['SUPER_ADMIN', 'ADMIN', 'SALES', 'ACCOUNTANT'],
  fetch: fetchEnquiries,
};
