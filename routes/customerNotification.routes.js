const express = require('express');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  registerDeviceSchema,
  removeDeviceSchema,
  updatePrefsSchema,
  updateNotificationSettingsSchema,
} = require('../utils/validations/notification.validation');
const ctrl = require('../controllers/customerNotification.controller');

const meNotificationRoutes = express.Router();
meNotificationRoutes.get('/notifications', authenticate, ctrl.listMyNotifications);
meNotificationRoutes.get('/notifications/unread-count', authenticate, ctrl.getUnreadCount);
meNotificationRoutes.post('/notifications/read-all', authenticate, ctrl.markAllRead);
meNotificationRoutes.patch(
  '/notifications/:id/read',
  authenticate,
  validateObjectIdParam('id'),
  ctrl.markRead
);
meNotificationRoutes.post('/devices', authenticate, validate(registerDeviceSchema), ctrl.registerDevice);
meNotificationRoutes.delete('/devices', authenticate, validate(removeDeviceSchema), ctrl.removeDevice);
meNotificationRoutes.get('/notification-preferences', authenticate, ctrl.getPrefs);
meNotificationRoutes.patch(
  '/notification-preferences',
  authenticate,
  validate(updatePrefsSchema),
  ctrl.updatePrefs
);

const notificationSettingsRoutes = express.Router();
notificationSettingsRoutes.use(
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.NOTIFICATIONS_MANAGE)
);
notificationSettingsRoutes.get('/', ctrl.getSettings);
notificationSettingsRoutes.put('/', validate(updateNotificationSettingsSchema), ctrl.updateSettings);

const notificationDeliveryRoutes = express.Router();
notificationDeliveryRoutes.use(
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.NOTIFICATIONS_MANAGE)
);
notificationDeliveryRoutes.get('/', ctrl.listDeliveries);
notificationDeliveryRoutes.post('/:id/retry', validateObjectIdParam('id'), ctrl.retryDelivery);

module.exports = {
  meNotificationRoutes,
  notificationSettingsRoutes,
  notificationDeliveryRoutes,
};
