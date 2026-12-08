const db = require('../config/database');

const MAX_PAGE_SIZE = 100;
const MAX_AUCTION_DAYS = 30;

function parseId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function pagination(query) {
  const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 25, 1), MAX_PAGE_SIZE);
  const offset = Math.max(Number.parseInt(query.offset, 10) || 0, 0);
  return { limit, offset };
}

function hasUnexpectedFields(body, allowed) {
  return Object.keys(body || {}).some(field => !allowed.includes(field));
}

function validDate(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

function validMoney(value, { allowZero = false } = {}) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(value.trim()))) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || (allowZero ? number < 0 : number <= 0) || number > 9999999999.99) return null;
  return number;
}

async function audit(connection, userId, action, entity, recordId) {
  await connection.execute(
    'INSERT INTO AUDIT_LOGS (user_id, action, entity_name, record_id) VALUES (?, ?, ?, ?)',
    [userId, action, entity, String(recordId)]
  );
}

async function dashboard(req, res, next) {
  const sellerId = req.user.userId;
  try {
    const [stats] = await db.execute(
      `SELECT
        (SELECT COUNT(*) FROM PRODUCTS WHERE seller_id=?) AS total_products,
        (SELECT COUNT(*) FROM PRODUCTS WHERE seller_id=? AND approval_status='APPROVED') AS published_products,
        (SELECT COUNT(*) FROM PRODUCTS WHERE seller_id=? AND approval_status='PENDING') AS draft_products,
        (SELECT COUNT(*) FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id WHERE p.seller_id=? AND a.status='ACTIVE') AS active_auctions,
        (SELECT COUNT(*) FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id WHERE p.seller_id=? AND a.status='UPCOMING') AS upcoming_auctions,
        (SELECT COUNT(*) FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id WHERE p.seller_id=? AND a.status='CLOSED') AS completed_auctions,
        (SELECT COUNT(*) FROM BIDS b JOIN AUCTIONS a ON a.auction_id=b.auction_id JOIN PRODUCTS p ON p.product_id=a.product_id WHERE p.seller_id=?) AS total_bids,
        (SELECT COUNT(*) FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id WHERE p.seller_id=? AND a.status='CLOSED' AND a.winner_bid_id IS NOT NULL) AS successful_sales,
        (SELECT COUNT(*) FROM PAYMENTS pay JOIN AUCTIONS a ON a.auction_id=pay.auction_id JOIN PRODUCTS p ON p.product_id=a.product_id WHERE p.seller_id=? AND pay.payment_status='PENDING') AS pending_payments,
        (SELECT COUNT(*) FROM PAYMENTS pay JOIN AUCTIONS a ON a.auction_id=pay.auction_id JOIN PRODUCTS p ON p.product_id=a.product_id WHERE p.seller_id=? AND pay.payment_status='SUCCESSFUL') AS successful_payments,
        (SELECT COALESCE(SUM(b.bid_amount),0) FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id JOIN BIDS b ON b.bid_id=a.winner_bid_id WHERE p.seller_id=?) AS winning_bid_value`,
      Array(11).fill(sellerId)
    );
    const [products, auctions, bids, orders, notifications] = await Promise.all([
      db.execute(
        `SELECT p.product_id,p.product_name,p.image_url,p.approval_status,p.created_at,c.category_name
         FROM PRODUCTS p JOIN CATEGORIES c ON c.category_id=p.category_id
         WHERE p.seller_id=? ORDER BY p.created_at DESC LIMIT 5`,
        [sellerId]
      ),
      db.execute(
        `SELECT a.auction_id,a.status,a.start_time,a.end_time,a.current_highest_bid,p.product_name,p.image_url,
                (SELECT COUNT(*) FROM BIDS b WHERE b.auction_id=a.auction_id) AS bid_count
         FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id
         WHERE p.seller_id=? AND a.status IN ('ACTIVE','UPCOMING') ORDER BY a.end_time ASC LIMIT 5`,
        [sellerId]
      ),
      db.execute(
        `SELECT b.bid_id,b.bid_amount,b.bid_time,a.auction_id,p.product_name,
                CONCAT(LEFT(u.username,1),'***') AS bidder_display
         FROM BIDS b JOIN AUCTIONS a ON a.auction_id=b.auction_id
         JOIN PRODUCTS p ON p.product_id=a.product_id JOIN USERS u ON u.user_id=b.buyer_id
         WHERE p.seller_id=? ORDER BY b.bid_time DESC LIMIT 5`,
        [sellerId]
      ),
      db.execute(
        `SELECT pay.payment_id,pay.auction_id,pay.amount,pay.payment_status,pay.fulfillment_status,
                pay.payment_date,p.product_name
         FROM PAYMENTS pay JOIN AUCTIONS a ON a.auction_id=pay.auction_id
         JOIN PRODUCTS p ON p.product_id=a.product_id
         WHERE p.seller_id=? ORDER BY pay.payment_id DESC LIMIT 5`,
        [sellerId]
      ),
      db.execute(
        `SELECT notification_id,message,notification_type,read_status,created_at,related_auction_id,related_payment_id
         FROM NOTIFICATIONS WHERE user_id=? ORDER BY created_at DESC LIMIT 5`,
        [sellerId]
      )
    ]);
    res.json({
      success: true,
      statistics: stats[0],
      recentProducts: products[0],
      activeAuctions: auctions[0],
      recentBids: bids[0],
      recentOrders: orders[0],
      notifications: notifications[0]
    });
  } catch (error) {
    next(error);
  }
}

