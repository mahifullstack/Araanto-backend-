const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES } = require('../config/constants');
const { updateMyProfileSchema } = require('../utils/validations/customer.validation');
const myProfileController = require('../controllers/myProfile.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.CUSTOMER));

router.get('/', myProfileController.getMyProfile);
router.patch('/', validate(updateMyProfileSchema), myProfileController.updateMyProfile);

module.exports = router;
