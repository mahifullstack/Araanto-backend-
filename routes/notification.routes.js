const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const notificationController = require('../controllers/notification.controller');

const router = express.Router();

router.use(authenticate);

router.get('/', notificationController.listNotifications);
router.get('/unread-count', notificationController.getUnreadCount);
router.patch('/:id/read', validateObjectIdParam('id'), notificationController.markRead);
router.patch('/:id/complete', validateObjectIdParam('id'), notificationController.markComplete);

module.exports = router;
