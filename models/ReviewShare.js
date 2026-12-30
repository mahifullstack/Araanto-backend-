const mongoose = require('mongoose');

const reviewShareSchema = new mongoose.Schema(
  {
    complaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      required: true,
      unique: true,
    },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    sharedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    shareCount: { type: Number, default: 1, min: 1 },
    firstSharedAt: { type: Date, default: Date.now },
    lastSharedAt: { type: Date, default: Date.now },
    openedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false }
);

reviewShareSchema.index({ customerId: 1, lastSharedAt: -1 });

const ReviewShare = mongoose.model('ReviewShare', reviewShareSchema);
module.exports = { ReviewShare };
