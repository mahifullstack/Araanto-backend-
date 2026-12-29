const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createServiceCategorySchema,
  updateServiceCategorySchema,
} = require('../utils/validations/task.validation');
const serviceCategoryController = require('../controllers/serviceCategory.controller');

const router = express.Router();

router.use(
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.TASK_VIEW)
);

router.get('/', serviceCategoryController.listCategories);
router.post(
  '/',
  requirePermission(PERMISSIONS.TASK_MANAGE),
  validate(createServiceCategorySchema),
  serviceCategoryController.createCategory
);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.TASK_MANAGE),
  validateObjectIdParam('id'),
  validate(updateServiceCategorySchema),
  serviceCategoryController.updateCategory
);

module.exports = router;
