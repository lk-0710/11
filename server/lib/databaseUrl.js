/**
 * 优先用 POSTGRES_PASSWORD 拼连接串（密码可含特殊字符，自动 encode）；
 * 否则用 DATABASE_URL。
 */
function getDatabaseUrl() {
  const pw = process.env.POSTGRES_PASSWORD != null ? String(process.env.POSTGRES_PASSWORD).trim() : '';
  if (pw) {
    const user = encodeURIComponent(process.env.PGUSER || 'postgres');
    const pass = encodeURIComponent(pw);
    const host = process.env.PGHOST || '127.0.0.1';
    const port = process.env.PGPORT || '5432';
    const db = process.env.PGDATABASE || 'relilearn';
    return `postgresql://${user}:${pass}@${host}:${port}/${db}`;
  }
  return process.env.DATABASE_URL;
}

function preferIPv4(urlString) {
  try {
    const u = new URL(urlString);
    if (u.hostname === 'localhost') u.hostname = '127.0.0.1';
    return u.toString();
  } catch {
    return urlString;
  }
}

function resolveDatabaseUrl() {
  const raw = getDatabaseUrl();
  if (!raw) return raw;
  if (process.env.PG_USE_IPV4 === '0') return raw;
  return preferIPv4(raw);
}

module.exports = { getDatabaseUrl, resolveDatabaseUrl, preferIPv4 };
