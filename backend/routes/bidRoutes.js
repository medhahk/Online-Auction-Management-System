const express = require('express');
const { authenticate } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const bid = require('../controllers/bidController');

const router = express.Router();
router.get('/my-bids', authenticate, requireRole('BUYER'), bid.myBids);

module.exports = router;
