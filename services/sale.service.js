const mongoose = require('mongoose');
const { ERROR_CODES, ROLES, USER_STATUS, PERMISSIONS } = require('../config/constants');
const AppError = require('../utils/AppError');
const { generateSaleNo } = require('../utils/sequence');
const { calculateSaleTotals, isFutureIstDate } = require('../utils/money');
const { escapeRegex } = require('../utils/text');
const User = require('../models/User');
const { CustomerProfile } = require('../models/CustomerProfile');
const { Product } = require('../models/Product');
const { ProductEnquiry, ENQUIRY_STATUS } = require('../models/ProductEnquiry');
const { Sale, SALE_STATUS } = require('../models/Sale');
const enquiryService = require('./enquiry.service');

function hasPermission(actor, key) {
  if (!actor) return false;
  if (actor.role === ROLES.SUPER_ADMIN) return true;
  return Array.isArray(actor.permissions) && actor.permissions.includes(key);
}

function canManageSales(actor) {
  return hasPermission(actor, PERMISSIONS.SALES_MANAGE);
}

function canViewAllSales(actor) {
  return hasPermission(actor, PERMISSIONS.SALES_VIEW) || canManageSales(actor);
}

function assertSalesAccess(actor) {
  if (canViewAllSales(actor) || actor.role === ROLES.SALES) {
    return;
  }
  throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
}

async function resolveItemSnapshots(rawItems) {
  const productIds = rawItems.map((i) => i.productId).filter(Boolean);
  const products = productIds.length
    ? await Product.find({ _id: { $in: productIds } }).select('name')
    : [];
  const productMap = new Map(products.map((p) => [p._id.toString(), p.name]));

  const resolved = rawItems.map((item) => {
    let itemName = item.itemName;
    if (item.productId) {
      const prodName = productMap.get(String(item.productId));
      if (!prodName) {
        throw new AppError(`Product not found: ${item.productId}`, 404, ERROR_CODES.NOT_FOUND);
      }
      itemName = prodName;
    }

    return {
      productId: item.productId || null,
      itemName,
      description: item.description || '',
      quantity: item.quantity,
      ratePaise: item.ratePaise,
      discountPaise: item.discountPaise || 0,
    };
  });

  return calculateSaleTotals(resolved);
}

