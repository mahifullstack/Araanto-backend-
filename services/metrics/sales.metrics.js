const mongoose = require('mongoose');
const { ROLES } = require('../../config/constants');

let Sale = null;
let SalesActivity = null;
let CustomerProfile = null;
try {
  ({ Sale } = require('../../models/Sale'));
  ({ SalesActivity } = require('../../models/SalesActivity'));
  ({ CustomerProfile } = require('../../models/CustomerProfile'));
} catch {
  Sale = null;
  SalesActivity = null;
  CustomerProfile = null;
}

function toObjectIds(userIds) {
  return userIds.map((id) => new mongoose.Types.ObjectId(String(id)));
}

function emptyOut(userIds) {
  const out = {};
  for (const id of userIds) out[String(id)] = { value: 0, sampleSize: null };
  return out;
}

async function fetchSalesAgg(userIds, fromDate, toDate) {
  const objIds = toObjectIds(userIds);
  return Sale.aggregate([
    {
      $match: {
        salesPersonId: { $in: objIds },
        status: { $in: ['SUBMITTED', 'REVIEWED'] },
        saleDate: { $gte: fromDate, $lte: toDate },
      },
    },
    {
      $group: {
        _id: '$salesPersonId',
        count: { $sum: 1 },
        totalPaise: { $sum: '$totalPaise' },
      },
    },
  ]);
}

const salesMetrics = [
  {
    key: 'salesCount',
    label: 'Sales Count',
    unit: 'sales',
    appliesToRoles: [ROLES.SALES],
    betterWhen: 'HIGHER',
    note: 'Submitted or reviewed sales by saleDate',
    available: () => Boolean(Sale),
    async getValues(userIds, fromDate, toDate) {
      if (!Sale) return {};
      const out = emptyOut(userIds);
      const rows = await fetchSalesAgg(userIds, fromDate, toDate);
      for (const r of rows) {
        const id = String(r._id);
        if (out[id]) out[id].value = r.count;
      }
      return out;
    },
  },
  {
    key: 'salesValuePaise',
    label: 'Sales Value',
    unit: 'paise',
    appliesToRoles: [ROLES.SALES],
    betterWhen: 'HIGHER',
    note: 'Total value in paise of submitted or reviewed sales',
    available: () => Boolean(Sale),
    async getValues(userIds, fromDate, toDate) {
      if (!Sale) return {};
      const out = emptyOut(userIds);
      const rows = await fetchSalesAgg(userIds, fromDate, toDate);
      for (const r of rows) {
        const id = String(r._id);
        if (out[id]) out[id] = { value: r.totalPaise, sampleSize: r.count };
      }
      return out;
    },
  },
  {
    key: 'newCustomers',
    label: 'New Customers',
    unit: 'customers',
    appliesToRoles: [ROLES.SALES],
    betterWhen: 'HIGHER',
    note: 'Customers created in the period',
    available: () => Boolean(CustomerProfile),
    async getValues(userIds, fromDate, toDate) {
      if (!CustomerProfile) return {};
      const objIds = toObjectIds(userIds);
      const out = emptyOut(userIds);
      const rows = await CustomerProfile.aggregate([
        {
          $match: {
            createdBy: { $in: objIds },
            createdAt: { $gte: fromDate, $lte: toDate },
          },
        },
        { $group: { _id: '$createdBy', count: { $sum: 1 } } },
      ]);
      for (const r of rows) {
        const id = String(r._id);
        if (out[id]) out[id].value = r.count;
      }
      return out;
    },
  },
  {
    key: 'salesActivities',
    label: 'Sales Activities',
    unit: 'activities',
    appliesToRoles: [ROLES.SALES],
    betterWhen: 'HIGHER',
    note: 'Non-deleted sales activities logged in the period',
    available: () => Boolean(SalesActivity),
    async getValues(userIds, fromDate, toDate) {
      if (!SalesActivity) return {};
      const objIds = toObjectIds(userIds);
      const out = emptyOut(userIds);
      const rows = await SalesActivity.aggregate([
        {
          $match: {
            salesPersonId: { $in: objIds },
            isDeleted: false,
            activityAt: { $gte: fromDate, $lte: toDate },
          },
        },
        { $group: { _id: '$salesPersonId', count: { $sum: 1 } } },
      ]);
      for (const r of rows) {
        const id = String(r._id);
        if (out[id]) out[id].value = r.count;
      }
      return out;
    },
  },
];

module.exports = salesMetrics;
