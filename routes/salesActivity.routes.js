const express = require('express');
const authenticate = require('../middlewares/authenticate');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createSalesActivitySchema,
  updateSalesActivitySchema,
  listSalesActivitiesQuerySchema,
  followUpsQuerySchema,
} = require('../utils/validations/salesActivity.validation');
const salesActivityController = require('../controllers/salesActivity.controller');

const router = express.Router();

router.use(authenticate);

router.post('/', validate(createSalesActivitySchema), salesActivityController.createActivity);
router.get('/', validate(listSalesActivitiesQuerySchema, 'query'), salesActivityController.listActivities);
router.get('/follow-ups', validate(followUpsQuerySchema, 'query'), salesActivityController.listFollowUps);
router.patch(
  '/:id',
  validateObjectIdParam('id'),
  validate(updateSalesActivitySchema),
  salesActivityController.updateActivity
);
router.patch(
  '/:id/follow-up-done',
  validateObjectIdParam('id'),
  salesActivityController.markFollowUpDone
);
router.delete('/:id', validateObjectIdParam('id'), salesActivityController.deleteActivity);

module.exports = router;
