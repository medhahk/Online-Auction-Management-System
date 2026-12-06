const db = require('../config/database');

async function myNotifications(req, res, next) {
  try {
    const [rows] = await db.execute(
      'SELECT * FROM NOTIFICATIONS WHERE user_id = ? ORDER BY created_at DESC LIMIT 100',
      [req.user.userId]
    );
    res.json({ success: true, notifications: rows });
  } catch (error) {
    next(error);
  }
}

async function markRead(req, res, next) {
  try {
    await db.execute(
      'UPDATE NOTIFICATIONS SET read_status = TRUE WHERE notification_id = ? AND user_id = ?',
      [req.params.id, req.user.userId]
    );
    res.json({ success: true, message: 'Notification marked as read.' });
  } catch (error) {
    next(error);
  }
}

async function markAllRead(req, res, next) {
  try {
    await db.execute(
      'UPDATE NOTIFICATIONS SET read_status=TRUE WHERE user_id=?',
      [req.user.userId]
    );
    res.json({ success:true, message:'All notifications marked as read.' });
  } catch (error) {
    next(error);
  }
}

module.exports = { myNotifications, markRead, markAllRead };
