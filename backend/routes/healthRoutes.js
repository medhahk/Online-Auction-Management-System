const express = require('express');

const router = express.Router();

router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    status: 'OK',
    service: 'BidSphere API',
    timestamp: new Date().toISOString()
  });
});

module.exports = router;
