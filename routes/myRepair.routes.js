const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize } = require('../middlewares/authorize');
const { ROLES } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const myRepairController = require('../controllers/myRepair.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.CUSTOMER));

router.get('/', myRepairController.listMyRepairs);
router.get('/:id', validateObjectIdParam('id'), myRepairController.getMyRepairById);

module.exports = router;
