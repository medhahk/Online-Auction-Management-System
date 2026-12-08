const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../config/database');

async function register(req, res, next) {
  const { username, email, password, role, phoneNumber, shippingAddress, businessName, businessAddress } = req.body;
  if (!username || !email || !password || !['BUYER', 'SELLER'].includes(role)) {
    return res.status(400).json({ success: false, message: 'Username, email, password, and a valid role are required.' });
  }
  if (String(password).length < 8) {
    return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [existing] = await connection.execute('SELECT user_id FROM USERS WHERE email = ?', [email.trim().toLowerCase()]);
    if (existing.length) {
      await connection.rollback();
      return res.status(409).json({ success: false, message: 'Email is already registered.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const [result] = await connection.execute(
      'INSERT INTO USERS (username, email, password_hash, role, account_status) VALUES (?, ?, ?, ?, ?)',
      [username.trim(), email.trim().toLowerCase(), passwordHash, role, 'ACTIVE']
    );
    const userId = result.insertId;
    if (role === 'BUYER') {
      await connection.execute(
        'INSERT INTO BUYERS (buyer_id, phone_number, shipping_address) VALUES (?, ?, ?)',
        [userId, phoneNumber || null, shippingAddress || null]
      );
    } else {
      await connection.execute(
        'INSERT INTO SELLERS (seller_id, business_name, phone_number, business_address, verification_status) VALUES (?, ?, ?, ?, ?)',
        [userId, businessName || null, phoneNumber || null, businessAddress || null, 'PENDING']
      );
    }
    await connection.execute(
      'INSERT INTO AUDIT_LOGS (user_id, action, entity_name, record_id) VALUES (?, ?, ?, ?)',
      [userId, 'REGISTER', 'USERS', String(userId)]
    );
    await connection.commit();
    return res.status(201).json({ success: true, message: 'Registration successful.', userId });
  } catch (error) {
    await connection.rollback();
    return next(error);
  } finally {
    connection.release();
  }
}

async function login(req, res, next) {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Email and password are required.' });
  }
  try {
    const [rows] = await db.execute(
      'SELECT user_id, username, email, password_hash, role, account_status FROM USERS WHERE email = ?',
      [email.trim().toLowerCase()]
    );
    if (!rows.length) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }
    const user = rows[0];
    if (user.account_status !== 'ACTIVE') {
      return res.status(403).json({ success: false, message: 'This account is not active.' });
    }
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }
    const token = jwt.sign(
      { userId: user.user_id, role: user.role, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '2h' }
    );
    await db.execute(
      'INSERT INTO AUDIT_LOGS (user_id, action, entity_name, record_id) VALUES (?, ?, ?, ?)',
      [user.user_id, 'LOGIN', 'USERS', String(user.user_id)]
    );
    return res.json({
      success: true,
      token,
      user: { userId: user.user_id, username: user.username, email: user.email, role: user.role }
    });
  } catch (error) {
    return next(error);
  }
}

async function logout(req, res) {
  await db.execute(
    'INSERT INTO AUDIT_LOGS (user_id, action, entity_name, record_id) VALUES (?, ?, ?, ?) ',
    [req.user.userId, 'LOGOUT', 'USERS', String(req.user.userId)]
  );
  return res.json({ success: true, message: 'Logged out successfully.' });
}

async function profile(req, res, next) {
  try {
    const [rows] = await db.execute(
      `SELECT u.user_id, u.username, u.email, u.role, u.account_status,
              b.phone_number, b.shipping_address,
              s.business_name, s.phone_number AS seller_phone, s.business_address, s.verification_status
       FROM USERS u
       LEFT JOIN BUYERS b ON b.buyer_id = u.user_id
       LEFT JOIN SELLERS s ON s.seller_id = u.user_id
       WHERE u.user_id = ?`,
      [req.user.userId]
    );
    return res.json({ success: true, profile: rows[0] || null });
  } catch (error) {
    return next(error);
  }
}

async function changePassword(req, res, next) {
  const { currentPassword, newPassword } = req.body;
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || !currentPassword || !newPassword) {
    return res.status(400).json({ success: false, message: 'Current and new passwords are required.' });
  }
  if (newPassword.length < 8) {
    return res.status(400).json({ success: false, message: 'New password must be at least 8 characters.' });
  }
  if (Buffer.byteLength(newPassword, 'utf8') > 72) {
    return res.status(400).json({ success: false, message: 'New password must not exceed 72 UTF-8 bytes.' });
  }

  let connection;
  let transactionStarted = false;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [rows] = await connection.execute(
      'SELECT password_hash FROM USERS WHERE user_id = ? FOR UPDATE',
      [req.user.userId]
    );
    if (!rows.length || !(await bcrypt.compare(currentPassword, rows[0].password_hash))) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await connection.execute(
      'UPDATE USERS SET password_hash = ? WHERE user_id = ?',
      [passwordHash, req.user.userId]
    );
    await connection.execute(
      'INSERT INTO AUDIT_LOGS (user_id, action, entity_name, record_id) VALUES (?, ?, ?, ?)',
      [req.user.userId, 'CHANGE_PASSWORD', 'USERS', String(req.user.userId)]
    );
    await connection.commit();
    transactionStarted = false;
    return res.json({ success: true, message: 'Password changed successfully.' });
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        return next(rollbackError);
      }
    }
    return next(error);
  } finally {
    if (connection) connection.release();
  }
}

module.exports = { register, login, logout, profile, changePassword };
