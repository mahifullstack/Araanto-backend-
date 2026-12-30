const mongoose = require('mongoose');
const { kraItemSchema } = require('./KraTemplate');

const kraAssignmentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    templateId: { type: mongoose.Schema.Types.ObjectId, ref: 'KraTemplate', required: true },
    templateNameSnapshot: { type: String, trim: true, default: '' },
    roleSnapshot: { type: String, trim: true, uppercase: true, default: '' },
    periodStart: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    periodEnd: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    items: { type: [kraItemSchema], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, versionKey: false }
);

kraAssignmentSchema.index(
  { userId: 1, periodStart: 1, periodEnd: 1, templateId: 1 },
  { unique: true }
);
kraAssignmentSchema.index({ userId: 1, periodStart: -1 });

const KraAssignment = mongoose.model('KraAssignment', kraAssignmentSchema);

module.exports = { KraAssignment };
