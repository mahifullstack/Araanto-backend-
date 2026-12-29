const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { uploadDocuments, uploadSingleDocument } = require('../middlewares/documentUpload');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  updateDocumentSchema,
  visibilitySchema,
  archiveSchema,
  listDocumentsQuerySchema,
} = require('../utils/validations/document.validation');
const documentController = require('../controllers/document.controller');

const router = express.Router();

// Public HMAC-signed stream (re-checks visibility & status on every hit)
router.get('/stream/:id', validateObjectIdParam('id'), documentController.streamDocument);

router.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT));

router.post(
  '/',
  requirePermission(PERMISSIONS.DOCUMENT_MANAGE),
  uploadDocuments,
  documentController.createDocuments
);
router.get(
  '/',
  requirePermission(PERMISSIONS.DOCUMENT_VIEW),
  validate(listDocumentsQuerySchema, 'query'),
  documentController.listDocuments
);
router.get(
  '/:id',
  requirePermission(PERMISSIONS.DOCUMENT_VIEW),
  validateObjectIdParam('id'),
  documentController.getDocumentById
);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.DOCUMENT_MANAGE),
  validateObjectIdParam('id'),
  validate(updateDocumentSchema),
  documentController.updateDocument
);
router.patch(
  '/:id/visibility',
  requirePermission(PERMISSIONS.DOCUMENT_MANAGE),
  validateObjectIdParam('id'),
  validate(visibilitySchema),
  documentController.setVisibility
);
router.post(
  '/:id/replace',
  requirePermission(PERMISSIONS.DOCUMENT_MANAGE),
  validateObjectIdParam('id'),
  uploadSingleDocument,
  documentController.replaceFile
);
router.post(
  '/:id/archive',
  requirePermission(PERMISSIONS.DOCUMENT_MANAGE),
  validateObjectIdParam('id'),
  validate(archiveSchema),
  documentController.archiveDocument
);
router.post(
  '/:id/restore',
  requirePermission(PERMISSIONS.DOCUMENT_MANAGE),
  validateObjectIdParam('id'),
  documentController.restoreDocument
);
router.get(
  '/:id/url',
  requirePermission(PERMISSIONS.DOCUMENT_VIEW),
  validateObjectIdParam('id'),
  documentController.getSignedUrl
);

module.exports = router;
