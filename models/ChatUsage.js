const mongoose = require('mongoose');

const chatUsageSchema = new mongoose.Schema(
  {
    dayIST: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    scope: { type: String, required: true }, // userId string or 'GLOBAL'
    requests: { type: Number, default: 0 },
    inputTokens: { type: Number, default: 0 },
    outputTokens: { type: Number, default: 0 },
  },
  { timestamps: true, versionKey: false }
);

chatUsageSchema.index({ dayIST: 1, scope: 1 }, { unique: true });

const ChatUsage = mongoose.model('ChatUsage', chatUsageSchema);
module.exports = { ChatUsage };
