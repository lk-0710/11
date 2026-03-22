/**
 * 在「已有数据库」上执行 schema.sql（适合 Neon / 托管 PostgreSQL，无 CREATE DATABASE 权限）。
 * 用法：在 server 目录配置 .env 的 DATABASE_URL 或 POSTGRES_*，然后：
 *   npm run db:schema
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const fs = require('fs');
const { Client } = require('pg');
const { resolveDatabaseUrl, preferIPv4 } = require('../lib/databaseUrl');

const SCHEMA_FILE = path.join(__dirname, '..', 'schema.sql');

async function main() {
  let url = resolveDatabaseUrl();
  if (!url) {
    console.error('Set DATABASE_URL or POSTGRES_PASSWORD in server/.env');
    process.exit(1);
  }
  if (process.env.PG_USE_IPV4 !== '0') {
    url = preferIPv4(url);
  }

  const sqlRaw = fs.readFileSync(SCHEMA_FILE, 'utf8');
  const client = new Client({ connectionString: url });
  await client.connect();
  console.log('Applying schema:', SCHEMA_FILE);
  await client.query(sqlRaw);
  await client.end();
  console.log('Done.');
}

main().catch((e) => {
  console.error('[db:schema FAILED]', e.message || e);
  if (e.code) console.error('pg code:', e.code);
  process.exit(1);
});
