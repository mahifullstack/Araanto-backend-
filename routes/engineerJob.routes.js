const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  listEngineerJobsQuerySchema,
  addServiceUpdateSchema,
  completeJobSchema,
  reassignmentRequestSchema,
} = require('../utils/validations/engineerJob.validation');
const engineerJobController = require('../controllers/engineerJob.controller');
const feedbackController = require('../controllers/feedback.controller');
const assetController = require('../controllers/asset.controller');
const { assetHistoryQuerySchema } = require('../utils/validations/asset.validation');

const router = express.Router();

router.use(authenticate, authorize(ROLES.ENGINEER));

router.get('/', validate(listEngineerJobsQuerySchema, 'query'), engineerJobController.listJobs);
router.get('/:id', validateObjectIdParam('id'), engineerJobController.getJobDetail);
router.get('/:id/timeline', validateObjectIdParam('id'), engineerJobController.getJobTimeline);
router.post('/:id/accept', validateObjectIdParam('id'), engineerJobController.acceptJob);
router.post('/:id/visit', validateObjectIdParam('id'), engineerJobController.markVisited);
router.post('/:id/start', validateObjectIdParam('id'), engineerJobController.startJob);
router.post(
  '/:id/updates',
  validateObjectIdParam('id'),
  validate(addServiceUpdateSchema),
  engineerJobController.addUpdate
);
router.post(
  '/:id/complete',
  validateObjectIdParam('id'),
  validate(completeJobSchema),
  engineerJobController.completeJob
);
router.post(
  '/:id/reassignment-request',
  validateObjectIdParam('id'),
  validate(reassignmentRequestSchema),
  engineerJobController.requestReassignment
);
router.get(
  '/:id/review-link',
  validateObjectIdParam('id'),
  feedbackController.getEngineerReviewLink
);
router.post(
  '/:id/review-link/shared',
  validateObjectIdParam('id'),
  feedbackController.recordEngineerReviewShare
);
router.get(
  '/:id/asset',
  validateObjectIdParam('id'),
  assetController.getEngineerJobAsset
);
router.get(
  '/:id/asset/history',
  validateObjectIdParam('id'),
  validate(assetHistoryQuerySchema, 'query'),
  assetController.getEngineerJobAssetHistory
);
router.get(
  '/:id/asset/files/:fileId/url',
  validateObjectIdParam('id'),
  assetController.getEngineerJobAssetFileUrl
);

module.exports = router;
