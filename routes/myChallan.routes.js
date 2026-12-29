const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize } = require('../middlewares/authorize');
const { ROLES } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const myChallanController = require('../controllers/myChallan.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.CUSTOMER));

router.get('/', myChallanController.listMyChallans);
router.get('/:id', validateObjectIdParam('id'), myChallanController.getMyChallanById);
router.get('/:id/pdf', validateObjectIdParam('id'), myChallanController.getMyChallanPdf);

module.exports = router;
