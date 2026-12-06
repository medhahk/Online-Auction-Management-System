const express = require('express');
const db = require('../config/database');
const { authenticate } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');

const router = express.Router();
router.use(authenticate, requireRole('BUYER'));

router.get('/dashboard', async (req, res, next) => {
  try {
    const buyerId = req.user.userId;
    const [rows] = await db.execute(
      `SELECT
        (SELECT COUNT(*) FROM BIDS WHERE buyer_id=?) AS total_bids,
        (SELECT COUNT(DISTINCT b.auction_id) FROM BIDS b JOIN AUCTIONS a ON a.auction_id=b.auction_id WHERE b.buyer_id=? AND a.status='ACTIVE') AS active_bids,
        (SELECT COUNT(*) FROM AUCTIONS WHERE winner_bid_id IN (SELECT bid_id FROM BIDS WHERE buyer_id=?)) AS auctions_won,
        (SELECT COUNT(*) FROM WATCHLISTS WHERE buyer_id=?) AS watchlist_count,
        (SELECT COUNT(*) FROM PAYMENTS WHERE buyer_id=? AND payment_status='PENDING') AS pending_payments`,
      [buyerId, buyerId, buyerId, buyerId, buyerId]
    );
    const [profileRows] = await db.execute(
      `SELECT u.user_id, u.username, u.email, u.role, u.account_status,
              b.phone_number, b.shipping_address
       FROM USERS u
       JOIN BUYERS b ON b.buyer_id=u.user_id
       WHERE u.user_id=?`,
      [buyerId]
    );
    const [recentBids] = await db.execute(
      `SELECT b.bid_id, b.bid_amount, b.bid_time, b.bid_status,
              a.auction_id, a.status AS auction_status,
              p.product_name
       FROM BIDS b
       JOIN AUCTIONS a ON a.auction_id=b.auction_id
       JOIN PRODUCTS p ON p.product_id=a.product_id
       WHERE b.buyer_id=? 
       ORDER BY b.bid_time DESC
       LIMIT 5`,
      [buyerId]
    );
    const [notifications] = await db.execute(
      `SELECT notification_id, message, notification_type, read_status, created_at
       FROM NOTIFICATIONS
       WHERE user_id=? 
       ORDER BY created_at DESC
       LIMIT 5`,
      [buyerId]
    );
    const [recommended] = await db.execute(
      `SELECT a.auction_id, p.product_name, p.image_url, c.category_name,
              a.current_highest_bid, a.end_time
       FROM AUCTIONS a
       JOIN PRODUCTS p ON p.product_id=a.product_id
       JOIN CATEGORIES c ON c.category_id=p.category_id
       WHERE a.status='ACTIVE' AND a.end_time > NOW()
       ORDER BY a.end_time ASC
       LIMIT 6`
    );
    res.json({
      success: true,
      profile: profileRows[0] || null,
      statistics: rows[0],
      recentBids,
      notifications,
      recommended
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
