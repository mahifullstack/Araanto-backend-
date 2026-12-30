const mongoose = require('mongoose');

const categoryMappingSchema = new mongoose.Schema(
  {
    sourceType: { type: String, required: true, trim: true, uppercase: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, required: true },
    areaIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'MasterValue', default: [] },
    locationIds: { type: [mongoose.Schema.Types.ObjectId], default: [] },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, versionKey: false }
);

categoryMappingSchema.index({ sourceType: 1, categoryId: 1 }, { unique: true });

const CategoryMapping = mongoose.model('CategoryMapping', categoryMappingSchema);
module.exports = { CategoryMapping };
