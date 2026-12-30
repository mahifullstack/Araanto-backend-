const mongoose = require('mongoose');

const chatConversationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, trim: true, maxlength: 150, default: 'New Conversation' },
    lastMessageAt: { type: Date, default: Date.now },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true, versionKey: false }
);

chatConversationSchema.index({ userId: 1, isDeleted: 1, lastMessageAt: -1 });

const ChatConversation = mongoose.model('ChatConversation', chatConversationSchema);
module.exports = { ChatConversation };
