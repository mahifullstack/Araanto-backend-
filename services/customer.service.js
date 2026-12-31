const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const {
  ERROR_CODES,
  ROLES,
  LOGIN_METHODS,
  USER_STATUS,
  PERMISSIONS,
} = require('../config/constants');
const AppError = require('../utils/AppError');
const { generateCustomerId } = require('../utils/sequence');
const { escapeRegex } = require('../utils/text');
const User = require('../models/User');
const { Otp, OTP_PURPOSES } = require('../models/Otp');
const otpService = require('./otp.service');
const { CustomerProfile, CUSTOMER_SOURCES } = require('../models/CustomerProfile');
const { CustomerActivity, CUSTOMER_ACTIVITY_EVENTS } = require('../models/CustomerActivity');
const tokenService = require('./token.service');
const storage = require('./storage');

function hasPermission(actor, key) {
  if (!actor) return false;
  if (actor.role === ROLES.SUPER_ADMIN) return true;
  return Array.isArray(actor.permissions) && actor.permissions.includes(key);
}

function canViewAllCustomers(actor) {
  return hasPermission(actor, PERMISSIONS.CUSTOMER_VIEW) || hasPermission(actor, PERMISSIONS.CUSTOMER_MANAGE);
}

function canManageCustomers(actor) {
  return hasPermission(actor, PERMISSIONS.CUSTOMER_MANAGE);
}

function formatStaffCustomer(user, profile) {
  return {
    id: user._id ? user._id.toString() : user.id,
    name: user.name,
    customerId: user.customerId || null,
    mobile: user.mobile,
    status: user.status,
    companyName: profile?.companyName || '',
    contactPerson: profile?.contactPerson || '',
    alternateMobile: profile?.alternateMobile || null,
    email: profile?.email || user.email || null,
    address:
      Array.isArray(profile?.addresses) && profile.addresses.length > 0
        ? profile.addresses
        : profile?.address && Object.values(profile.address.toObject?.() || profile.address).some(Boolean)
          ? [profile.address]
          : [],
    gstNumber: profile?.gstNumber || null,
    profilePhoto: profile?.profilePhoto || null,
    customerType: profile?.customerType ?? null,
    customerTypeSetBy: profile?.customerTypeSetBy ? profile.customerTypeSetBy.toString() : null,
    customerTypeSetAt: profile?.customerTypeSetAt || null,
    source: profile?.source || null,
    notes: profile?.notes || '',
    createdBy: profile?.createdBy ? profile.createdBy.toString() : null,
    updatedBy: profile?.updatedBy ? profile.updatedBy.toString() : null,
    createdAt: user.createdAt || profile?.createdAt,
    updatedAt: profile?.updatedAt || user.updatedAt,
  };
}

function formatSelfCustomer(user, profile) {
  return {
    id: user._id ? user._id.toString() : user.id,
    name: user.name,
    customerId: user.customerId || null,
    mobile: user.mobile,
    status: user.status,
    companyName: profile?.companyName || '',
    contactPerson: profile?.contactPerson || '',
    alternateMobile: profile?.alternateMobile || null,
    email: profile?.email || user.email || null,
    address:
      Array.isArray(profile?.addresses) && profile.addresses.length > 0
        ? profile.addresses
        : profile?.address && Object.values(profile.address.toObject?.() || profile.address).some(Boolean)
          ? [profile.address]
          : [],
    gstNumber: profile?.gstNumber || null,
    profilePhoto: profile?.profilePhoto || null,
  };
}

