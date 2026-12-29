const mongoose = require('mongoose');

const CUSTOMER_ACTIVITY_EVENTS = Object.freeze({
  CREATED: 'CREATED',
  PROFILE_UPDATED: 'PROFILE_UPDATED',
  TYPE_CHANGED: 'TYPE_CHANGED',
  MOBILE_CHANGED: 'MOBILE_CHANGED',
  STATUS_CHANGED: 'STATUS_CHANGED',
});

const changeItemSchema = new mongoose.Schema(
  {
    field: { type: String, required: true, trim: true },
    from: { type: mongoose.Schema.Types.Mixed, default: null },
    to: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { _id: false }
);

const customerActivitySchema = new mongoose.Schema(
  {
    customerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    event: {
      type: String,
      enum: Object.values(CUSTOMER_ACTIVITY_EVENTS),
      required: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    changes: {
      type: [changeItemSchema],
      default: [],
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    versionKey: false,
  }
);

customerActivitySchema.index({ customerUserId: 1, createdAt: -1 });

const CustomerActivity = mongoose.model('CustomerActivity', customerActivitySchema);

module.exports = {
  CustomerActivity,
  CUSTOMER_ACTIVITY_EVENTS,
};
