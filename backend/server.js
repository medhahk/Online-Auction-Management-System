require('dotenv').config({ path: require('path').join(__dirname, '.env') });
require('dotenv').config({
  path: require('path').join(__dirname, '..', '.env'),
  override: false
});

const express = require('express');
const cors = require('cors');
const path = require('path');
const { closeExpiredAuctions, notifyAuctionsEndingSoon } = require('./services/auctionService');
const database = require('./config/database');
const db = database.pool;
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const app = express();
const port = Number(process.env.PORT || 3000);

const requiredEnvironment = ['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_NAME', 'JWT_SECRET'];
const missingEnvironment = requiredEnvironment.filter(name => !process.env[name]);
if (missingEnvironment.length) {
  console.error(`Missing required environment variables: ${missingEnvironment.join(', ')}`);
  process.exit(1);
}

app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/vendor', express.static(path.join(__dirname, 'node_modules', 'chart.js', 'dist')));

app.use('/api', require('./routes/healthRoutes'));
app.use('/api', require('./routes/databaseRoutes'));

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/products', require('./routes/productRoutes'));
app.use('/api/auctions', require('./routes/auctionRoutes'));
app.use('/api/bids', require('./routes/bidRoutes'));
app.use('/api/payments', require('./routes/paymentRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/watchlist', require('./routes/watchlistRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/seller', require('./routes/sellerRoutes'));
app.use('/api/buyer', require('./routes/buyerRoutes'));

app.use(express.static(path.join(__dirname, '..', 'frontend')));
app.get('/buyer/watchlist', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'watchlist.html'));
});
app.get('/buyer/orders', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'buyer-orders.html'));
});
app.get('/notifications', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'notifications.html'));
});
app.get('/buyer/payment/:id', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'buyer-payment.html'));
});
app.get('/buyer/payment-success/:id', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'buyer-payment-success.html'));
});
const sellerPages = {
  '/seller': 'seller-dashboard.html',
  '/seller/products': 'seller-products.html',
  '/seller/products/create': 'add-product.html',
  '/seller/auctions': 'seller-auctions.html',
  '/seller/auctions/create': 'seller-create-auction.html',
  '/seller/live-bids': 'seller-live-bids.html',
  '/seller/results': 'seller-results.html',
  '/seller/orders': 'seller-orders.html',
  '/seller/analytics': 'seller-analytics.html',
  '/seller/settings': 'seller-settings.html',
  '/seller/store-profile': 'seller-store.html',
  '/seller/notifications': 'seller-notifications.html'
};
for (const [route, page] of Object.entries(sellerPages)) {
  app.get(route, (_req, res) => {
    res.sendFile(path.join(__dirname, '..', 'frontend', page));
  });
}
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'));
});

app.use(notFound);
app.use(errorHandler);

async function refreshAuctionStatuses() {
  await db.execute(
    `UPDATE AUCTIONS SET status='ACTIVE'
     WHERE status='UPCOMING' AND start_time <= NOW() AND end_time > NOW()`
  );
  await notifyAuctionsEndingSoon();
  await closeExpiredAuctions();
}

let auctionScheduler = null;

async function startServer() {
  let databaseConnected = false;
  try {
    const databaseStatus = await database.testDatabaseConnection();
    databaseConnected = true;
    console.log(
      `MySQL connected: ${databaseStatus.database} (${databaseStatus.mysqlVersion})`
    );
  } catch (error) {
    let guidance = 'Check MySQL service, credentials, and database name.';
    if (error.code === 'ECONNREFUSED') {
      guidance = 'Start MySQL 8+ and verify it is listening on localhost:3306.';
    } else if (error.code === 'ER_ACCESS_DENIED_ERROR') {
      guidance = 'Correct DB_USER and DB_PASSWORD in backend/.env.';
    } else if (error.code === 'ER_BAD_DB_ERROR') {
      guidance = 'Create or execute schema.sql for online_auction_system.';
    }
    console.error(`MySQL connection failed: ${guidance}`);
  }

  const server = app.listen(port, async () => {
    console.log(`BidSphere server started successfully.`);
    console.log(`Server: http://localhost:${port}`);
    console.log(`Health: http://localhost:${port}/api/health`);
    console.log(`Database: http://localhost:${port}/api/db-test`);
  });

  server.on('error', error => {
    if (error.code === 'EADDRINUSE') {
      console.error(`Port ${port} is already in use. Stop the process using it or change PORT.`);
      process.exitCode = 1;
      return;
    }
    console.error('Server startup failed.');
  });

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n${signal} received. Shutting down gracefully...`);
    if (auctionScheduler) clearInterval(auctionScheduler);

    server.close(async () => {
      try {
        await database.closeDatabasePool();
        console.log('Database pool closed.');
        process.exit(0);
      } catch (error) {
        console.error('Database pool shutdown failed.');
        process.exit(1);
      }
    });

    setTimeout(() => process.exit(1), 10_000).unref();
  }

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));

  if (databaseConnected) {
    try {
      await refreshAuctionStatuses();
    } catch (error) {
      console.error('Initial auction scheduler check failed:', error.message);
    }
    auctionScheduler = setInterval(() => {
      refreshAuctionStatuses().catch(error =>
        console.error('Auction scheduler error:', error.message)
      );
    }, 60 * 1000);
  }
}

startServer();