async function ensureMobileEmailUniqueForCustomer({ mobile, email }) {
  const normalizedEmail = email ? email.trim().toLowerCase() : null;
  const query = normalizedEmail
    ? { $or: [{ mobile }, { email: normalizedEmail }] }
    : { mobile };
  const matches = await User.find(query).select('mobile email');

  for (const existing of matches) {
    const sameMobile = existing.mobile === mobile;
    const sameEmail = Boolean(normalizedEmail && existing.email === normalizedEmail);

    if (sameMobile || sameEmail) {
      throw new AppError(
        sameMobile
          ? 'Mobile number is already registered'
          : 'Email address is already registered with a different mobile number',
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }
  }
}

/**
 * Shared customer creation helper used by both Staff creation and Self-registration.
 * Deletes the newly created User if CustomerProfile creation fails (no orphan User).
 */
async function createCustomerWithProfile({
  name,
  mobile,
  email = null,
  passwordHash = undefined,
  source,
  createdBy = null,
  profileFields = {},
  lastLoginAt = null,
}) {
  await ensureMobileEmailUniqueForCustomer({ mobile, email });

  const customerId = await generateCustomerId();
  let user;

  try {
    user = await User.create({
      name: name.trim(),
      role: ROLES.CUSTOMER,
      loginId: customerId.toLowerCase(),
      customerId,
      mobile,
      email: email ? email.trim().toLowerCase() : undefined,
      passwordHash,
      loginMethod: LOGIN_METHODS.PASSWORD,
      permissions: [],
      status: USER_STATUS.ACTIVE,
      lastLoginAt,
      createdBy,
    });
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError(
        'Mobile number is already registered',
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }
    throw err;
  }

  let profile;
  const rawAddress = profileFields.address;
  const normalizedAddresses = Array.isArray(rawAddress)
    ? rawAddress
    : rawAddress && typeof rawAddress === 'object' && Object.keys(rawAddress).length > 0
      ? [rawAddress]
      : [];
  const primaryAddress = normalizedAddresses[0] || {};
  try {
    profile = await CustomerProfile.create({
      userId: user._id,
      companyName: profileFields.companyName || '',
      contactPerson: profileFields.contactPerson || '',
      alternateMobile: profileFields.alternateMobile || null,
      email: email ? email.trim().toLowerCase() : profileFields.email || null,
      address: primaryAddress,
      addresses: normalizedAddresses,
      gstNumber: profileFields.gstNumber || null,
      profilePhoto: profileFields.profilePhoto || null,
      notes: profileFields.notes || '',
      source,
      createdBy,
      updatedBy: createdBy,
    });
  } catch (err) {
    await User.deleteOne({ _id: user._id }).catch(() => {});
    throw err;
  }

  await CustomerActivity.create({
    customerUserId: user._id,
    event: CUSTOMER_ACTIVITY_EVENTS.CREATED,
    actorId: createdBy,
    changes: [{ field: 'source', from: null, to: source }],
  });

  return { user, profile };
}

async function ensureCustomerProfile(user) {
  let profile = await CustomerProfile.findOne({ userId: user._id });
  if (!profile) {
    try {
      profile = await CustomerProfile.create({
        userId: user._id,
        email: user.email || null,
        source: user.createdBy ? CUSTOMER_SOURCES.ADMIN : CUSTOMER_SOURCES.SELF,
        createdBy: user.createdBy || null,
        updatedBy: user.createdBy || null,
      });
    } catch (err) {
      if (err.code === 11000) {
        profile = await CustomerProfile.findOne({ userId: user._id });
      } else {
        throw err;
      }
    }
  }
  return profile;
}

async function createCustomer({ actor, payload }) {
  const canCreate = canManageCustomers(actor) || actor.role === ROLES.SALES;
  if (!canCreate) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  const source =
    actor.role === ROLES.SALES ? CUSTOMER_SOURCES.SALES : CUSTOMER_SOURCES.ADMIN;

  const { user, profile } = await createCustomerWithProfile({
    name: payload.name,
    mobile: payload.mobile,
    email: payload.email || null,
    passwordHash: undefined,
    source,
    createdBy: actor.id,
    profileFields: {
      companyName: payload.companyName,
      contactPerson: payload.contactPerson,
      alternateMobile: payload.alternateMobile,
      email: payload.email,
      address: payload.address,
      gstNumber: payload.gstNumber,
      profilePhoto: payload.profilePhoto,
      notes: payload.notes,
    },
  });

  return formatStaffCustomer(user, profile);
}

async function findScopedCustomer({ actor, id }) {
  const viewAll = canViewAllCustomers(actor);
  const isSales = actor.role === ROLES.SALES;

  if (!viewAll && !isSales) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  const user = await User.findOne({ _id: id, role: ROLES.CUSTOMER });
  if (!user) {
    throw new AppError('Customer not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const profile = await ensureCustomerProfile(user);

  if (!viewAll && isSales) {
    if (!profile.createdBy || profile.createdBy.toString() !== actor.id) {
      throw new AppError('Customer not found', 404, ERROR_CODES.NOT_FOUND);
    }
  }

  return { user, profile };
}

async function getCustomerById({ actor, id }) {
  const { user, profile } = await findScopedCustomer({ actor, id });
  return formatStaffCustomer(user, profile);
}

async function applyProfileUpdates({ user, profile, payload, actorId, allowNotes }) {
  const changes = [];

  if (payload.alternateMobile && payload.alternateMobile === user.mobile) {
    throw new AppError(
      'Alternate mobile must differ from primary mobile',
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  if (payload.name !== undefined && payload.name !== user.name) {
    changes.push({ field: 'name', from: user.name, to: payload.name });
    user.name = payload.name;
    await user.save();
  }

  const simpleFields = [
    'companyName',
    'contactPerson',
    'alternateMobile',
    'email',
    'gstNumber',
    'profilePhoto',
  ];
  if (allowNotes) {
    simpleFields.push('notes');
  }

  let oldLocalPhoto = null;
  for (const field of simpleFields) {
    if (payload[field] !== undefined && payload[field] !== profile[field]) {
      if (
        field === 'profilePhoto' &&
        typeof profile.profilePhoto === 'string' &&
        (profile.profilePhoto.startsWith('/uploads/customers/') ||
          profile.profilePhoto.startsWith('/storage/profilephoto/') ||
          (storage.isBlobUrl && storage.isBlobUrl(profile.profilePhoto)))
      ) {
        oldLocalPhoto = profile.profilePhoto;
      }
      changes.push({ field, from: profile[field] ?? null, to: payload[field] });
      profile[field] = payload[field];
    }
  }

  if (payload.address !== undefined) {
    const currentAddress = profile.address ? profile.address.toObject?.() || profile.address : {};
    if (Array.isArray(payload.address)) {
      const nextAddresses = payload.address;
      const nextPrimary = nextAddresses[0] || {};
      changes.push({ field: 'addresses', from: profile.addresses || [], to: nextAddresses });
      profile.addresses = nextAddresses;
      profile.address = nextPrimary;
    } else {
      const nextAddress = { ...currentAddress, ...payload.address };
      changes.push({ field: 'address', from: currentAddress, to: nextAddress });
      profile.address = nextAddress;
      profile.addresses = [nextAddress];
    }
  }

  profile.updatedBy = actorId;
  await profile.save();

  if (oldLocalPhoto) {
    if (storage.isBlobUrl && storage.isBlobUrl(oldLocalPhoto)) {
      await storage.remove(oldLocalPhoto).catch(() => {});
    } else if (oldLocalPhoto.startsWith('/storage/profilephoto/')) {
      const oldFilePath = path.join(process.cwd(), oldLocalPhoto.replace(/^\/+/, ''));
      await fs.promises.unlink(oldFilePath).catch(() => {});
    } else {
      const oldFilePath = path.join(process.cwd(), 'public', oldLocalPhoto);
      await fs.promises.unlink(oldFilePath).catch(() => {});
    }
  }

  if (changes.length > 0) {
    await CustomerActivity.create({
      customerUserId: user._id,
      event: CUSTOMER_ACTIVITY_EVENTS.PROFILE_UPDATED,
      actorId,
      changes,
    });
  }

  return { user, profile };
}

async function updateCustomer({ actor, id, payload }) {
  const isManager = canManageCustomers(actor);
  const isSales = actor.role === ROLES.SALES;
  if (!isManager && !isSales) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  const { user, profile } = await findScopedCustomer({ actor, id });
  const updated = await applyProfileUpdates({
    user,
    profile,
    payload,
    actorId: actor.id,
    allowNotes: true,
  });

  return formatStaffCustomer(updated.user, updated.profile);
}

async function getMyProfile(userId) {
  const user = await User.findOne({ _id: userId, role: ROLES.CUSTOMER });
  if (!user) {
    throw new AppError('Customer not found', 404, ERROR_CODES.NOT_FOUND);
  }
  const profile = await ensureCustomerProfile(user);
  return formatSelfCustomer(user, profile);
}

async function updateMyProfile({ userId, payload }) {
  const user = await User.findOne({ _id: userId, role: ROLES.CUSTOMER });
  if (!user) {
    throw new AppError('Customer not found', 404, ERROR_CODES.NOT_FOUND);
  }
  const profile = await ensureCustomerProfile(user);
  const updated = await applyProfileUpdates({
    user,
    profile,
    payload,
    actorId: userId,
    allowNotes: false,
  });
  return formatSelfCustomer(updated.user, updated.profile);
}

function buildCustomerAggregationPipeline({ actor, query }) {
  const viewAll = canViewAllCustomers(actor);
  const isSales = actor.role === ROLES.SALES;

  if (!viewAll && !isSales) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  const matchUser = { role: ROLES.CUSTOMER };
  if (query.status) matchUser.status = query.status;
  if (query.from || query.to) {
    matchUser.createdAt = {};
    if (query.from) matchUser.createdAt.$gte = new Date(query.from);
    if (query.to) matchUser.createdAt.$lte = new Date(query.to);
  }

  const pipeline = [
    { $match: matchUser },
    {
      $lookup: {
        from: 'customerprofiles',
        localField: '_id',
        foreignField: 'userId',
        as: 'profile',
      },
    },
    {
      $unwind: {
        path: '$profile',
        preserveNullAndEmptyArrays: true,
      },
    },
  ];

  const matchAfterLookup = {};

  if (!viewAll && isSales) {
    matchAfterLookup['profile.createdBy'] = new mongoose.Types.ObjectId(actor.id);
  } else if (query.createdBy) {
    matchAfterLookup['profile.createdBy'] = new mongoose.Types.ObjectId(query.createdBy);
  }

  if (query.customerType === 'UNCLASSIFIED') {
    matchAfterLookup['profile.customerType'] = null;
  } else if (query.customerType) {
    matchAfterLookup['profile.customerType'] = query.customerType;
  }

  if (query.source) {
    matchAfterLookup['profile.source'] = query.source;
  }

  if (query.city) {
    matchAfterLookup['profile.address.city'] = new RegExp(`^${escapeRegex(query.city)}$`, 'i');
  }

  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    matchAfterLookup.$or = [
      { name: regex },
      { mobile: regex },
      { customerId: regex },
      { 'profile.companyName': regex },
    ];
  }

  if (Object.keys(matchAfterLookup).length > 0) {
    pipeline.push({ $match: matchAfterLookup });
  }

  return pipeline;
}

async function listCustomers({ actor, query }) {
  const { page = 1, limit = 20, sort = '-createdAt' } = query;
  const basePipeline = buildCustomerAggregationPipeline({ actor, query });

  const sortStage = sort === 'name' ? { name: 1 } : { createdAt: -1 };
  const skip = (page - 1) * limit;

  const [result] = await User.aggregate([
    ...basePipeline,
    {
      $facet: {
        items: [{ $sort: sortStage }, { $skip: skip }, { $limit: limit }],
        totalCount: [{ $count: 'count' }],
      },
    },
  ]);

  const rows = result?.items || [];
  const total = result?.totalCount?.[0]?.count || 0;

  return {
    customers: rows.map((row) => formatStaffCustomer(row, row.profile)),
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

async function getCustomersSummary({ actor }) {
  const basePipeline = buildCustomerAggregationPipeline({ actor, query: {} });

  const [summary] = await User.aggregate([
    ...basePipeline,
    {
      $facet: {
        total: [{ $count: 'count' }],
        byType: [
          {
            $group: {
              _id: { $ifNull: ['$profile.customerType', 'UNCLASSIFIED'] },
              count: { $sum: 1 },
            },
          },
        ],
        bySource: [
          {
            $group: {
              _id: { $ifNull: ['$profile.source', 'UNKNOWN'] },
              count: { $sum: 1 },
            },
          },
        ],
        byStatus: [
          {
            $group: {
              _id: '$status',
              count: { $sum: 1 },
            },
          },
        ],
      },
    },
  ]);

  const toMap = (arr) =>
    (arr || []).reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {});

  return {
    total: summary?.total?.[0]?.count || 0,
    byType: toMap(summary?.byType),
    bySource: toMap(summary?.bySource),
    byStatus: toMap(summary?.byStatus),
  };
}

async function updateCustomerType({ actor, id, customerType }) {
  const { user, profile } = await findScopedCustomer({ actor, id });
  const prev = profile.customerType ?? null;

  profile.customerType = customerType;
  profile.customerTypeSetBy = actor.id;
  profile.customerTypeSetAt = new Date();
  profile.updatedBy = actor.id;
  await profile.save();

  await CustomerActivity.create({
    customerUserId: user._id,
    event: CUSTOMER_ACTIVITY_EVENTS.TYPE_CHANGED,
    actorId: actor.id,
    changes: [{ field: 'customerType', from: prev, to: customerType }],
  });

  return formatStaffCustomer(user, profile);
}

async function updateCustomerMobile({ actor, id, mobile }) {
  const { user, profile } = await findScopedCustomer({ actor, id });

  if (profile.alternateMobile && profile.alternateMobile === mobile) {
    throw new AppError(
      'Primary mobile must differ from alternate mobile',
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  if (user.mobile === mobile) {
    return formatStaffCustomer(user, profile);
  }

  const existing = await User.findOne({ mobile, _id: { $ne: user._id } });
  if (existing) {
    throw new AppError('Mobile number is already registered', 409, ERROR_CODES.DUPLICATE_RESOURCE);
  }

  const prevMobile = user.mobile;
  user.mobile = mobile;
  user.tokenVersion += 1;
  await user.save();

  await tokenService.revokeAllUserSessions(user._id);

  // Clear stale/placeholder OTP records on both old and new numbers so OTP works immediately after mobile change
  await Otp.deleteMany({ mobile: { $in: [prevMobile, mobile] } });

  await CustomerActivity.create({
    customerUserId: user._id,
    event: CUSTOMER_ACTIVITY_EVENTS.MOBILE_CHANGED,
    actorId: actor.id,
    changes: [{ field: 'mobile', from: prevMobile, to: mobile }],
  });

  return formatStaffCustomer(user, profile);
}

async function updateCustomerStatus({ actor, id, status }) {
  const { user, profile } = await findScopedCustomer({ actor, id });
  const prevStatus = user.status;

  user.status = status;
  if (status === USER_STATUS.INACTIVE) {
    user.tokenVersion += 1;
  }
  await user.save();

  if (status === USER_STATUS.INACTIVE) {
    await tokenService.revokeAllUserSessions(user._id);
  }

  await CustomerActivity.create({
    customerUserId: user._id,
    event: CUSTOMER_ACTIVITY_EVENTS.STATUS_CHANGED,
    actorId: actor.id,
    changes: [{ field: 'status', from: prevStatus, to: status }],
  });

  return formatStaffCustomer(user, profile);
}

async function requestMyMobileChangeOtp({ userId, mobile }) {
  const user = await User.findOne({ _id: userId, role: ROLES.CUSTOMER });
  if (!user) {
    throw new AppError('Customer not found', 404, ERROR_CODES.NOT_FOUND);
  }
  const profile = await ensureCustomerProfile(user);

  if (user.mobile === mobile) {
    throw new AppError(
      'New mobile number must be different from current mobile number',
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }
  if (profile.alternateMobile && profile.alternateMobile === mobile) {
    throw new AppError(
      'Primary mobile must differ from alternate mobile',
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  const existing = await User.findOne({ mobile, _id: { $ne: user._id } });
  if (existing) {
    throw new AppError(
      'Mobile number is already registered',
      409,
      ERROR_CODES.DUPLICATE_RESOURCE
    );
  }

  await otpService.issueAndSendOtp({
    mobile,
    purpose: OTP_PURPOSES.MOBILE_CHANGE,
    shouldSendSms: true,
  });

  return { message: 'OTP sent to the new mobile number', mobile };
}

async function verifyMyMobileChangeOtp({ userId, mobile, otp }) {
  await otpService.verifyOtp({
    mobile,
    purpose: OTP_PURPOSES.MOBILE_CHANGE,
    code: otp,
  });

  const user = await User.findOne({ _id: userId, role: ROLES.CUSTOMER });
  if (!user) {
    throw new AppError('Customer not found', 404, ERROR_CODES.NOT_FOUND);
  }
  const profile = await ensureCustomerProfile(user);

  const existing = await User.findOne({ mobile, _id: { $ne: user._id } });
  if (existing) {
    throw new AppError(
      'Mobile number is already registered',
      409,
      ERROR_CODES.DUPLICATE_RESOURCE
    );
  }

  const prevMobile = user.mobile;
  user.mobile = mobile;
  await user.save();

  await Otp.deleteMany({ mobile: { $in: [prevMobile, mobile] } });

  await CustomerActivity.create({
    customerUserId: user._id,
    event: CUSTOMER_ACTIVITY_EVENTS.MOBILE_CHANGED,
    actorId: user._id,
    changes: [{ field: 'mobile', from: prevMobile, to: mobile }],
  });

  return formatSelfCustomer(user, profile);
}

module.exports = {
  createCustomerWithProfile,
  ensureCustomerProfile,
  createCustomer,
  findScopedCustomer,
  getCustomerById,
  updateCustomer,
  getMyProfile,
  updateMyProfile,
  listCustomers,
  getCustomersSummary,
  updateCustomerType,
  updateCustomerMobile,
  updateCustomerStatus,
  requestMyMobileChangeOtp,
  verifyMyMobileChangeOtp,
};
