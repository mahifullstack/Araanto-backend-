const { Item } = require('../models/Item');
const { StockBalance } = require('../models/StockBalance');

async function getStockAlerts() {
  const [items, balances] = await Promise.all([
    Item.find({ isActive: true }).select('itemCode name unit minLevel').lean(),
    StockBalance.find().lean(),
  ]);

  const godownQtyByItem = new Map();
  const negativeStock = [];
  const engineerHeld = [];

  for (const b of balances) {
    const k = b.itemId.toString();
    if (b.quantityMilli < 0) negativeStock.push({ itemId: k, holderType: b.holderType, holderId: b.holderId, quantity: b.quantityMilli / 1000 });
    if (b.holderType === 'GODOWN') {
      godownQtyByItem.set(k, (godownQtyByItem.get(k) || 0) + b.quantityMilli);
    } else if (b.holderType === 'ENGINEER' && b.quantityMilli > 0) {
      engineerHeld.push({ itemId: k, engineerId: b.holderId.toString(), quantity: b.quantityMilli / 1000 });
    }
  }

  const lowStock = [];
  const zeroStock = [];
  for (const it of items) {
    const totalMilli = godownQtyByItem.get(it._id.toString()) || 0;
    const totalQty = totalMilli / 1000;
    if (totalMilli === 0) {
      zeroStock.push({ itemId: it._id.toString(), itemCode: it.itemCode, name: it.name, quantity: 0 });
    } else if (it.minLevel > 0 && totalQty <= it.minLevel) {
      lowStock.push({ itemId: it._id.toString(), itemCode: it.itemCode, name: it.name, quantity: totalQty, minLevel: it.minLevel });
    }
  }

  return { lowStock, zeroStock, negativeStock, pendingEngineerReturns: engineerHeld };
}

module.exports = { getStockAlerts };
