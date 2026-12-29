const express = require('express');
const authenticate = require('../middlewares/authenticate');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createLocationSchema,
  updateLocationSchema,
} = require('../utils/validations/location.validation');
const customerLocationController = require('../controllers/customerLocation.controller');

const router = express.Router({ mergeParams: true });

router.use(authenticate);

router.get('/', validateObjectIdParam('customerId'), customerLocationController.listLocations);
router.post(
  '/',
  validateObjectIdParam('customerId'),
  validate(createLocationSchema),
  customerLocationController.createLocation
);
router.patch(
  '/:id',
  validateObjectIdParam('customerId'),
  validateObjectIdParam('id'),
  validate(updateLocationSchema),
  customerLocationController.updateLocation
);
router.delete(
  '/:id',
  validateObjectIdParam('customerId'),
  validateObjectIdParam('id'),
  customerLocationController.deleteLocation
);

module.exports = router;
