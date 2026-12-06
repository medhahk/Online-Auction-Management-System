const express = require('express');
const { authenticate } = require('../middleware/authMiddleware');
const controller = require('../controllers/notificationController');

const router = express.Router();

router.get('/', authenticate, controller.myNotifications);
router.put('/read-all', authenticate, controller.markAllRead);
router.put('/:id/read', authenticate, controller.markRead);

module.exports = router;
