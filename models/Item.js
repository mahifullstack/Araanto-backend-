const mongoose = require('mongoose');

const ITEM_UNITS = Object.freeze(['NOS', 'PCS', 'SET', 'METER', 'KG', 'OTHER']);

const itemSchema = new mongoose.Schema(
  {
    itemCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 150 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'InventoryCategory', required: true },
    subcategoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'InventoryCategory', default: null },
    unit: { type: String, enum: ITEM_UNITS, required: true, default: 'NOS' },
    brand: { type: String, trim: true, maxlength: 80, default: '' },
    model: { type: String, trim: true, maxlength: 80, default: '' },
    purchaseRatePaise: { type: Number, default: 0, min: 0 },
    sellingRatePaise: { type: Number, default: 0, min: 0 },
    minLevel: { type: Number, default: 0, min: 0 },
    preferredSupplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', default: null },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    image: { type: String, default: null },
    document: { type: String, default: null },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        return ret;
      },
    },
  }
);

itemSchema.index({ categoryId: 1 });
itemSchema.index({ name: 1 });

const Item = mongoose.model('Item', itemSchema);

module.exports = { Item, ITEM_UNITS };
