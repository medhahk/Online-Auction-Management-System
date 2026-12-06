const express = require('express');
const { authenticate } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const db = require('../config/database');
const auctionCreate = require('../controllers/auctionCreateController');

const router = express.Router();
router.use(authenticate, requireRole('SELLER'));

router.post('/auctions', auctionCreate.createAuction);
router.get('/dashboard', async (req, res, next) => {
  try {
    const sellerId = req.user.userId;
    const [rows] = await db.execute(
      `SELECT
        (SELECT COUNT(*) FROM PRODUCTS WHERE seller_id = ?) AS total_products,
        (SELECT COUNT(*) FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id WHERE p.seller_id=? AND a.status='ACTIVE') AS active_auctions,
        (SELECT COUNT(*) FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id WHERE p.seller_id=? AND a.status='CLOSED') AS completed_auctions,
        (SELECT COUNT(*) FROM BIDS b JOIN AUCTIONS a ON a.auction_id=b.auction_id JOIN PRODUCTS p ON p.product_id=a.product_id WHERE p.seller_id=?) AS total_bids,
        (SELECT COUNT(*) FROM PRODUCTS WHERE seller_id=? AND approval_status='PENDING') AS pending_products`,
      [sellerId, sellerId, sellerId, sellerId, sellerId]
    );
    res.json({ success: true, statistics: rows[0] });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
