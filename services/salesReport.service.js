const mongoose = require('mongoose');
const { z } = require('zod');
const { ERROR_CODES, ROLES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { Sale, SALE_STATUS } = require('../models/Sale');
const { SalesActivity } = require('../models/SalesActivity');
const { CustomerProfile } = require('../models/CustomerProfile');
const { canViewAllSales } = require('./sale.service');

const summaryQuerySchema = z
  .object({
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    salesPersonId: z
      .string()
      .refine((v) => mongoose.Types.ObjectId.isValid(v), 'Invalid ID format')
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.from && data.to && new Date(data.from) > new Date(data.to)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['from'],
        message: 'from date must not be after to date',
      });
    }
  });

async function getSalesSummary({ actor, query }) {
  const viewAll = canViewAllSales(actor);
  if (!viewAll && actor.role !== ROLES.SALES) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  const saleMatch = {};
  const activityMatch = { isDeleted: false };
  const customerMatch = {};

  if (!viewAll && actor.role === ROLES.SALES) {
    const selfObjId = new mongoose.Types.ObjectId(actor.id);
    saleMatch.salesPersonId = selfObjId;
    activityMatch.salesPersonId = selfObjId;
    customerMatch.createdBy = selfObjId;
  } else if (query.salesPersonId) {
    const spObjId = new mongoose.Types.ObjectId(query.salesPersonId);
    saleMatch.salesPersonId = spObjId;
    activityMatch.salesPersonId = spObjId;
    customerMatch.createdBy = spObjId;
  }

  if (query.from || query.to) {
    saleMatch.saleDate = {};
    activityMatch.activityAt = {};
    customerMatch.createdAt = {};
    if (query.from) {
      const fromDt = new Date(query.from);
      saleMatch.saleDate.$gte = fromDt;
      activityMatch.activityAt.$gte = fromDt;
      customerMatch.createdAt.$gte = fromDt;
    }
    if (query.to) {
      const toDt = new Date(query.to);
      saleMatch.saleDate.$lte = toDt;
      activityMatch.activityAt.$lte = toDt;
      customerMatch.createdAt.$lte = toDt;
    }
  }

  const countableStatuses = [SALE_STATUS.SUBMITTED, SALE_STATUS.REVIEWED];

  const [saleAgg, activityAgg, newCustomersCount] = await Promise.all([
    Sale.aggregate([
      { $match: saleMatch },
      {
        $facet: {
          byStatus: [
            {
              $group: {
                _id: '$status',
                count: { $sum: 1 },
                totalPaise: {
                  $sum: {
                    $cond: [{ $in: ['$status', countableStatuses] }, '$totalPaise', 0],
                  },
                },
              },
            },
          ],
          bySalesPerson: [
            { $match: { status: { $in: countableStatuses } } },
            {
              $group: {
                _id: '$salesPersonId',
                count: { $sum: 1 },
                totalPaise: { $sum: '$totalPaise' },
              },
            },
          ],
          byProduct: [
            { $match: { status: { $in: countableStatuses } } },
            { $unwind: '$items' },
            {
              $group: {
                _id: { $ifNull: ['$items.productId', '$items.itemName'] },
                itemName: { $first: '$items.itemName' },
                quantity: { $sum: '$items.quantity' },
                totalPaise: { $sum: '$items.lineTotalPaise' },
              },
            },
          ],
          totals: [
            { $match: { status: { $in: countableStatuses } } },
            {
              $group: {
                _id: null,
                count: { $sum: 1 },
                totalPaise: { $sum: '$totalPaise' },
              },
            },
          ],
        },
      },
    ]),
    SalesActivity.aggregate([
      { $match: activityMatch },
      {
        $group: {
          _id: '$type',
          count: { $sum: 1 },
        },
      },
    ]),
    CustomerProfile.countDocuments(customerMatch),
  ]);

  const facet = saleAgg?.[0] || {};
  const totalSummary = facet.totals?.[0] || { count: 0, totalPaise: 0 };

  return {
    totalCount: totalSummary.count,
    totalValuePaise: totalSummary.totalPaise,
    byStatus: facet.byStatus || [],
    bySalesPerson: facet.bySalesPerson || [],
    byProduct: facet.byProduct || [],
    newCustomersCreated: newCustomersCount,
    activitiesByType: activityAgg || [],
  };
}

module.exports = {
  summaryQuerySchema,
  getSalesSummary,
};
