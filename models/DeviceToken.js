const mongoose = require('mongoose');

const deviceTokenSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    token: { type: String, required: true, unique: true, trim: true },
    platform: { type: String, enum: ['ANDROID', 'IOS', 'WEB'], required: true },
    sessionFamilyId: { type: String, default: null },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true, versionKey: false }
);

const DeviceToken = mongoose.model('DeviceToken', deviceTokenSchema);
module.exports = { DeviceToken };
