/**
 * 为已有用户设置新密码（bcrypt，与接口一致）。用于修复「手动 SQL 插入时用了明文密码」等情况。
 * 在 server 目录：
 *   npm run user:set-password -- 学号或邮箱或登录别名 "新密码至少8位"
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const util = require('util');
const bcrypt = require('bcryptjs');
const bcryptHash = util.promisify(bcrypt.hash);
const { pool } = require('../src/db');

const SALT_ROUNDS = 10;

async function main() {
  const identifier = process.argv[2];
  const newPassword = process.argv[3];
  if (!identifier || !newPassword) {
    console.error('用法: npm run user:set-password -- <学号/工号|邮箱|登录别名> <新密码>');
    console.error('示例: npm run user:set-password -- 2026001 "MyPass1234"');
    process.exit(1);
  }
  if (newPassword.length < 8) {
    console.error('密码至少 8 位（与注册接口一致）');
    process.exit(1);
  }

  const idTrim = identifier.trim();
  const r = await pool.query(
    `SELECT id, student_no, email, login_username
     FROM users
     WHERE student_no = $1
        OR (email IS NOT NULL AND email = $1)
        OR (login_username IS NOT NULL AND login_username = $1)`,
    [idTrim]
  );
  if (!r.rows.length) {
    console.error('未找到用户:', idTrim);
    console.error('可先运行 npm run user:list 查看现有学号/邮箱/别名。');
    process.exit(1);
  }
  if (r.rows.length > 1) {
    console.error('匹配到多条记录，请改用学号（唯一）指定。');
    process.exit(1);
  }

  const row = r.rows[0];
  const hash = await bcryptHash(newPassword, SALT_ROUNDS);
  await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, row.id]);
  console.log('已更新密码。学号:', row.student_no, ' 请用该学号（或对应邮箱/别名）+ 新密码登录。');
  await pool.end();
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
