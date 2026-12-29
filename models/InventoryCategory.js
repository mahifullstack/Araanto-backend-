const mongoose = require('mongoose');

const inventoryCategorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'InventoryCategory', default: null },
    isActive: { type: Boolean, default: true },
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

inventoryCategorySchema.index({ name: 1, parentId: 1 }, { unique: true });

const InventoryCategory = mongoose.model('InventoryCategory', inventoryCategorySchema);

module.exports = { InventoryCategory };
