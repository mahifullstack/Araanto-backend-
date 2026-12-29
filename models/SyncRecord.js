const mongoose = require('mongoose');

const syncRecordSchema = new mongoose.Schema(
  {
    runId: { type: mongoose.Schema.Types.ObjectId, ref: 'SyncRun', required: true, index: true },
    entity: { type: String, enum: ['INVOICE', 'PAYMENT'], required: true },
    externalRef: { type: String, trim: true, default: '' },
    localId: { type: mongoose.Schema.Types.ObjectId, default: null },
    rowNumber: { type: Number, default: null },
    action: {
      type: String,
      enum: ['PREVIEW', 'CREATED', 'UPDATED', 'SKIPPED', 'CONFLICT', 'UNMATCHED', 'FAILED'],
      default: 'PREVIEW',
    },
    errorCode: { type: String, default: '' },
    errorMessage: { type: String, default: '' },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
    resolution: { type: String, default: '' },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolvedAt: { type: Date, default: null },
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

const SyncRecord = mongoose.model('SyncRecord', syncRecordSchema);

module.exports = { SyncRecord };
