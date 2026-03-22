-- 已有库升级：在 relilearn 库执行一次（psql 或 pgAdmin）
-- psql -U postgres -d relilearn -f migrations/001_users_login_username_and_staff.sql

ALTER TABLE users ADD COLUMN IF NOT EXISTS login_username VARCHAR(64) UNIQUE;

-- 去掉旧的 role CHECK（约束名因版本可能不同）
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    WHERE t.relname = 'users' AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ILIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE users DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('student', 'teacher', 'admin', 'staff'));
