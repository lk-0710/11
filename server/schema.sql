-- Relilearn — PostgreSQL 表结构
-- 使用：psql -U postgres -d relilearn -f schema.sql

CREATE TABLE IF NOT EXISTS users (
  id              SERIAL PRIMARY KEY,
  login_username  VARCHAR(64) UNIQUE,
  student_no      VARCHAR(64) NOT NULL UNIQUE,
  email           VARCHAR(255) UNIQUE,
  password_hash   TEXT NOT NULL,
  display_name    VARCHAR(128) NOT NULL DEFAULT '',
  organization    VARCHAR(255) NOT NULL DEFAULT '',
  role            VARCHAR(32) NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'teacher', 'admin', 'staff')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS questions (
  id              SERIAL PRIMARY KEY,
  code            VARCHAR(32) NOT NULL UNIQUE,
  title           TEXT NOT NULL,
  difficulty      VARCHAR(32) NOT NULL DEFAULT '初级',
  category        VARCHAR(128) NOT NULL DEFAULT '',
  description     TEXT NOT NULL DEFAULT '',
  requirements    TEXT NOT NULL DEFAULT '',
  starter_code    TEXT NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_questions_difficulty ON questions (difficulty);
CREATE INDEX IF NOT EXISTS idx_questions_category ON questions (category);

CREATE TABLE IF NOT EXISTS submissions (
  id              SERIAL PRIMARY KEY,
  user_id         INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  question_id     INTEGER NOT NULL REFERENCES questions (id) ON DELETE CASCADE,
  code            TEXT NOT NULL,
  status          VARCHAR(32) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'pass', 'error')),
  message         TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_submissions_user ON submissions (user_id);
CREATE INDEX IF NOT EXISTS idx_submissions_question ON submissions (question_id);

-- 示例题目（可按需删除或修改）
INSERT INTO questions (code, title, difficulty, category, description, requirements, starter_code)
VALUES
(
  'C001',
  'ARM Cortex-M4 GPIO 闪灯程序',
  '初级',
  'GPIO寄存器',
  '在嵌入式开发中，GPIO控制是最基础的技能。请通过直接操作寄存器的方式，实现一个延时闪灯的功能。',
  E'- 初始化端口 A 的第 5 号引脚作为推挽输出。\n- 在无限循环中，将 PA5 置为高电平。\n- 调用已定义的 delay_cycles(100000) 函数。\n- 将 PA5 置为低电平并再次延时。\n- 注意：必须使用寄存器定义项 GPIOA->ODR。',
  E'#include <stm32f4xx.h>\n\nvoid gpio_init() {\n    // 你的代码\n}'
),
(
  'C008',
  'DMA 内存拷贝性能优化',
  '高级',
  '内存管理',
  '请优化 DMA 与内存之间的数据传输。',
  E'- 配置 DMA 通道\n- 避免不必要的拷贝',
  ''
)
ON CONFLICT (code) DO NOTHING;
