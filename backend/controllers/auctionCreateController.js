const db = require('../config/database');

async function createAuction(req, res, next) {
  const { productId, startTime, endTime, minimumBidIncrement } = req.body;
  if (!productId || !startTime || !endTime) {
    return res.status(400).json({ success: false, message: 'Product, start time, and end time are required.' });
  }
  try {
    const [products] = await db.execute(
      'SELECT product_id, starting_price FROM PRODUCTS WHERE product_id = ? AND seller_id = ?',
      [productId, req.user.userId]
    );
    if (!products.length) return res.status(404).json({ success: false, message: 'Approved product not found for this seller.' });
    const [approved] = await db.execute(
      'SELECT approval_status FROM PRODUCTS WHERE product_id = ?',
      [productId]
    );
    if (approved[0].approval_status !== 'APPROVED') {
      return res.status(400).json({ success: false, message: 'Product must be approved before creating an auction.' });
    }
    const increment = minimumBidIncrement === undefined ? 100 : Number(minimumBidIncrement);
    if (!Number.isFinite(increment) || increment <= 0) {
      return res.status(400).json({ success: false, message: 'Minimum bid increment must be positive.' });
    }
    const start = new Date(startTime);
    const end = new Date(endTime);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
      return res.status(400).json({ success: false, message: 'End time must be after start time.' });
    }
    const status = start <= new Date() ? 'ACTIVE' : 'UPCOMING';
    const [result] = await db.execute(
      `INSERT INTO AUCTIONS
       (product_id, start_time, end_time, minimum_bid_increment, current_highest_bid, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [productId, start, end, increment, products[0].starting_price, status]
    );
    res.status(201).json({ success: true, auctionId: result.insertId });
  } catch (error) {
    next(error);
  }
}

module.exports = { createAuction };
