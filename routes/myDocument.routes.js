const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize } = require('../middlewares/authorize');
const { ROLES } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const myDocumentController = require('../controllers/myDocument.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.CUSTOMER));

router.get('/', myDocumentController.listMyDocuments);
router.get('/:id', validateObjectIdParam('id'), myDocumentController.getMyDocumentById);
router.get('/:id/url', validateObjectIdParam('id'), myDocumentController.getMyDocumentUrl);

module.exports = router;
