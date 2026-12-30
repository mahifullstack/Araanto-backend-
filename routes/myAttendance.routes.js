const express = require('express');
const { env } = require('../config/env');
const authenticate = require('../middlewares/authenticate');
const { authorize } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { clockPunchSchema } = require('../utils/validations/attendance.validation');
const myAttendanceController = require('../controllers/myAttendance.controller');

const router = express.Router();

router.use(authenticate, authorize(...env.attendanceRoles));

router.get('/today', myAttendanceController.getToday);
router.post('/clock-in', validate(clockPunchSchema), myAttendanceController.clockIn);
router.post('/clock-out', validate(clockPunchSchema), myAttendanceController.clockOut);
router.get('/summary', myAttendanceController.getMySummary);
router.get('/', myAttendanceController.listMySessions);

module.exports = router;
