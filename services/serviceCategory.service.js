const { ServiceCategory } = require('../models/ServiceCategory');
const AppError = require('../utils/AppError');
const { ERROR_CODES } = require('../config/constants');

async function listServiceCategories() {
  return ServiceCategory.find({}).sort({ sortOrder: 1, name: 1 });
}

async function createServiceCategory(payload) {
  try {
    return await ServiceCategory.create({
      name: payload.name,
      color: payload.color,
      iconKey: payload.iconKey,
      sortOrder: payload.sortOrder ?? 0,
      isActive: true,
    });
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError('Service category name already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE);
    }
    throw err;
  }
}

async function updateServiceCategory(id, payload) {
  const cat = await ServiceCategory.findById(id);
  if (!cat) {
    throw new AppError('Service category not found', 404, ERROR_CODES.NOT_FOUND);
  }

  for (const field of ['name', 'color', 'iconKey', 'sortOrder', 'isActive']) {
    if (payload[field] !== undefined) {
      cat[field] = payload[field];
    }
  }

  try {
    await cat.save();
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError('Service category name already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE);
    }
    throw err;
  }

  return cat;
}

module.exports = {
  listServiceCategories,
  createServiceCategory,
  updateServiceCategory,
};
