const express = require('express');
const db = require('../config/database');
const { authenticate } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');

const router = express.Router();
router.use(authenticate, requireRole('BUYER'));

router.get('/', async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      `SELECT w.watchlist_id, w.added_at, a.*, p.product_name, p.description,
              p.image_url, p.starting_price, c.category_name,
              (SELECT COUNT(*) FROM BIDS b WHERE b.auction_id=a.auction_id) AS bid_count
       FROM WATCHLISTS w
       JOIN AUCTIONS a ON a.auction_id=w.auction_id
       JOIN PRODUCTS p ON p.product_id=a.product_id
       JOIN CATEGORIES c ON c.category_id=p.category_id
       WHERE w.buyer_id=?
       ORDER BY w.added_at DESC`,
      [req.user.userId]
    );
    res.json({ success: true, count: rows.length, watchlist: rows });
  } catch (error) {
    next(error);
  }
});

router.get('/:auctionId/status', async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      'SELECT watchlist_id FROM WATCHLISTS WHERE buyer_id=? AND auction_id=?',
      [req.user.userId, req.params.auctionId]
    );
    res.json({ success: true, saved: rows.length > 0 });
  } catch (error) {
    next(error);
  }
});

router.post('/:auctionId', async (req, res, next) => {
  try {
    const [auctions] = await db.execute(
      'SELECT auction_id FROM AUCTIONS WHERE auction_id=?',
      [req.params.auctionId]
    );
    if (!auctions.length) {
      return res.status(404).json({ success: false, message: 'Auction not found.' });
    }
    const [existing] = await db.execute(
      'SELECT watchlist_id FROM WATCHLISTS WHERE buyer_id=? AND auction_id=?',
      [req.user.userId, req.params.auctionId]
    );
    if (existing.length) {
      return res.status(200).json({ success: true, saved: true, message: 'Auction is already in your watchlist.' });
    }
    await db.execute(
      'INSERT INTO WATCHLISTS (buyer_id, auction_id) VALUES (?, ?)',
      [req.user.userId, req.params.auctionId]
    );
    res.status(201).json({ success: true, saved: true, message: 'Auction added to watchlist.' });
  } catch (error) {
    next(error);
  }
});

router.delete('/:auctionId', async (req, res, next) => {
  try {
    const [result] = await db.execute(
      'DELETE FROM WATCHLISTS WHERE buyer_id=? AND auction_id=?',
      [req.user.userId, req.params.auctionId]
    );
    res.json({
      success: true,
      saved: false,
      removed: result.affectedRows > 0,
      message: result.affectedRows ? 'Auction removed from watchlist.' : 'Auction was not in your watchlist.'
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
