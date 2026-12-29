const express = require('express');
const authenticate = require('../middlewares/authenticate');
const validate = require('../middlewares/validate');
const { summaryQuerySchema } = require('../services/salesReport.service');
const salesReportController = require('../controllers/salesReport.controller');

const router = express.Router();

router.use(authenticate);

router.get('/summary', validate(summaryQuerySchema, 'query'), salesReportController.getSummary);

module.exports = router;
