const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createReminderSchema,
  updateReminderSchema,
} = require('../utils/validations/reminder.validation');
const reminderController = require('../controllers/reminder.controller');

const router = express.Router();

router.use(
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.TASK_MANAGE)
);

router.get('/', reminderController.listReminders);
router.post('/', validate(createReminderSchema), reminderController.createReminder);
router.patch(
  '/:id',
  validateObjectIdParam('id'),
  validate(updateReminderSchema),
  reminderController.updateReminder
);

module.exports = router;
