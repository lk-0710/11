/**
 * 使用 Node + pg 连接「postgres」库创建 relilearn 库并执行 schema.sql。
 * 用法（在 server 目录）：
 *   1. 复制 .env.example 为 .env，填写 DATABASE_URL（含你在安装 PostgreSQL 时设的 postgres 密码）
 *   2. npm run db:init
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const fs = require('fs');
const { Client } = require('pg');
const { resolveDatabaseUrl, preferIPv4 } = require('../lib/databaseUrl');

const TARGET_DB = process.env.PG_DATABASE || 'relilearn';
const SCHEMA_FILE = path.join(__dirname, '..', 'schema.sql');

function databaseUrlToAdminUrl(urlString) {
  const u = new URL(urlString);
  u.pathname = '/postgres';
  return u.toString();
}

function getTargetDatabaseName(urlString) {
  const u = new URL(urlString);
  const name = (u.pathname || '/').replace(/^\//, '').split('/')[0];
  return name || TARGET_DB;
}

async function main() {
  const appUrl = resolveDatabaseUrl();
  if (!appUrl) {
    console.error('Set DATABASE_URL or POSTGRES_PASSWORD in server/.env');
    process.exit(1);
  }

  const dbName = getTargetDatabaseName(appUrl);
  let adminUrl = process.env.ADMIN_DATABASE_URL || databaseUrlToAdminUrl(appUrl);
  let appConnUrl = appUrl;
  if (process.env.PG_USE_IPV4 !== '0') {
    adminUrl = preferIPv4(adminUrl);
    appConnUrl = preferIPv4(appUrl);
  }

  console.log('Connecting to postgres DB:', adminUrl.replace(/:[^:@/]+@/, ':****@'));

  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();

  const exists = await admin.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [dbName]
  );
  if (exists.rows.length === 0) {
    console.log('创建数据库:', dbName);
    await admin.query(`CREATE DATABASE "${dbName.replace(/"/g, '""')}" ENCODING 'UTF8'`);
  } else {
    console.log('数据库已存在:', dbName);
  }
  await admin.end();

  const sqlRaw = fs.readFileSync(SCHEMA_FILE, 'utf8');
  const app = new Client({ connectionString: appConnUrl });
  await app.connect();
  console.log('执行 schema:', SCHEMA_FILE);
  function chunkHasSql(s) {
    return s.split(/\r?\n/).some((line) => {
      const x = line.trim();
      return x.length > 0 && !x.startsWith('--');
    });
  }
  const statements = sqlRaw
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && chunkHasSql(s));
  for (const st of statements) {
    await app.query(st + ';');
  }
  await app.end();

  console.log('完成：表结构与示例题目已就绪。');
}

main().catch((e) => {
  console.error('[db:init FAILED]');
  if (e.code) console.error('pg code:', e.code);
  console.error('message:', e.message || String(e));
  const msg = String(e.message || '');
  if (e.code === '28P01' || /password authentication failed/i.test(msg)) {
    console.error('');
    console.error('Fix: In server/.env, DATABASE_URL password must match postgres user (same as psql).');
    console.error('     Use only letters/numbers in password, or URL-encode special chars.');
    console.error('     Try host 127.0.0.1: postgresql://postgres:PASSWORD@127.0.0.1:5432/relilearn');
  }
  process.exit(1);
});
