const mongoose = require('mongoose');

const locationViewLogSchema = new mongoose.Schema(
  {
    viewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['LAST', 'HISTORY'], required: true },
    date: { type: String, default: '' },
    at: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

locationViewLogSchema.index({ employeeId: 1, at: -1 });
locationViewLogSchema.index({ at: 1 }, { expireAfterSeconds: 365 * 86400 }); // 1 year retention

const LocationViewLog = mongoose.model('LocationViewLog', locationViewLogSchema);

module.exports = { LocationViewLog };
