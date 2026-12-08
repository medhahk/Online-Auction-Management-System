const db = require('../config/database');
const { closeExpiredAuctions } = require('../services/auctionService');
const sellerController = require('./sellerController');

async function listAuctions(req, res, next) {
  try {
    const { status, category, search, minPrice, maxPrice, sort = 'ending', limit = 50, offset = 0 } = req.query;
    const clauses = [];
    const params = [];
    if (status) {
      clauses.push('a.status = ?');
      params.push(String(status).toUpperCase());
    }
    if (category) {
      clauses.push('c.category_id = ?');
      params.push(category);
    }
    if (search) {
      clauses.push('(p.product_name LIKE ? OR p.description LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (minPrice !== undefined && minPrice !== '') {
      clauses.push('a.current_highest_bid >= ?');
      params.push(minPrice);
    }
    if (maxPrice !== undefined && maxPrice !== '') {
      clauses.push('a.current_highest_bid <= ?');
      params.push(maxPrice);
    }
    let orderBy = 'a.end_time ASC';
    if (sort === 'newest') orderBy = 'a.created_at DESC';
    if (sort === 'highest') orderBy = 'a.current_highest_bid DESC';
    if (sort === 'lowest') orderBy = 'a.current_highest_bid ASC';
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);
    const [countRows] = await db.execute(
      `SELECT COUNT(*) AS total
       FROM AUCTIONS a
       JOIN PRODUCTS p ON p.product_id=a.product_id
       JOIN CATEGORIES c ON c.category_id=p.category_id
       ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''}`,
      params
    );
    params.push(safeLimit, safeOffset);
    const [rows] = await db.execute(
      `SELECT a.*, p.product_name, p.description, p.image_url, p.starting_price,
              c.category_name,
              (SELECT COUNT(*) FROM BIDS b WHERE b.auction_id=a.auction_id) AS bid_count
       FROM AUCTIONS a
       JOIN PRODUCTS p ON p.product_id=a.product_id
       JOIN CATEGORIES c ON c.category_id=p.category_id
       ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      params
    );
    res.json({
      success: true,
      auctions: rows,
      pagination: {
        total: countRows[0].total,
        limit: safeLimit,
        offset: safeOffset
      }
    });
  } catch (error) {
    next(error);
  }
}

async function auctionDetails(req, res, next) {
  try {
    const [rows] = await db.execute(
      `SELECT a.*, p.product_name, p.description, p.image_url, p.starting_price,
              c.category_name, s.business_name
       FROM AUCTIONS a
       JOIN PRODUCTS p ON p.product_id = a.product_id
       JOIN CATEGORIES c ON c.category_id = p.category_id
       JOIN SELLERS s ON s.seller_id = p.seller_id
       WHERE a.auction_id = ?`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Auction not found.' });
    const [bids] = await db.execute(
      `SELECT bid_id, bid_amount, bid_time, bid_status
       FROM BIDS WHERE auction_id = ? ORDER BY bid_amount DESC, bid_time ASC`,
      [req.params.id]
    );
    res.json({ success: true, auction: rows[0], bids });
  } catch (error) {
    next(error);
  }
}

async function updateAuction(req, res, next) {
  if (req.user.role === 'SELLER') {
    return sellerController.updateAuction(req, res, next);
  }
  const { startTime, endTime, minimumBidIncrement } = req.body;
  try {
    if (!['SELLER','ADMIN'].includes(req.user.role)) {
      return res.status(403).json({ success:false, message:'Only sellers or administrators may update auctions.' });
    }
    const [owned] = await db.execute(
      `SELECT a.auction_id,a.status,p.seller_id,
              (SELECT COUNT(*) FROM BIDS b WHERE b.auction_id=a.auction_id) AS bid_count
       FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id
       WHERE a.auction_id=?`,
      [req.params.id]
    );
    if (!owned.length) return res.status(404).json({ success:false, message:'Auction not found.' });
    if (req.user.role === 'SELLER' && owned[0].seller_id !== req.user.userId) {
      return res.status(403).json({ success:false, message:'This auction belongs to another seller.' });
    }
    if (req.user.role === 'SELLER' && (owned[0].status !== 'UPCOMING' || owned[0].bid_count > 0)) {
      return res.status(409).json({ success:false, message:'Only upcoming auctions with no bids can be updated.' });
    }
    if (owned[0].status === 'CLOSED') return res.status(400).json({ success:false, message:'Closed auctions cannot be updated.' });
    if (minimumBidIncrement !== undefined && (!Number.isFinite(Number(minimumBidIncrement)) || Number(minimumBidIncrement) <= 0)) {
      return res.status(400).json({ success:false, message:'Minimum bid increment must be positive.' });
    }
    const start = startTime === undefined ? undefined : new Date(startTime);
    const end = endTime === undefined ? undefined : new Date(endTime);
    if ((startTime !== undefined && !Number.isFinite(start.getTime())) || (endTime !== undefined && !Number.isFinite(end.getTime()))) {
      return res.status(400).json({ success:false, message:'Auction dates must be valid.' });
    }
    if (req.user.role === 'SELLER') {
      const current = await db.execute(
        'SELECT start_time,end_time FROM AUCTIONS WHERE auction_id=?',
        [req.params.id]
      );
      const nextStart = start || new Date(current[0][0].start_time);
      const nextEnd = end || new Date(current[0][0].end_time);
      if (nextStart <= new Date() || nextEnd <= nextStart || nextEnd - nextStart > 30 * 24 * 60 * 60 * 1000) {
        return res.status(400).json({ success:false, message:'Auction must start in the future and last no longer than 30 days.' });
      }
    }
    await db.execute(
      `UPDATE AUCTIONS SET start_time=COALESCE(?,start_time), end_time=COALESCE(?,end_time),
       minimum_bid_increment=COALESCE(?,minimum_bid_increment) WHERE auction_id=?`,
      [start || null, end || null, minimumBidIncrement === undefined ? null : minimumBidIncrement, req.params.id]
    );
    res.json({ success:true, message:'Auction updated.' });
  } catch (error) { next(error); }
}

async function closeAuction(req, res, next) {
  try {
    if (!['SELLER','ADMIN'].includes(req.user.role)) {
      return res.status(403).json({ success:false, message:'Only sellers or administrators may close auctions.' });
    }
    if (req.user.role === 'SELLER') {
      const [owned] = await db.execute(
        `SELECT a.auction_id FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id
         WHERE a.auction_id=? AND p.seller_id=?`,
        [req.params.id, req.user.userId]
      );
      if (!owned.length) return res.status(403).json({ success:false, message:'This auction belongs to another seller.' });
    }
    const result = await closeAuctionById(Number(req.params.id));
    res.json({ success:true, ...result, message:'Auction closure completed.' });
  } catch (error) { next(error); }
}

const { closeAuctionById } = require('../services/auctionService');

module.exports = { listAuctions, auctionDetails, updateAuction, closeAuction };
