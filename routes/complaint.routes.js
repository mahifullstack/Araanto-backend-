const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { uploadComplaintMedia } = require('../middlewares/complaintUpload');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  staffComplaintsQuerySchema,
  staffUpdateComplaintSchema,
  updatePrioritySchema,
  addNoteSchema,
  staffCancelComplaintSchema,
} = require('../utils/validations/complaint.validation');
const {
  assignComplaintSchema,
  unassignComplaintSchema,
} = require('../utils/validations/assignment.validation');
const complaintController = require('../controllers/complaint.controller');
const assignmentController = require('../controllers/assignment.controller');

const router = express.Router();

router.use(
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.COMPLAINT_VIEW)
);

router.post(
  '/',
  requirePermission(PERMISSIONS.COMPLAINT_MANAGE),
  uploadComplaintMedia,
  complaintController.createComplaint
);
router.get('/', validate(staffComplaintsQuerySchema, 'query'), complaintController.listComplaints);
router.get('/summary', complaintController.getSummary);
router.get('/:id', validateObjectIdParam('id'), complaintController.getComplaintById);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.COMPLAINT_MANAGE),
  validateObjectIdParam('id'),
  validate(staffUpdateComplaintSchema),
  complaintController.updateComplaint
);
router.delete(
  '/:id',
  requirePermission(PERMISSIONS.COMPLAINT_MANAGE),
  validateObjectIdParam('id'),
  complaintController.deleteComplaint
);
router.patch(
  '/:id/review',
  requirePermission(PERMISSIONS.COMPLAINT_MANAGE),
  validateObjectIdParam('id'),
  complaintController.reviewComplaint
);
router.patch(
  '/:id/priority',
  requirePermission(PERMISSIONS.COMPLAINT_MANAGE),
  validateObjectIdParam('id'),
  validate(updatePrioritySchema),
  complaintController.updatePriority
);
router.post(
  '/:id/notes',
  requirePermission(PERMISSIONS.COMPLAINT_MANAGE),
  validateObjectIdParam('id'),
  validate(addNoteSchema),
  complaintController.addNote
);
router.post(
  '/:id/cancel',
  requirePermission(PERMISSIONS.COMPLAINT_MANAGE),
  validateObjectIdParam('id'),
  validate(staffCancelComplaintSchema),
  complaintController.cancelComplaint
);
router.put(
  '/:id/assignment',
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE),
  validateObjectIdParam('id'),
  validate(assignComplaintSchema),
  assignmentController.assignComplaint
);
router.delete(
  '/:id/assignment',
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE),
  validateObjectIdParam('id'),
  validate(unassignComplaintSchema),
  assignmentController.unassignComplaint
);
router.get(
  '/:id/assignment-history',
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE),
  validateObjectIdParam('id'),
  assignmentController.getAssignmentHistory
);

module.exports = router;
