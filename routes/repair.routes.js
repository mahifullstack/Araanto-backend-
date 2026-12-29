const express = require('express');
const multer = require('multer');
const { env } = require('../config/env');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createRepairSchema,
  updateRepairSchema,
  assignRepairSchema,
  statusChangeSchema,
  movementInputSchema,
  createRepairChallanSchema,
  listRepairsQuerySchema,
} = require('../utils/validations/repair.validation');
const repairController = require('../controllers/repair.controller');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.REPAIR_PHOTO_MAX_MB * 1024 * 1024 },
});

const router = express.Router();

// Public HMAC-signed photo stream
router.get('/photos/:id/:photoId', repairController.serveSignedPhoto);

// Shared photo endpoints (Admin or assigned staff checked in service)
router.post('/:id/photos', authenticate, validateObjectIdParam('id'), upload.single('photo'), repairController.uploadPhoto);
router.get('/:id/photos/:photoId/url', authenticate, validateObjectIdParam('id'), repairController.getPhotoUrl);

router.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT));

router.post(
  '/',
  requirePermission(PERMISSIONS.REPAIR_MANAGE),
  validate(createRepairSchema),
  repairController.createRepair
);
router.get(
  '/',
  requirePermission(PERMISSIONS.REPAIR_VIEW),
  validate(listRepairsQuerySchema, 'query'),
  repairController.listRepairs
);
router.get(
  '/:id',
  requirePermission(PERMISSIONS.REPAIR_VIEW),
  validateObjectIdParam('id'),
  repairController.getRepairById
);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.REPAIR_MANAGE),
  validateObjectIdParam('id'),
  validate(updateRepairSchema),
  repairController.updateRepair
);
router.put(
  '/:id/assignment',
  requirePermission(PERMISSIONS.REPAIR_MANAGE),
  validateObjectIdParam('id'),
  validate(assignRepairSchema),
  repairController.assignRepair
);
router.post(
  '/:id/status',
  requirePermission(PERMISSIONS.REPAIR_MANAGE),
  validateObjectIdParam('id'),
  validate(statusChangeSchema),
  repairController.changeStatus
);
router.post(
  '/:id/movements',
  requirePermission(PERMISSIONS.REPAIR_MANAGE),
  validateObjectIdParam('id'),
  validate(movementInputSchema),
  repairController.addMovement
);
router.post(
  '/:id/challans',
  requirePermission(PERMISSIONS.REPAIR_MANAGE),
  validateObjectIdParam('id'),
  validate(createRepairChallanSchema),
  repairController.createRepairChallan
);

module.exports = router;