async function listProducts(req, res, next) {
  const { limit, offset } = pagination(req.query);
  const clauses = ['p.seller_id=?'];
  const params = [req.user.userId];
  if (req.query.status && ['PENDING', 'APPROVED', 'REJECTED'].includes(req.query.status.toUpperCase())) {
    clauses.push('p.approval_status=?');
    params.push(req.query.status.toUpperCase());
  }
  if (req.query.search) {
    clauses.push('(p.product_name LIKE ? OR p.description LIKE ?)');
    params.push(`%${req.query.search}%`, `%${req.query.search}%`);
  }
  try {
    const [counts] = await db.execute(
      `SELECT COUNT(*) AS total FROM PRODUCTS p WHERE ${clauses.join(' AND ')}`,
      params
    );
    const [products] = await db.execute(
      `SELECT p.product_id,p.product_name,p.description,p.product_condition,p.brand,p.model,p.specifications,
              p.starting_price,p.image_url,p.approval_status,p.created_at,c.category_name,c.category_id,
              a.auction_id,a.status AS auction_status,a.current_highest_bid,a.start_time,a.end_time,
              (SELECT COUNT(*) FROM BIDS b WHERE b.auction_id=a.auction_id) AS bid_count
       FROM PRODUCTS p JOIN CATEGORIES c ON c.category_id=p.category_id
       LEFT JOIN AUCTIONS a ON a.product_id=p.product_id
       WHERE ${clauses.join(' AND ')} ORDER BY p.created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({ success: true, products, pagination: { total: counts[0].total, limit, offset } });
  } catch (error) {
    next(error);
  }
}

async function createProduct(req, res, next) {
  if (hasUnexpectedFields(req.body, [
    'categoryId', 'productName', 'description', 'productCondition',
    'startingPrice', 'brand', 'model', 'specifications'
  ])) {
    return res.status(400).json({ success: false, message: 'Product contains unsupported fields.' });
  }
  const { categoryId, productName, description, productCondition, startingPrice, brand, model, specifications } = req.body;
  const category = parseId(categoryId);
  const price = validMoney(startingPrice, { allowZero: true });
  const optionalText = [description, brand, model, specifications];
  if (!category || typeof productName !== 'string' || !productName.trim() || productName.trim().length > 200 ||
      typeof productCondition !== 'string' || !productCondition.trim() || productCondition.trim().length > 100 ||
      price === null || optionalText.some(value => value !== undefined && value !== null && typeof value !== 'string')) {
    return res.status(400).json({ success: false, message: 'Provide a valid category, product name, condition, and non-negative starting price.' });
  }
  let connection;
  let transactionStarted = false;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [categories] = await connection.execute('SELECT category_id FROM CATEGORIES WHERE category_id=?', [category]);
    if (!categories.length) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(400).json({ success: false, message: 'Select an existing category.' });
    }
    const [result] = await connection.execute(
      `INSERT INTO PRODUCTS
       (seller_id,category_id,product_name,description,product_condition,brand,model,specifications,
        starting_price,image_url,approval_status)
       VALUES (?,?,?,?,?,?,?,?,?,?, 'PENDING')`,
      [
        req.user.userId, category, productName.trim(), description?.trim() || null,
        productCondition.trim(), brand?.trim() || null, model?.trim() || null,
        specifications?.trim() || null, price, req.file ? `/uploads/${req.file.filename}` : null
      ]
    );
    await audit(connection, req.user.userId, 'SELLER_CREATE_PRODUCT', 'PRODUCTS', result.insertId);
    await connection.commit();
    transactionStarted = false;
    res.status(201).json({ success: true, message: 'Product submitted for approval.', productId: result.insertId });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    next(error);
  } finally {
    if (connection) connection.release();
  }
}

async function eligibleProducts(req, res, next) {
  try {
    const [products] = await db.execute(
      `SELECT p.product_id,p.product_name,p.image_url,p.product_condition,p.starting_price,c.category_name
       FROM PRODUCTS p JOIN CATEGORIES c ON c.category_id=p.category_id
       LEFT JOIN AUCTIONS a ON a.product_id=p.product_id
       WHERE p.seller_id=? AND p.approval_status='APPROVED' AND a.auction_id IS NULL
       ORDER BY p.product_name`,
      [req.user.userId]
    );
    res.json({ success: true, products });
  } catch (error) {
    next(error);
  }
}

async function getProduct(req, res, next) {
  const productId = parseId(req.params.id);
  if (!productId) return res.status(400).json({ success: false, message: 'Invalid product ID.' });
  try {
    const [rows] = await db.execute(
      `SELECT p.*,c.category_name,a.auction_id,a.status AS auction_status
       FROM PRODUCTS p JOIN CATEGORIES c ON c.category_id=p.category_id
       LEFT JOIN AUCTIONS a ON a.product_id=p.product_id
       WHERE p.product_id=? AND p.seller_id=?`,
      [productId, req.user.userId]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Product not found.' });
    res.json({ success: true, product: rows[0] });
  } catch (error) {
    next(error);
  }
}

async function updateProduct(req, res, next) {
  const productId = parseId(req.params.id);
  if (!productId) return res.status(400).json({ success: false, message: 'Invalid product ID.' });
  if (hasUnexpectedFields(req.body, [
    'categoryId', 'productName', 'description', 'productCondition',
    'startingPrice', 'brand', 'model', 'specifications'
  ])) {
    return res.status(400).json({ success: false, message: 'Product contains unsupported fields.' });
  }
  const { categoryId, productName, description, productCondition, brand, model, specifications, startingPrice } = req.body;
  if (productName !== undefined && (typeof productName !== 'string' || !productName.trim() || productName.trim().length > 200)) {
    return res.status(400).json({ success: false, message: 'Product name must be between 1 and 200 characters.' });
  }
  if (productCondition !== undefined && (typeof productCondition !== 'string' || !productCondition.trim() || productCondition.trim().length > 100)) {
    return res.status(400).json({ success: false, message: 'Condition must be between 1 and 100 characters.' });
  }
  const price = startingPrice === undefined ? undefined : validMoney(startingPrice, { allowZero: true });
  if (startingPrice !== undefined && price === null) {
    return res.status(400).json({ success: false, message: 'Starting price must be a non-negative number.' });
  }
  if ([description, brand, model, specifications].some(value => value !== undefined && value !== null && typeof value !== 'string')) {
    return res.status(400).json({ success: false, message: 'Description, brand, model, and specifications must be text.' });
  }
  let connection;
  let transactionStarted = false;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [owned] = await connection.execute(
      `SELECT p.product_id,p.approval_status,a.auction_id,a.status AS auction_status
       FROM PRODUCTS p LEFT JOIN AUCTIONS a ON a.product_id=p.product_id
       WHERE p.product_id=? AND p.seller_id=? FOR UPDATE`,
      [productId, req.user.userId]
    );
    if (!owned.length) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ success: false, message: 'Product not found.' });
    }
    if (owned[0].auction_id || owned[0].approval_status === 'APPROVED') {
      await connection.rollback();
      transactionStarted = false;
      return res.status(409).json({ success: false, message: 'Approved or auction-linked products cannot be edited.' });
    }
    if (categoryId !== undefined) {
      const category = parseId(categoryId);
      if (!category) {
        await connection.rollback();
        transactionStarted = false;
        return res.status(400).json({ success: false, message: 'Select a valid category.' });
      }
      const [categories] = await connection.execute('SELECT category_id FROM CATEGORIES WHERE category_id=?', [category]);
      if (!categories.length) {
        await connection.rollback();
        transactionStarted = false;
        return res.status(400).json({ success: false, message: 'Select an existing category.' });
      }
    }

    const fields = [];
    const params = [];
    const updates = {
      category_id: categoryId === undefined ? undefined : parseId(categoryId),
      product_name: productName === undefined ? undefined : productName.trim(),
      description: description === undefined ? undefined : (description.trim() || null),
      product_condition: productCondition === undefined ? undefined : productCondition.trim(),
      starting_price: price,
      brand: brand === undefined ? undefined : (brand.trim() || null),
      model: model === undefined ? undefined : (model.trim() || null),
      specifications: specifications === undefined ? undefined : (specifications.trim() || null),
      image_url: req.file ? `/uploads/${req.file.filename}` : undefined
    };
    for (const [column, value] of Object.entries(updates)) {
      if (value !== undefined) {
        fields.push(`${column}=?`);
        params.push(value);
      }
    }
    if (!fields.length) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(400).json({ success: false, message: 'No product changes were supplied.' });
    }
    await connection.execute(
      `UPDATE PRODUCTS SET ${fields.join(',')} WHERE product_id=? AND seller_id=?`,
      [...params, productId, req.user.userId]
    );
    await audit(connection, req.user.userId, 'SELLER_UPDATE_PRODUCT', 'PRODUCTS', productId);
    await connection.commit();
    transactionStarted = false;
    res.json({ success: true, message: 'Product updated. It remains subject to approval.' });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    next(error);
  } finally {
    if (connection) connection.release();
  }
}

async function deleteProduct(req, res, next) {
  const productId = parseId(req.params.id);
  if (!productId) return res.status(400).json({ success: false, message: 'Invalid product ID.' });
  let connection;
  let transactionStarted = false;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [rows] = await connection.execute(
      `SELECT p.product_id,p.approval_status
       FROM PRODUCTS p WHERE p.product_id=? AND p.seller_id=? FOR UPDATE`,
      [productId, req.user.userId]
    );
    if (!rows.length) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ success: false, message: 'Product not found.' });
    }
    const [auctions] = await connection.execute('SELECT auction_id FROM AUCTIONS WHERE product_id=?', [productId]);
    if (rows[0].approval_status === 'APPROVED' || auctions.length) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(409).json({ success: false, message: 'Approved products or products with auction history cannot be deleted.' });
    }
    await connection.execute('DELETE FROM PRODUCTS WHERE product_id=? AND seller_id=?', [productId, req.user.userId]);
    await audit(connection, req.user.userId, 'SELLER_DELETE_PRODUCT', 'PRODUCTS', productId);
    await connection.commit();
    transactionStarted = false;
    res.json({ success: true, message: 'Product deleted.' });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    next(error);
  } finally {
    if (connection) connection.release();
  }
}

async function listAuctions(req, res, next) {
  const { limit, offset } = pagination(req.query);
  const clauses = ['p.seller_id=?'];
  const params = [req.user.userId];
  const status = String(req.query.status || '').toUpperCase();
  if (status === 'LIVE') clauses.push("a.status='ACTIVE'");
  else if (['UPCOMING', 'ACTIVE', 'CLOSED', 'CANCELLED'].includes(status)) {
    clauses.push('a.status=?');
    params.push(status);
  }
  if (status === 'UNSOLD') clauses.push("a.status='CLOSED' AND a.winner_bid_id IS NULL");
  if (req.query.search) {
    clauses.push('(p.product_name LIKE ? OR CAST(a.auction_id AS CHAR) LIKE ?)');
    params.push(`%${req.query.search}%`, `%${req.query.search}%`);
  }
  try {
    const [counts] = await db.execute(
      `SELECT COUNT(*) AS total FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id
       WHERE ${clauses.join(' AND ')}`,
      params
    );
    const [auctions] = await db.execute(
      `SELECT a.auction_id,a.product_id,a.start_time,a.end_time,a.minimum_bid_increment,
              a.current_highest_bid,a.winner_bid_id,a.status,p.product_name,p.image_url,p.starting_price,
              (SELECT COUNT(*) FROM BIDS b WHERE b.auction_id=a.auction_id) AS bid_count,
              CONCAT(LEFT(w.username,1),'***') AS winner_display,
              pay.payment_status
       FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id
       LEFT JOIN BIDS wb ON wb.bid_id=a.winner_bid_id
       LEFT JOIN USERS w ON w.user_id=wb.buyer_id
       LEFT JOIN PAYMENTS pay ON pay.auction_id=a.auction_id
       WHERE ${clauses.join(' AND ')} ORDER BY a.end_time DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({ success: true, auctions, pagination: { total: counts[0].total, limit, offset } });
  } catch (error) {
    next(error);
  }
}

async function createAuction(req, res, next) {
  if (hasUnexpectedFields(req.body, ['productId', 'startTime', 'endTime', 'minimumBidIncrement'])) {
    return res.status(400).json({ success: false, message: 'Auction contains unsupported fields.' });
  }
  const productId = parseId(req.body.productId);
  const start = validDate(req.body.startTime);
  const end = validDate(req.body.endTime);
  const increment = validMoney(req.body.minimumBidIncrement);
  if (!productId || !start || !end || increment === null) {
    return res.status(400).json({ success: false, message: 'Select a product, valid start/end dates, and a positive bid increment.' });
  }
  const now = new Date();
  const duration = end.getTime() - start.getTime();
  if (start < now || end <= start || duration < 5 * 60 * 1000 || duration > MAX_AUCTION_DAYS * 24 * 60 * 60 * 1000) {
    return res.status(400).json({ success: false, message: 'Schedule the auction in the future for a duration between 5 minutes and 30 days.' });
  }
  let connection;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    const [products] = await connection.execute(
      `SELECT p.product_id,p.starting_price FROM PRODUCTS p
       WHERE p.product_id=? AND p.seller_id=? AND p.approval_status='APPROVED' FOR UPDATE`,
      [productId, req.user.userId]
    );
    if (!products.length) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Approved product not found for this seller.' });
    }
    const [existing] = await connection.execute('SELECT auction_id FROM AUCTIONS WHERE product_id=?', [productId]);
    if (existing.length) {
      await connection.rollback();
      return res.status(409).json({ success: false, message: 'This product already has an auction.' });
    }
    const [result] = await connection.execute(
      `INSERT INTO AUCTIONS
       (product_id,start_time,end_time,minimum_bid_increment,current_highest_bid,status)
       VALUES (?,?,?,?,?,'UPCOMING')`,
      [productId, start, end, increment, products[0].starting_price]
    );
    await audit(connection, req.user.userId, 'SELLER_CREATE_AUCTION', 'AUCTIONS', result.insertId);
    await connection.commit();
    res.status(201).json({ success: true, auctionId: result.insertId, message: 'Auction scheduled.' });
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'This product already has an auction.' });
    }
    next(error);
  } finally {
    if (connection) connection.release();
  }
}

