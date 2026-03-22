/**
 * 为已有 relilearn 库补齐 users.login_username 与 role 的 staff 等（无需 psql）。
 * 在 server 目录：npm run db:migrate
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const fs = require('fs');
const { Client } = require('pg');
const { resolveDatabaseUrl, preferIPv4 } = require('../lib/databaseUrl');

const FILE = path.join(__dirname, '..', 'migrations', '001_users_login_username_and_staff.sql');

/** 按分号拆语句，忽略 -- 行注释、单引号串、$$…$$ / $tag$…$tag$ 内的分号（node-pg 一次只能执行一条）。 */
function splitPgStatements(raw) {
  const out = [];
  let i = 0;
  let start = 0;
  let dollar = null;

  function chunkHasSql(s) {
    return s.split(/\r?\n/).some((line) => {
      const x = line.trim();
      return x.length > 0 && !x.startsWith('--');
    });
  }

  while (i < raw.length) {
    if (dollar) {
      if (raw.startsWith(dollar, i)) {
        i += dollar.length;
        dollar = null;
      } else {
        i += 1;
      }
      continue;
    }

    const ch = raw[i];
    if (ch === '-' && raw[i + 1] === '-') {
      i += 2;
      while (i < raw.length && raw[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '$') {
      const rest = raw.slice(i);
      const m = rest.match(/^\$([a-zA-Z0-9_]*)\$/);
      if (m) {
        dollar = m[0];
        i += dollar.length;
        continue;
      }
    }
    if (ch === "'") {
      i += 1;
      while (i < raw.length) {
        if (raw[i] === "'" && raw[i + 1] === "'") {
          i += 2;
          continue;
        }
        if (raw[i] === "'") {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }
    if (ch === ';') {
      const stmt = raw.slice(start, i + 1).trim();
      if (stmt.length > 0 && chunkHasSql(stmt)) out.push(stmt);
      start = i + 1;
    }
    i += 1;
  }

  const tail = raw.slice(start).trim();
  if (tail.length > 0 && chunkHasSql(tail)) out.push(tail);
  return out;
}

async function main() {
  let url = resolveDatabaseUrl();
  if (!url) {
    console.error('Set POSTGRES_PASSWORD or DATABASE_URL in server/.env');
    process.exit(1);
  }
  if (process.env.PG_USE_IPV4 !== '0') url = preferIPv4(url);

  const sqlRaw = fs.readFileSync(FILE, 'utf8');
  const statements = splitPgStatements(sqlRaw);
  const client = new Client({ connectionString: url });
  await client.connect();
  console.log('Applying:', FILE, `(${statements.length} statements)`);
  for (let k = 0; k < statements.length; k += 1) {
    await client.query(statements[k]);
  }
  await client.end();
  console.log('Done. You can register again.');
}

main().catch((e) => {
  console.error(e.message || e);
  if (e.code) console.error('pg code:', e.code);
  process.exit(1);
});
