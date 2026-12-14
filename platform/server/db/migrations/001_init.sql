-- 001_init.sql · 幼儿积分多端化 初始 Schema
-- 目标库：PostgreSQL（ADR-002 备选标准 SQL 口径）；CloudBase 文档库按同名集合落地。
-- 约定：所有业务表带 org_id（园所=租户）；孩子级再带 child_id、班级级带 class_id。
-- 计数用整数（小红花）；时间为 timestamptz（UTC 存储）；软删用 deleted_at / void。
-- 迁移可回滚：见文末 DOWN。

BEGIN;

-- 0. 扩展（枚举用受控字符串 CHECK，不用 PG ENUM，改值只改约束）
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. 租户根
CREATE TABLE organizations (
  org_id        TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  plan          TEXT NOT NULL DEFAULT 'free',
  config        JSONB NOT NULL DEFAULT '{}'::jsonb,
  identity_config JSONB NOT NULL DEFAULT '{"levels":["parent","teacher","principal"],"escalateRule":"delta>=1","retryLimit":5,"lockSeconds":60}'::jsonb,
  tz            TEXT NOT NULL DEFAULT 'Asia/Shanghai',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at    TIMESTAMPTZ
);

-- 2. 统一账号（全局，无 org_id）
CREATE TABLE users (
  user_id     TEXT PRIMARY KEY,
  openid      TEXT,
  phone       TEXT,
  phone_hash  TEXT,
  display_name TEXT,
  password_hash TEXT,
  token_version INT NOT NULL DEFAULT 1,   -- 升权/切换后自增，旧令牌失效
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at  TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_users_openid ON users(openid) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_users_phone_hash ON users(phone_hash) WHERE deleted_at IS NULL;

-- 3. 身份绑定（四级角色；无 pin:readonly 行——那是 token scope）
CREATE TABLE memberships (
  id          TEXT PRIMARY KEY,
  org_id      TEXT NOT NULL REFERENCES organizations(org_id),
  user_id     TEXT NOT NULL REFERENCES users(user_id),
  role        TEXT NOT NULL CHECK (role IN ('parent','teacher','principal','sysAdmin')),
  class_ids   TEXT[] NOT NULL DEFAULT '{}',
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at  TIMESTAMPTZ
);
CREATE INDEX idx_memberships_org_user ON memberships(org_id, user_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_memberships_user_status ON memberships(user_id, status) WHERE deleted_at IS NULL;
CREATE INDEX idx_memberships_org_role ON memberships(org_id, role) WHERE deleted_at IS NULL;

-- 4. 班级（head_teacher_id 是岗位标记，指向 teacher user，非身份、不进角色枚举）
CREATE TABLE classes (
  org_id          TEXT NOT NULL REFERENCES organizations(org_id),
  class_id        TEXT NOT NULL,
  name            TEXT NOT NULL,
  grade           TEXT NOT NULL DEFAULT 'big',
  head_teacher_id TEXT,
  teacher_ids     TEXT[] NOT NULL DEFAULT '{}',
  term            TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  PRIMARY KEY (org_id, class_id)
);
CREATE INDEX idx_classes_org_grade ON classes(org_id, grade) WHERE deleted_at IS NULL;

-- 5. 家长—孩子绑定（D3 多对多；allowedChildIds 真相源）
CREATE TABLE parent_child (
  id            TEXT PRIMARY KEY,
  org_id        TEXT NOT NULL REFERENCES organizations(org_id),
  parent_user_id TEXT NOT NULL,
  child_id      TEXT NOT NULL,
  relation      TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at    TIMESTAMPTZ
);
CREATE INDEX idx_parent_child_org_parent ON parent_child(org_id, parent_user_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_parent_child_child ON parent_child(child_id) WHERE deleted_at IS NULL;

-- 6. 孩子
CREATE TABLE children (
  org_id     TEXT NOT NULL REFERENCES organizations(org_id),
  child_id   TEXT NOT NULL,
  class_id   TEXT NOT NULL,
  name       TEXT NOT NULL,
  gender     TEXT,
  color      TEXT,
  active     BOOLEAN NOT NULL DEFAULT true,
  joined_at  TIMESTAMPTZ,
  note       TEXT,
  parent_code TEXT,                    -- 6 位口令，仅口令登录比对；哈希存储
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  PRIMARY KEY (org_id, child_id),
  FOREIGN KEY (org_id, class_id) REFERENCES classes(org_id, class_id)
);
CREATE INDEX idx_children_org_class_active ON children(org_id, class_id, active) WHERE deleted_at IS NULL;
CREATE INDEX idx_children_org_parent_code ON children(org_id, parent_code) WHERE deleted_at IS NULL;

-- 7. 积分账本（只追加 + 软撤；余额永不落库）
CREATE TABLE ledger (
  id                  TEXT PRIMARY KEY,
  org_id              TEXT NOT NULL REFERENCES organizations(org_id),
  class_id            TEXT NOT NULL,
  child_id            TEXT NOT NULL,
  delta               INTEGER NOT NULL CHECK (delta <> 0),   -- 小红花整数，可负
  reason              TEXT NOT NULL DEFAULT '',
  tags                TEXT[] NOT NULL DEFAULT '{}',
  batch_id            TEXT,
  operator_id         TEXT NOT NULL,
  on_behalf_of_class_id TEXT,
  notified_at         TIMESTAMPTZ,
  notify_status       TEXT CHECK (notify_status IN ('pending','sent','failed')),
  idempotency_key     TEXT,
  void                BOOLEAN NOT NULL DEFAULT false,
  void_at             TIMESTAMPTZ,
  void_by             TEXT,
  void_reason         TEXT,
  at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  settle_date         DATE
);
CREATE INDEX idx_ledger_org_child_void_at ON ledger(org_id, child_id, void, at DESC);
CREATE INDEX idx_ledger_org_batch ON ledger(org_id, batch_id) WHERE batch_id IS NOT NULL;
CREATE INDEX idx_ledger_org_class_at ON ledger(org_id, class_id, at DESC);
CREATE UNIQUE INDEX uq_ledger_idempotency ON ledger(org_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

-- 8. 兑换（ledger_id 精确关联扣款流水）
CREATE TABLE redeems (
  id          TEXT PRIMARY KEY,
  org_id      TEXT NOT NULL REFERENCES organizations(org_id),
  class_id    TEXT NOT NULL,
  child_id    TEXT NOT NULL,
  gift_id     TEXT NOT NULL,
  cost_small  INTEGER NOT NULL CHECK (cost_small >= 0),
  cost_big    INTEGER NOT NULL CHECK (cost_big >= 0),
  ledger_id   TEXT NOT NULL REFERENCES ledger(id),
  instant     BOOLEAN NOT NULL DEFAULT false,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('done','pending','cancelled')),
  void        BOOLEAN NOT NULL DEFAULT false,
  void_at     TIMESTAMPTZ,
  void_by     TEXT,
  at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_redeems_org_child_void_at ON redeems(org_id, child_id, void, at DESC);
CREATE INDEX idx_redeems_org_gift_at ON redeems(org_id, gift_id, at DESC);

-- 9. 园所级配置：礼品/标签/值日
CREATE TABLE gifts (
  org_id TEXT NOT NULL REFERENCES organizations(org_id),
  gift_id TEXT NOT NULL,
  name TEXT NOT NULL,
  icon TEXT,
  type TEXT NOT NULL CHECK (type IN ('item','honor','activity')),
  cost_big INTEGER NOT NULL CHECK (cost_big >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  weekly_limit INTEGER NOT NULL DEFAULT 0,
  fulfill TEXT NOT NULL DEFAULT 'now' CHECK (fulfill IN ('now','later')),
  grades TEXT[] NOT NULL DEFAULT '{}',
  deleted_at TIMESTAMPTZ,
  PRIMARY KEY (org_id, gift_id)
);
CREATE TABLE tags (
  org_id TEXT NOT NULL REFERENCES organizations(org_id),
  tag_id TEXT NOT NULL, name TEXT NOT NULL, color TEXT, icon TEXT,
  grades TEXT[] NOT NULL DEFAULT '{}', deleted_at TIMESTAMPTZ,
  PRIMARY KEY (org_id, tag_id)
);
CREATE TABLE duties (
  org_id TEXT NOT NULL REFERENCES organizations(org_id),
  duty_id TEXT NOT NULL, name TEXT NOT NULL, icon TEXT, description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0, grades TEXT[] NOT NULL DEFAULT '{}',
  deleted_at TIMESTAMPTZ, PRIMARY KEY (org_id, duty_id)
);
CREATE TABLE configs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(org_id),
  class_id TEXT,                       -- 空=园所默认
  class_level TEXT NOT NULL DEFAULT 'big',
  grades JSONB NOT NULL DEFAULT '{}'::jsonb,
  attendance JSONB NOT NULL DEFAULT '{}'::jsonb,
  duty JSONB NOT NULL DEFAULT '{}'::jsonb,
  safety JSONB NOT NULL DEFAULT '{}'::jsonb,
  term JSONB NOT NULL DEFAULT '{}'::jsonb,
  storage JSONB NOT NULL DEFAULT '{}'::jsonb,
  key TEXT,
  failures INTEGER NOT NULL DEFAULT 0,
  lock_until BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_configs_org_class ON configs(org_id, class_id);

-- 10. 签到 / 值日
CREATE TABLE attendance (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(org_id),
  class_id TEXT NOT NULL, child_id TEXT NOT NULL,
  date DATE NOT NULL, status TEXT, method TEXT,
  photo_key TEXT, temp TEXT, throat TEXT, hand TEXT, note TEXT,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_attendance_org_child_date ON attendance(org_id, child_id, date DESC);
CREATE INDEX idx_attendance_org_date ON attendance(org_id, date DESC);

CREATE TABLE duty_log (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(org_id),
  class_id TEXT NOT NULL, child_id TEXT NOT NULL,
  duty_id TEXT NOT NULL, date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  confirmed_at TEXT, confirmed_by TEXT,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_duty_log_org_date_duty ON duty_log(org_id, date DESC, duty_id);

-- 11. 保教七集合（不产生流水、不给花；与 ledger 完全隔离）
CREATE TABLE care_health (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES organizations(org_id),
  class_id TEXT NOT NULL, child_id TEXT NOT NULL,
  date DATE NOT NULL, temp TEXT, symptom TEXT[], disposition TEXT,
  notified_at TEXT, taken_at TEXT, observer TEXT, note TEXT,
  at TIMESTAMPTZ NOT NULL DEFAULT now(), deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_care_health_org_child_date ON care_health(org_id, child_id, date DESC);

CREATE TABLE care_medicine (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES organizations(org_id),
  class_id TEXT NOT NULL, child_id TEXT NOT NULL,
  date DATE NOT NULL, name TEXT, dose TEXT, time TEXT,
  guardian TEXT, sign TEXT, verify_by TEXT, status TEXT NOT NULL DEFAULT 'pending',
  note TEXT, at TIMESTAMPTZ NOT NULL DEFAULT now(), deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_care_medicine_org_date_status ON care_medicine(org_id, date DESC, status);

CREATE TABLE care_absence (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES organizations(org_id),
  class_id TEXT NOT NULL, child_id TEXT NOT NULL,
  date DATE NOT NULL, type TEXT, symptoms TEXT, follow_up TEXT,
  contacted_at TEXT, escalated BOOLEAN NOT NULL DEFAULT false, note TEXT,
  at TIMESTAMPTZ NOT NULL DEFAULT now(), deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_care_absence_org_date_symptoms ON care_absence(org_id, date DESC);

CREATE TABLE care_daily (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES organizations(org_id),
  class_id TEXT NOT NULL, child_id TEXT NOT NULL,
  date DATE NOT NULL, category TEXT, value TEXT, note TEXT,
  at TIMESTAMPTZ NOT NULL DEFAULT now(), deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_care_daily_org_child_date ON care_daily(org_id, child_id, date DESC);

CREATE TABLE care_observations (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES organizations(org_id),
  class_id TEXT NOT NULL, child_id TEXT NOT NULL,
  date DATE NOT NULL, text TEXT, tags TEXT[], photo_key TEXT,
  at TIMESTAMPTZ NOT NULL DEFAULT now(), deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_care_obs_org_child_date ON care_observations(org_id, child_id, date DESC);

CREATE TABLE care_handovers (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES organizations(org_id),
  class_id TEXT NOT NULL,                      -- 班级级，无 child_id
  date DATE NOT NULL, from_shift TEXT, to_shift TEXT, text TEXT,
  done BOOLEAN NOT NULL DEFAULT false,
  at TIMESTAMPTZ NOT NULL DEFAULT now(), deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_care_handovers_org_class_date ON care_handovers(org_id, class_id, date DESC);

CREATE TABLE care_danger (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES organizations(org_id),
  class_id TEXT NOT NULL, child_id TEXT NOT NULL,
  date DATE NOT NULL, item TEXT, found_by TEXT, kept_by TEXT,
  returned_to TEXT, returned_at TEXT,
  at TIMESTAMPTZ NOT NULL DEFAULT now(), deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_care_danger_org_date ON care_danger(org_id, date DESC);

-- 12. 设备（教室大屏；非自然人，不进 memberships）
CREATE TABLE devices (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES organizations(org_id),
  name TEXT, kind TEXT, bound_at TIMESTAMPTZ, expire TIMESTAMPTZ, last_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_devices_org_expire ON devices(org_id, expire) WHERE deleted_at IS NULL;

-- 13. 审计：安全事件（保留≥6个月）与成功切换（保留90天）分表
CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES organizations(org_id),
  operator_id TEXT, operator_role TEXT, scope TEXT,
  action TEXT NOT NULL, target JSONB,
  result TEXT NOT NULL,
  from_role TEXT, to_role TEXT,
  retry_count INTEGER, lock_until TEXT, notify_status TEXT,
  ip TEXT, client TEXT, request_id TEXT,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_org_operator_at ON audit_logs(org_id, operator_id, at DESC);
CREATE INDEX idx_audit_org_result_at ON audit_logs(org_id, result, at DESC);

CREATE TABLE switch_logs (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES organizations(org_id),
  user_id TEXT NOT NULL, from_role TEXT, to_role TEXT,
  from_level INTEGER, to_level INTEGER, client TEXT,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_switch_org_user_at ON switch_logs(org_id, user_id, at DESC);

-- 14. 代加通知重试队列（事务外投递，失败告警 sysAdmin）
CREATE TABLE notification_outbox (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES organizations(org_id),
  to_role TEXT NOT NULL DEFAULT 'teacher', to_user_id TEXT NOT NULL,
  class_id TEXT, ledger_id TEXT, attempts INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
  next_retry_at TIMESTAMPTZ, notified_at TIMESTAMPTZ, notify_status TEXT,
  type TEXT, reason TEXT, ref_ledger_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_outbox_org_status_next ON notification_outbox(org_id, status, next_retry_at);

-- 15. 幂等键（org 内唯一；加分/兑换/导入/同步）
CREATE TABLE idempotency_keys (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES organizations(org_id),
  key TEXT NOT NULL, scope TEXT NOT NULL,
  result JSONB, status TEXT NOT NULL DEFAULT 'done',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), completed_at TIMESTAMPTZ,
  UNIQUE (org_id, key)
);

COMMIT;

-- ============================================================
-- DOWN（回滚：逆序删表；仅用于测试环境，生产走 expand/migrate/contract）
-- DROP TABLE IF EXISTS idempotency_keys, notification_outbox, switch_logs, audit_logs,
--   devices, care_danger, care_handovers, care_observations, care_daily,
--   care_absence, care_medicine, care_health, duty_log, attendance, configs,
--   duties, tags, gifts, redeems, ledger, children, parent_child, classes,
--   memberships, users, organizations CASCADE;
-- ============================================================
