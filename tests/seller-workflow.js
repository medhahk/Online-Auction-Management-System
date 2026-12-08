require('../backend/node_modules/dotenv').config({ path: require('path').join(__dirname, '..', 'backend', '.env') });
require('../backend/node_modules/dotenv').config({ path: require('path').join(__dirname, '..', '.env'), override: false });

const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const bcrypt = require('../backend/node_modules/bcrypt');
const jwt = require('../backend/node_modules/jsonwebtoken');
const mysql = require('../backend/node_modules/mysql2/promise');

const baseUrl = process.env.BASE_URL || 'http://localhost:5000';
const suffix = crypto.randomBytes(8).toString('hex');
const fixtures = { users: [], sellers: [], buyers: [], productId: null, auctionId: null, categoryId: null, imagePath: null, createdCategory: false };

async function request(path, { method = 'GET', token, body, form } = {}) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const response = await fetch(`${baseUrl}${path}`, { method, headers, body: payload });
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); }
  catch (_error) { data = { message: text.slice(0, 120) }; }
  return { status: response.status, data };
}

function expectStatus(result, status, operation) {
  assert.equal(result.status, status, `${operation}: ${result.data.message || 'unexpected response'}`);
}

function token(userId, role) {
  return jwt.sign({ userId, role, email: `test-${suffix}@example.invalid` }, process.env.JWT_SECRET, { expiresIn: '15m' });
}

async function createFixtures(connection) {
  const [categories] = await connection.execute('SELECT category_id FROM CATEGORIES ORDER BY category_id LIMIT 1');
  if (categories.length) fixtures.categoryId = categories[0].category_id;
  else {
    const [category] = await connection.execute(
      'INSERT INTO CATEGORIES (category_name,description) VALUES (?,?)',
      [`SellerTest-${suffix}`, 'Temporary seller integration fixture']
    );
    fixtures.categoryId = category.insertId;
    fixtures.createdCategory = true;
  }

  const passwordHash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 4);
  await connection.beginTransaction();
  for (const [role, label] of [['SELLER', 'seller-a'], ['SELLER', 'seller-b'], ['BUYER', 'buyer']]) {
    const [user] = await connection.execute(
      "INSERT INTO USERS (username,email,password_hash,role,account_status) VALUES (?,?,?,?,'ACTIVE')",
      [`Studio${label}-${suffix}`, `${label}-${suffix}@example.invalid`, passwordHash, role]
    );
    fixtures.users.push(user.insertId);
    if (role === 'SELLER') {
      await connection.execute('INSERT INTO SELLERS (seller_id,business_name) VALUES (?,?)', [user.insertId, `Studio ${label}`]);
      fixtures.sellers.push(user.insertId);
    } else {
      await connection.execute('INSERT INTO BUYERS (buyer_id) VALUES (?)', [user.insertId]);
      fixtures.buyers.push(user.insertId);
    }
  }
  await connection.commit();
}

async function cleanup(connection) {
  if (fixtures.users.length) {
    const placeholders = fixtures.users.map(() => '?').join(',');
    await connection.beginTransaction();
    await connection.execute(`DELETE FROM NOTIFICATIONS WHERE user_id IN (${placeholders})`, fixtures.users);
    await connection.execute(`DELETE FROM AUDIT_LOGS WHERE user_id IN (${placeholders})`, fixtures.users);
    if (fixtures.auctionId) {
      await connection.execute('DELETE FROM PAYMENTS WHERE auction_id=?', [fixtures.auctionId]);
      await connection.execute('UPDATE AUCTIONS SET winner_bid_id=NULL WHERE auction_id=?', [fixtures.auctionId]);
      await connection.execute('DELETE FROM AUCTIONS WHERE auction_id=?', [fixtures.auctionId]);
    }
    if (fixtures.productId) await connection.execute('DELETE FROM PRODUCTS WHERE product_id=?', [fixtures.productId]);
    for (const id of fixtures.sellers) await connection.execute('DELETE FROM SELLERS WHERE seller_id=?', [id]);
    for (const id of fixtures.buyers) await connection.execute('DELETE FROM BUYERS WHERE buyer_id=?', [id]);
    await connection.execute(`DELETE FROM USERS WHERE user_id IN (${placeholders})`, fixtures.users);
    if (fixtures.createdCategory) await connection.execute('DELETE FROM CATEGORIES WHERE category_id=?', [fixtures.categoryId]);
    await connection.commit();
    if (fixtures.imagePath) await fs.promises.unlink(fixtures.imagePath);
    console.log('Temporary seller workflow data removed.');
  }
}

