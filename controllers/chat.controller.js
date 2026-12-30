const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const chatService = require('../services/chat/chat.service');
const usageService = require('../services/chat/usage.service');

const getConfig = asyncHandler(async (req, res) => {
  const data = await chatService.getConfig(req.user.id);
  return sendSuccess(res, { message: 'Chat config fetched', data });
});

const sendMessage = asyncHandler(async (req, res) => {
  const data = await chatService.sendMessage({
    userId: req.user.id,
    conversationId: req.body.conversationId || null,
    message: req.body.message,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Reply generated', data });
});

const listConversations = asyncHandler(async (req, res) => {
  const items = await chatService.listConversations(req.user.id);
  return sendSuccess(res, { message: 'Conversations fetched', data: { items } });
});

const getConversation = asyncHandler(async (req, res) => {
  const data = await chatService.getConversation(req.user.id, req.params.id);
  return sendSuccess(res, { message: 'Conversation fetched', data });
});

const deleteConversation = asyncHandler(async (req, res) => {
  const data = await chatService.deleteConversation(req.user.id, req.params.id);
  return sendSuccess(res, { message: 'Conversation deleted', data });
});

const submitFeedback = asyncHandler(async (req, res) => {
  const message = await chatService.submitFeedback({
    userId: req.user.id,
    messageId: req.params.id,
    value: req.body.value,
  });
  return sendSuccess(res, { message: 'Feedback saved', data: { message } });
});

const getUsage = asyncHandler(async (req, res) => {
  const items = await usageService.getUsageReport({
    from: req.query.from,
    to: req.query.to,
  });
  return sendSuccess(res, { message: 'Chat usage fetched', data: { items } });
});

const listNegativeFeedback = asyncHandler(async (_req, res) => {
  const items = await chatService.listNegativeFeedback();
  return sendSuccess(res, { message: 'Negative feedback fetched', data: { items } });
});

module.exports = {
  getConfig,
  sendMessage,
  listConversations,
  getConversation,
  deleteConversation,
  submitFeedback,
  getUsage,
  listNegativeFeedback,
};
