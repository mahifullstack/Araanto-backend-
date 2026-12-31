const express = require('express');
const healthRoutes = require('./health.routes');
const authRoutes = require('./auth.routes');
const userRoutes = require('./user.routes');
const categoryRoutes = require('./category.routes');
const productRoutes = require('./product.routes');
const catalogRoutes = require('./catalog.routes');
const enquiryRoutes = require('./enquiry.routes');
const customerRoutes = require('./customer.routes');
const myProfileRoutes = require('./myProfile.routes');
const myMobileRoutes = require('./myMobile.routes');
const saleRoutes = require('./sale.routes');
const salesActivityRoutes = require('./salesActivity.routes');
const salesReportRoutes = require('./salesReport.routes');
const myComplaintRoutes = require('./myComplaint.routes');
const complaintRoutes = require('./complaint.routes');
const attachmentRoutes = require('./attachment.routes');
const myLocationRoutes = require('./myLocation.routes');
const customerLocationRoutes = require('./customerLocation.routes');
const assignmentRoutes = require('./assignment.routes');
const engineerRoutes = require('./engineer.routes');
const engineerJobRoutes = require('./engineerJob.routes');
const assignmentOptionRoutes = require('./assignmentOption.routes');
const { adminTaskRoutes, engineerTaskRoutes } = require('./task.routes');
const serviceCategoryRoutes = require('./serviceCategory.routes');
const reminderRoutes = require('./reminder.routes');
const notificationRoutes = require('./notification.routes');
const ticketTimeRoutes = require('./ticketTime.routes');
const closureRoutes = require('./closure.routes');
const feedbackRoutes = require('./feedback.routes');
const settingRoutes = require('./setting.routes');
const assetCategoryRoutes = require('./assetCategory.routes');
const assetRoutes = require('./asset.routes');
const myAssetRoutes = require('./myAsset.routes');
const challanRoutes = require('./challan.routes');
const myChallanRoutes = require('./myChallan.routes');
const dispatchRoutes = require('./dispatch.routes');
const { repairCategoryRoutes, repairLocationRoutes } = require('./repairMaster.routes');
const repairRoutes = require('./repair.routes');
const staffRepairRoutes = require('./staffRepair.routes');
const myRepairRoutes = require('./myRepair.routes');
const engineerChallanRoutes = require('./engineerChallan.routes');
const { engineerChallanReviewRoutes, reconciliationRoutes } = require('./reconciliation.routes');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const { ROLES, PERMISSIONS } = require('../config/constants');
const repairReportController = require('../controllers/repairReport.controller');
const { invCategoryRoutes, godownRoutes, supplierRoutes, itemRoutes } = require('./inventoryMaster.routes');
const stockRoutes = require('./stock.routes');
const documentRoutes = require('./document.routes');
const myDocumentRoutes = require('./myDocument.routes');
const invoiceRoutes = require('./invoice.routes');
const paymentRoutes = require('./payment.routes');
const myBillingRoutes = require('./myBilling.routes');
const billingSyncRoutes = require('./billingSync.routes');
const myTrackingRoutes = require('./myTracking.routes');
const employeeLocationRoutes = require('./employeeLocation.routes');
const myAttendanceRoutes = require('./myAttendance.routes');
const attendanceRoutes = require('./attendance.routes');
const { myRegularisationRoutes, adminRegularisationRoutes } = require('./regularisation.routes');
const officeLocationRoutes = require('./officeLocation.routes');
const {
  performanceRoutes,
  kraTemplateRoutes,
  kraAssignmentRoutes,
  performanceReviewRoutes,
} = require('./performance.routes');
const performanceController = require('../controllers/performance.controller');
const employeeRoutes = require('./employee.routes');
const {
  departmentRoutes,
  designationRoutes,
  shiftRoutes,
  holidayRoutes,
  leaveRecordRoutes,
} = require('./hrMaster.routes');
const { payrollRoutes, payslipRoutes } = require('./payroll.routes');
const myPayrollRoutes = require('./myPayroll.routes');
const clockRoutes = require('./clock.routes');
const { meWidgetRoutes, publicWidgetRoutes } = require('./widget.routes');
const presenceBoardRoutes = require('./presenceBoard.routes');
const { geofenceRoutes, geofenceEventRoutes } = require('./geofence.routes');
const { areaMonitorRoutes } = require('./areaMonitor.routes');
const geofenceController = require('../controllers/geofence.controller');
const areaMonitorController = require('../controllers/areaMonitor.controller');
const chatRoutes = require('./chat.routes');
const knowledgeRoutes = require('./knowledge.routes');
const videoSessionRoutes = require('./videoSession.routes');
const webhookRoutes = require('./webhook.routes');
const { appConfigRoutes, myHomeRoutes } = require('./customerApp.routes');
const { myOnlinePaymentRoutes, staffOnlinePaymentRoutes } = require('./onlinePayment.routes');
const { myCodRoutes, staffCodRoutes } = require('./cod.routes');
const codController = require('../controllers/cod.controller');
const { setCodAllowedSchema } = require('../utils/validations/onlinePayment.validation');
const {
  meNotificationRoutes,
  notificationSettingsRoutes,
  notificationDeliveryRoutes,
} = require('./customerNotification.routes');
const reviewRoutes = require('./review.routes');
const masterDataRoutes = require('./masterData.routes');
const { approvalRoutes, meReminderRoutes } = require('./approval.routes');
const myReminderCtrl = require('../controllers/myReminder.controller');
const reportRoutes = require('./report.routes');
const employeeLocationController = require('../controllers/employeeLocation.controller');
const invoiceController = require('../controllers/invoice.controller');
const ledgerController = require('../controllers/ledger.controller');
const financialReportController = require('../controllers/financialReport.controller');
const validate = require('../middlewares/validate');
const { openingBalanceSchema, adjustmentSchema } = require('../utils/validations/payment.validation');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const stockController = require('../controllers/stock.controller');
const inventoryReportController = require('../controllers/inventoryReport.controller');

