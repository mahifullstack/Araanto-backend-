const mongoose = require('mongoose');

const syncOutboxSchema = new mongoose.Schema(
  {
    entity: { type: String, enum: ['INVOICE', 'PAYMENT'], required: true },
    localId: { type: mongoose.Schema.Types.ObjectId, required: true },
    event: { type: String, enum: ['ISSUED', 'CANCELLED', 'PAID', 'REVERSED'], required: true },
    version: { type: Number, required: true, default: 1 },
    status: { type: String, enum: ['PENDING', 'SENT', 'FAILED', 'DEAD'], default: 'PENDING' },
    attempts: { type: Number, default: 0 },
    nextAttemptAt: { type: Date, default: Date.now },
    lastError: { type: String, default: '' },
    externalRef: { type: String, default: '' },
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

syncOutboxSchema.index({ entity: 1, localId: 1, event: 1, version: 1 }, { unique: true });

const SyncOutbox = mongoose.model('SyncOutbox', syncOutboxSchema);

module.exports = { SyncOutbox };
