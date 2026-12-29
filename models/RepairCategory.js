const mongoose = require('mongoose');

const repairSubcategorySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  isActive: { type: Boolean, default: true },
});

const repairCategorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
    subcategories: { type: [repairSubcategorySchema], default: [] },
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

const RepairCategory = mongoose.model('RepairCategory', repairCategorySchema);

module.exports = { RepairCategory };
