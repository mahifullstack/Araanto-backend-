const mongoose = require('mongoose');

const DEFAULT_EVENT_CHANNELS = Object.freeze({
  inApp: true,
  push: true,
  sms: false,
  whatsapp: false,
});

const notificationSettingSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'GLOBAL', unique: true },
    events: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
    googleReviewUrl: { type: String, trim: true, default: '' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, versionKey: false }
);

const NotificationSetting = mongoose.model('NotificationSetting', notificationSettingSchema);
module.exports = { NotificationSetting, DEFAULT_EVENT_CHANNELS };