async function createSale({ actor, payload, idempotencyKey }) {
  const isManager = canManageSales(actor);
  const isSales = actor.role === ROLES.SALES;
  if (!isManager && !isSales) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  const normalizedKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim().length > 0
      ? idempotencyKey.trim()
      : null;

  if (normalizedKey) {
    const existing = await Sale.findOne({
      createdBy: actor.id,
      idempotencyKey: normalizedKey,
    });
    if (existing) {
      return existing;
    }
  }

  const saleDate = payload.saleDate ? new Date(payload.saleDate) : new Date();
  if (isFutureIstDate(saleDate)) {
    throw new AppError('saleDate cannot be in the future (IST)', 422, ERROR_CODES.VALIDATION_ERROR);
  }

  // Validate customer exists and is ACTIVE
  const customer = await User.findOne({ _id: payload.customerId, role: ROLES.CUSTOMER });
  if (!customer) {
    throw new AppError('Customer not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if (customer.status !== USER_STATUS.ACTIVE) {
    throw new AppError(
      'Cannot create a sale for a deactivated customer',
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  // SALES can only sell to customers they created
  if (!isManager && isSales) {
    const profile = await CustomerProfile.findOne({ userId: customer._id }).select('createdBy');
    if (!profile || !profile.createdBy || profile.createdBy.toString() !== actor.id) {
      throw new AppError('Customer not found', 404, ERROR_CODES.NOT_FOUND);
    }
  }

  // Resolve salesPersonId
  let salesPersonId = actor.id;
  if (isManager && payload.salesPersonId) {
    const sp = await User.findById(payload.salesPersonId).select('role status');
    if (!sp || sp.role !== ROLES.SALES) {
      throw new AppError(
        'salesPersonId must reference a SALES user',
        422,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
    salesPersonId = sp._id.toString();
  }

  // Validate optional enquiry link
  if (payload.enquiryId) {
    const enquiry = await ProductEnquiry.findById(payload.enquiryId);
    if (!enquiry) {
      throw new AppError('Enquiry not found', 404, ERROR_CODES.NOT_FOUND);
    }
    if (!isManager && isSales) {
      if (!enquiry.assignedTo || enquiry.assignedTo.toString() !== actor.id) {
        throw new AppError('Enquiry not found', 404, ERROR_CODES.NOT_FOUND);
      }
    }
    if (enquiry.status !== ENQUIRY_STATUS.CONTACTED) {
      throw new AppError(
        'Only a CONTACTED enquiry can be linked to a sale',
        409,
        ERROR_CODES.INVALID_STATUS_CHANGE
      );
    }
    const existingSaleForEnquiry = await Sale.findOne({
      enquiryId: enquiry._id,
      status: { $in: [SALE_STATUS.DRAFT, SALE_STATUS.SUBMITTED, SALE_STATUS.RETURNED, SALE_STATUS.REVIEWED] },
    });
    if (existingSaleForEnquiry) {
      throw new AppError(
        'An active sale already exists for this enquiry',
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }
  }

  const computed = await resolveItemSnapshots(payload.items);
  const saleNo = await generateSaleNo();

  try {
    return await Sale.create({
      saleNo,
      customerId: customer._id,
      salesPersonId,
      enquiryId: payload.enquiryId || null,
      saleDate,
      items: computed.items,
      subTotalPaise: computed.subTotalPaise,
      discountTotalPaise: computed.discountTotalPaise,
      totalPaise: computed.totalPaise,
      remarks: payload.remarks || '',
      status: SALE_STATUS.DRAFT,
      statusHistory: [
        {
          from: null,
          to: SALE_STATUS.DRAFT,
          by: actor.id,
          note: 'Sale created',
          at: new Date(),
        },
      ],
      idempotencyKey: normalizedKey,
      createdBy: actor.id,
      updatedBy: actor.id,
    });
  } catch (err) {
    if (err.code === 11000) {
      if (normalizedKey) {
        const dup = await Sale.findOne({ createdBy: actor.id, idempotencyKey: normalizedKey });
        if (dup) return dup;
      }
      throw new AppError(
        'A sale already exists for this enquiry or idempotency key',
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }
    throw err;
  }
}

async function listSales({ actor, query }) {
  assertSalesAccess(actor);

  const viewAll = canViewAllSales(actor);
  const isAccountant = actor.role === ROLES.ACCOUNTANT && !canManageSales(actor);
  const { status, customerId, salesPersonId, search, from, to, page, limit, sort } = query;

  const matchSale = {};

  if (!viewAll && actor.role === ROLES.SALES) {
    matchSale.salesPersonId = new mongoose.Types.ObjectId(actor.id);
  } else if (salesPersonId) {
    matchSale.salesPersonId = new mongoose.Types.ObjectId(salesPersonId);
  }

  if (customerId) {
    matchSale.customerId = new mongoose.Types.ObjectId(customerId);
  }

  if (status) {
    if (isAccountant && ![SALE_STATUS.SUBMITTED, SALE_STATUS.REVIEWED].includes(status)) {
      return { sales: [], meta: { total: 0, page, limit, totalPages: 1 } };
    }
    matchSale.status = status;
  } else if (isAccountant) {
    matchSale.status = { $in: [SALE_STATUS.SUBMITTED, SALE_STATUS.REVIEWED] };
  } else if (viewAll) {
    // Admin lists exclude DRAFT by default
    matchSale.status = { $ne: SALE_STATUS.DRAFT };
  }

  if (from || to) {
    matchSale.saleDate = {};
    if (from) matchSale.saleDate.$gte = new Date(from);
    if (to) matchSale.saleDate.$lte = new Date(to);
  }

  const pipeline = [
    { $match: matchSale },
    {
      $lookup: {
        from: 'users',
        localField: 'customerId',
        foreignField: '_id',
        as: 'customer',
      },
    },
    { $unwind: { path: '$customer', preserveNullAndEmptyArrays: true } },
  ];

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    pipeline.push({
      $match: {
        $or: [
          { saleNo: regex },
          { 'customer.name': regex },
          { 'customer.mobile': regex },
          { 'customer.customerId': regex },
        ],
      },
    });
  }

  const sortMap = {
    '-saleDate': { saleDate: -1, createdAt: -1 },
    '-createdAt': { createdAt: -1 },
    '-totalPaise': { totalPaise: -1 },
  };

  const skip = (page - 1) * limit;
  const [result] = await Sale.aggregate([
    ...pipeline,
    {
      $facet: {
        items: [
          { $sort: sortMap[sort] || sortMap['-saleDate'] },
          { $skip: skip },
          { $limit: limit },
          {
            $project: {
              id: { $toString: '$_id' },
              _id: 0,
              saleNo: 1,
              customerId: 1,
              customer: {
                id: { $toString: '$customer._id' },
                name: '$customer.name',
                mobile: '$customer.mobile',
                customerId: '$customer.customerId',
              },
              salesPersonId: 1,
              enquiryId: 1,
              saleDate: 1,
              items: 1,
              subTotalPaise: 1,
              discountTotalPaise: 1,
              totalPaise: 1,
              remarks: 1,
              status: 1,
              submittedAt: 1,
              reviewedBy: 1,
              reviewedAt: 1,
              returnReason: 1,
              cancelReason: 1,
              createdAt: 1,
              updatedAt: 1,
            },
          },
        ],
        totalCount: [{ $count: 'count' }],
      },
    },
  ]);

  const total = result?.totalCount?.[0]?.count || 0;
  return {
    sales: result?.items || [],
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

async function findScopedSale({ actor, id }) {
  assertSalesAccess(actor);

  const sale = await Sale.findById(id);
  if (!sale) {
    throw new AppError('Sale not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const viewAll = canViewAllSales(actor);
  const isAccountant = actor.role === ROLES.ACCOUNTANT && !canManageSales(actor);

  if (!viewAll && sale.salesPersonId.toString() !== actor.id) {
    throw new AppError('Sale not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (isAccountant && ![SALE_STATUS.SUBMITTED, SALE_STATUS.REVIEWED].includes(sale.status)) {
    throw new AppError('Sale not found', 404, ERROR_CODES.NOT_FOUND);
  }

  return sale;
}

async function getSaleById({ actor, id }) {
  return findScopedSale({ actor, id });
}

async function updateSale({ actor, id, payload }) {
  const sale = await findScopedSale({ actor, id });

  const isOwner = sale.salesPersonId.toString() === actor.id || sale.createdBy?.toString() === actor.id;
  if (!isOwner && !canManageSales(actor)) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  if (![SALE_STATUS.DRAFT, SALE_STATUS.RETURNED].includes(sale.status)) {
    throw new AppError(
      `Sale in ${sale.status} status cannot be edited`,
      409,
      ERROR_CODES.SALE_LOCKED
    );
  }

  const updateSet = { updatedBy: actor.id };

  if (payload.saleDate !== undefined) {
    const dt = new Date(payload.saleDate);
    if (isFutureIstDate(dt)) {
      throw new AppError('saleDate cannot be in the future (IST)', 422, ERROR_CODES.VALIDATION_ERROR);
    }
    updateSet.saleDate = dt;
  }

  if (payload.remarks !== undefined) {
    updateSet.remarks = payload.remarks;
  }

  if (payload.items !== undefined) {
    const computed = await resolveItemSnapshots(payload.items);
    updateSet.items = computed.items;
    updateSet.subTotalPaise = computed.subTotalPaise;
    updateSet.discountTotalPaise = computed.discountTotalPaise;
    updateSet.totalPaise = computed.totalPaise;
  }

  const updated = await Sale.findOneAndUpdate(
    { _id: sale._id, status: { $in: [SALE_STATUS.DRAFT, SALE_STATUS.RETURNED] } },
    { $set: updateSet },
    { new: true }
  );

  if (!updated) {
    throw new AppError('Sale status changed concurrently and is now locked', 409, ERROR_CODES.SALE_LOCKED);
  }

  return updated;
}

async function submitSale({ actor, id }) {
  const sale = await findScopedSale({ actor, id });
  const isOwner = sale.salesPersonId.toString() === actor.id || sale.createdBy?.toString() === actor.id;

  if (!isOwner) {
    throw new AppError('Only the sale owner can submit this sale', 403, ERROR_CODES.FORBIDDEN);
  }

  const prevStatus = sale.status;
  if (![SALE_STATUS.DRAFT, SALE_STATUS.RETURNED].includes(prevStatus)) {
    throw new AppError(
      `Cannot submit a sale in ${prevStatus} status`,
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  const now = new Date();
  const updated = await Sale.findOneAndUpdate(
    { _id: sale._id, status: prevStatus },
    {
      $set: { status: SALE_STATUS.SUBMITTED, submittedAt: now, updatedBy: actor.id },
      $push: {
        statusHistory: {
          from: prevStatus,
          to: SALE_STATUS.SUBMITTED,
          by: actor.id,
          note: 'Sale submitted for review',
          at: now,
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError('Sale status changed concurrently', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }

  if (updated.enquiryId) {
    try {
      const linkedEnquiry = await ProductEnquiry.findById(updated.enquiryId).select('status');
      if (linkedEnquiry && linkedEnquiry.status !== ENQUIRY_STATUS.CONVERTED) {
        await enquiryService.updateEnquiryStatus({
          actor,
          id: updated.enquiryId.toString(),
          status: ENQUIRY_STATUS.CONVERTED,
          note: `Converted via sale ${updated.saleNo}`,
        });
      }
    } catch (err) {
      // Revert sale status to keep Sale and Enquiry consistent
      await Sale.updateOne(
        { _id: updated._id, status: SALE_STATUS.SUBMITTED },
        {
          $set: { status: prevStatus, submittedAt: sale.submittedAt || null },
          $pop: { statusHistory: 1 },
        }
      );
      throw err;
    }
  }

  return updated;
}

async function reviewSale({ actor, id }) {
  const sale = await Sale.findById(id);
  if (!sale) {
    throw new AppError('Sale not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const now = new Date();
  const updated = await Sale.findOneAndUpdate(
    { _id: sale._id, status: SALE_STATUS.SUBMITTED },
    {
      $set: {
        status: SALE_STATUS.REVIEWED,
        reviewedBy: actor.id,
        reviewedAt: now,
        updatedBy: actor.id,
      },
      $push: {
        statusHistory: {
          from: SALE_STATUS.SUBMITTED,
          to: SALE_STATUS.REVIEWED,
          by: actor.id,
          note: 'Sale reviewed',
          at: now,
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError(
      `Cannot review a sale in ${sale.status} status`,
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  return updated;
}

async function returnSale({ actor, id, reason }) {
  const sale = await Sale.findById(id);
  if (!sale) {
    throw new AppError('Sale not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const now = new Date();
  const updated = await Sale.findOneAndUpdate(
    { _id: sale._id, status: SALE_STATUS.SUBMITTED },
    {
      $set: {
        status: SALE_STATUS.RETURNED,
        returnReason: reason,
        updatedBy: actor.id,
      },
      $push: {
        statusHistory: {
          from: SALE_STATUS.SUBMITTED,
          to: SALE_STATUS.RETURNED,
          by: actor.id,
          note: reason,
          at: now,
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError(
      `Cannot return a sale in ${sale.status} status`,
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  return updated;
}

async function cancelSale({ actor, id, reason = '' }) {
  const sale = await findScopedSale({ actor, id });
  const prevStatus = sale.status;
  const isOwner = sale.salesPersonId.toString() === actor.id || sale.createdBy?.toString() === actor.id;
  const isManager = canManageSales(actor);

  if ([SALE_STATUS.DRAFT, SALE_STATUS.RETURNED].includes(prevStatus)) {
    if (!isOwner && !isManager) {
      throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
    }
  } else if ([SALE_STATUS.SUBMITTED, SALE_STATUS.REVIEWED].includes(prevStatus)) {
    if (!isManager) {
      throw new AppError('Only sales.manage can cancel a submitted or reviewed sale', 403, ERROR_CODES.FORBIDDEN);
    }
    if (!reason || reason.trim().length === 0) {
      throw new AppError(
        'Cancellation reason is required for submitted or reviewed sales',
        422,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
  } else {
    throw new AppError('Sale is already cancelled', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }

  const now = new Date();
  const updated = await Sale.findOneAndUpdate(
    { _id: sale._id, status: prevStatus },
    {
      $set: {
        status: SALE_STATUS.CANCELLED,
        cancelReason: reason || null,
        updatedBy: actor.id,
      },
      $push: {
        statusHistory: {
          from: prevStatus,
          to: SALE_STATUS.CANCELLED,
          by: actor.id,
          note: reason || 'Sale cancelled',
          at: now,
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError('Sale status changed concurrently', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }

  if (updated.enquiryId) {
    await ProductEnquiry.updateOne(
      { _id: updated.enquiryId },
      {
        $push: {
          history: {
            status: ENQUIRY_STATUS.CONVERTED,
            note: `Linked sale ${updated.saleNo} was cancelled${reason ? `: ${reason}` : ''}`,
            by: actor.id,
            at: now,
          },
        },
      }
    ).catch(() => {});
  }

  return updated;
}

module.exports = {
  createSale,
  listSales,
  getSaleById,
  updateSale,
  submitSale,
  reviewSale,
  returnSale,
  cancelSale,
  canViewAllSales,
  canManageSales,
};
