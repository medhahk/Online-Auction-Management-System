const db = require('../config/database');

async function listProducts(req, res, next) {
  try {
    const { category, search } = req.query;
    const where = ['p.approval_status = ?'];
    const params = ['APPROVED'];
    if (category) {
      where.push('p.category_id = ?');
      params.push(category);
    }
    if (search) {
      where.push('p.product_name LIKE ?');
      params.push(`%${search}%`);
    }
    const [rows] = await db.execute(
      `SELECT p.*, c.category_name, s.business_name
       FROM PRODUCTS p
       JOIN CATEGORIES c ON c.category_id = p.category_id
       JOIN SELLERS s ON s.seller_id = p.seller_id
       WHERE ${where.join(' AND ')}
       ORDER BY p.created_at DESC`,
      params
    );
    res.json({ success: true, products: rows });
  } catch (error) {
    next(error);
  }
}

async function createProduct(req, res, next) {
  const { categoryId, productName, description, productCondition, startingPrice } = req.body;
  if (!categoryId || !productName || !productCondition || startingPrice === undefined) {
    return res.status(400).json({ success: false, message: 'Category, name, condition, and starting price are required.' });
  }
  try {
    const [result] = await db.execute(
      `INSERT INTO PRODUCTS
       (seller_id, category_id, product_name, description, product_condition, starting_price, image_url, approval_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING')`,
      [req.user.userId, categoryId, productName.trim(), description || null, productCondition, startingPrice, req.file ? `/uploads/${req.file.filename}` : null]
    );
    res.status(201).json({ success: true, message: 'Product submitted for approval.', productId: result.insertId });
  } catch (error) {
    next(error);
  }
}

async function myProducts(req, res, next) {
  try {
    const [rows] = await db.execute(
      'SELECT p.*, c.category_name FROM PRODUCTS p JOIN CATEGORIES c ON c.category_id = p.category_id WHERE p.seller_id = ? ORDER BY p.created_at DESC',
      [req.user.userId]
    );
    res.json({ success: true, products: rows });
  } catch (error) {
    next(error);
  }
}

async function categories(_req, res, next) {
  try {
    const [rows] = await db.execute('SELECT * FROM CATEGORIES ORDER BY category_name');
    res.json({ success: true, categories: rows });
  } catch (error) {
    next(error);
  }
}

async function productDetails(req, res, next) {
  try {
    const [rows] = await db.execute(
      `SELECT p.*, c.category_name, s.business_name
       FROM PRODUCTS p
       JOIN CATEGORIES c ON c.category_id=p.category_id
       JOIN SELLERS s ON s.seller_id=p.seller_id
       WHERE p.product_id=?`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ success:false, message:'Product not found.' });
    res.json({ success:true, product:rows[0] });
  } catch (error) { next(error); }
}

async function updateProduct(req, res, next) {
  const { categoryId, productName, description, productCondition, startingPrice } = req.body;
  try {
    const [owned] = await db.execute('SELECT product_id, approval_status FROM PRODUCTS WHERE product_id=? AND seller_id=?', [req.params.id, req.user.userId]);
    if (!owned.length) return res.status(404).json({ success:false, message:'Product not found for this seller.' });
    if (owned[0].approval_status === 'APPROVED') return res.status(400).json({ success:false, message:'Approved products cannot be edited.' });
    await db.execute(
      `UPDATE PRODUCTS SET category_id=COALESCE(?,category_id), product_name=COALESCE(?,product_name),
       description=COALESCE(?,description), product_condition=COALESCE(?,product_condition),
       starting_price=COALESCE(?,starting_price), image_url=COALESCE(?,image_url)
       WHERE product_id=? AND seller_id=?`,
      [categoryId || null, productName || null, description ?? null, productCondition || null,
       startingPrice === undefined ? null : startingPrice, req.file ? `/uploads/${req.file.filename}` : null,
       req.params.id, req.user.userId]
    );
    res.json({ success:true, message:'Product updated.' });
  } catch (error) { next(error); }
}

async function deleteProduct(req, res, next) {
  try {
    const [owned] = await db.execute(
      `SELECT p.product_id FROM PRODUCTS p
       LEFT JOIN AUCTIONS a ON a.product_id=p.product_id
       WHERE p.product_id=? AND p.seller_id=? AND p.approval_status IN ('PENDING','REJECTED') AND a.auction_id IS NULL`,
      [req.params.id, req.user.userId]
    );
    if (!owned.length) return res.status(400).json({ success:false, message:'Product is not eligible for deletion.' });
    await db.execute('DELETE FROM PRODUCTS WHERE product_id=?', [req.params.id]);
    res.json({ success:true, message:'Product deleted.' });
  } catch (error) { next(error); }
}

module.exports = { listProducts, createProduct, myProducts, categories, productDetails, updateProduct, deleteProduct };
