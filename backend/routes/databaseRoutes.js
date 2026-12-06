const express = require('express');
const {
  testDatabaseConnection
} = require('../config/database');

const router = express.Router();

router.get('/db-test', async (req, res) => {
  try {
    const result = await testDatabaseConnection();
    return res.status(200).json({
      success: true,
      message: 'MySQL connection successful.',
      connection: result
    });
  } catch (error) {
    let message = 'Unable to connect to MySQL.';

    if (error.code === 'ECONNREFUSED') {
      message = 'MySQL is not running or localhost:3306 is unreachable.';
    } else if (error.code === 'ER_ACCESS_DENIED_ERROR') {
      message = 'MySQL rejected the configured username or password.';
    } else if (error.code === 'ER_BAD_DB_ERROR') {
      message = 'The configured database does not exist.';
    }

    return res.status(503).json({
      success: false,
      message
    });
  }
});

module.exports = router;