async function run() {
  assert.ok(process.env.JWT_SECRET, 'JWT_SECRET must be configured');
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    timezone: 'Z'
  });
  try {
    await connection.query("SET time_zone = '+00:00'");
    const [database] = await connection.query('SELECT DATABASE() AS name');
    assert.equal(database[0].name, 'online_auction_system', 'Refusing to run fixtures against an unexpected database');
    await createFixtures(connection);
    const [sellerA, sellerB] = fixtures.sellers;
    const [buyerId] = fixtures.buyers;
    const sellerToken = token(sellerA, 'SELLER');
    const otherSellerToken = token(sellerB, 'SELLER');
    const buyerToken = token(buyerId, 'BUYER');

    const invalidImage = new FormData();
    invalidImage.append('image', new Blob(['not an image'], { type: 'image/png' }), 'fake.png');
    invalidImage.append('categoryId', String(fixtures.categoryId));
    invalidImage.append('productName', 'Invalid image test');
    invalidImage.append('productCondition', 'New');
    invalidImage.append('startingPrice', '100');
    expectStatus(await request('/api/seller/products', { method: 'POST', token: sellerToken, form: invalidImage }), 400, 'reject spoofed image');

    const product = new FormData();
    product.append('categoryId', String(fixtures.categoryId));
    product.append('productName', `Seller workflow ${suffix}`);
    product.append('description', 'Temporary end-to-end test listing');
    product.append('productCondition', 'Good');
    product.append('startingPrice', '100');
    product.append('brand', 'Test Brand');
    product.append(
      'image',
      new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a13sAAAAASUVORK5CYII=', 'base64')], { type: 'image/png' }),
      'pixel.png'
    );
    const createdProduct = await request('/api/seller/products', { method: 'POST', token: sellerToken, form: product });
    expectStatus(createdProduct, 201, 'create product');
    fixtures.productId = createdProduct.data.productId;
    const ownProduct = await request(`/api/seller/products/${fixtures.productId}`, { token: sellerToken });
    expectStatus(ownProduct, 200, 'read own product');
    assert.match(ownProduct.data.product.image_url, /^\/uploads\/[a-f0-9]+\.png$/);
    fixtures.imagePath = path.join(__dirname, '..', 'backend', 'uploads', path.basename(ownProduct.data.product.image_url));
    assert.equal(fs.existsSync(fixtures.imagePath), true);
    const imageResponse = await fetch(`${baseUrl}${ownProduct.data.product.image_url}`);
    expectStatus({ status: imageResponse.status, data: {} }, 200, 'serve product image');
    assert.match(imageResponse.headers.get('content-type'), /image\/png/);
    expectStatus(await request(`/api/seller/products/${fixtures.productId}`, {
      method: 'PUT', token: sellerToken, body: { productName: `Updated listing ${suffix}` }
    }), 200, 'update own pending product');
    expectStatus(await request(`/api/seller/products/${fixtures.productId}`, { token: otherSellerToken }), 404, 'isolate another seller product');
    expectStatus(await request(`/api/seller/products/${fixtures.productId}`, { method: 'PUT', token: otherSellerToken, body: { productName: 'Unauthorized' } }), 404, 'block cross-seller product edit');

    await connection.execute("UPDATE PRODUCTS SET approval_status='APPROVED' WHERE product_id=?", [fixtures.productId]);
    expectStatus(await request(`/api/seller/products/${fixtures.productId}`, {
      method: 'PUT', token: sellerToken, body: { productName: 'Cannot change approved listing' }
    }), 409, 'lock approved product');
    const startTime = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const endTime = new Date(Date.now() + 120 * 60 * 1000).toISOString();
    const auction = await request('/api/seller/auctions', {
      method: 'POST', token: sellerToken,
      body: { productId: fixtures.productId, startTime, endTime, minimumBidIncrement: 10 }
    });
    expectStatus(auction, 201, 'create auction');
    fixtures.auctionId = auction.data.auctionId;
    expectStatus(await request('/api/seller/auctions', {
      method: 'POST', token: sellerToken,
      body: { productId: fixtures.productId, startTime, endTime, minimumBidIncrement: 10 }
    }), 409, 'reject duplicate product auction');
    expectStatus(await request(`/api/seller/auctions/${fixtures.auctionId}`, { token: otherSellerToken }), 404, 'isolate another seller auction');
    expectStatus(await request(`/api/seller/auctions/${fixtures.auctionId}`, {
      method: 'PUT', token: sellerToken, body: { winnerBidId: 123 }
    }), 400, 'reject seller winner manipulation');

    await connection.execute(
      "UPDATE AUCTIONS SET status='ACTIVE',start_time=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 MINUTE) WHERE auction_id=?",
      [fixtures.auctionId]
    );
    expectStatus(await request(`/api/auctions/${fixtures.auctionId}/bids`, {
      method: 'POST', token: buyerToken, body: { bidAmount: 120 }
    }), 201, 'place buyer bid');
    const liveBids = await request('/api/seller/live-bids', { token: sellerToken });
    expectStatus(liveBids, 200, 'read seller live bids');
    assert.equal(liveBids.data.bids[0].bidder_display, 'S***');
    assert.equal('buyer_id' in liveBids.data.bids[0], false);
    expectStatus(await request(`/api/auctions/${fixtures.auctionId}`, {
      method: 'PUT', token: sellerToken, body: { endTime: new Date(Date.now() + 240 * 60 * 1000).toISOString() }
    }), 409, 'block editing an active auction');
    expectStatus(await request(`/api/auctions/${fixtures.auctionId}/bids`), 200, 'read public bid history');
    const publicBids = await request(`/api/auctions/${fixtures.auctionId}/bids`);
    assert.equal('buyer_id' in publicBids.data.bids[0], false);

    await connection.execute(
      'UPDATE AUCTIONS SET end_time=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 MINUTE) WHERE auction_id=?',
      [fixtures.auctionId]
    );
    await require('../backend/services/auctionService').closeAuctionById(fixtures.auctionId);
    const results = await request('/api/seller/results', { token: sellerToken });
    expectStatus(results, 200, 'read results');
    assert.ok(results.data.results.some(row => row.auction_id === fixtures.auctionId && Number(row.winning_bid) === 120));

    let orders = await request('/api/seller/orders', { token: sellerToken });
    expectStatus(orders, 200, 'read orders');
    let order = orders.data.orders.find(row => row.auction_id === fixtures.auctionId);
    assert.ok(order);
    assert.equal(order.payment_status, 'PENDING');
    expectStatus(await request(`/api/seller/orders/${order.payment_id}/status`, {
      method: 'PUT', token: sellerToken, body: { status: 'PROCESSING' }
    }), 409, 'block fulfillment before payment');

    expectStatus(await request(`/api/payments/${order.payment_id}/simulate`, {
      method: 'POST', token: buyerToken, body: { paymentMethod: 'CARD_SIMULATION' }
    }), 200, 'simulate buyer payment');
    for (const status of ['PROCESSING', 'SHIPPED', 'DELIVERED']) {
      expectStatus(await request(`/api/seller/orders/${order.payment_id}/status`, {
        method: 'PUT', token: sellerToken, body: { status }
      }), 200, `advance order to ${status}`);
    }
    orders = await request(`/api/seller/orders/${order.payment_id}`, { token: sellerToken });
    assert.equal(orders.data.order.payment_status, 'SUCCESSFUL');
    assert.equal(orders.data.order.fulfillment_status, 'DELIVERED');

    const analytics = await request('/api/seller/analytics', { token: sellerToken });
    expectStatus(analytics, 200, 'read analytics');
    assert.ok(Number(analytics.data.summary.total_auctions) >= 1);
    assert.ok(Number(analytics.data.summary.total_bids) >= 1);
    const notifications = await request('/api/seller/notifications', { token: sellerToken });
    expectStatus(notifications, 200, 'read seller notifications');
    assert.ok(notifications.data.notifications.some(row => row.notification_type === 'NEW_BID'));
    const store = await request('/api/seller/store-profile', { token: sellerToken });
    expectStatus(store, 200, 'read own store profile');
    expectStatus(await request('/api/seller/store-profile', {
      method: 'PUT', token: sellerToken, body: { businessName: `Updated Store ${suffix}`, storeDescription: 'Temporary test store' }
    }), 200, 'update own store profile');
    console.log('Seller workflow passed: image validation, product ownership, auction uniqueness, bid privacy, winner selection, payment, fulfillment, analytics and notifications.');
  } finally {
    try { await cleanup(connection); }
    catch (error) {
      try { await connection.rollback(); } catch (_rollbackError) {}
      throw error;
    } finally {
      await connection.end();
      await require('../backend/config/database').closeDatabasePool();
    }
  }
}

run().catch(error => {
  console.error(`Seller workflow failed: ${error.message}`);
  process.exitCode = 1;
});