const router = express.Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/categories', categoryRoutes);
router.use('/products', productRoutes);
router.use('/catalog', catalogRoutes);
router.use('/enquiries', enquiryRoutes);
router.use('/customers/:customerId/locations', customerLocationRoutes);
router.use('/customers', customerRoutes);
router.use('/me/customer-profile', myProfileRoutes);
router.use('/me/mobile', myMobileRoutes);
router.use('/me/locations', myLocationRoutes);
router.use('/sales', saleRoutes);
router.use('/sales-activities', salesActivityRoutes);
router.use('/sales-reports', salesReportRoutes);
router.use('/me/complaints', myComplaintRoutes);
const reviewController = require('../controllers/review.controller');
router.post(
  '/complaints/:id/review-share',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ENGINEER),
  validateObjectIdParam('id'),
  reviewController.shareReviewLink
);
router.use('/complaints', complaintRoutes);
router.use('/attachments', attachmentRoutes);
router.use('/engineers', engineerRoutes);
router.get(
  '/engineer/jobs/nearby',
  authenticate,
  authorize(ROLES.ENGINEER),
  areaMonitorController.getNearbyJobs
);
router.get(
  '/engineer/jobs/:id/distance',
  authenticate,
  authorize(ROLES.ENGINEER),
  validateObjectIdParam('id'),
  areaMonitorController.getJobDistance
);
router.use('/engineer/jobs', engineerJobRoutes);
router.use('/engineer/tasks', engineerTaskRoutes);
router.use('/tasks', adminTaskRoutes);
router.use('/tickets', closureRoutes);
router.use('/tickets', ticketTimeRoutes);
router.use('/feedback', feedbackRoutes);
router.use('/settings', settingRoutes);
router.use('/asset-categories', assetCategoryRoutes);
router.use('/assets', assetRoutes);
router.use('/me/assets', myAssetRoutes);
router.use('/challans', challanRoutes);
router.use('/me/challans', myChallanRoutes);
router.use('/dispatches', dispatchRoutes);
router.use('/repair-categories', repairCategoryRoutes);
router.use('/repair-locations', repairLocationRoutes);
router.use('/repairs', repairRoutes);
router.use('/staff/repairs', staffRepairRoutes);
router.use('/me/repairs', myRepairRoutes);
router.use('/engineer', engineerChallanRoutes);
router.use('/engineer-challans', engineerChallanReviewRoutes);
router.use('/reconciliations', reconciliationRoutes);
router.use('/inventory-categories', invCategoryRoutes);
router.use('/godowns', godownRoutes);
router.use('/suppliers', supplierRoutes);
router.use('/items', itemRoutes);
router.use('/stock', stockRoutes);
router.use('/documents', documentRoutes);
router.use('/me/documents', myDocumentRoutes);
router.use('/invoices', invoiceRoutes);
router.use('/payments', paymentRoutes);
router.use('/me/tracking', myTrackingRoutes);
router.use('/me/attendance', myAttendanceRoutes);
router.use('/me/regularisations', myRegularisationRoutes);
router.get(
  '/me/performance',
  authenticate,
  authorize(ROLES.SALES, ROLES.ENGINEER),
  performanceController.getMyPerformance
);
router.get(
  '/me/performance-reviews',
  authenticate,
  authorize(ROLES.SALES, ROLES.ENGINEER),
  performanceController.getMyReviews
);
router.use('/me/widgets', meWidgetRoutes);
router.use('/widgets', publicWidgetRoutes);
router.get(
  '/me/geofences',
  authenticate,
  authorize(ROLES.SALES, ROLES.ENGINEER),
  geofenceController.listMyGeofences
);
router.post(
  '/me/geofences/:id/acknowledge',
  authenticate,
  authorize(ROLES.SALES, ROLES.ENGINEER),
  validateObjectIdParam('id'),
  geofenceController.acknowledgeGeofence
);
router.get(
  '/me/geofence-events',
  authenticate,
  authorize(ROLES.SALES, ROLES.ENGINEER),
  geofenceController.listMyEvents
);
router.use('/app', appConfigRoutes);
router.use('/me/payments', myOnlinePaymentRoutes);
router.use('/me/cod-requests', myCodRoutes);
router.use('/me', meNotificationRoutes);
router.use('/me', meReminderRoutes);
router.use('/me', myHomeRoutes);
router.use('/me', myPayrollRoutes);
router.use('/me', myBillingRoutes);
router.use('/notification-settings', notificationSettingsRoutes);
router.use('/notification-deliveries', notificationDeliveryRoutes);
router.use('/', reviewRoutes);
router.use('/', masterDataRoutes);
router.use('/online-payments', staffOnlinePaymentRoutes);
router.use('/cod-requests', staffCodRoutes);
router.patch(
  '/invoices/:id/cod',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT),
  requirePermission(PERMISSIONS.COD_MANAGE),
  validateObjectIdParam('id'),
  validate(setCodAllowedSchema),
  codController.setInvoiceCodAllowed
);
router.use('/clock', clockRoutes);
router.use('/presence', presenceBoardRoutes);
router.use('/geofences', geofenceRoutes);
router.use('/geofence-events', geofenceEventRoutes);
router.use('/area-monitor', areaMonitorRoutes);
router.use('/chat', chatRoutes);
router.use('/knowledge-articles', knowledgeRoutes);
router.use('/video', videoSessionRoutes);
router.use('/webhooks', webhookRoutes);
router.get(
  '/employee-locations/permissions',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.LOCATION_VIEW),
  areaMonitorController.getPermissionOverview
);
router.get(
  '/complaints/:id/engineer-distances',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.LOCATION_VIEW),
  validateObjectIdParam('id'),
  areaMonitorController.getEngineerDistancesForComplaint
);
router.use('/employees', employeeRoutes);
router.use('/departments', departmentRoutes);
router.use('/designations', designationRoutes);
router.use('/shifts', shiftRoutes);
router.use('/holidays', holidayRoutes);
router.use('/leave-records', leaveRecordRoutes);
router.use('/payroll', payrollRoutes);
router.use('/payslips', payslipRoutes);
router.use('/performance', performanceRoutes);
router.use('/kra-templates', kraTemplateRoutes);
router.use('/kra-assignments', kraAssignmentRoutes);
router.use('/performance-reviews', performanceReviewRoutes);
router.use('/attendance', attendanceRoutes);
router.use('/regularisations', adminRegularisationRoutes);
router.use('/office-locations', officeLocationRoutes);
router.use('/billing-sync', billingSyncRoutes);
router.use('/employee-locations', employeeLocationRoutes);
router.get(
  '/complaints/:id/nearby-engineers',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.LOCATION_VIEW),
  validateObjectIdParam('id'),
  employeeLocationController.getNearbyEngineers
);
router.get(
  '/credit-notes',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT),
  requirePermission(PERMISSIONS.FINANCE_VIEW),
  invoiceController.listCreditNotes
);
router.get(
  '/customers/:id/ledger',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT),
  requirePermission(PERMISSIONS.FINANCE_VIEW),
  validateObjectIdParam('id'),
  ledgerController.getStatement
);
router.post(
  '/customers/:id/ledger/opening',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT),
  requirePermission(PERMISSIONS.FINANCE_MANAGE),
  validateObjectIdParam('id'),
  validate(openingBalanceSchema),
  ledgerController.setOpeningBalance
);
router.post(
  '/customers/:id/ledger/adjustments',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT),
  requirePermission(PERMISSIONS.FINANCE_MANAGE),
  validateObjectIdParam('id'),
  validate(adjustmentSchema),
  ledgerController.postAdjustment
);
router.get(
  '/financial-reports/:type',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT),
  requirePermission(PERMISSIONS.FINANCE_VIEW),
  financialReportController.getReport
);
router.get(
  '/inventory-reports/:type',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT),
  requirePermission(PERMISSIONS.INVENTORY_VIEW),
  inventoryReportController.getReport
);
router.get(
  '/engineer/stock',
  authenticate,
  authorize(ROLES.ENGINEER),
  stockController.getEngineerStock
);
router.get(
  '/repair-reports/:type',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT),
  requirePermission(PERMISSIONS.REPAIR_VIEW),
  repairReportController.getReport
);
router.use('/service-categories', serviceCategoryRoutes);
router.post(
  '/reminders/:id/cancel',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  validateObjectIdParam('id'),
  myReminderCtrl.cancelReminder
);
router.use('/reminders', reminderRoutes);
router.use('/approval-requests', approvalRoutes);
router.use('/', reportRoutes);
router.use('/notifications', notificationRoutes);
router.use('/assignment-options', assignmentOptionRoutes);
router.use('/', assignmentRoutes);

module.exports = router;
