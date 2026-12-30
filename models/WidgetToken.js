const mongoose = require('mongoose');

const widgetTokenSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    sessionFamilyId: { type: String, required: true },
    tokenHash: { type: String, required: true, unique: true },
    tokenVersion: { type: Number, required: true },
    platform: { type: String, enum: ['ANDROID', 'IOS'], required: true },
    expiresAt: { type: Date, required: true },
    lastUsedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false }
);

widgetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
widgetTokenSchema.index({ userId: 1, sessionFamilyId: 1, revokedAt: 1 });

const WidgetToken = mongoose.model('WidgetToken', widgetTokenSchema);
module.exports = { WidgetToken };
