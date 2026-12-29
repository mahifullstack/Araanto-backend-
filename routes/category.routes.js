const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createCategorySchema,
  updateCategorySchema,
} = require('../utils/validations/category.validation');
const categoryController = require('../controllers/category.controller');

const router = express.Router();

router.use(authenticate, requirePermission(PERMISSIONS.CATALOG_MANAGE));

router.post('/', validate(createCategorySchema), categoryController.createCategory);
router.get('/', categoryController.listCategories);
router.patch(
  '/:id',
  validateObjectIdParam('id'),
  validate(updateCategorySchema),
  categoryController.updateCategory
);

module.exports = router;