async function getAuction(req, res, next) {
  const auctionId = parseId(req.params.id);
  if (!auctionId) return res.status(400).json({ success: false, message: 'Invalid auction ID.' });
  try {
    const [rows] = await db.execute(
      `SELECT a.*,p.product_name,p.description,p.product_condition,p.image_url,p.starting_price,c.category_name
       FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id
       JOIN CATEGORIES c ON c.category_id=p.category_id
       WHERE a.auction_id=? AND p.seller_id=?`,
      [auctionId, req.user.userId]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Auction not found.' });
    res.json({ success: true, auction: rows[0] });
  } catch (error) {
    next(error);
  }
}

async function updateAuction(req, res, next) {
  const auctionId = parseId(req.params.id);
  if (!auctionId) return res.status(400).json({ success: false, message: 'Invalid auction ID.' });
  if (hasUnexpectedFields(req.body, ['startTime', 'endTime', 'minimumBidIncrement'])) {
    return res.status(400).json({ success: false, message: 'Only upcoming auction scheduling and bid increment can be edited.' });
  }
  const start = req.body.startTime === undefined ? undefined : validDate(req.body.startTime);
  const end = req.body.endTime === undefined ? undefined : validDate(req.body.endTime);
  const increment = req.body.minimumBidIncrement === undefined ? undefined : validMoney(req.body.minimumBidIncrement);
  if ((req.body.startTime !== undefined && !start) || (req.body.endTime !== undefined && !end) ||
      (req.body.minimumBidIncrement !== undefined && increment === null)) {
    return res.status(400).json({ success: false, message: 'Provide valid auction dates and a positive increment.' });
  }
  let connection;
  let transactionStarted = false;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [rows] = await connection.execute(
      `SELECT a.status,a.start_time,a.end_time,
              (SELECT COUNT(*) FROM BIDS b WHERE b.auction_id=a.auction_id) AS bid_count
       FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id
       WHERE a.auction_id=? AND p.seller_id=? FOR UPDATE`,
      [auctionId, req.user.userId]
    );
    if (!rows.length) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ success: false, message: 'Auction not found.' });
    }
    if (rows[0].status !== 'UPCOMING' || rows[0].bid_count) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(409).json({ success: false, message: 'Only upcoming auctions with no bids can be edited.' });
    }
    const nextStart = start || new Date(rows[0].start_time);
    const nextEnd = end || new Date(rows[0].end_time);
    const duration = nextEnd - nextStart;
    if (nextStart < new Date() || duration < 5 * 60 * 1000 || duration > MAX_AUCTION_DAYS * 24 * 60 * 60 * 1000) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(400).json({ success: false, message: 'Schedule the auction in the future for a duration between 5 minutes and 30 days.' });
    }
    await connection.execute(
      `UPDATE AUCTIONS SET start_time=?,end_time=?,minimum_bid_increment=COALESCE(?,minimum_bid_increment)
       WHERE auction_id=?`,
      [nextStart, nextEnd, increment ?? null, auctionId]
    );
    await audit(connection, req.user.userId, 'SELLER_UPDATE_AUCTION', 'AUCTIONS', auctionId);
    await connection.commit();
    transactionStarted = false;
    res.json({ success: true, message: 'Auction updated.' });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    next(error);
  } finally {
    if (connection) connection.release();
  }
}

