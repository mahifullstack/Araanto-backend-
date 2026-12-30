const mongoose = require('mongoose');

function normalizeMasterName(name) {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

const masterValueSchema = new mongoose.Schema(
  {
    type: { type: String, required: true, trim: true, uppercase: true },
    code: { type: String, required: true, trim: true, uppercase: true, immutable: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    normalizedName: { type: String, required: true, lowercase: true },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterValue', default: null },
    sortOrder: { type: Number, default: 0 },
    meta: {
      color: { type: String, default: null },
      iconKey: { type: String, default: null },
    },
    isSystem: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, versionKey: false }
);

masterValueSchema.pre('validate', function preValidate(next) {
  if (this.name) this.normalizedName = normalizeMasterName(this.name);
  next();
});

masterValueSchema.index({ type: 1, code: 1 }, { unique: true });
masterValueSchema.index({ type: 1, parentId: 1, normalizedName: 1 }, { unique: true });
masterValueSchema.index({ type: 1, isActive: 1, sortOrder: 1 });

const MasterValue = mongoose.model('MasterValue', masterValueSchema);
module.exports = { MasterValue, normalizeMasterName };
