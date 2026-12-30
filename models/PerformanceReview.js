const mongoose = require('mongoose');

const REVIEW_STATUSES = Object.freeze(['DRAFT', 'PUBLISHED']);

const snapshotItemSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    value: { type: Number, default: null },
    sampleSize: { type: Number, default: null },
    unit: { type: String, default: '' },
    betterWhen: { type: String, enum: ['HIGHER', 'LOWER'], default: 'HIGHER' },
    target: { type: Number, default: null },
    achievement: { type: Number, default: null },
    available: { type: Boolean, default: true },
    note: { type: String, default: '' },
  },
  { _id: false }
);

const manualEntrySchema = new mongoose.Schema(
  {
    itemId: { type: mongoose.Schema.Types.ObjectId, required: true },
    title: { type: String, trim: true, default: '' },
    actual: { type: Number, default: null },
    remarks: { type: String, trim: true, maxlength: 1000, default: '' },
  },
  { _id: false }
);

const revisionSchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    snapshot: { type: [snapshotItemSchema], default: [] },
    manualEntries: { type: [manualEntrySchema], default: [] },
    strengths: { type: String, default: '' },
    improvements: { type: String, default: '' },
    overallRemarks: { type: String, default: '' },
  },
  { _id: false }
);

const performanceReviewSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    periodStart: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    periodEnd: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    assignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'KraAssignment',
      default: null,
    },
    snapshot: { type: [snapshotItemSchema], default: [] },
    manualEntries: { type: [manualEntrySchema], default: [] },
    strengths: { type: String, trim: true, maxlength: 2000, default: '' },
    improvements: { type: String, trim: true, maxlength: 2000, default: '' },
    overallRemarks: { type: String, trim: true, maxlength: 2000, default: '' },
    status: { type: String, enum: REVIEW_STATUSES, default: 'DRAFT' },
    reviewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    publishedAt: { type: Date, default: null },
    revisions: { type: [revisionSchema], default: [] },
  },
  { timestamps: true, versionKey: false }
);

performanceReviewSchema.index(
  { userId: 1, periodStart: 1, periodEnd: 1 },
  { unique: true }
);
performanceReviewSchema.index({ userId: 1, status: 1, periodStart: -1 });

const PerformanceReview = mongoose.model('PerformanceReview', performanceReviewSchema);

module.exports = {
  PerformanceReview,
  REVIEW_STATUSES,
};
