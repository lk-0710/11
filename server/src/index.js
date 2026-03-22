const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const express = require('express');
const cors = require('cors');
const util = require('util');
const bcrypt = require('bcryptjs');
const bcryptHash = util.promisify(bcrypt.hash);
const bcryptCompare = util.promisify(bcrypt.compare);
const { pool } = require('./db');
const { signToken, authMiddleware, requireRole } = require('./auth');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const SALT_ROUNDS = 10;

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '512kb' }));

const staticCandidates = [];
if (process.env.STATIC_DIR) {
  staticCandidates.push(path.resolve(process.env.STATIC_DIR));
}
staticCandidates.push(path.join(__dirname, '..', '..'));
const staticDir = staticCandidates.find((d) => fs.existsSync(d));

function normalizeString(v) {
  if (v == null) return '';
  return String(v).trim();
}

const REGISTER_ROLES = new Set(['student', 'teacher', 'staff']);

function normalizeRole(v) {
  const r = normalizeString(v).toLowerCase();
  if (REGISTER_ROLES.has(r)) return r;
  return 'student';
}

/** 注册：学号/工号必填，密码至少 8 位；可选登录名 login_username；身份 role：student | teacher | staff（不可自助注册 admin） */
app.post('/api/auth/register', async (req, res) => {
  const student_no = normalizeString(req.body.student_no);
  const password = req.body.password != null ? String(req.body.password) : '';
  const display_name = normalizeString(req.body.display_name) || student_no;
  const organization = normalizeString(req.body.organization);
  const emailRaw = normalizeString(req.body.email);
  const email = emailRaw === '' ? null : emailRaw;
  const login_usernameRaw = normalizeString(req.body.login_username);
  const login_username = login_usernameRaw === '' ? null : login_usernameRaw;
  const role = normalizeRole(req.body.role);

  if (!student_no || password.length < 8) {
    return res.status(400).json({ error: '学号/工号不能为空，密码至少 8 位' });
  }

  try {
    const password_hash = await bcryptHash(password, SALT_ROUNDS);
    const r = await pool.query(
      `INSERT INTO users (login_username, student_no, email, password_hash, display_name, organization, role)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, login_username, student_no, email, display_name, organization, role, created_at`,
      [login_username, student_no, email, password_hash, display_name, organization, role]
    );
    const user = r.rows[0];
    const token = signToken(user);
    return res.status(201).json({ user, token });
  } catch (e) {
    if (e.code === '23505') {
      return res.status(409).json({ error: '学号/工号、登录别名或邮箱已被注册' });
    }
    if (e.code === '42703') {
      return res.status(503).json({
        error:
          '数据库 users 表缺少新字段。请在 server 目录执行: npm run db:migrate  （或手动执行 migrations/001_users_login_username_and_staff.sql）',
      });
    }
    console.error(e);
    return res.status(500).json({
      error: '注册失败',
      detail: e.message || String(e),
    });
  }
});

/** 登录：支持学号/工号或邮箱 + 密码 */
app.post('/api/auth/login', async (req, res) => {
  const identifier = normalizeString(req.body.identifier);
  const password = req.body.password != null ? String(req.body.password) : '';

  if (!identifier || !password) {
    return res.status(400).json({ error: '请输入账号和密码' });
  }

  try {
    const r = await pool.query(
      `SELECT id, login_username, student_no, email, password_hash, display_name, organization, role, created_at
       FROM users
       WHERE student_no = $1
          OR (email IS NOT NULL AND email = $1)
          OR (login_username IS NOT NULL AND login_username = $1)`,
      [identifier]
    );
    const user = r.rows[0];
    if (!user) {
      return res.status(401).json({ error: '账号或密码错误' });
    }
    const ok = await bcryptCompare(password, user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: '账号或密码错误' });
    }
    delete user.password_hash;
    const token = signToken(user);
    return res.json({ user, token });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: '登录失败' });
  }
});

