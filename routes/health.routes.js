const express = require('express');
const { sendSuccess } = require('../utils/response');

const router = express.Router();

router.get('/', (_req, res) => {
  return sendSuccess(res, {
    message: 'Service is healthy',
    data: {
      status: 'ok',
    },
  });
});

module.exports = router;
