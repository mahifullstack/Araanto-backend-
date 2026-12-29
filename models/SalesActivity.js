const mongoose = require('mongoose');

const SALES_ACTIVITY_TYPES = Object.freeze({
  CALL: 'CALL',
  VISIT: 'VISIT',
  MEETING: 'MEETING',
  DEMO: 'DEMO',
  FOLLOW_UP: 'FOLLOW_UP',
  NOTE: 'NOTE',
});

const SALES_ACTIVITY_TYPE_VALUES = Object.freeze(Object.values(SALES_ACTIVITY_TYPES));

const salesActivitySchema = new mongoose.Schema(
  {
    salesPersonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    enquiryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProductEnquiry',
      default: null,
      index: true,
    },
    saleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Sale',
      default: null,
    },
    type: {
      type: String,
      enum: SALES_ACTIVITY_TYPE_VALUES,
      required: true,
    },
    notes: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    activityAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    nextFollowUpAt: {
      type: Date,
      default: null,
    },
    followUpDone: {
      type: Boolean,
      default: false,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

salesActivitySchema.index({ salesPersonId: 1, nextFollowUpAt: 1, followUpDone: 1, isDeleted: 1 });

const SalesActivity = mongoose.model('SalesActivity', salesActivitySchema);

module.exports = {
  SalesActivity,
  SALES_ACTIVITY_TYPES,
  SALES_ACTIVITY_TYPE_VALUES,
};
