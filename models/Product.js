const mongoose = require('mongoose');

const PRODUCT_STATUS = Object.freeze({
  DRAFT: 'DRAFT',
  PUBLISHED: 'PUBLISHED',
  INACTIVE: 'INACTIVE',
});

const PRODUCT_STATUS_VALUES = Object.freeze(Object.values(PRODUCT_STATUS));

const specificationSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 100 },
    value: { type: String, required: true, trim: true, maxlength: 300 },
  },
  { _id: false }
);

const productImageSchema = new mongoose.Schema({
  path: { type: String, required: true, trim: true },
  thumbPath: { type: String, required: true, trim: true },
  alt: { type: String, trim: true, maxlength: 150, default: '' },
  isPrimary: { type: Boolean, default: false },
  sortOrder: { type: Number, default: 0 },
});

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 150,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProductCategory',
      required: true,
    },
    shortDescription: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    description: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: '',
    },
    brand: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    model: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    specifications: {
      type: [specificationSchema],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 30,
        message: 'A product can have at most 30 specifications',
      },
    },
    price: {
      type: Number,
      min: 0,
      default: null,
    },
    showPrice: {
      type: Boolean,
      default: false,
    },
    images: {
      type: [productImageSchema],
      default: [],
    },
    status: {
      type: String,
      enum: PRODUCT_STATUS_VALUES,
      default: PRODUCT_STATUS.DRAFT,
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        if (Array.isArray(ret.images)) {
          ret.images = ret.images.map((img) => ({
            id: img._id ? img._id.toString() : img.id,
            path: img.path,
            thumbPath: img.thumbPath,
            alt: img.alt,
            isPrimary: img.isPrimary,
            sortOrder: img.sortOrder,
          }));
        }
        return ret;
      },
    },
  }
);

productSchema.index({ status: 1, categoryId: 1, sortOrder: 1 });

const Product = mongoose.model('Product', productSchema);

module.exports = {
  Product,
  PRODUCT_STATUS,
  PRODUCT_STATUS_VALUES,
};
