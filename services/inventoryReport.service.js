const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { Item } = require('../models/Item');
const { StockBalance } = require('../models/StockBalance');
const { StockMovement, INWARD_TYPES, OUTWARD_TYPES } = require('../models/StockMovement');

async function getInventoryReport({ type, query = {} }) {
  if (type === 'current-stock') {
    const rows = await StockBalance.find().populate('itemId', 'itemCode name unit purchaseRatePaise').lean();
    return {
      type,
      items: rows.map((r) => ({
        itemId: r.itemId?._id || r.itemId,
        itemCode: r.itemId?.itemCode || '',
        name: r.itemId?.name || '',
        holderType: r.holderType,
        holderId: r.holderId,
        quantity: r.quantityMilli / 1000,
      })),
    };
  }

  if (type === 'stock-value') {
    const [items, balances] = await Promise.all([
      Item.find().select('itemCode name purchaseRatePaise').lean(),
      StockBalance.find({ holderType: 'GODOWN' }).lean(),
    ]);
    const itemMap = new Map(items.map((i) => [i._id.toString(), i]));
    let totalValuePaise = 0;
    const details = balances.map((b) => {
      const it = itemMap.get(b.itemId.toString());
      const valuePaise = Math.round((b.quantityMilli / 1000) * (it?.purchaseRatePaise || 0));
      totalValuePaise += valuePaise;
      return { itemCode: it?.itemCode || '', name: it?.name || '', quantity: b.quantityMilli / 1000, valuePaise };
    });
    return { type, totalValuePaise, items: details };
  }

  if (type === 'inward') {
    const items = await StockMovement.find({ type: { $in: INWARD_TYPES } }).sort({ movementDate: -1 }).limit(100);
    return { type, count: items.length, items: items.map((m) => m.toJSON()) };
  }

  if (type === 'outward') {
    const items = await StockMovement.find({ type: { $in: OUTWARD_TYPES } }).sort({ movementDate: -1 }).limit(100);
    return { type, count: items.length, items: items.map((m) => m.toJSON()) };
  }

  if (type === 'engineer-balance') {
    const rows = await StockBalance.find({ holderType: 'ENGINEER', quantityMilli: { $gt: 0 } }).lean();
    return { type, items: rows.map((r) => ({ itemId: r.itemId, engineerId: r.holderId, quantity: r.quantityMilli / 1000 })) };
  }

  if (type === 'history') {
    const filter = query.itemId ? { itemId: query.itemId } : {};
    const items = await StockMovement.find(filter).sort({ movementDate: -1 }).limit(100);
    return { type, items: items.map((m) => m.toJSON()) };
  }

  throw new AppError(`Unknown inventory report type: ${type}`, 422, ERROR_CODES.VALIDATION_ERROR);
}

module.exports = { getInventoryReport };
