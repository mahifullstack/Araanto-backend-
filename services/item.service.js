const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { generateItemCode } = require('../utils/sequence');
const { escapeRegex } = require('../utils/text');
const { InventoryCategory } = require('../models/InventoryCategory');
const { Godown } = require('../models/Godown');
const { Supplier } = require('../models/Supplier');
const { Item } = require('../models/Item');
const { StockBalance } = require('../models/StockBalance');
const { StockMovement } = require('../models/StockMovement');

// --- Categories ---
const listCategories = () => InventoryCategory.find().sort({ name: 1 });
const createCategory = async (payload) => {
  try {
    return await InventoryCategory.create(payload);
  } catch (err) {
    if (err.code === 11000) throw new AppError('Inventory category already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE);
    throw err;
  }
};
const updateCategory = async (id, payload) => {
  const doc = await InventoryCategory.findByIdAndUpdate(id, { $set: payload }, { new: true });
  if (!doc) throw new AppError('Inventory category not found', 404, ERROR_CODES.NOT_FOUND);
  return doc;
};

// --- Godowns ---
const listGodowns = () => Godown.find().sort({ name: 1 });
const createGodown = async (payload) => {
  try {
    return await Godown.create(payload);
  } catch (err) {
    if (err.code === 11000) throw new AppError('Godown name already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE);
    throw err;
  }
};
const updateGodown = async (id, payload) => {
  if (payload.isActive === false) {
    const hasStock = await StockBalance.exists({
      holderType: 'GODOWN',
      holderId: id,
      quantityMilli: { $ne: 0 },
    });
    if (hasStock) {
      throw new AppError('Cannot deactivate a godown that still holds stock', 409, ERROR_CODES.STOCK_EXISTS);
    }
  }
  const doc = await Godown.findByIdAndUpdate(id, { $set: payload }, { new: true });
  if (!doc) throw new AppError('Godown not found', 404, ERROR_CODES.NOT_FOUND);
  return doc;
};

// --- Suppliers ---
const listSuppliers = () => Supplier.find().sort({ name: 1 });
const createSupplier = (payload) => Supplier.create(payload);
const updateSupplier = async (id, payload) => {
  const doc = await Supplier.findByIdAndUpdate(id, { $set: payload }, { new: true });
  if (!doc) throw new AppError('Supplier not found', 404, ERROR_CODES.NOT_FOUND);
  return doc;
};

// --- Items ---
async function createItem({ actor, payload }) {
  const cat = await InventoryCategory.findOne({ _id: payload.categoryId, isActive: true }).lean();
  if (!cat) throw new AppError('Active inventory category not found', 404, ERROR_CODES.NOT_FOUND);

  const itemCode = payload.itemCode ? payload.itemCode.toUpperCase() : await generateItemCode();
  try {
    return await Item.create({
      ...payload,
      itemCode,
      createdBy: actor.id,
      updatedBy: actor.id,
    });
  } catch (err) {
    if (err.code === 11000) throw new AppError('itemCode already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE);
    throw err;
  }
}

async function listItems({ query = {} }) {
  const filter = {};
  if (query.categoryId) filter.categoryId = query.categoryId;
  if (query.isActive !== undefined) filter.isActive = query.isActive === 'true';
  if (query.search) {
    const re = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ itemCode: re }, { name: re }, { brand: re }, { model: re }];
  }
  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 20;
  const [docs, total] = await Promise.all([
    Item.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Item.countDocuments(filter),
  ]);
  return {
    items: docs.map((d) => d.toJSON()),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function updateItem({ actor, id, payload }) {
  const item = await Item.findById(id);
  if (!item) throw new AppError('Item not found', 404, ERROR_CODES.NOT_FOUND);

  if (payload.unit && payload.unit !== item.unit) {
    const moved = await StockMovement.exists({ itemId: item._id });
    if (moved) {
      throw new AppError('Item unit cannot be changed after the first stock movement', 409, ERROR_CODES.STOCK_EXISTS);
    }
  }

  if (payload.isActive === false) {
    const hasStock = await StockBalance.exists({ itemId: item._id, quantityMilli: { $ne: 0 } });
    if (hasStock) {
      throw new AppError('Cannot deactivate an item that still has stock', 409, ERROR_CODES.STOCK_EXISTS);
    }
  }

  Object.assign(item, payload, { updatedBy: actor.id });
  await item.save();
  return item;
}

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  listGodowns,
  createGodown,
  updateGodown,
  listSuppliers,
  createSupplier,
  updateSupplier,
  createItem,
  listItems,
  updateItem,
};
