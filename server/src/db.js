const { Pool } = require('pg');
const { resolveDatabaseUrl } = require('../lib/databaseUrl');

const pool = new Pool({
  connectionString: resolveDatabaseUrl(),
  max: 10,
});

pool.on('error', (err) => {
  console.error('PostgreSQL pool error:', err.message);
});

module.exports = { pool };
