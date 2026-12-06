const express = require('express');
const db = require('../config/database');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(authenticate);

router.get('/profile', async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      `SELECT u.user_id, u.username, u.email, u.role, u.account_status,
              b.phone_number, b.shipping_address,
              s.business_name, s.phone_number AS seller_phone,
              s.business_address, s.verification_status
       FROM USERS u
       LEFT JOIN BUYERS b ON b.buyer_id=u.user_id
       LEFT JOIN SELLERS s ON s.seller_id=u.user_id
       WHERE u.user_id=?`,
      [req.user.userId]
    );
    res.json({ success: true, profile: rows[0] || null });
  } catch (error) { next(error); }
});

router.put('/profile', async (req, res, next) => {
  const { username, phoneNumber, shippingAddress, businessName, businessAddress } = req.body;
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    if (username) {
      await connection.execute('UPDATE USERS SET username=? WHERE user_id=?', [username.trim(), req.user.userId]);
    }
    if (req.user.role === 'BUYER') {
      await connection.execute(
        `UPDATE BUYERS SET phone_number=COALESCE(?, phone_number), shipping_address=COALESCE(?, shipping_address)
         WHERE buyer_id=?`,
        [phoneNumber || null, shippingAddress || null, req.user.userId]
      );
    } else if (req.user.role === 'SELLER') {
      await connection.execute(
        `UPDATE SELLERS SET business_name=COALESCE(?, business_name), phone_number=COALESCE(?, phone_number),
         business_address=COALESCE(?, business_address) WHERE seller_id=?`,
        [businessName || null, phoneNumber || null, businessAddress || null, req.user.userId]
      );
    }
    await connection.execute(
      'INSERT INTO AUDIT_LOGS (user_id, action, entity_name, record_id) VALUES (?, ?, ?, ?) ',
      [req.user.userId, 'UPDATE_PROFILE', 'USERS', String(req.user.userId)]
    );
    await connection.commit();
    res.json({ success: true, message: 'Profile updated.' });
  } catch (error) { await connection.rollback(); next(error); }
  finally { connection.release(); }
});

module.exports = router;
