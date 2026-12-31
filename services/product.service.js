const crypto = require('crypto');
const sharp = require('sharp');
const { env } = require('../config/env');
const { Product, PRODUCT_STATUS } = require('../models/Product');
const ProductCategory = require('../models/ProductCategory');
const AppError = require('../utils/AppError');
const { ERROR_CODES } = require('../config/constants');
const { generateUniqueSlug } = require('../utils/slug');
const { escapeRegex } = require('../utils/text');
const storage = require('./storage');

const ALLOWED_IMAGE_FORMATS = new Set(['jpeg', 'png', 'webp']);
const MAX_IMAGE_PIXELS = 40_000_000; // ~8000x5000 safety limit

async function createProduct({ actor, payload }) {
  const category = await ProductCategory.findById(payload.categoryId);
  if (!category) {
    throw new AppError('Category not found', 404, ERROR_CODES.NOT_FOUND);
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    // eslint-disable-next-line no-await-in-loop
    const slug = await generateUniqueSlug(Product, payload.name);
    try {
      // eslint-disable-next-line no-await-in-loop
      return await Product.create({
        name: payload.name,
        slug,
        categoryId: category._id,
        shortDescription: payload.shortDescription || '',
        description: payload.description || '',
        brand: payload.brand || '',
        model: payload.model || '',
        specifications: payload.specifications || [],
        price: payload.price ?? null,
        showPrice: payload.showPrice ?? false,
        sortOrder: payload.sortOrder ?? 0,
        status: PRODUCT_STATUS.DRAFT,
        createdBy: actor.id,
        updatedBy: actor.id,
      });
    } catch (err) {
      if (err.code === 11000 && attempt < 4) {
        // Retry slug generation on parallel creation collision
        continue;
      }
      throw err;
    }
  }

  throw new AppError('Could not generate unique product slug', 409, ERROR_CODES.DUPLICATE_RESOURCE);
}

