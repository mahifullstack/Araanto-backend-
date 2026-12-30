const express = require('express');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const areaMonitorController = require('../controllers/areaMonitor.controller');

const areaMonitorRoutes = express.Router();
areaMonitorRoutes.use(
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.LOCATION_VIEW)
);

areaMonitorRoutes.get('/', areaMonitorController.getAreaMonitor);
areaMonitorRoutes.get('/suggestions', areaMonitorController.getSuggestions);
areaMonitorRoutes.get(
  '/:geofenceId',
  validateObjectIdParam('geofenceId'),
  areaMonitorController.getAreaDetail
);

module.exports = { areaMonitorRoutes };