async function cancelAuction(req, res, next) {
  const auctionId = parseId(req.params.id);
  if (!auctionId) return res.status(400).json({ success: false, message: 'Invalid auction ID.' });
  let connection;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      `SELECT a.status,(SELECT COUNT(*) FROM BIDS b WHERE b.auction_id=a.auction_id) AS bid_count
       FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id
       WHERE a.auction_id=? AND p.seller_id=? FOR UPDATE`,
      [auctionId, req.user.userId]
    );
    if (!rows.length) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Auction not found.' });
    }
    if (rows[0].status !== 'UPCOMING' || rows[0].bid_count) {
      await connection.rollback();
      return res.status(409).json({ success: false, message: 'Only upcoming auctions with no bids can be cancelled.' });
    }
    await connection.execute("UPDATE AUCTIONS SET status='CANCELLED' WHERE auction_id=?", [auctionId]);
    await audit(connection, req.user.userId, 'SELLER_CANCEL_AUCTION', 'AUCTIONS', auctionId);
    await connection.commit();
    res.json({ success: true, message: 'Auction cancelled.' });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    if (connection) connection.release();
  }
}

async function listLiveBids(req, res, next) {
  const { limit, offset } = pagination(req.query);
  const clauses = ['p.seller_id=?', "a.status='ACTIVE'"];
  const params = [req.user.userId];
  const auctionId = req.query.auctionId ? parseId(req.query.auctionId) : null;
  if (req.query.auctionId && !auctionId) return res.status(400).json({ success: false, message: 'Invalid auction ID.' });
  if (auctionId) {
    clauses.push('a.auction_id=?');
    params.push(auctionId);
  }
  try {
    const [counts] = await db.execute(
      `SELECT COUNT(*) AS total FROM BIDS b JOIN AUCTIONS a ON a.auction_id=b.auction_id
       JOIN PRODUCTS p ON p.product_id=a.product_id WHERE ${clauses.join(' AND ')}`,
      params
    );
    const [bids] = await db.execute(
      `SELECT b.bid_id,b.auction_id,b.bid_amount,b.bid_time,b.bid_status,p.product_name,
              a.current_highest_bid,a.end_time,CONCAT(LEFT(u.username,1),'***') AS bidder_display
       FROM BIDS b JOIN AUCTIONS a ON a.auction_id=b.auction_id
       JOIN PRODUCTS p ON p.product_id=a.product_id JOIN USERS u ON u.user_id=b.buyer_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY b.bid_amount DESC,b.bid_time DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({ success: true, bids, pagination: { total: counts[0].total, limit, offset } });
  } catch (error) {
    next(error);
  }
}

async function auctionBids(req, res, next) {
  const auctionId = parseId(req.params.id);
  if (!auctionId) return res.status(400).json({ success: false, message: 'Invalid auction ID.' });
  const { limit, offset } = pagination(req.query);
  try {
    const [owned] = await db.execute(
      `SELECT a.auction_id FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id
       WHERE a.auction_id=? AND p.seller_id=?`,
      [auctionId, req.user.userId]
    );
    if (!owned.length) return res.status(404).json({ success: false, message: 'Auction not found.' });
    const [counts] = await db.execute('SELECT COUNT(*) AS total FROM BIDS WHERE auction_id=?', [auctionId]);
    const [bids] = await db.execute(
      `SELECT b.bid_id,b.bid_amount,b.bid_time,b.bid_status,CONCAT(LEFT(u.username,1),'***') AS bidder_display
       FROM BIDS b JOIN USERS u ON u.user_id=b.buyer_id
       WHERE b.auction_id=? ORDER BY b.bid_amount DESC,b.bid_time ASC LIMIT ? OFFSET ?`,
      [auctionId, limit, offset]
    );
    res.json({ success: true, bids, pagination: { total: counts[0].total, limit, offset } });
  } catch (error) {
    next(error);
  }
}

async function results(req, res, next) {
  const { limit, offset } = pagination(req.query);
  try {
    const [counts] = await db.execute(
      `SELECT COUNT(*) AS total FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id
       WHERE p.seller_id=? AND a.status='CLOSED'`,
      [req.user.userId]
    );
    const [rows] = await db.execute(
      `SELECT a.auction_id,a.start_time,a.end_time,a.current_highest_bid,a.status,p.product_name,p.image_url,
              p.starting_price,wb.bid_amount AS winning_bid,CONCAT(LEFT(u.username,1),'***') AS winner_display,
              pay.payment_status,pay.fulfillment_status,pay.payment_date,
              (SELECT COUNT(*) FROM BIDS b WHERE b.auction_id=a.auction_id) AS bid_count
       FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id
       LEFT JOIN BIDS wb ON wb.bid_id=a.winner_bid_id LEFT JOIN USERS u ON u.user_id=wb.buyer_id
       LEFT JOIN PAYMENTS pay ON pay.auction_id=a.auction_id
       WHERE p.seller_id=? AND a.status='CLOSED'
       ORDER BY a.end_time DESC LIMIT ? OFFSET ?`,
      [req.user.userId, limit, offset]
    );
    res.json({ success: true, results: rows, pagination: { total: counts[0].total, limit, offset } });
  } catch (error) {
    next(error);
  }
}

const orderSelect = `SELECT pay.payment_id,pay.auction_id,pay.buyer_id,pay.amount,pay.payment_status,
                            pay.payment_method,pay.payment_date,pay.transaction_reference,pay.fulfillment_status,
                            p.product_name,p.image_url,a.end_time,CONCAT(LEFT(u.username,1),'***') AS buyer_display
                     FROM PAYMENTS pay JOIN AUCTIONS a ON a.auction_id=pay.auction_id
                     JOIN PRODUCTS p ON p.product_id=a.product_id JOIN USERS u ON u.user_id=pay.buyer_id`;

async function listOrders(req, res, next) {
  const { limit, offset } = pagination(req.query);
  const clauses = ['p.seller_id=?'];
  const params = [req.user.userId];
  if (req.query.status && ['PENDING', 'SUCCESSFUL', 'FAILED'].includes(req.query.status.toUpperCase())) {
    clauses.push('pay.payment_status=?');
    params.push(req.query.status.toUpperCase());
  }
  if (req.query.fulfillment && ['AWAITING_PAYMENT', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'].includes(req.query.fulfillment.toUpperCase())) {
    clauses.push('pay.fulfillment_status=?');
    params.push(req.query.fulfillment.toUpperCase());
  }
  try {
    const [counts] = await db.execute(
      `SELECT COUNT(*) AS total FROM PAYMENTS pay JOIN AUCTIONS a ON a.auction_id=pay.auction_id
       JOIN PRODUCTS p ON p.product_id=a.product_id WHERE ${clauses.join(' AND ')}`,
      params
    );
    const [orders] = await db.execute(
      `${orderSelect} WHERE ${clauses.join(' AND ')} ORDER BY pay.payment_id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({ success: true, orders, pagination: { total: counts[0].total, limit, offset } });
  } catch (error) {
    next(error);
  }
}

async function getOrder(req, res, next) {
  const paymentId = parseId(req.params.id);
  if (!paymentId) return res.status(400).json({ success: false, message: 'Invalid order ID.' });
  try {
    const [orders] = await db.execute(
      `${orderSelect} WHERE pay.payment_id=? AND p.seller_id=?`,
      [paymentId, req.user.userId]
    );
    if (!orders.length) return res.status(404).json({ success: false, message: 'Order not found.' });
    res.json({ success: true, order: orders[0] });
  } catch (error) {
    next(error);
  }
}

async function updateOrderStatus(req, res, next) {
  const paymentId = parseId(req.params.id);
  if (hasUnexpectedFields(req.body, ['status'])) {
    return res.status(400).json({ success: false, message: 'Order contains unsupported fields.' });
  }
  const nextStatus = String(req.body.status || '').toUpperCase();
  const transitions = { PAID: ['PROCESSING'], PROCESSING: ['SHIPPED'], SHIPPED: ['DELIVERED'], DELIVERED: [] };
  if (!paymentId || !Object.prototype.hasOwnProperty.call(transitions, nextStatus)) {
    return res.status(400).json({ success: false, message: 'A valid fulfillment status is required.' });
  }
  let connection;
  let transactionStarted = false;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [orders] = await connection.execute(
      `SELECT pay.payment_id,pay.auction_id,pay.fulfillment_status,pay.payment_status,pay.buyer_id
       FROM PAYMENTS pay JOIN AUCTIONS a ON a.auction_id=pay.auction_id
       JOIN PRODUCTS p ON p.product_id=a.product_id
       WHERE pay.payment_id=? AND p.seller_id=? FOR UPDATE`,
      [paymentId, req.user.userId]
    );
    if (!orders.length) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }
    const order = orders[0];
    if (order.payment_status !== 'SUCCESSFUL' || !transitions[order.fulfillment_status]?.includes(nextStatus)) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(409).json({ success: false, message: 'Order must be paid and fulfillment statuses must advance one step at a time.' });
    }
    await connection.execute('UPDATE PAYMENTS SET fulfillment_status=? WHERE payment_id=?', [nextStatus, paymentId]);
    await connection.execute(
      `INSERT INTO NOTIFICATIONS (user_id,message,notification_type,related_auction_id,related_payment_id)
       VALUES (?,?,'ORDER_STATUS',?,?)`,
      [order.buyer_id, `Your order for auction #${order.auction_id} is now ${nextStatus.toLowerCase()}.`, order.auction_id, paymentId]
    );
    await audit(connection, req.user.userId, 'SELLER_UPDATE_ORDER_STATUS', 'PAYMENTS', paymentId);
    await connection.commit();
    transactionStarted = false;
    res.json({ success: true, message: `Order marked ${nextStatus.toLowerCase()}.` });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    next(error);
  } finally {
    if (connection) connection.release();
  }
}

