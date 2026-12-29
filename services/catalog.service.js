const { z } = require('zod');
const ProductCategory = require('../models/ProductCategory');
const { Product, PRODUCT_STATUS } = require('../models/Product');
const AppError = require('../utils/AppError');
const { ERROR_CODES } = require('../config/constants');
const { escapeRegex } = require('../utils/text');
const storage = require('./storage');

const catalogProductsQuerySchema = z
  .object({
    category: z.string().trim().max(100).optional(),
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(12),
    sort: z.enum(['sortOrder', 'name', '-createdAt']).default('sortOrder'),
  })
  .strict();

function formatPublicProduct(productDoc) {
  const category = productDoc.categoryId;
  const images = (productDoc.images || [])
    .slice()
    .sort((a, b) => {
      if (a.isPrimary && !b.isPrimary) return -1;
      if (!a.isPrimary && b.isPrimary) return 1;
      return (a.sortOrder || 0) - (b.sortOrder || 0);
    })
    .map((img) => ({
      url: storage.getUrl(img.path),
      thumbUrl: storage.getUrl(img.thumbPath),
      alt: img.alt || productDoc.name,
      isPrimary: Boolean(img.isPrimary),
    }));

  const data = {
    id: productDoc._id.toString(),
    name: productDoc.name,
    slug: productDoc.slug,
    category: category
      ? {
          name: category.name,
          slug: category.slug,
        }
      : null,
    shortDescription: productDoc.shortDescription || '',
    description: productDoc.description || '',
    brand: productDoc.brand || '',
    model: productDoc.model || '',
    specifications: productDoc.specifications || [],
    images,
  };

  if (productDoc.showPrice === true && productDoc.price !== null && productDoc.price !== undefined) {
    data.price = productDoc.price;
  }

  return data;
}

async function listPublicCategories() {
  const categories = await ProductCategory.find({ isActive: true })
    .select('name slug description sortOrder')
    .sort({ sortOrder: 1, name: 1 })
    .lean();

  return categories.map((c) => ({
    id: c._id.toString(),
    name: c.name,
    slug: c.slug,
    description: c.description || '',
    sortOrder: c.sortOrder || 0,
  }));
}

async function listPublicProducts({ query }) {
  const { category: categorySlug, search, page, limit, sort } = query;

  const activeCategories = await ProductCategory.find({ isActive: true }).select('_id slug').lean();
  let categoryIds = activeCategories.map((c) => c._id);

  if (categorySlug) {
    const matched = activeCategories.find((c) => c.slug === categorySlug.toLowerCase());
    if (!matched) {
      return {
        products: [],
        meta: { total: 0, page, limit, totalPages: 1 },
      };
    }
    categoryIds = [matched._id];
  }

  if (categoryIds.length === 0) {
    return {
      products: [],
      meta: { total: 0, page, limit, totalPages: 1 },
    };
  }

  const filter = {
    status: PRODUCT_STATUS.PUBLISHED,
    categoryId: { $in: categoryIds },
  };

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: regex }, { brand: regex }, { model: regex }, { shortDescription: regex }];
  }

  const sortMap = {
    sortOrder: { sortOrder: 1, createdAt: -1 },
    name: { name: 1 },
    '-createdAt': { createdAt: -1 },
  };

  const skip = (page - 1) * limit;
  const [docs, total] = await Promise.all([
    Product.find(filter)
      .populate('categoryId', 'name slug isActive')
      .sort(sortMap[sort] || sortMap.sortOrder)
      .skip(skip)
      .limit(limit),
    Product.countDocuments(filter),
  ]);

  return {
    products: docs.map(formatPublicProduct),
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

async function getPublicProductBySlug(slug) {
  const doc = await Product.findOne({
    slug: String(slug || '').trim().toLowerCase(),
    status: PRODUCT_STATUS.PUBLISHED,
  }).populate('categoryId', 'name slug isActive');

  if (!doc || !doc.categoryId || !doc.categoryId.isActive) {
    throw new AppError('Product not found', 404, ERROR_CODES.NOT_FOUND);
  }

  return formatPublicProduct(doc);
}

module.exports = {
  catalogProductsQuerySchema,
  formatPublicProduct,
  listPublicCategories,
  listPublicProducts,
  getPublicProductBySlug,
};
