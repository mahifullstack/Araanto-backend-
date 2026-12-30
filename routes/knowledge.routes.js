const express = require('express');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const { createArticleSchema, updateArticleSchema } = require('../utils/validations/chat.validation');
const knowledgeController = require('../controllers/knowledge.controller');

const router = express.Router();
router.use(
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.CHATBOT_MANAGE)
);

router.get('/', knowledgeController.listArticles);
router.post('/', validate(createArticleSchema), knowledgeController.createArticle);
router.patch(
  '/:id',
  validateObjectIdParam('id'),
  validate(updateArticleSchema),
  knowledgeController.updateArticle
);

module.exports = router;
