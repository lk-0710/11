/**
 * 从数据库永久删除指定用户（submissions 等 CASCADE）。仅适合本机清理测试号。
 * 在 server 目录：
 *   npm run user:delete -- <学号/工号> --i-am-sure
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { pool } = require('../src/db');

async function main() {
  const argv = process.argv.slice(2);
  if (!argv.includes('--i-am-sure')) {
    console.error('为防误删，请在命令末尾加上参数: --i-am-sure');
    console.error('示例: npm run user:delete -- 2026001 --i-am-sure');
    process.exit(1);
  }
  const positional = argv.filter((a) => a !== '--i-am-sure');
  if (positional.length !== 1) {
    console.error('请只提供一个学号/工号，示例: npm run user:delete -- 2026001 --i-am-sure');
    process.exit(1);
  }
  const sn = String(positional[0]).trim();
  const r = await pool.query('SELECT id, student_no, display_name FROM users WHERE student_no = $1', [
    sn,
  ]);
  if (!r.rows.length) {
    console.error('未找到学号:', sn);
    process.exit(1);
  }
  await pool.query('DELETE FROM users WHERE id = $1', [r.rows[0].id]);
  console.log('已删除用户:', r.rows[0].student_no, r.rows[0].display_name || '');
  await pool.end();
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
