const { env } = require('../config/env');
const { ERROR_CODES, ROLES, USER_STATUS, PERMISSIONS } = require('../config/constants');
const AppError = require('../utils/AppError');
const { generateEnquiryNo } = require('../utils/sequence');
const { escapeRegex } = require('../utils/text');
const User = require('../models/User');
const { Product, PRODUCT_STATUS } = require('../models/Product');
const {
  ProductEnquiry,
  ENQUIRY_STATUS,
  ENQUIRY_SOURCE,
  ENQUIRY_STATUS_TRANSITIONS,
} = require('../models/ProductEnquiry');

function hasEnquiryManage(actor) {
  if (!actor) return false;
  if (actor.role === ROLES.SUPER_ADMIN) return true;
  return Array.isArray(actor.permissions) && actor.permissions.includes(PERMISSIONS.ENQUIRY_MANAGE);
}

async function submitPublicEnquiry({ payload, actor, clientType }) {
  // Honeypot field: return normal-looking response and save nothing
  if (payload.website && payload.website.trim().length > 0) {
    return { enquiryNo: 'ENQ-000000', honeypot: true };
  }

  let product = null;
  if (payload.productId) {
    product = await Product.findOne({
      _id: payload.productId,
      status: PRODUCT_STATUS.PUBLISHED,
    }).populate('categoryId', 'isActive');

    if (!product || !product.categoryId || !product.categoryId.isActive) {
      throw new AppError('Product not found', 404, ERROR_CODES.NOT_FOUND);
    }
  }

  const windowStart = new Date(Date.now() - env.ENQUIRY_DUPLICATE_WINDOW_MINUTES * 60 * 1000);
  const duplicate = await ProductEnquiry.findOne({
    mobile: payload.mobile,
    productId: product ? product._id : null,
    createdAt: { $gte: windowStart },
  })
    .sort({ createdAt: -1 })
    .select('enquiryNo');

  if (duplicate) {
    return { enquiryNo: duplicate.enquiryNo, duplicate: true };
  }

  const enquiryNo = await generateEnquiryNo();
  const customerUserId = actor && actor.role === ROLES.CUSTOMER ? actor.id : null;
  const source = clientType === 'mobile' ? ENQUIRY_SOURCE.APP : ENQUIRY_SOURCE.WEBSITE;

  await ProductEnquiry.create({
    enquiryNo,
    productId: product ? product._id : null,
    productNameSnapshot: product ? product.name : null,
    name: payload.name,
    mobile: payload.mobile,
    email: payload.email || null,
    city: payload.city || null,
    message: payload.message || null,
    quantity: payload.quantity || 1,
    customerUserId,
    source,
    status: ENQUIRY_STATUS.NEW,
    history: [
      {
        status: ENQUIRY_STATUS.NEW,
        assignedTo: null,
        note: 'Enquiry submitted',
        by: customerUserId,
        at: new Date(),
      },
    ],
  });

  return { enquiryNo, duplicate: false };
}

async function listEnquiries({ actor, query }) {
  const canManageAll = hasEnquiryManage(actor);
  if (!canManageAll && actor.role !== ROLES.SALES) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  const { status, assignedTo, search, from, to, page, limit } = query;
  const filter = {};

  if (!canManageAll) {
    filter.assignedTo = actor.id;
  } else if (assignedTo) {
    filter.assignedTo = assignedTo;
  }

  if (status) filter.status = status;

  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from);
    if (to) filter.createdAt.$lte = new Date(to);
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { enquiryNo: regex },
      { name: regex },
      { mobile: regex },
      { productNameSnapshot: regex },
    ];
  }

  const skip = (page - 1) * limit;
  const [enquiries, total] = await Promise.all([
    ProductEnquiry.find(filter)
      .populate('assignedTo', 'name role mobile status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    ProductEnquiry.countDocuments(filter),
  ]);

  return {
    enquiries,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

async function getEnquiryById({ actor, id }) {
  const canManageAll = hasEnquiryManage(actor);
  if (!canManageAll && actor.role !== ROLES.SALES) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  const enquiry = await ProductEnquiry.findById(id).populate(
    'assignedTo',
    'name role mobile status'
  );
  if (!enquiry) {
    throw new AppError('Enquiry not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (!canManageAll && (!enquiry.assignedTo || enquiry.assignedTo._id.toString() !== actor.id)) {
    throw new AppError('Enquiry not found', 404, ERROR_CODES.NOT_FOUND);
  }

  return enquiry;
}

async function assignEnquiry({ actor, id, assignedTo }) {
  const enquiry = await ProductEnquiry.findById(id);
  if (!enquiry) {
    throw new AppError('Enquiry not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const salesUser = await User.findById(assignedTo);
  if (!salesUser || salesUser.role !== ROLES.SALES || salesUser.status !== USER_STATUS.ACTIVE) {
    throw new AppError(
      'assignedTo must be an active SALES user',
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  enquiry.assignedTo = salesUser._id;
  enquiry.history.push({
    status: enquiry.status,
    assignedTo: salesUser._id,
    note: `Assigned to ${salesUser.name}`,
    by: actor.id,
    at: new Date(),
  });
  await enquiry.save();
  return enquiry;
}

async function updateEnquiryStatus({ actor, id, status, note }) {
  const canManageAll = hasEnquiryManage(actor);
  if (!canManageAll && actor.role !== ROLES.SALES) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  const enquiry = await ProductEnquiry.findById(id);
  if (!enquiry) {
    throw new AppError('Enquiry not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (!canManageAll && (!enquiry.assignedTo || enquiry.assignedTo.toString() !== actor.id)) {
    throw new AppError('Enquiry not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const allowedNext = ENQUIRY_STATUS_TRANSITIONS[enquiry.status] || [];
  if (!allowedNext.includes(status)) {
    throw new AppError(
      `Invalid status transition from ${enquiry.status} to ${status}`,
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  enquiry.status = status;
  enquiry.history.push({
    status,
    assignedTo: enquiry.assignedTo || null,
    note: note || '',
    by: actor.id,
    at: new Date(),
  });
  await enquiry.save();
  return enquiry;
}

module.exports = {
  submitPublicEnquiry,
  listEnquiries,
  getEnquiryById,
  assignEnquiry,
  updateEnquiryStatus,
};
