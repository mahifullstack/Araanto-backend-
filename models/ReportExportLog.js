const mongoose = require('mongoose');

const reportExportLogSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reportKey: { type: String, required: true, trim: true },
    format: { type: String, enum: ['csv', 'xlsx'], required: true },
    filters: { type: mongoose.Schema.Types.Mixed, default: {} },
    rowCount: { type: Number, required: true, min: 0 },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

reportExportLogSchema.index({ createdAt: -1 });
reportExportLogSchema.index({ userId: 1, createdAt: -1 });

const ReportExportLog = mongoose.model('ReportExportLog', reportExportLogSchema);
module.exports = { ReportExportLog };
