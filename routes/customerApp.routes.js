const express = require('express');
const { ROLES } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize } = require('../middlewares/authorize');
const customerAppController = require('../controllers/customerApp.controller');

const appConfigRoutes = express.Router();
appConfigRoutes.get('/config', customerAppController.getAppConfig);

const myHomeRoutes = express.Router();
myHomeRoutes.get('/home', authenticate, authorize(ROLES.CUSTOMER), customerAppController.getHome);
myHomeRoutes.get('/payables', authenticate, authorize(ROLES.CUSTOMER), customerAppController.listPayables);

module.exports = { appConfigRoutes, myHomeRoutes };
