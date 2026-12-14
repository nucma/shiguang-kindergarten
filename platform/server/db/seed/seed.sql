-- seed.sql · 一个测试园所种子数据（全虚构，无真实个人信息）
-- 2 班 / 3 教师 / 6 孩子 / 1 园长 / 2 家长；口令为测试固定值，仅开发环境使用。
-- 依赖：先执行 001_init.sql。可重复执行（ON CONFLICT DO NOTHING）。

BEGIN;

INSERT INTO organizations (org_id, name, plan, tz) VALUES
  ('org_demo01', '示范幼儿园（测试数据）', 'free', 'Asia/Shanghai')
ON CONFLICT (org_id) DO NOTHING;

-- 用户：3 教师 + 1 园长 + 2 家长（password_hash 为占位哈希，非真实口令）
INSERT INTO users (user_id, openid, phone_hash, display_name, password_hash) VALUES
  ('u_principal', 'demo_principal', 'h_p', '测试园长', '$2b$10$placeholder'),
  ('u_t1', 'demo_t1', 'h_t1', '测试教师一', '$2b$10$placeholder'),
  ('u_t2', 'demo_t2', 'h_t2', '测试教师二', '$2b$10$placeholder'),
  ('u_t3', 'demo_t3', 'h_t3', '测试教师三', '$2b$10$placeholder'),
  ('u_p1', 'demo_p1', 'h_p1', '测试家长一', '$2b$10$placeholder'),
  ('u_p2', 'demo_p2', 'h_p2', '测试家长二', '$2b$10$placeholder')
ON CONFLICT (user_id) DO NOTHING;

-- 身份绑定：教师本班、园长全园、家长各绑孩子
INSERT INTO memberships (id, org_id, user_id, role, class_ids) VALUES
  ('m_p',   'org_demo01', 'u_principal', 'principal', ARRAY['cls_a','cls_b']),
  ('m_t1',  'org_demo01', 'u_t1', 'teacher', ARRAY['cls_a']),
  ('m_t2',  'org_demo01', 'u_t2', 'teacher', ARRAY['cls_a','cls_b']),
  ('m_t3',  'org_demo01', 'u_t3', 'teacher', ARRAY['cls_b']),
  ('m_par1','org_demo01', 'u_p1', 'parent', ARRAY[]::text[]),
  ('m_par2','org_demo01', 'u_p2', 'parent', ARRAY[]::text[])
ON CONFLICT (id) DO NOTHING;

-- 班级：head_teacher_id 是岗位标记（主班教师 user）
INSERT INTO classes (org_id, class_id, name, grade, head_teacher_id, teacher_ids, term) VALUES
  ('org_demo01', 'cls_a', '小一班', 'small', 'u_t1', ARRAY['u_t1','u_t2'], '2026-秋'),
  ('org_demo01', 'cls_b', '中二班', 'mid',   'u_t3', ARRAY['u_t2','u_t3'], '2026-秋')
ON CONFLICT (org_id, class_id) DO NOTHING;

-- 孩子：6 名，虚构姓名，parent_code 为 6 位测试口令
INSERT INTO children (org_id, child_id, class_id, name, gender, active, parent_code, joined_at) VALUES
  ('org_demo01','ch_01','cls_a','测试孩A1','M',true,'100001','2026-09-01'),
  ('org_demo01','ch_02','cls_a','测试孩A2','F',true,'100002','2026-09-01'),
  ('org_demo01','ch_03','cls_a','测试孩A3','M',true,'100003','2026-09-01'),
  ('org_demo01','ch_04','cls_b','测试孩B1','F',true,'100004','2026-09-01'),
  ('org_demo01','ch_05','cls_b','测试孩B2','M',true,'100005','2026-09-01'),
  ('org_demo01','ch_06','cls_b','测试孩B3','F',true,'100006','2026-09-01')
ON CONFLICT (org_id, child_id) DO NOTHING;

-- 家长—孩子绑定：家长一绑两个孩子（D3 多娃），家长二绑一个
INSERT INTO parent_child (id, org_id, parent_user_id, child_id, relation) VALUES
  ('pc_1','org_demo01','u_p1','ch_01','母亲'),
  ('pc_2','org_demo01','u_p1','ch_04','母亲'),
  ('pc_3','org_demo01','u_p2','ch_02','父亲')
ON CONFLICT (id) DO NOTHING;

-- 规则配置（每班一套；合成比/日上限/签到/安全）
INSERT INTO configs (id, org_id, class_id, class_level, grades) VALUES
  ('cfg_a','org_demo01','cls_a','small',
   '{"small":{"mergeRatio":5,"dailyLimit":8,"honorRatio":0.6,"instantRedeem":true}}'::jsonb),
  ('cfg_b','org_demo01','cls_b','mid',
   '{"mid":{"mergeRatio":8,"dailyLimit":6,"honorRatio":0.8,"instantRedeem":true}}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- 礼品/标签/值日（园所级默认）
INSERT INTO gifts (org_id, gift_id, name, type, cost_big, stock, fulfill, grades) VALUES
  ('org_demo01','g_sticker','贴纸一张','item',1,60,'now',ARRAY['small','mid']),
  ('org_demo01','g_nap','当值日班长一次','honor',2,0,'later',ARRAY['small','mid'])
ON CONFLICT (org_id, gift_id) DO NOTHING;

INSERT INTO tags (org_id, tag_id, name, color, grades) VALUES
  ('org_demo01','t_help','乐于助人','#D0575A',ARRAY['small','mid']),
  ('org_demo01','t_focus','专注认真','#8AA6BE',ARRAY['small','mid'])
ON CONFLICT (org_id, tag_id) DO NOTHING;

INSERT INTO duties (org_id, duty_id, name, sort_order, grades) VALUES
  ('org_demo01','d_napkin','收发餐巾纸',1,ARRAY['small','mid']),
  ('org_demo01','d_towel','收小毛巾',2,ARRAY['small','mid'])
ON CONFLICT (org_id, duty_id) DO NOTHING;

-- 若干账本流水（余额由流水投影，不落库）
INSERT INTO ledger (id, org_id, class_id, child_id, delta, reason, tags, operator_id, at) VALUES
  ('l_s1','org_demo01','cls_a','ch_01', 1,'自己吃饭',ARRAY['t_focus'],'u_t1','2026-12-01T09:00:00Z'),
  ('l_s2','org_demo01','cls_a','ch_01', 1,'乐于助人',ARRAY['t_help'],'u_t1','2026-12-02T09:00:00Z'),
  ('l_s3','org_demo01','cls_b','ch_04', 1,'勇敢表达',ARRAY[]::text[],'u_t3','2026-12-02T10:00:00Z')
ON CONFLICT (id) DO NOTHING;

COMMIT;
