const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createLocationSchema,
  updateLocationSchema,
} = require('../utils/validations/location.validation');
const myLocationController = require('../controllers/myLocation.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.CUSTOMER));

router.get('/', myLocationController.listLocations);
router.post('/', validate(createLocationSchema), myLocationController.createLocation);
router.patch(
  '/:id',
  validateObjectIdParam('id'),
  validate(updateLocationSchema),
  myLocationController.updateLocation
);
router.patch('/:id/default', validateObjectIdParam('id'), myLocationController.setDefault);
router.delete('/:id', validateObjectIdParam('id'), myLocationController.deleteLocation);

module.exports = router;
