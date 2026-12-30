const express = require('express');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const { sendMessageSchema, feedbackSchema } = require('../utils/validations/chat.validation');
const chatController = require('../controllers/chat.controller');

const router = express.Router();

// Admin endpoints (must be registered cleanly without being blocked by CUSTOMER guard)
router.get(
  '/usage',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.CHATBOT_MANAGE),
  chatController.getUsage
);
router.get(
  '/feedback',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.CHATBOT_MANAGE),
  chatController.listNegativeFeedback
);

// Customer endpoints
router.get('/config', authenticate, authorize(ROLES.CUSTOMER), chatController.getConfig);
router.post(
  '/messages',
  authenticate,
  authorize(ROLES.CUSTOMER),
  validate(sendMessageSchema),
  chatController.sendMessage
);
router.get('/conversations', authenticate, authorize(ROLES.CUSTOMER), chatController.listConversations);
router.get(
  '/conversations/:id',
  authenticate,
  authorize(ROLES.CUSTOMER),
  validateObjectIdParam('id'),
  chatController.getConversation
);
router.delete(
  '/conversations/:id',
  authenticate,
  authorize(ROLES.CUSTOMER),
  validateObjectIdParam('id'),
  chatController.deleteConversation
);
router.patch(
  '/messages/:id/feedback',
  authenticate,
  authorize(ROLES.CUSTOMER),
  validateObjectIdParam('id'),
  validate(feedbackSchema),
  chatController.submitFeedback
);

module.exports = router;
