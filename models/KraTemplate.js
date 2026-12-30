const mongoose = require('mongoose');

const KRA_PERIODS = Object.freeze(['MONTHLY', 'QUARTERLY', 'YEARLY']);

const kraItemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    metricKey: { type: String, trim: true, default: null },
    targetValue: { type: Number, min: 0, default: null },
    period: { type: String, enum: KRA_PERIODS, default: 'MONTHLY' },
    weightPercent: { type: Number, min: 0, max: 100, default: null },
  },
  { _id: true }
);

const kraTemplateSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    role: { type: String, required: true, trim: true, uppercase: true },
    items: { type: [kraItemSchema], default: [] },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, versionKey: false }
);

kraTemplateSchema.index({ role: 1, isActive: 1 });

const KraTemplate = mongoose.model('KraTemplate', kraTemplateSchema);

module.exports = {
  KraTemplate,
  kraItemSchema,
  KRA_PERIODS,
};
