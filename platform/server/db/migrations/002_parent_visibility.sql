-- 002_parent_visibility.sql · 家长可见性配置（SPEC §4A.1 L429 权威落点）
-- 配置明文不落本表：园所默认在 organizations.parentVisibilityDefault
-- （含 defaults + locks + version），班级覆盖在 configs.parentVisibility
-- （仅显式值、无 locks）。本表只推 org_id / class_id / visibility_version
-- 供家长端 watch 失效缓存，不是真相源。
-- 约定同 001：org_id 租户、JSONB 配置、可回滚见文末 DOWN。

BEGIN;

-- 1. 园所默认（含 defaults + locks + version）
ALTER TABLE organizations
  ADD COLUMN parent_visibility_default JSONB NOT NULL DEFAULT '{
    "version": 1,
    "defaults": {
      "flower": true, "attendance": true, "duty": true, "daily": true,
      "care": false, "observation": false,
      "healthTemp": false, "medicineDetail": false,
      "absenceReason": false, "observationPhoto": false
    },
    "locks": {
      "healthTemp": true, "medicineDetail": true,
      "absenceReason": true, "observationPhoto": true
    },
    "updatedBy": "", "updatedAt": "1970-01-01T00:00:00Z"
  }'::jsonb;
ALTER TABLE organizations
  ADD CONSTRAINT ck_org_parent_visibility_default CHECK (
    jsonb_typeof(parent_visibility_default) = 'object'
    AND jsonb_typeof(parent_visibility_default->'defaults') = 'object'
    AND jsonb_typeof(parent_visibility_default->'locks') = 'object'
    AND jsonb_typeof(parent_visibility_default->'version') = 'number'
  );

-- 2. 班级覆盖（仅显式键，class_id 非空才写；不复制园所 locks）
ALTER TABLE configs ADD COLUMN parent_visibility JSONB;
ALTER TABLE configs
  ADD CONSTRAINT ck_configs_parent_visibility CHECK (
    parent_visibility IS NULL OR jsonb_typeof(parent_visibility) = 'object'
  );

-- 3. 指纹通知载体：只推指纹与变更键，不含 config/locked 明文
CREATE TABLE parent_visibility (
  org_id             TEXT NOT NULL REFERENCES organizations(org_id),
  class_id           TEXT,                       -- NULL = 园所默认
  visibility_version TEXT NOT NULL,              -- orgVersion.classVersion
  changed_keys       JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by         TEXT,
  updated_at         TEXT,                       -- ISO 8601 UTC
  CONSTRAINT uq_parent_visibility_org_class UNIQUE (org_id, class_id)
);
-- PG 中 NULL 不相等：园所默认另有部分唯一约束，保证每园仅一行
CREATE UNIQUE INDEX uq_parent_visibility_org_default ON parent_visibility(org_id) WHERE class_id IS NULL;
CREATE INDEX idx_parent_visibility_org_class ON parent_visibility(org_id, class_id);

COMMIT;

-- DOWN（回滚：仅测试环境；生产走 expand/migrate/contract）
-- DROP INDEX IF EXISTS idx_parent_visibility_org_class, uq_parent_visibility_org_default;
-- DROP TABLE IF EXISTS parent_visibility;
-- ALTER TABLE configs DROP CONSTRAINT IF EXISTS ck_configs_parent_visibility;
-- ALTER TABLE configs DROP COLUMN IF EXISTS parent_visibility;
-- ALTER TABLE organizations DROP CONSTRAINT IF EXISTS ck_org_parent_visibility_default;
-- ALTER TABLE organizations DROP COLUMN IF EXISTS parent_visibility_default;
