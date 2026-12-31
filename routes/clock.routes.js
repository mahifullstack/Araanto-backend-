const express = require('express');
const { rateLimit } = require('express-rate-limit');
const authenticate = require('../middlewares/authenticate');
const clockController = require('../controllers/clock.controller');

const router = express.Router();
const clockLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

router.get('/now', clockLimiter, authenticate, clockController.getNow);

module.exports = router;
