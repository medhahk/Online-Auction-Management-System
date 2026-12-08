const crypto = require('crypto');
const db = require('../config/database');

async function processPayment(req, res, next) {
  const { auctionId, paymentMethod } = req.body;
  if (!auctionId || !['CARD_SIMULATION','UPI_SIMULATION','NETBANKING_SIMULATION','WALLET_SIMULATION','CASH_ON_DELIVERY'].includes(paymentMethod)) {
    return res.status(400).json({ success: false, message: 'Auction and a valid simulated payment method are required.' });
  }
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [payments] = await connection.execute(
      `SELECT payment_id, auction_id, buyer_id, amount, payment_status
       FROM PAYMENTS WHERE auction_id = ? FOR UPDATE`,
      [auctionId]
    );
    if (!payments.length) {
      throw Object.assign(new Error('No payment record exists for this auction.'), { statusCode: 404 });
    }
    const payment = payments[0];
    if (payment.buyer_id !== req.user.userId) {
      throw Object.assign(new Error('This payment belongs to another buyer.'), { statusCode: 403 });
    }
    if (payment.payment_status === 'SUCCESSFUL') {
      await connection.commit();
      const [existing] = await db.execute(
        'SELECT * FROM PAYMENTS WHERE payment_id = ?',
        [payment.payment_id]
      );
      return res.json({ success: true, idempotent: true, payment: existing[0] });
    }
    const transactionReference = `SIM-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    await connection.execute(
      `UPDATE PAYMENTS
       SET payment_method = ?, payment_status = 'SUCCESSFUL',
           fulfillment_status = 'PAID', payment_date = NOW(), transaction_reference = ?
       WHERE payment_id = ?`,
      [paymentMethod, transactionReference, payment.payment_id]
    );
    await connection.execute(
      `INSERT INTO NOTIFICATIONS (user_id,message,notification_type,related_auction_id,related_payment_id)
       VALUES (?, ?, 'PAYMENT_SUCCESS', ?, ?)`,
      [req.user.userId, `Payment ${transactionReference} was recorded successfully.`, payment.auction_id, payment.payment_id]
    );
    const [sellerRows] = await connection.execute(
      `SELECT p.seller_id
       FROM PAYMENTS pay
       JOIN AUCTIONS a ON a.auction_id=pay.auction_id
       JOIN PRODUCTS p ON p.product_id=a.product_id
       WHERE pay.payment_id=?`,
      [payment.payment_id]
    );
    if (sellerRows.length) {
      await connection.execute(
        `INSERT INTO NOTIFICATIONS (user_id,message,notification_type,related_auction_id,related_payment_id)
         VALUES (?, ?, 'PAYMENT_SUCCESS', ?, ?)`,
        [sellerRows[0].seller_id, `Payment ${transactionReference} was received for auction #${payment.auction_id}.`, payment.auction_id, payment.payment_id]
      );
    }
    await connection.execute(
      'INSERT INTO AUDIT_LOGS (user_id, action, entity_name, record_id) VALUES (?, ?, ?, ?)',
      [req.user.userId, 'PAYMENT_SUCCESS', 'PAYMENTS', String(payment.payment_id)]
    );
    await connection.commit();
    const [saved] = await db.execute('SELECT * FROM PAYMENTS WHERE payment_id = ?', [payment.payment_id]);
    return res.json({ success: true, payment: saved[0] });
  } catch (error) {
    await connection.rollback();
    return next(error);
  } finally {
    connection.release();
  }
}

async function myPayments(req, res, next) {
  try {
    const [rows] = await db.execute(
      `SELECT pay.*, a.auction_id, p.product_name
       FROM PAYMENTS pay
       JOIN AUCTIONS a ON a.auction_id = pay.auction_id
       JOIN PRODUCTS p ON p.product_id = a.product_id
       WHERE pay.buyer_id = ? ORDER BY pay.payment_id DESC`,
      [req.user.userId]
    );
    res.json({ success: true, payments: rows });
  } catch (error) {
    next(error);
  }
}

async function paymentDetails(req, res, next) {
  try {
    const [rows] = await db.execute(
      `SELECT pay.*, p.product_name, p.image_url,
              u.username AS winner_name, u.email AS winner_email,
              s.business_name AS seller_name,
              a.status AS auction_status, a.end_time,
              s.seller_id
       FROM PAYMENTS pay
       JOIN AUCTIONS a ON a.auction_id=pay.auction_id
       JOIN PRODUCTS p ON p.product_id=a.product_id
       JOIN USERS u ON u.user_id=pay.buyer_id
       JOIN SELLERS s ON s.seller_id=p.seller_id
       WHERE pay.payment_id=? AND pay.buyer_id=?`,
      [req.params.id, req.user.userId]
    );
    if (!rows.length) return res.status(404).json({ success:false, message:'Payment not found.' });
    res.json({ success:true, payment:rows[0] });
  } catch (error) { next(error); }
}

