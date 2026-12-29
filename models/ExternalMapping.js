const mongoose = require('mongoose');

const externalMappingSchema = new mongoose.Schema(
  {
    system: { type: String, required: true, trim: true, default: 'external' },
    entity: { type: String, enum: ['CUSTOMER', 'INVOICE', 'PAYMENT'], required: true },
    externalRef: { type: String, required: true, trim: true },
    localId: { type: mongoose.Schema.Types.ObjectId, required: true },
    lastHash: { type: String, trim: true, default: '' },
    lastSyncedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, versionKey: false }
);

externalMappingSchema.index({ system: 1, entity: 1, externalRef: 1 }, { unique: true });
externalMappingSchema.index({ system: 1, entity: 1, localId: 1 }, { unique: true });

const ExternalMapping = mongoose.model('ExternalMapping', externalMappingSchema);

module.exports = { ExternalMapping };
