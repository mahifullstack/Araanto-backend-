const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  approveEngineerChallanSchema,
  rejectEngineerChallanSchema,
  listEngineerChallansQuerySchema,
} = require('../utils/validations/engineerChallan.validation');
const reviewController = require('../controllers/engineerChallanReview.controller');
const reconciliationController = require('../controllers/reconciliation.controller');

const engineerChallanReviewRouter = express.Router();
engineerChallanReviewRouter.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT));
engineerChallanReviewRouter.get(
  '/',
  requirePermission(PERMISSIONS.RECONCILIATION_VIEW),
  validate(listEngineerChallansQuerySchema, 'query'),
  reviewController.listEngineerChallans
);
engineerChallanReviewRouter.get(
  '/:id',
  requirePermission(PERMISSIONS.RECONCILIATION_VIEW),
  validateObjectIdParam('id'),
  reviewController.getEngineerChallanById
);
engineerChallanReviewRouter.post(
  '/:id/approve',
  requirePermission(PERMISSIONS.RECONCILIATION_APPROVE),
  validateObjectIdParam('id'),
  validate(approveEngineerChallanSchema),
  reviewController.approveEngineerChallan
);
engineerChallanReviewRouter.post(
  '/:id/reject',
  requirePermission(PERMISSIONS.RECONCILIATION_APPROVE),
  validateObjectIdParam('id'),
  validate(rejectEngineerChallanSchema),
  reviewController.rejectEngineerChallan
);

const reconciliationRouter = express.Router();
reconciliationRouter.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT));
reconciliationRouter.get(
  '/',
  requirePermission(PERMISSIONS.RECONCILIATION_VIEW),
  reconciliationController.listReconciliations
);
reconciliationRouter.get(
  '/engineer-balances',
  requirePermission(PERMISSIONS.RECONCILIATION_VIEW),
  reconciliationController.getEngineerBalances
);

module.exports = {
  engineerChallanReviewRoutes: engineerChallanReviewRouter,
  reconciliationRoutes: reconciliationRouter,
};