async function analytics(req, res, next) {
  let from = null;
  let to = null;
  if (req.query.from || req.query.to) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(req.query.from || '') ||
        !/^\d{4}-\d{2}-\d{2}$/.test(req.query.to || '')) {
      return res.status(400).json({ success: false, message: 'Provide both date filters in YYYY-MM-DD format.' });
    }
    from = new Date(`${req.query.from}T00:00:00.000Z`);
    to = new Date(`${req.query.to}T23:59:59.999Z`);
    if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) ||
        from.toISOString().slice(0, 10) !== req.query.from || to.toISOString().slice(0, 10) !== req.query.to || from > to) {
      return res.status(400).json({ success: false, message: 'Date range is invalid.' });
    }
  }
  const sellerId = req.user.userId;
  try {
    const [summary] = await db.execute(
      `SELECT
        (SELECT COUNT(*) FROM PRODUCTS WHERE seller_id=?) AS total_products,
        COUNT(a.auction_id) AS total_auctions,
        COALESCE(SUM(a.status='ACTIVE'),0) AS active_auctions,
        COALESCE(SUM(a.status='UPCOMING'),0) AS upcoming_auctions,
        COALESCE(SUM(a.status='CLOSED'),0) AS completed_auctions,
        COALESCE(SUM(a.status='CLOSED' AND a.winner_bid_id IS NOT NULL),0) AS sold_auctions,
        COALESCE(SUM(a.status='CLOSED' AND a.winner_bid_id IS NULL),0) AS unsold_auctions,
        COALESCE(SUM((SELECT COUNT(*) FROM BIDS b WHERE b.auction_id=a.auction_id)),0) AS total_bids,
        COALESCE(SUM((SELECT COUNT(*) FROM BIDS b WHERE b.auction_id=a.auction_id)) /
          NULLIF(COUNT(a.auction_id),0),0) AS average_bids,
        COALESCE(MAX(wb.bid_amount),0) AS highest_winning_bid,
        COALESCE(SUM(wb.bid_amount),0) AS total_winning_bid_value
       FROM PRODUCTS p LEFT JOIN AUCTIONS a ON a.product_id=p.product_id
         AND (? IS NULL OR a.created_at BETWEEN ? AND ?)
       LEFT JOIN BIDS wb ON wb.bid_id=a.winner_bid_id
       WHERE p.seller_id=?`,
      [sellerId, from, from, to, sellerId]
    );
    const [paymentSummary] = await db.execute(
      `SELECT pay.payment_status,COUNT(*) AS total,COALESCE(SUM(pay.amount),0) AS amount
       FROM PAYMENTS pay JOIN AUCTIONS a ON a.auction_id=pay.auction_id
       JOIN PRODUCTS p ON p.product_id=a.product_id
       WHERE p.seller_id=? AND (? IS NULL OR a.created_at BETWEEN ? AND ?)
       GROUP BY pay.payment_status`,
      [sellerId, from, from, to]
    );
    const [categories] = await db.execute(
      `SELECT c.category_name,COUNT(a.auction_id) AS auctions,
              SUM(a.status='CLOSED' AND a.winner_bid_id IS NOT NULL) AS sold
       FROM PRODUCTS p JOIN CATEGORIES c ON c.category_id=p.category_id
       LEFT JOIN AUCTIONS a ON a.product_id=p.product_id
         AND (? IS NULL OR a.created_at BETWEEN ? AND ?)
       WHERE p.seller_id=? GROUP BY c.category_id,c.category_name ORDER BY auctions DESC`,
      [from, from, to, sellerId]
    );
    const [monthly] = await db.execute(
      `SELECT DATE_FORMAT(a.created_at,'%Y-%m') AS month,COUNT(*) AS auctions,
              COALESCE(SUM(wb.bid_amount),0) AS winning_value,
              SUM((SELECT COUNT(*) FROM BIDS b WHERE b.auction_id=a.auction_id)) AS bid_count
       FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id
       LEFT JOIN BIDS wb ON wb.bid_id=a.winner_bid_id
       WHERE p.seller_id=? AND (? IS NULL OR a.created_at BETWEEN ? AND ?)
       GROUP BY DATE_FORMAT(a.created_at,'%Y-%m') ORDER BY month`,
      [sellerId, from, from, to]
    );
    res.json({ success: true, summary: summary[0], paymentSummary, categories, monthly });
  } catch (error) {
    next(error);
  }
}