/** 当前登录用户信息 */
app.get('/api/me', authMiddleware, async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT id, login_username, student_no, email, display_name, organization, role, created_at
       FROM users WHERE id = $1`,
      [req.user.sub]
    );
    const user = r.rows[0];
    if (!user) return res.status(404).json({ error: '用户不存在' });
    return res.json({ user });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: '查询失败' });
  }
});

/**
 * 注销账号：永久删除当前登录用户（须验证密码）。submissions 等子表随外键 ON DELETE CASCADE 一并删除。
 * 使用 POST 而非 DELETE，避免部分客户端丢弃请求体。
 * 另注册 /api/auth/delete-account 作备用路径，避免个别环境下对 /api/me/* 的误配。
 */
async function deleteCurrentUserAccount(req, res) {
  const password = req.body.password != null ? String(req.body.password) : '';
  if (!password) {
    return res.status(400).json({ error: '请输入当前密码以确认注销' });
  }
  try {
    const r = await pool.query('SELECT id, password_hash FROM users WHERE id = $1', [
      req.user.sub,
    ]);
    const row = r.rows[0];
    if (!row) return res.status(404).json({ error: '用户不存在' });
    const ok = await bcryptCompare(password, row.password_hash);
    if (!ok) return res.status(401).json({ error: '密码错误，无法注销' });
    await pool.query('DELETE FROM users WHERE id = $1', [req.user.sub]);
    return res.json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: '注销失败' });
  }
}
app.post('/api/me/delete', authMiddleware, deleteCurrentUserAccount);
app.post('/api/auth/delete-account', authMiddleware, deleteCurrentUserAccount);

/** 题目列表（可选 query: difficulty, category, q） */
app.get('/api/questions', async (req, res) => {
  const difficulty = normalizeString(req.query.difficulty);
  const category = normalizeString(req.query.category);
  const q = normalizeString(req.query.q);
  const conditions = [];
  const params = [];
  let n = 1;

  if (difficulty && difficulty !== '全部') {
    conditions.push(`difficulty = $${n++}`);
    params.push(difficulty);
  }
  if (category && category !== '全部') {
    conditions.push(`category = $${n++}`);
    params.push(category);
  }
  if (q) {
    conditions.push(`(title ILIKE $${n} OR code ILIKE $${n})`);
    params.push(`%${q}%`);
    n++;
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  try {
    const r = await pool.query(
      `SELECT id, code, title, difficulty, category, created_at
       FROM questions ${where}
       ORDER BY code ASC`,
      params
    );
    return res.json({ questions: r.rows });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: '读取题库失败' });
  }
});

/**
 * 新增题目（教师/管理员）。协作方式：云端库 + 每人用本机浏览器/Postman 调已部署 API，携带登录 Token。
 * Body: code, title, difficulty?, category?, description?, requirements?, starter_code?
 */
app.post(
  '/api/questions',
  authMiddleware,
  requireRole('teacher', 'admin'),
  async (req, res) => {
    const code = normalizeString(req.body.code);
    const title = normalizeString(req.body.title);
    const difficulty = normalizeString(req.body.difficulty) || '初级';
    const category = normalizeString(req.body.category) || '';
    const description =
      req.body.description != null ? String(req.body.description) : '';
    const requirements =
      req.body.requirements != null ? String(req.body.requirements) : '';
    const starter_code =
      req.body.starter_code != null ? String(req.body.starter_code) : '';

    if (!code || !title) {
      return res.status(400).json({ error: '题目编号 code 与标题 title 不能为空' });
    }
    if (code.length > 32) {
      return res.status(400).json({ error: '题目编号过长（最多 32 字符）' });
    }

    try {
      const r = await pool.query(
        `INSERT INTO questions (code, title, difficulty, category, description, requirements, starter_code)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, code, title, difficulty, category, description, requirements, starter_code, created_at`,
        [code, title, difficulty, category, description, requirements, starter_code]
      );
      return res.status(201).json({ question: r.rows[0] });
    } catch (e) {
      if (e.code === '23505') {
        return res.status(409).json({ error: '题目编号已存在' });
      }
      console.error(e);
      return res.status(500).json({ error: '保存题目失败' });
    }
  }
);

/** 某题历史提交（需登录，仅本人）— 必须在 /api/questions/:code 之前注册 */
app.get('/api/questions/:code/submissions', authMiddleware, async (req, res) => {
  const code = normalizeString(req.params.code);
  try {
    const q = await pool.query(`SELECT id FROM questions WHERE code = $1`, [code]);
    const question = q.rows[0];
    if (!question) return res.status(404).json({ error: '题目不存在' });

    const r = await pool.query(
      `SELECT id, code, status, message, created_at
       FROM submissions
       WHERE question_id = $1 AND user_id = $2
       ORDER BY created_at DESC
       LIMIT 50`,
      [question.id, req.user.sub]
    );
    return res.json({ submissions: r.rows });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: '读取历史失败' });
  }
});

/** 单题详情 */
app.get('/api/questions/:code', async (req, res) => {
  const code = normalizeString(req.params.code);
  if (!code) return res.status(400).json({ error: '缺少题目编号' });

  try {
    const r = await pool.query(
      `SELECT id, code, title, difficulty, category, description, requirements, starter_code, created_at
       FROM questions WHERE code = $1`,
      [code]
    );
    const row = r.rows[0];
    if (!row) return res.status(404).json({ error: '题目不存在' });
    return res.json({ question: row });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: '读取题目失败' });
  }
});

/** 提交代码（需登录） */
app.post('/api/submissions', authMiddleware, async (req, res) => {
  const code = normalizeString(req.body.question_code);
  const codeText = req.body.code != null ? String(req.body.code) : '';
  if (!code) return res.status(400).json({ error: '缺少 question_code' });
  if (!codeText.trim()) return res.status(400).json({ error: '代码不能为空' });

  try {
    const q = await pool.query(`SELECT id FROM questions WHERE code = $1`, [code]);
    const question = q.rows[0];
    if (!question) return res.status(404).json({ error: '题目不存在' });

    const status = 'pass';
    const message = '已保存（静态占位：未接真实编译器）';
    const ins = await pool.query(
      `INSERT INTO submissions (user_id, question_id, code, status, message)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, status, message, created_at`,
      [req.user.sub, question.id, codeText, status, message]
    );
    return res.status(201).json({ submission: ins.rows[0] });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: '提交失败' });
  }
});

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.json({ ok: true, db: 'up' });
  } catch (e) {
    return res.status(503).json({ ok: false, db: 'down', error: e.message });
  }
});

/** 静态页放在所有 API 之后，避免与 /api/* 冲突 */
if (staticDir) {
  app.use(express.static(staticDir));
}

app.listen(PORT, () => {
  console.log(`Relilearn API http://localhost:${PORT}`);
  console.log(`静态页面: http://localhost:${PORT}/relilearn_c_teaching_system.html`);
});
