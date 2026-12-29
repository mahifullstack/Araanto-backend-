const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createInvCategorySchema,
  updateInvCategorySchema,
  createGodownSchema,
  updateGodownSchema,
  createSupplierSchema,
  updateSupplierSchema,
  createItemSchema,
  updateItemSchema,
} = require('../utils/validations/inventory.validation');
const itemController = require('../controllers/item.controller');

const guard = [authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT)];

const invCategoryRouter = express.Router();
invCategoryRouter.use(...guard);
invCategoryRouter.get('/', requirePermission(PERMISSIONS.INVENTORY_VIEW), itemController.listCategories);
invCategoryRouter.post('/', requirePermission(PERMISSIONS.INVENTORY_MANAGE), validate(createInvCategorySchema), itemController.createCategory);
invCategoryRouter.patch('/:id', requirePermission(PERMISSIONS.INVENTORY_MANAGE), validateObjectIdParam('id'), validate(updateInvCategorySchema), itemController.updateCategory);

const godownRouter = express.Router();
godownRouter.use(...guard);
godownRouter.get('/', requirePermission(PERMISSIONS.INVENTORY_VIEW), itemController.listGodowns);
godownRouter.post('/', requirePermission(PERMISSIONS.INVENTORY_MANAGE), validate(createGodownSchema), itemController.createGodown);
godownRouter.patch('/:id', requirePermission(PERMISSIONS.INVENTORY_MANAGE), validateObjectIdParam('id'), validate(updateGodownSchema), itemController.updateGodown);

const supplierRouter = express.Router();
supplierRouter.use(...guard);
supplierRouter.get('/', requirePermission(PERMISSIONS.INVENTORY_VIEW), itemController.listSuppliers);
supplierRouter.post('/', requirePermission(PERMISSIONS.INVENTORY_MANAGE), validate(createSupplierSchema), itemController.createSupplier);
supplierRouter.patch('/:id', requirePermission(PERMISSIONS.INVENTORY_MANAGE), validateObjectIdParam('id'), validate(updateSupplierSchema), itemController.updateSupplier);

const itemRouter = express.Router();
itemRouter.use(...guard);
itemRouter.get('/', requirePermission(PERMISSIONS.INVENTORY_VIEW), itemController.listItems);
itemRouter.post('/', requirePermission(PERMISSIONS.INVENTORY_MANAGE), validate(createItemSchema), itemController.createItem);
itemRouter.patch('/:id', requirePermission(PERMISSIONS.INVENTORY_MANAGE), validateObjectIdParam('id'), validate(updateItemSchema), itemController.updateItem);

module.exports = {
  invCategoryRoutes: invCategoryRouter,
  godownRoutes: godownRouter,
  supplierRoutes: supplierRouter,
  itemRoutes: itemRouter,
};
