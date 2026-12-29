const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createWorkTaskSchema,
  updateTaskSchema,
  taskFilterQuerySchema,
  taskHistoryQuerySchema,
} = require('../utils/validations/task.validation');
const taskController = require('../controllers/task.controller');

const adminRouter = express.Router();
adminRouter.use(
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.TASK_VIEW)
);
adminRouter.get('/', validate(taskFilterQuerySchema, 'query'), taskController.listAdminTasks);
adminRouter.get('/counts', validate(taskFilterQuerySchema, 'query'), taskController.getAdminTaskCounts);
adminRouter.get('/history', validate(taskHistoryQuerySchema, 'query'), taskController.getAdminTaskHistory);
adminRouter.get('/:id', validateObjectIdParam('id'), taskController.getAdminTaskDetail);
adminRouter.post(
  '/',
  requirePermission(PERMISSIONS.TASK_MANAGE),
  validate(createWorkTaskSchema),
  taskController.createWorkTask
);
adminRouter.patch(
  '/:id',
  requirePermission(PERMISSIONS.TASK_MANAGE),
  validateObjectIdParam('id'),
  validate(updateTaskSchema),
  taskController.updateTask
);

const engineerTaskRouter = express.Router();
engineerTaskRouter.use(authenticate, authorize(ROLES.ENGINEER));
engineerTaskRouter.get('/', validate(taskFilterQuerySchema, 'query'), taskController.listEngineerTasks);
engineerTaskRouter.get('/counts', validate(taskFilterQuerySchema, 'query'), taskController.getEngineerTaskCounts);
engineerTaskRouter.get('/history', validate(taskHistoryQuerySchema, 'query'), taskController.getEngineerTaskHistory);
engineerTaskRouter.get('/:id', validateObjectIdParam('id'), taskController.getEngineerTaskDetail);

module.exports = {
  adminTaskRoutes: adminRouter,
  engineerTaskRoutes: engineerTaskRouter,
};