async function getStoreProfile(req, res, next) {
  try {
    const [rows] = await db.execute(
      `SELECT s.seller_id,s.business_name,s.store_description,s.logo_url,s.phone_number,
              s.business_address,s.verification_status,u.username,u.email
       FROM SELLERS s JOIN USERS u ON u.user_id=s.seller_id WHERE s.seller_id=?`,
      [req.user.userId]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Store profile not found.' });
    res.json({ success: true, store: rows[0] });
  } catch (error) {
    next(error);
  }
}

async function updateStoreProfile(req, res, next) {
  if (hasUnexpectedFields(req.body, ['businessName', 'storeDescription', 'phoneNumber', 'businessAddress'])) {
    return res.status(400).json({ success: false, message: 'Store profile contains unsupported fields.' });
  }
  const { businessName, storeDescription, phoneNumber, businessAddress } = req.body;
  if (businessName !== undefined && (typeof businessName !== 'string' || businessName.trim().length > 200)) {
    return res.status(400).json({ success: false, message: 'Store name must be 200 characters or fewer.' });
  }
  if (phoneNumber !== undefined && (typeof phoneNumber !== 'string' || phoneNumber.trim().length > 30)) {
    return res.status(400).json({ success: false, message: 'Phone number must be 30 characters or fewer.' });
  }
  if (businessAddress !== undefined && (typeof businessAddress !== 'string' || businessAddress.trim().length > 500)) {
    return res.status(400).json({ success: false, message: 'Store address must be 500 characters or fewer.' });
  }
  if (storeDescription !== undefined && (typeof storeDescription !== 'string' || storeDescription.length > 10000)) {
    return res.status(400).json({ success: false, message: 'Store description must be 10,000 characters or fewer.' });
  }
  let connection;
  let transactionStarted = false;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const fields = [];
    const values = [];
    const updates = {
      business_name: businessName === undefined ? undefined : businessName.trim() || null,
      store_description: storeDescription === undefined ? undefined : storeDescription.trim() || null,
      phone_number: phoneNumber === undefined ? undefined : phoneNumber.trim() || null,
      business_address: businessAddress === undefined ? undefined : businessAddress.trim() || null,
      logo_url: req.file ? `/uploads/${req.file.filename}` : undefined
    };
    for (const [column, value] of Object.entries(updates)) {
      if (value !== undefined) {
        fields.push(`${column}=?`);
        values.push(value);
      }
    }
    if (!fields.length) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(400).json({ success: false, message: 'No store changes were supplied.' });
    }
    values.push(req.user.userId);
    const [existing] = await connection.execute('SELECT seller_id FROM SELLERS WHERE seller_id=? FOR UPDATE', [req.user.userId]);
    if (!existing.length) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ success: false, message: 'Store profile not found.' });
    }
    await connection.execute(`UPDATE SELLERS SET ${fields.join(',')} WHERE seller_id=?`, values);
    await audit(connection, req.user.userId, 'SELLER_UPDATE_STORE', 'SELLERS', req.user.userId);
    await connection.commit();
    transactionStarted = false;
    res.json({ success: true, message: 'Store profile updated.' });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    next(error);
  } finally {
    if (connection) connection.release();
  }
}

