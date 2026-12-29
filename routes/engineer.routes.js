const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  putEngineerProfileSchema,
  listEngineersQuerySchema,
  calendarQuerySchema,
} = require('../utils/validations/assignment.validation');
const engineerController = require('../controllers/engineer.controller');

const router = express.Router();

router.use(
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE)
);

router.get('/', validate(listEngineersQuerySchema, 'query'), engineerController.listEngineers);
router.put(
  '/:id/profile',
  validateObjectIdParam('id'),
  validate(putEngineerProfileSchema),
  engineerController.upsertProfile
);
router.get('/:id/workload', validateObjectIdParam('id'), engineerController.getWorkload);
router.get(
  '/:id/calendar',
  validateObjectIdParam('id'),
  validate(calendarQuerySchema, 'query'),
  engineerController.getCalendar
);

module.exports = router;
