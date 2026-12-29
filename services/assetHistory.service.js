const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { Asset } = require('../models/Asset');
const { AssetActivity } = require('../models/AssetActivity');
const { Repair } = require('../models/Repair');
const { getAssetTicketHistory } = require('./history/assetTicket.provider');

async function getAssetHistory({ assetId, audience = 'ADMIN', section, page = 1, limit = 20 }) {
  const asset = await Asset.findById(assetId).select('assetNo').lean();
  if (!asset) {
    throw new AppError('Asset not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (section === 'repairs') {
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      Repair.find({ assetId }).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Repair.countDocuments({ assetId }),
    ]);
    return {
      assetNo: asset.assetNo,
      repairs: {
        available: true,
        items: items.map((r) => ({
          id: r._id.toString(),
          repairNo: r.repairNo,
          itemName: r.itemName,
          status: r.status,
          repairDate: r.repairDate,
        })),
        meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      },
    };
  }
  if (section === 'challans') {
    return { assetNo: asset.assetNo, challans: { available: false, items: [] } };
  }

  const result = { assetNo: asset.assetNo };

  if (!section || section === 'tickets') {
    result.tickets = await getAssetTicketHistory({ assetId, audience, page, limit });
  }

  if ((!section || section === 'activity') && audience !== 'CUSTOMER') {
    const skip = (page - 1) * limit;
    const [acts, total] = await Promise.all([
      AssetActivity.find({ assetId }).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      AssetActivity.countDocuments({ assetId }),
    ]);
    result.activity = {
      available: true,
      items: acts.map((a) => ({
        id: a._id.toString(),
        event: a.event,
        changes: a.changes || [],
        note: a.note || '',
        createdAt: a.createdAt,
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  if (!section) {
    const [rItems, rTotal] = await Promise.all([
      Repair.find({ assetId }).sort({ createdAt: -1 }).limit(limit).lean(),
      Repair.countDocuments({ assetId }),
    ]);
    result.repairs = {
      available: true,
      items: rItems.map((r) => ({
        id: r._id.toString(),
        repairNo: r.repairNo,
        itemName: r.itemName,
        status: r.status,
        repairDate: r.repairDate,
      })),
      meta: { total: rTotal, page: 1, limit, totalPages: Math.ceil(rTotal / limit) || 1 },
    };
    result.challans = { available: false, items: [] };
  }

  return result;
}

module.exports = {
  getAssetHistory,
};
