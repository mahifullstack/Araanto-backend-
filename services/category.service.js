const ProductCategory = require('../models/ProductCategory');
const AppError = require('../utils/AppError');
const { ERROR_CODES } = require('../config/constants');
const { generateUniqueSlug } = require('../utils/slug');

async function createCategory({ actor, payload }) {
  const existing = await ProductCategory.findOne({ name: payload.name }).collation({
    locale: 'en',
    strength: 2,
  });
  if (existing) {
    throw new AppError('Category name already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE);
  }

  const slug = await generateUniqueSlug(ProductCategory, payload.name);

  try {
    return await ProductCategory.create({
      name: payload.name,
      slug,
      description: payload.description || '',
      sortOrder: payload.sortOrder ?? 0,
      isActive: true,
      createdBy: actor.id,
      updatedBy: actor.id,
    });
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError('Category already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE);
    }
    throw err;
  }
}

async function listCategories() {
  return ProductCategory.find({}).sort({ sortOrder: 1, name: 1 });
}

async function updateCategory({ actor, id, payload }) {
  const category = await ProductCategory.findById(id);
  if (!category) {
    throw new AppError('Category not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (payload.name !== undefined) {
    const dup = await ProductCategory.findOne({
      _id: { $ne: category._id },
      name: payload.name,
    }).collation({ locale: 'en', strength: 2 });

    if (dup) {
      throw new AppError('Category name already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE);
    }

    category.name = payload.name;
    category.slug = await generateUniqueSlug(ProductCategory, payload.name, category._id);
  }

  if (payload.description !== undefined) {
    category.description = payload.description;
  }
  if (payload.sortOrder !== undefined) {
    category.sortOrder = payload.sortOrder;
  }
  if (payload.isActive !== undefined) {
    category.isActive = payload.isActive;
  }

  category.updatedBy = actor.id;

  try {
    await category.save();
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError('Category name already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE);
    }
    throw err;
  }

  return category;
}

module.exports = {
  createCategory,
  listCategories,
  updateCategory,
};
