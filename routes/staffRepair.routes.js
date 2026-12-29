const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  listRepairsQuerySchema,
  statusChangeSchema,
  progressInputSchema,
  materialInputSchema,
  voidMaterialSchema,
  movementInputSchema,
} = require('../utils/validations/repair.validation');
const staffRepairController = require('../controllers/staffRepair.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ENGINEER, ROLES.SALES));

router.get('/', validate(listRepairsQuerySchema, 'query'), staffRepairController.listStaffRepairs);
router.get('/:id', validateObjectIdParam('id'), staffRepairController.getStaffRepairById);
router.post(
  '/:id/status',
  validateObjectIdParam('id'),
  validate(statusChangeSchema),
  staffRepairController.changeStatus
);
router.post(
  '/:id/progress',
  validateObjectIdParam('id'),
  validate(progressInputSchema),
  staffRepairController.addProgress
);
router.post(
  '/:id/materials',
  validateObjectIdParam('id'),
  validate(materialInputSchema),
  staffRepairController.addMaterial
);
router.patch(
  '/:id/materials/:materialId/void',
  validateObjectIdParam('id'),
  validate(voidMaterialSchema),
  staffRepairController.voidMaterial
);
router.post(
  '/:id/movements',
  validateObjectIdParam('id'),
  validate(movementInputSchema),
  staffRepairController.addMovement
);

module.exports = router;
