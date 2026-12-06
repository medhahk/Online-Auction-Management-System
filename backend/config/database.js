const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'online_auction_system',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: 'Z'
});

async function testDatabaseConnection() {
  const connection = await pool.getConnection();
  try {
    await connection.query('SELECT 1 AS result');
    const [databaseRows] = await connection.query(
      'SELECT DATABASE() AS database_name'
    );
    const [versionRows] = await connection.query(
      'SELECT VERSION() AS mysql_version'
    );

    return {
      connected: true,
      database: databaseRows[0].database_name,
      mysqlVersion: versionRows[0].mysql_version
    };
  } finally {
    connection.release();
  }
}

async function closeDatabasePool() {
  await pool.end();
}

module.exports = {
  pool,
  execute: (...args) => pool.execute(...args),
  query: (...args) => pool.query(...args),
  getConnection: () => pool.getConnection(),
  testDatabaseConnection,
  closeDatabasePool
};