async function listNotifications(req, res, next) {
  const { limit, offset } = pagination(req.query);
  try {
    const [counts] = await db.execute(
      'SELECT COUNT(*) AS total,SUM(read_status=FALSE) AS unread FROM NOTIFICATIONS WHERE user_id=?',
      [req.user.userId]
    );
    const [notifications] = await db.execute(
      `SELECT notification_id,message,notification_type,read_status,created_at,related_auction_id,related_payment_id
       FROM NOTIFICATIONS WHERE user_id=? ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [req.user.userId, limit, offset]
    );
    res.json({ success: true, notifications, unreadCount: Number(counts[0].unread || 0), pagination: { total: counts[0].total, limit, offset } });
  } catch (error) {
    next(error);
  }
}

async function markNotificationRead(req, res, next) {
  const notificationId = parseId(req.params.id);
  if (!notificationId) return res.status(400).json({ success: false, message: 'Invalid notification ID.' });
  try {
    const [result] = await db.execute(
      'UPDATE NOTIFICATIONS SET read_status=TRUE WHERE notification_id=? AND user_id=?',
      [notificationId, req.user.userId]
    );
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Notification not found.' });
    res.json({ success: true, message: 'Notification marked as read.' });
  } catch (error) {
    next(error);
  }
}

async function markAllNotificationsRead(req, res, next) {
  try {
    await db.execute('UPDATE NOTIFICATIONS SET read_status=TRUE WHERE user_id=? AND read_status=FALSE', [req.user.userId]);
    res.json({ success: true, message: 'All notifications marked as read.' });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  dashboard, listProducts, createProduct, eligibleProducts, getProduct, updateProduct, deleteProduct,
  listAuctions, createAuction, getAuction, updateAuction, cancelAuction,
  listLiveBids, auctionBids, results, listOrders, getOrder, updateOrderStatus,
  analytics, getStoreProfile, updateStoreProfile, listNotifications, markNotificationRead, markAllNotificationsRead
};
