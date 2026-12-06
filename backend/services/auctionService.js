const db = require('../config/database');

async function closeExpiredAuctions() {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [auctions] = await connection.execute(
      `SELECT auction_id
       FROM AUCTIONS
       WHERE status <> 'CLOSED' AND status <> 'CANCELLED' AND end_time <= NOW()
       FOR UPDATE`
    );

    for (const row of auctions) {
      const auctionId = row.auction_id;
      const [bids] = await connection.execute(
        `SELECT bid_id, buyer_id, bid_amount
         FROM BIDS
         WHERE auction_id = ? AND bid_status <> 'INVALID'
         ORDER BY bid_amount DESC, bid_time ASC, bid_id ASC
         LIMIT 1`,
        [auctionId]
      );

      if (bids.length) {
        const winner = bids[0];
        await connection.execute(
          `UPDATE AUCTIONS
           SET status = 'CLOSED', winner_bid_id = ?, current_highest_bid = ?
           WHERE auction_id = ? AND status <> 'CLOSED'`,
          [winner.bid_id, winner.bid_amount, auctionId]
        );
        await connection.execute(
          `UPDATE BIDS SET bid_status='WINNING'
           WHERE bid_id=? AND auction_id=?`,
          [winner.bid_id, auctionId]
        );
        await connection.execute(
          `UPDATE BIDS SET bid_status='OUTBID'
           WHERE auction_id=? AND bid_status='VALID' AND bid_id<>?`,
          [auctionId, winner.bid_id]
        );
        await connection.execute(
          `INSERT INTO PAYMENTS
           (auction_id, buyer_id, amount, payment_method, payment_status)
           VALUES (?, ?, ?, 'CARD_SIMULATION', 'PENDING')`,
          [auctionId, winner.buyer_id, winner.bid_amount]
        );
        await connection.execute(
          `INSERT INTO NOTIFICATIONS (user_id, message, notification_type)
           VALUES (?, ?, 'AUCTION_WON')`,
          [winner.buyer_id, `Congratulations! You won auction #${auctionId}.`]
        );
        await connection.execute(
          `INSERT INTO NOTIFICATIONS (user_id,message,notification_type)
           VALUES (?, ?, 'PAYMENT_PENDING')`,
          [winner.buyer_id, `Payment is pending for your winning auction #${auctionId}.`]
        );
        const [sellerRows] = await connection.execute(
          `SELECT p.seller_id
           FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id = a.product_id
           WHERE a.auction_id = ?`,
          [auctionId]
        );
        if (sellerRows.length) {
          await connection.execute(
            `INSERT INTO NOTIFICATIONS (user_id, message, notification_type)
             VALUES (?, ?, 'AUCTION_CLOSED')`,
            [sellerRows[0].seller_id, `Auction #${auctionId} has closed and a winner was selected.`]
          );
        }
          await connection.execute(
            `INSERT INTO NOTIFICATIONS (user_id,message,notification_type)
             SELECT buyer_id, ?, 'OUTBID'
             FROM BIDS WHERE auction_id=? AND bid_id<>? AND bid_status='OUTBID'
             GROUP BY buyer_id`,
            [`Auction #${auctionId} has ended and another buyer won.`, auctionId, winner.bid_id]
          );
          await connection.execute(
            'INSERT INTO AUDIT_LOGS (user_id,action,entity_name,record_id) VALUES (NULL,?,?,?)',
            ['AUCTION_CLOSED','AUCTIONS',String(auctionId)]
          );
      } else {
        await connection.execute(
          `UPDATE AUCTIONS SET status = 'CLOSED', winner_bid_id = NULL
           WHERE auction_id = ? AND status <> 'CLOSED'`,
          [auctionId]
        );
      }
    }
    await connection.commit();
    return auctions.length;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function closeAuctionById(auctionId) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [auctions] = await connection.execute(
      'SELECT auction_id, status, end_time FROM AUCTIONS WHERE auction_id=? FOR UPDATE',
      [auctionId]
    );
    if (!auctions.length) {
      throw Object.assign(new Error('Auction not found.'), { statusCode: 404 });
    }
    const auction = auctions[0];
    if (auction.status === 'CLOSED') {
      await connection.commit();
      return { alreadyClosed: true };
    }
    if (new Date(auction.end_time) > new Date()) {
      throw Object.assign(new Error('Auction cannot close before its end time.'), { statusCode: 400 });
    }

    const [bids] = await connection.execute(
      `SELECT bid_id, buyer_id, bid_amount FROM BIDS
       WHERE auction_id=? AND bid_status <> 'INVALID'
       ORDER BY bid_amount DESC, bid_time ASC, bid_id ASC LIMIT 1`,
      [auctionId]
    );

    if (bids.length) {
      const winner = bids[0];
      await connection.execute(
        `UPDATE AUCTIONS SET status='CLOSED', winner_bid_id=?, current_highest_bid=?
         WHERE auction_id=?`,
        [winner.bid_id, winner.bid_amount, auctionId]
      );
      await connection.execute(
        `UPDATE BIDS SET bid_status='WINNING' WHERE bid_id=? AND auction_id=?`,
        [winner.bid_id, auctionId]
      );
      await connection.execute(
        `UPDATE BIDS SET bid_status='OUTBID'
         WHERE auction_id=? AND bid_status='VALID' AND bid_id<>?`,
        [auctionId, winner.bid_id]
      );
      await connection.execute(
        `INSERT IGNORE INTO PAYMENTS
         (auction_id,buyer_id,amount,payment_method,payment_status)
         VALUES (?, ?, ?, 'CARD_SIMULATION', 'PENDING')`,
        [auctionId, winner.buyer_id, winner.bid_amount]
      );
      await connection.execute(
        `INSERT INTO NOTIFICATIONS (user_id,message,notification_type)
         VALUES (?, ?, 'AUCTION_WON')`,
        [winner.buyer_id, `Congratulations! You won auction #${auctionId}.`]
      );
      await connection.execute(
        `INSERT INTO NOTIFICATIONS (user_id,message,notification_type)
         VALUES (?, ?, 'PAYMENT_PENDING')`,
        [winner.buyer_id, `Payment is pending for your winning auction #${auctionId}.`]
      );
    } else {
      await connection.execute("UPDATE AUCTIONS SET status='CLOSED', winner_bid_id=NULL WHERE auction_id=?", [auctionId]);
    }
    await connection.commit();
    return { alreadyClosed: false, winnerBidId: bids[0]?.bid_id || null };
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}

module.exports = { closeExpiredAuctions, closeAuctionById };
