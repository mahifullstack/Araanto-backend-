const express = require('express');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const presenceBoardController = require('../controllers/presenceBoard.controller');

const router = express.Router();
router.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN), requirePermission(PERMISSIONS.ATTENDANCE_VIEW));

router.get('/board', presenceBoardController.getBoard);
router.get('/totals', presenceBoardController.getTotals);
router.get('/hours', presenceBoardController.getHourSummaries);
router.get('/hours/export', presenceBoardController.exportHoursCsv);

module.exports = router;
