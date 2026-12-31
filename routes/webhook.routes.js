const express = require('express');
const { rateLimit } = require('express-rate-limit');
const popinWebhookController = require('../controllers/popinWebhook.controller');

const router = express.Router();
const webhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

router.post(
  '/popin',
  webhookLimiter,
  express.json({ limit: '64kb' }),
  popinWebhookController.handlePopinWebhook
);

module.exports = router;