async function processPaymentById(req, res, next) {
  req.body = {
    ...req.body,
    auctionId: undefined
  };
  const { paymentMethod, simulateFailure } = req.body;
  if (!['CARD_SIMULATION','UPI_SIMULATION','NETBANKING_SIMULATION','WALLET_SIMULATION'].includes(paymentMethod)) {
    return res.status(400).json({ success:false, message:'A valid simulated payment method is required.' });
  }
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [payments] = await connection.execute(
      `SELECT payment_id, auction_id, buyer_id, amount, payment_status, payment_method
       FROM PAYMENTS WHERE payment_id=? FOR UPDATE`,
      [req.params.id]
    );
    if (!payments.length) {
      throw Object.assign(new Error('Payment not found.'), { statusCode:404 });
    }
    const payment = payments[0];
    if (payment.buyer_id !== req.user.userId) {
      throw Object.assign(new Error('This payment belongs to another buyer.'), { statusCode:403 });
    }
    if (payment.payment_status === 'SUCCESSFUL') {
      await connection.commit();
      const [saved] = await db.execute('SELECT * FROM PAYMENTS WHERE payment_id=?', [payment.payment_id]);
      return res.json({ success:true, idempotent:true, payment:saved[0] });
    }
    if (simulateFailure) {
      await connection.execute(
        `UPDATE PAYMENTS SET payment_method=?, payment_status='FAILED',
         payment_date=NULL, transaction_reference=NULL WHERE payment_id=?`,
        [paymentMethod, payment.payment_id]
      );
      await connection.execute(
        `INSERT INTO NOTIFICATIONS (user_id,message,notification_type,related_auction_id,related_payment_id)
         VALUES (?, ?, 'PAYMENT_FAILED', ?, ?)`,
        [req.user.userId, `Payment for auction #${payment.auction_id} failed. You can retry.`, payment.auction_id, payment.payment_id]
      );
      await connection.execute(
        'INSERT INTO AUDIT_LOGS (user_id,action,entity_name,record_id) VALUES (?,?,?,?)',
        [req.user.userId,'PAYMENT_FAILED','PAYMENTS',String(payment.payment_id)]
      );
      await connection.commit();
      return res.status(402).json({ success:false, message:'Simulated payment failed. You may retry.' });
    }
    const transactionReference = `SIM-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    await connection.execute(
      `UPDATE PAYMENTS SET payment_method=?, payment_status='SUCCESSFUL', fulfillment_status='PAID',
       payment_date=NOW(), transaction_reference=? WHERE payment_id=?`,
      [paymentMethod, transactionReference, payment.payment_id]
    );
    await connection.execute(
      `INSERT INTO NOTIFICATIONS (user_id,message,notification_type,related_auction_id,related_payment_id)
       VALUES (?, ?, 'PAYMENT_SUCCESS', ?, ?)`,
      [req.user.userId, `Payment ${transactionReference} was recorded successfully.`, payment.auction_id, payment.payment_id]
    );
    const [sellerRows] = await connection.execute(
      `SELECT p.seller_id FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id
       WHERE a.auction_id=?`,
      [payment.auction_id]
    );
    if (sellerRows.length) {
      await connection.execute(
        `INSERT INTO NOTIFICATIONS (user_id,message,notification_type,related_auction_id,related_payment_id)
         VALUES (?,?,'PAYMENT_SUCCESS',?,?)`,
        [sellerRows[0].seller_id, `Payment was received for auction #${payment.auction_id}.`, payment.auction_id, payment.payment_id]
      );
    }
    await connection.execute(
      'INSERT INTO AUDIT_LOGS (user_id,action,entity_name,record_id) VALUES (?,?,?,?)',
      [req.user.userId,'PAYMENT_SUCCESS','PAYMENTS',String(payment.payment_id)]
    );
    await connection.commit();
    const [saved] = await db.execute('SELECT * FROM PAYMENTS WHERE payment_id=?', [payment.payment_id]);
    return res.json({ success:true, payment:saved[0] });
  } catch (error) {
    await connection.rollback();
    return next(error);
  } finally {
    connection.release();
  }
}

module.exports = { processPayment, myPayments, paymentDetails, processPaymentById };
