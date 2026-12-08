const db = require('../config/database');

async function placeBid(buyerId, auctionId, bidAmount) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [auctions] = await connection.execute(
      `SELECT a.*, p.seller_id
       FROM AUCTIONS a
       JOIN PRODUCTS p ON p.product_id = a.product_id
       WHERE a.auction_id = ? FOR UPDATE`,
      [auctionId]
    );
    if (!auctions.length) {
      throw Object.assign(new Error('Auction not found.'), { statusCode: 404 });
    }

    const auction = auctions[0];
    if (auction.seller_id === buyerId) {
      throw Object.assign(new Error('Sellers cannot bid on their own products.'), { statusCode: 403 });
    }
    const now = new Date();
    if (now < new Date(auction.start_time)) {
      throw Object.assign(new Error('Auction has not started.'), { statusCode: 400 });
    }
    if (now >= new Date(auction.end_time)) {
      throw Object.assign(new Error('Auction bidding has ended.'), { statusCode: 400 });
    }
    if (auction.status !== 'ACTIVE') {
      throw Object.assign(new Error('Auction is not active.'), { statusCode: 400 });
    }

    const amount = Number(bidAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw Object.assign(new Error('Bid amount must be a positive number.'), { statusCode: 400 });
    }
    const minimum = Number(auction.current_highest_bid) + Number(auction.minimum_bid_increment);
    if (amount < minimum) {
      throw Object.assign(new Error(`Minimum acceptable bid is ${minimum.toFixed(2)}.`), { statusCode: 400 });
    }

    await connection.execute(
      `INSERT INTO NOTIFICATIONS (user_id,message,notification_type,related_auction_id)
       SELECT DISTINCT buyer_id, ?, 'OUTBID', ?
       FROM BIDS
       WHERE auction_id=? AND bid_status IN ('VALID','WINNING') AND buyer_id<>?`,
      [`You have been outbid on auction #${auctionId}.`, auctionId, auctionId, buyerId]
    );
    await connection.execute(
      `UPDATE BIDS SET bid_status = 'OUTBID'
       WHERE auction_id = ? AND bid_status IN ('VALID','WINNING')`,
      [auctionId]
    );
    const [insert] = await connection.execute(
      `INSERT INTO BIDS (auction_id, buyer_id, bid_amount, bid_status)
       VALUES (?, ?, ?, 'VALID')`,
      [auctionId, buyerId, amount]
    );
    await connection.execute(
      'UPDATE AUCTIONS SET current_highest_bid = ? WHERE auction_id = ?',
      [amount, auctionId]
    );
    await connection.execute(
      `INSERT INTO NOTIFICATIONS (user_id,message,notification_type,related_auction_id)
       VALUES (?,?,'NEW_BID',?)`,
      [auction.seller_id, `A new bid was placed on auction #${auctionId}.`, auctionId]
    );
    await connection.execute(
      'INSERT INTO AUDIT_LOGS (user_id, action, entity_name, record_id) VALUES (?, ?, ?, ?)',
      [buyerId, 'PLACE_BID', 'AUCTIONS', String(auctionId)]
    );
    await connection.commit();
    return { bidId: insert.insertId, bidAmount: amount };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { placeBid };
