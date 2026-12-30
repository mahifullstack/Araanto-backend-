const express = require('express');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createMasterSchema,
  updateMasterSchema,
  createShiftSchema,
  updateShiftSchema,
  createHolidaySchema,
  updateHolidaySchema,
  createLeaveRecordSchema,
  voidLeaveSchema,
} = require('../utils/validations/hr.validation');
const hrMaster = require('../controllers/hrMaster.controller');
const calendar = require('../controllers/calendar.controller');

function buildMasterRouter(ctrl, createSchema, updateSchema) {
  const r = express.Router();
  r.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN));
  r.get('/', requirePermission(PERMISSIONS.HR_VIEW), ctrl.list);
  r.post('/', requirePermission(PERMISSIONS.HR_MANAGE), validate(createSchema), ctrl.create);
  r.patch(
    '/:id',
    requirePermission(PERMISSIONS.HR_MANAGE),
    validateObjectIdParam('id'),
    validate(updateSchema),
    ctrl.update
  );
  return r;
}

const departmentRoutes = buildMasterRouter(hrMaster.departments, createMasterSchema, updateMasterSchema);
const designationRoutes = buildMasterRouter(hrMaster.designations, createMasterSchema, updateMasterSchema);
const shiftRoutes = buildMasterRouter(hrMaster.shifts, createShiftSchema, updateShiftSchema);

const holidayRoutes = express.Router();
holidayRoutes.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN));
holidayRoutes.get('/', requirePermission(PERMISSIONS.HR_VIEW), calendar.listHolidays);
holidayRoutes.post('/', requirePermission(PERMISSIONS.HR_MANAGE), validate(createHolidaySchema), calendar.createHoliday);
holidayRoutes.patch('/:id', requirePermission(PERMISSIONS.HR_MANAGE), validateObjectIdParam('id'), validate(updateHolidaySchema), calendar.updateHoliday);

const leaveRecordRoutes = express.Router();
leaveRecordRoutes.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN));
leaveRecordRoutes.get('/', requirePermission(PERMISSIONS.HR_VIEW), calendar.listLeaveRecords);
leaveRecordRoutes.post('/', requirePermission(PERMISSIONS.HR_MANAGE), validate(createLeaveRecordSchema), calendar.createLeaveRecord);
leaveRecordRoutes.post('/:id/void', requirePermission(PERMISSIONS.HR_MANAGE), validateObjectIdParam('id'), validate(voidLeaveSchema), calendar.voidLeaveRecord);

module.exports = {
  departmentRoutes,
  designationRoutes,
  shiftRoutes,
  holidayRoutes,
  leaveRecordRoutes,
};
