const mongoose = require('mongoose');

const masterAuditSchema = new mongoose.Schema(
  {
    type: { type: String, required: true, trim: true, uppercase: true },
    recordId: { type: mongoose.Schema.Types.ObjectId, required: true },
    action: {
      type: String,
      enum: ['CREATE', 'UPDATE', 'ACTIVATE', 'DEACTIVATE', 'DELETE'],
      required: true,
    },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

masterAuditSchema.index({ type: 1, recordId: 1, createdAt: -1 });

const MasterAudit = mongoose.model('MasterAudit', masterAuditSchema);
module.exports = { MasterAudit };
