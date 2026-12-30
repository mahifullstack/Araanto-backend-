const mongoose = require('mongoose');

const gatewayEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true },
    event: { type: String, required: true },
    razorpayOrderId: { type: String, default: null },
    razorpayPaymentId: { type: String, default: null },
    processedAt: { type: Date, default: null },
    error: { type: String, default: null },
    receivedAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

const GatewayEvent = mongoose.model('GatewayEvent', gatewayEventSchema);
module.exports = { GatewayEvent };
