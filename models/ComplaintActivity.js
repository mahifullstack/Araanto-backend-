const mongoose = require('mongoose');

const COMPLAINT_ACTIVITY_EVENTS = Object.freeze({
  CREATED: 'CREATED',
  ATTACHMENT_ADDED: 'ATTACHMENT_ADDED',
  LOCATION_CHANGED: 'LOCATION_CHANGED',
  STATUS_CHANGED: 'STATUS_CHANGED',
  PRIORITY_CHANGED: 'PRIORITY_CHANGED',
  NOTE_ADDED: 'NOTE_ADDED',
  CANCELLED: 'CANCELLED',
});

const complaintActivitySchema = new mongoose.Schema(
  {
    complaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      required: true,
      index: true,
    },
    event: {
      type: String,
      enum: Object.values(COMPLAINT_ACTIVITY_EVENTS),
      required: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    fromStatus: {
      type: String,
      default: null,
    },
    toStatus: {
      type: String,
      default: null,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    meta: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    visibleToCustomer: {
      type: Boolean,
      default: false,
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

complaintActivitySchema.index({ complaintId: 1, createdAt: 1 });

const ComplaintActivity = mongoose.model('ComplaintActivity', complaintActivitySchema);

module.exports = {
  ComplaintActivity,
  COMPLAINT_ACTIVITY_EVENTS,
};
