const mongoose = require('mongoose');

const SYNC_RUN_STATUS = Object.freeze({
  PREVIEW: 'PREVIEW',
  RUNNING: 'RUNNING',
  SUCCESS: 'SUCCESS',
  PARTIAL: 'PARTIAL',
  FAILED: 'FAILED',
});

const syncRunSchema = new mongoose.Schema(
  {
    direction: { type: String, enum: ['PULL', 'PUSH', 'BOTH'], default: 'PULL' },
    adapter: { type: String, required: true, trim: true },
    trigger: { type: String, enum: ['MANUAL', 'SCHEDULED', 'IMPORT', 'EXPORT'], required: true },
    entity: { type: String, enum: ['INVOICE', 'PAYMENT', 'ALL'], default: 'INVOICE' },
    status: { type: String, enum: Object.values(SYNC_RUN_STATUS), default: SYNC_RUN_STATUS.PREVIEW },
    counts: {
      total: { type: Number, default: 0 },
      created: { type: Number, default: 0 },
      updated: { type: Number, default: 0 },
      skipped: { type: Number, default: 0 },
      conflict: { type: Number, default: 0 },
      unmatched: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
    },
    fileName: { type: String, trim: true, default: '' },
    fileHash: { type: String, trim: true, default: '' },
    confirmedAt: { type: Date, default: null },
    startedAt: { type: Date, default: Date.now },
    finishedAt: { type: Date, default: null },
    startedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    errorSummary: { type: String, trim: true, default: '' },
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

const SyncRun = mongoose.model('SyncRun', syncRunSchema);

module.exports = { SyncRun, SYNC_RUN_STATUS };
