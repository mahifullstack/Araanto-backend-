const express = require('express');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createKraTemplateSchema,
  updateKraTemplateSchema,
  createKraAssignmentSchema,
  createReviewSchema,
  updateReviewSchema,
  reviseReviewSchema,
} = require('../utils/validations/performance.validation');
const performanceController = require('../controllers/performance.controller');
const kraTemplateController = require('../controllers/kraTemplate.controller');
const performanceReviewController = require('../controllers/performanceReview.controller');

const performanceRoutes = express.Router();
performanceRoutes.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN));
performanceRoutes.get(
  '/metrics',
  requirePermission(PERMISSIONS.PERFORMANCE_VIEW),
  performanceController.listMetrics
);
performanceRoutes.get(
  '/employees',
  requirePermission(PERMISSIONS.PERFORMANCE_VIEW),
  performanceController.listEmployees
);
performanceRoutes.get(
  '/employees/:id',
  requirePermission(PERMISSIONS.PERFORMANCE_VIEW),
  validateObjectIdParam('id'),
  performanceController.getEmployeeDetail
);
performanceRoutes.get(
  '/employees/:id/activity',
  requirePermission(PERMISSIONS.PERFORMANCE_VIEW),
  validateObjectIdParam('id'),
  performanceController.getEmployeeActivity
);

const kraTemplateRoutes = express.Router();
kraTemplateRoutes.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN));
kraTemplateRoutes.get(
  '/',
  requirePermission(PERMISSIONS.PERFORMANCE_VIEW),
  kraTemplateController.listTemplates
);
kraTemplateRoutes.post(
  '/',
  requirePermission(PERMISSIONS.PERFORMANCE_MANAGE),
  validate(createKraTemplateSchema),
  kraTemplateController.createTemplate
);
kraTemplateRoutes.patch(
  '/:id',
  requirePermission(PERMISSIONS.PERFORMANCE_MANAGE),
  validateObjectIdParam('id'),
  validate(updateKraTemplateSchema),
  kraTemplateController.updateTemplate
);

const kraAssignmentRoutes = express.Router();
kraAssignmentRoutes.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN));
kraAssignmentRoutes.get(
  '/',
  requirePermission(PERMISSIONS.PERFORMANCE_VIEW),
  kraTemplateController.listAssignments
);
kraAssignmentRoutes.post(
  '/',
  requirePermission(PERMISSIONS.PERFORMANCE_MANAGE),
  validate(createKraAssignmentSchema),
  kraTemplateController.assignTemplate
);

const performanceReviewRoutes = express.Router();
performanceReviewRoutes.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN));
performanceReviewRoutes.get(
  '/',
  requirePermission(PERMISSIONS.PERFORMANCE_VIEW),
  performanceReviewController.listReviews
);
performanceReviewRoutes.post(
  '/',
  requirePermission(PERMISSIONS.PERFORMANCE_MANAGE),
  validate(createReviewSchema),
  performanceReviewController.createReview
);
performanceReviewRoutes.get(
  '/:id',
  requirePermission(PERMISSIONS.PERFORMANCE_VIEW),
  validateObjectIdParam('id'),
  performanceReviewController.getReviewById
);
performanceReviewRoutes.patch(
  '/:id',
  requirePermission(PERMISSIONS.PERFORMANCE_MANAGE),
  validateObjectIdParam('id'),
  validate(updateReviewSchema),
  performanceReviewController.updateReview
);
performanceReviewRoutes.post(
  '/:id/publish',
  requirePermission(PERMISSIONS.PERFORMANCE_MANAGE),
  validateObjectIdParam('id'),
  performanceReviewController.publishReview
);
performanceReviewRoutes.post(
  '/:id/revise',
  requirePermission(PERMISSIONS.PERFORMANCE_MANAGE),
  validateObjectIdParam('id'),
  validate(reviseReviewSchema),
  performanceReviewController.reviseReview
);

module.exports = {
  performanceRoutes,
  kraTemplateRoutes,
  kraAssignmentRoutes,
  performanceReviewRoutes,
};
