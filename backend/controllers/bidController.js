const db = require('../config/database');
const { placeBid } = require('../services/bidService');

async function placeAuctionBid(req, res, next) {
  try {
    const result = await placeBid(req.user.userId, req.params.id, req.body.bidAmount);
    res.status(201).json({ success: true, message: 'Bid placed successfully.', ...result });
  } catch (error) {
    next(error);
  }
}

async function listAuctionBids(req, res, next) {
  try {
    const [rows] = await db.execute(
      `SELECT bid_id, buyer_id, bid_amount, bid_time, bid_status
       FROM BIDS WHERE auction_id = ? ORDER BY bid_amount DESC, bid_time ASC`,
      [req.params.id]
    );
    res.json({ success: true, bids: rows });
  } catch (error) {
    next(error);
  }
}

async function myBids(req, res, next) {
  try {
    const [rows] = await db.execute(
      `SELECT b.*, a.status AS auction_status, a.end_time, p.product_name
       FROM BIDS b
       JOIN AUCTIONS a ON a.auction_id = b.auction_id
       JOIN PRODUCTS p ON p.product_id = a.product_id
       WHERE b.buyer_id = ?
       ORDER BY b.bid_time DESC`,
      [req.user.userId]
    );
    res.json({ success: true, bids: rows });
  } catch (error) {
    next(error);
  }
}

module.exports = { placeAuctionBid, listAuctionBids, myBids };
