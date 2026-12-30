const express = require('express');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createGeofenceSchema,
  updateGeofenceSchema,
} = require('../utils/validations/geofence.validation');
const geofenceController = require('../controllers/geofence.controller');

const geofenceRoutes = express.Router();
geofenceRoutes.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN));
geofenceRoutes.get('/', requirePermission(PERMISSIONS.LOCATION_VIEW), geofenceController.listGeofences);
geofenceRoutes.post(
  '/',
  requirePermission(PERMISSIONS.GEOFENCE_MANAGE),
  validate(createGeofenceSchema),
  geofenceController.createGeofence
);
geofenceRoutes.patch(
  '/:id',
  requirePermission(PERMISSIONS.GEOFENCE_MANAGE),
  validateObjectIdParam('id'),
  validate(updateGeofenceSchema),
  geofenceController.updateGeofence
);

const geofenceEventRoutes = express.Router();
geofenceEventRoutes.use(
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.LOCATION_VIEW)
);
geofenceEventRoutes.get('/', geofenceController.listEvents);

module.exports = { geofenceRoutes, geofenceEventRoutes };
