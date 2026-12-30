const { PERMISSIONS } = require('../../../config/constants');
const { StockBalance } = require('../../../models/StockBalance');

const inventoryReports = [
  {
    key: 'stock-balance',
    title: 'Stock Balance by Godown / Holder',
    category: 'INVENTORY',
    permissions: [PERMISSIONS.INVENTORY_VIEW],
    dateBasis: 'Current live ledger snapshot',
    columns: [
      { key: 'itemCode', label: 'Item Code', type: 'text' },
      { key: 'itemName', label: 'Item Name', type: 'text' },
      { key: 'holderType', label: 'Holder Type', type: 'text' },
      { key: 'quantity', label: 'Quantity', type: 'number' },
    ],
    async run({ filters, page = 1, limit = 50 }) {
      const q = {};
      if (filters.godownId) q.holderId = filters.godownId;
      const [total, docs, agg] = await Promise.all([
        StockBalance.countDocuments(q),
        StockBalance.find(q)
          .populate('itemId', 'itemCode name')
          .sort({ quantity: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        StockBalance.aggregate([
          { $match: q },
          { $group: { _id: null, totalQuantity: { $sum: '$quantity' } } },
        ]),
      ]);
      return {
        rows: docs.map((d) => ({
          itemCode: d.itemId?.itemCode || '',
          itemName: d.itemId?.name || '',
          holderType: d.holderType || '',
          quantity: d.quantity || 0,
        })),
        total,
        summary: { totalRecords: total, totalQuantity: agg[0]?.totalQuantity || 0 },
      };
    },
  },
];

module.exports = inventoryReports;
