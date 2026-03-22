/**
 * 列出库中用户（不含密码）。在 server 目录：npm run user:list
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { pool } = require('../src/db');

async function main() {
  const r = await pool.query(
    `SELECT id, student_no, login_username, email, display_name, role, created_at
     FROM users
     ORDER BY id ASC`
  );
  if (!r.rows.length) {
    console.log('users 表中没有记录。若曾手动 INSERT，可能库被重建，需要重新导入或注册。');
    await pool.end();
    return;
  }
  console.table(
    r.rows.map((u) => ({
      id: u.id,
      student_no: u.student_no,
      login_username: u.login_username || '',
      email: u.email || '',
      display_name: u.display_name,
      role: u.role,
      created_at: u.created_at && u.created_at.toISOString ? u.created_at.toISOString() : u.created_at,
    }))
  );
  console.log('共', r.rows.length, '个用户。登录账号请填：学号/工号，或与上表一致的邮箱、登录别名。');
  await pool.end();
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
