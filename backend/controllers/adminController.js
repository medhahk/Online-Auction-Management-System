const db = require('../config/database');

async function dashboard(req, res, next) {
  try {
    const [rows] = await db.execute(`
      SELECT
        (SELECT COUNT(*) FROM USERS) AS total_users,
        (SELECT COUNT(*) FROM BUYERS) AS total_buyers,
        (SELECT COUNT(*) FROM SELLERS) AS total_sellers,
        (SELECT COUNT(*) FROM PRODUCTS) AS total_products,
        (SELECT COUNT(*) FROM AUCTIONS WHERE status = 'ACTIVE') AS active_auctions,
        (SELECT COUNT(*) FROM AUCTIONS WHERE status = 'CLOSED') AS completed_auctions,
        (SELECT COUNT(*) FROM PAYMENTS WHERE payment_status = 'SUCCESSFUL') AS successful_payments,
        (SELECT COUNT(*) FROM PRODUCTS WHERE approval_status = 'PENDING') AS pending_approvals
    `);
    const [recent] = await db.execute(
      'SELECT * FROM AUDIT_LOGS ORDER BY action_timestamp DESC LIMIT 20'
    );
    res.json({ success: true, statistics: rows[0], recentActivity: recent });
  } catch (error) {
    next(error);
  }
}

async function users(req, res, next) {
  try {
    const [rows] = await db.execute(
      'SELECT user_id, username, email, role, account_status, created_at FROM USERS ORDER BY created_at DESC'
    );
    res.json({ success: true, users: rows });
  } catch (error) {
    next(error);
  }
}

async function updateUserStatus(req, res, next) {
  try {
    const { status } = req.body;
    if (!['ACTIVE','SUSPENDED','DEACTIVATED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid account status.' });
    }
    await db.execute('UPDATE USERS SET account_status = ? WHERE user_id = ?', [status, req.params.id]);
    res.json({ success: true, message: 'User status updated.' });
  } catch (error) {
    next(error);
  }
}

async function updateProductApproval(req, res, next) {
  try {
    const { status } = req.body;
    if (!['PENDING','APPROVED','REJECTED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid approval status.' });
    }
    await db.execute('UPDATE PRODUCTS SET approval_status = ? WHERE product_id = ?', [status, req.params.id]);
    res.json({ success: true, message: 'Product approval updated.' });
  } catch (error) {
    next(error);
  }
}

async function pendingProducts(req, res, next) {
  try {
    const [rows] = await db.execute(
      `SELECT p.*, c.category_name, s.business_name
       FROM PRODUCTS p
       JOIN CATEGORIES c ON c.category_id=p.category_id
       JOIN SELLERS s ON s.seller_id=p.seller_id
       ORDER BY p.created_at DESC`
    );
    res.json({ success: true, products: rows });
  } catch (error) { next(error); }
}

async function allAuctions(req, res, next) {
  try {
    const [rows] = await db.execute(
      `SELECT a.*, p.product_name, s.business_name
       FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id
       JOIN SELLERS s ON s.seller_id=p.seller_id
       ORDER BY a.created_at DESC`
    );
    res.json({ success: true, auctions: rows });
  } catch (error) { next(error); }
}

async function payments(req, res, next) {
  try {
    const [rows] = await db.execute(
      `SELECT pay.*, u.username AS buyer_name, p.product_name
       FROM PAYMENTS pay JOIN USERS u ON u.user_id=pay.buyer_id
       JOIN AUCTIONS a ON a.auction_id=pay.auction_id
       JOIN PRODUCTS p ON p.product_id=a.product_id
       ORDER BY pay.payment_id DESC`
    );
    res.json({ success: true, payments: rows });
  } catch (error) { next(error); }
}

async function reports(req, res, next) {
  try {
    const [monthly] = await db.execute(
      `SELECT DATE_FORMAT(created_at,'%Y-%m') AS month, COUNT(*) AS auctions
       FROM AUCTIONS GROUP BY DATE_FORMAT(created_at,'%Y-%m') ORDER BY month`
    );
    const [topBuyers] = await db.execute(
      `SELECT u.username, COUNT(*) AS bid_count
       FROM USERS u JOIN BIDS b ON b.buyer_id=u.user_id
       GROUP BY u.user_id,u.username ORDER BY bid_count DESC LIMIT 10`
    );
    const [paymentSummary] = await db.execute(
      `SELECT payment_status, COUNT(*) AS total, COALESCE(SUM(amount),0) AS amount
       FROM PAYMENTS GROUP BY payment_status`
    );
    res.json({ success: true, reports: { monthly, topBuyers, paymentSummary } });
  } catch (error) { next(error); }
}

async function categories(req, res, next) {
  try {
    const [rows] = await db.execute('SELECT * FROM CATEGORIES ORDER BY category_name');
    res.json({ success:true, categories:rows });
  } catch (error) { next(error); }
}

async function createCategory(req, res, next) {
  const { categoryName, description } = req.body;
  if (!categoryName) return res.status(400).json({ success:false, message:'Category name is required.' });
  try {
    const [result] = await db.execute('INSERT INTO CATEGORIES (category_name,description) VALUES (?,?)', [categoryName.trim(), description || null]);
    res.status(201).json({ success:true, categoryId:result.insertId });
  } catch (error) { next(error); }
}

async function updateCategory(req, res, next) {
  const { categoryName, description } = req.body;
  if (!categoryName) return res.status(400).json({ success:false, message:'Category name is required.' });
  try {
    await db.execute('UPDATE CATEGORIES SET category_name=?, description=? WHERE category_id=?', [categoryName.trim(), description || null, req.params.id]);
    res.json({ success:true, message:'Category updated.' });
  } catch (error) { next(error); }
}

async function deleteCategory(req, res, next) {
  try {
    const [products] = await db.execute('SELECT 1 FROM PRODUCTS WHERE category_id=? LIMIT 1', [req.params.id]);
    if (products.length) return res.status(400).json({ success:false, message:'Category is in use and cannot be deleted.' });
    await db.execute('DELETE FROM CATEGORIES WHERE category_id=?', [req.params.id]);
    res.json({ success:true, message:'Category deleted.' });
  } catch (error) { next(error); }
}

module.exports = { dashboard, users, updateUserStatus, updateProductApproval, pendingProducts, allAuctions, payments, reports, categories, createCategory, updateCategory, deleteCategory };
