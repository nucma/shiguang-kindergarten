-- 003_contact_binding.sql · 联系方式绑定（微信登录后补绑手机号/邮箱）
-- expand 阶段：只加可空列与唯一索引，旧代码在新库上仍可运行。
-- phone_hash 唯一索引 001_init.sql 已建（uq_users_phone_hash），此处不重复建。
-- 明文手机号/邮箱不参与唯一索引：列存明文仅用于业务展示，唯一性由 HMAC 摘要列保证。

BEGIN;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS email_hash TEXT,
  ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_hash
  ON users(email_hash) WHERE deleted_at IS NULL;

COMMIT;

-- DOWN（回滚：仅测试环境；生产走 expand/migrate/contract）
-- DROP INDEX IF EXISTS uq_users_email_hash;
-- ALTER TABLE users
--   DROP COLUMN IF EXISTS email_verified_at,
--   DROP COLUMN IF EXISTS phone_verified_at,
--   DROP COLUMN IF EXISTS email_hash,
--   DROP COLUMN IF EXISTS email;
