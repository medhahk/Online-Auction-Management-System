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

pool.on('connection', connection => {
  connection.query("SET time_zone = '+00:00'", error => {
    if (error) {
      console.error(`Could not set MySQL session timezone to UTC: ${error.message}`);
      connection.destroy();
    }
  });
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
    const [timezoneRows] = await connection.query(
      'SELECT @@session.time_zone AS session_timezone'
    );
    if (timezoneRows[0].session_timezone !== '+00:00') {
      throw new Error('MySQL session timezone is not UTC.');
    }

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
