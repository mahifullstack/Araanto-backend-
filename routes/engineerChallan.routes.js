const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createEngineerChallanSchema,
  updateEngineerChallanSchema,
  listEngineerChallansQuerySchema,
} = require('../utils/validations/engineerChallan.validation');
const engineerChallanController = require('../controllers/engineerChallan.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.ENGINEER));

router.get('/office-challans', engineerChallanController.listOfficeChallans);
router.get('/office-challans/:id', validateObjectIdParam('id'), engineerChallanController.getOfficeChallanById);
router.post('/challans', validate(createEngineerChallanSchema), engineerChallanController.createEngineerChallan);
router.get('/challans', validate(listEngineerChallansQuerySchema, 'query'), engineerChallanController.listMyEngineerChallans);
router.get('/challans/:id', validateObjectIdParam('id'), engineerChallanController.getMyEngineerChallanById);
router.patch('/challans/:id', validateObjectIdParam('id'), validate(updateEngineerChallanSchema), engineerChallanController.updateEngineerChallan);
router.post('/challans/:id/submit', validateObjectIdParam('id'), engineerChallanController.submitEngineerChallan);
router.get('/material-balance', engineerChallanController.getMaterialBalance);

module.exports = router;