async function listProducts({ query }) {
  const { status, categoryId, search, page = 1, limit = 20 } = query;
  const filter = {};

  if (status) filter.status = status;
  if (categoryId) filter.categoryId = categoryId;
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: regex }, { brand: regex }, { model: regex }, { shortDescription: regex }];
  }

  const skip = (page - 1) * limit;
  const [products, total] = await Promise.all([
    Product.find(filter)
      .populate('categoryId', 'name slug isActive')
      .sort({ sortOrder: 1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Product.countDocuments(filter),
  ]);

  return {
    products,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

async function getProductById(id) {
  const product = await Product.findById(id).populate('categoryId', 'name slug isActive');
  if (!product) {
    throw new AppError('Product not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return product;
}

async function updateProduct({ actor, id, payload }) {
  const product = await Product.findById(id);
  if (!product) {
    throw new AppError('Product not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (payload.categoryId !== undefined) {
    const category = await ProductCategory.findById(payload.categoryId);
    if (!category) {
      throw new AppError('Category not found', 404, ERROR_CODES.NOT_FOUND);
    }
    if (product.status === PRODUCT_STATUS.PUBLISHED && !category.isActive) {
      throw new AppError(
        'Cannot move a published product to an inactive category',
        422,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
    product.categoryId = category._id;
  }

  if (payload.name !== undefined) {
    product.name = payload.name;
    // Slug remains unchanged once a product has been published
    if (product.status === PRODUCT_STATUS.DRAFT) {
      product.slug = await generateUniqueSlug(Product, payload.name, product._id);
    }
  }

  const editableFields = [
    'shortDescription',
    'description',
    'brand',
    'model',
    'specifications',
    'price',
    'showPrice',
    'sortOrder',
  ];
  for (const field of editableFields) {
    if (payload[field] !== undefined) {
      product[field] = payload[field];
    }
  }

  product.updatedBy = actor.id;
  await product.save();
  return product;
}

async function updateProductStatus({ actor, id, status }) {
  const product = await Product.findById(id);
  if (!product) {
    throw new AppError('Product not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (status === PRODUCT_STATUS.PUBLISHED) {
    if (!product.images || product.images.length === 0) {
      throw new AppError(
        'Product must have at least one image before publishing',
        409,
        ERROR_CODES.INVALID_STATUS_CHANGE
      );
    }

    const category = await ProductCategory.findById(product.categoryId);
    if (!category || !category.isActive) {
      throw new AppError(
        'Cannot publish a product in an inactive category',
        409,
        ERROR_CODES.INVALID_STATUS_CHANGE
      );
    }
  }

  product.status = status;
  product.updatedBy = actor.id;
  await product.save();
  return product;
}

async function processAndSaveImage(file) {
  let metadata;
  try {
    metadata = await sharp(file.buffer, { limitInputPixels: MAX_IMAGE_PIXELS }).metadata();
  } catch (_err) {
    throw new AppError(
      'Invalid or unsupported image file. Only JPEG, PNG, and WEBP are allowed.',
      415,
      ERROR_CODES.UNSUPPORTED_FILE_TYPE
    );
  }

  if (!metadata || !ALLOWED_IMAGE_FORMATS.has(metadata.format)) {
    throw new AppError(
      'Unsupported image format. Only JPEG, PNG, and WEBP are allowed.',
      415,
      ERROR_CODES.UNSUPPORTED_FILE_TYPE
    );
  }

  const baseId = crypto.randomUUID();
  let mainBuffer;
  let thumbBuffer;
  let ext = 'webp';
  let contentType = 'image/webp';

  try {
    mainBuffer = await sharp(file.buffer, { limitInputPixels: MAX_IMAGE_PIXELS })
      .rotate()
      .resize({ width: 1600, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();

    thumbBuffer = await sharp(file.buffer, { limitInputPixels: MAX_IMAGE_PIXELS })
      .rotate()
      .resize({ width: 400, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
  } catch (_sharpErr) {
    // Fallback to original validated image buffer if sharp binary fails on serverless
    mainBuffer = file.buffer;
    thumbBuffer = file.buffer;
    ext = metadata.format === 'jpeg' ? 'jpg' : metadata.format || 'jpg';
    contentType = `image/${metadata.format || 'jpeg'}`;
  }

  const mainRelPath = `uploads/products/${baseId}.${ext}`;
  const thumbRelPath = `uploads/products/${baseId}-thumb.${ext}`;

  const savedMain = await storage.save(mainRelPath, mainBuffer, { contentType });
  let savedThumb;
  try {
    savedThumb = await storage.save(thumbRelPath, thumbBuffer, { contentType });
  } catch (err) {
    await storage.remove(savedMain || mainRelPath).catch(() => {});
    throw err;
  }

  return {
    path: savedMain || mainRelPath,
    thumbPath: savedThumb || thumbRelPath,
  };
}

async function addProductImages({ actor, id, files }) {
  if (!files || files.length === 0) {
    throw new AppError('At least one image file is required', 422, ERROR_CODES.VALIDATION_ERROR);
  }

  const product = await Product.findById(id);
  if (!product) {
    throw new AppError('Product not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (product.images.length + files.length > env.PRODUCT_MAX_IMAGES) {
    throw new AppError(
      `A product can have at most ${env.PRODUCT_MAX_IMAGES} images`,
      409,
      ERROR_CODES.IMAGE_LIMIT_REACHED
    );
  }

  const savedPaths = [];
  const newImageDocs = [];

  try {
    for (let i = 0; i < files.length; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      const saved = await processAndSaveImage(files[i]);
      savedPaths.push(saved.path, saved.thumbPath);
      newImageDocs.push({
        path: saved.path,
        thumbPath: saved.thumbPath,
        alt: product.name,
        isPrimary: product.images.length === 0 && i === 0,
        sortOrder: product.images.length + i,
      });
    }

    product.images.push(...newImageDocs);
    product.updatedBy = actor.id;
    await product.save();
    return product;
  } catch (err) {
    await Promise.all(savedPaths.map((p) => storage.remove(p).catch(() => {})));
    throw err;
  }
}

async function updateProductImage({ actor, id, imageId, payload }) {
  const product = await Product.findById(id);
  if (!product) {
    throw new AppError('Product not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const image = product.images.id(imageId);
  if (!image) {
    throw new AppError('Image not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (payload.alt !== undefined) {
    image.alt = payload.alt;
  }
  if (payload.sortOrder !== undefined) {
    image.sortOrder = payload.sortOrder;
  }
  if (payload.isPrimary === true) {
    for (const img of product.images) {
      img.isPrimary = img._id.toString() === image._id.toString();
    }
  } else if (payload.isPrimary === false && image.isPrimary && product.images.length > 1) {
    image.isPrimary = false;
    const replacement = product.images.find((img) => img._id.toString() !== image._id.toString());
    if (replacement) replacement.isPrimary = true;
  }

  product.updatedBy = actor.id;
  await product.save();
  return product;
}

async function deleteProductImage({ actor, id, imageId }) {
  const product = await Product.findById(id);
  if (!product) {
    throw new AppError('Product not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const image = product.images.id(imageId);
  if (!image) {
    throw new AppError('Image not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const wasPrimary = image.isPrimary;
  const pathsToRemove = [image.path, image.thumbPath];

  product.images.pull(imageId);
  if (wasPrimary && product.images.length > 0) {
    product.images[0].isPrimary = true;
  }

  product.updatedBy = actor.id;
  await product.save();

  await Promise.all(pathsToRemove.map((p) => storage.remove(p).catch(() => {})));
  return product;
}

module.exports = {
  createProduct,
  listProducts,
  getProductById,
  updateProduct,
  updateProductStatus,
  addProductImages,
  updateProductImage,
  deleteProductImage,
};
