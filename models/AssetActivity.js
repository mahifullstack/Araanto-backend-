const mongoose = require('mongoose');

const ASSET_ACTIVITY_EVENTS = Object.freeze({
  CREATED: 'CREATED',
  UPDATED: 'UPDATED',
  STATUS_CHANGED: 'STATUS_CHANGED',
  FILE_ADDED: 'FILE_ADDED',
  FILE_REMOVED: 'FILE_REMOVED',
  TICKET_LINKED: 'TICKET_LINKED',
  TICKET_UNLINKED: 'TICKET_UNLINKED',
  TICKET_CLOSED: 'TICKET_CLOSED',
});

const assetActivitySchema = new mongoose.Schema(
  {
    assetId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Asset',
      required: true,
      index: true,
    },
    event: {
      type: String,
      enum: Object.values(ASSET_ACTIVITY_EVENTS),
      required: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    changes: {
      type: [
        {
          field: String,
          from: mongoose.Schema.Types.Mixed,
          to: mongoose.Schema.Types.Mixed,
          _id: false,
        },
      ],
      default: [],
    },
    note: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { versionKey: false }
);

assetActivitySchema.index({ assetId: 1, createdAt: -1 });

const AssetActivity = mongoose.model('AssetActivity', assetActivitySchema);

module.exports = {
  AssetActivity,
  ASSET_ACTIVITY_EVENTS,
};
