# ADR-005: 租户边界 = 园所（orgId），数据访问层无条件注入

- 状态：已接受
- 日期：2026-12-09（依据 SPEC §3、DECISIONS §5、INVARIANTS #3/#4；既有结论留痕）
- 决策者：高见远（架构师）
- 关联决策：ADR-002（后端）、ADR-003（认证）

## 背景
> 什么力量迫如果我们现在必须做这个决定。

系统要给多家幼儿园用，园所之间互不可见；家长只读绑定孩子、教师限本班、园长全园、sysAdmin 默认零儿童明细。现状 `config.classLevel` 全班一套、无班级归属，认证三套并行。若归属过滤散落在业务代码里，漏一处就是跨园/跨娃越权（IDOR，安全基线头号事故源）。

## 决策
> 一句话，主动语态：「我们将采用…」

我们将以 **园所 = 租户（orgId）** 作为唯一租户维度：每张业务表必带 `orgId`，班级数据再带 `classId`，孩子数据再带 `childId`；所有写入经云函数，`_lib/repo.ts` 无条件注入 `orgId`，家长再注入 `childId ∈ parentChild 绑定集`、教师注入 `classId ∈ 绑定集`。禁止裸 `collection().get()`。文档库无 PostgreSQL RLS，用「云函数归属注入 + 数据库安全规则只读 watch」两层实现同等效果：`ledger/attendance/dutyLog/redeems/care_daily/care_observations` 开放只读 watch 并按归属过滤，敏感集合 `care_health/care_medicine/care_absence` 禁 watch 走云函数。文件对象 key = `orgId/classId/childId/<随机id>`，下载走签名 URL 校验归属。跨园访问双人审批 + 审计（sysAdmin）。

## 后果
- 变容易的：
  - 越权收口到一处数据访问层，A 园 token 读 B 园资源 → 404，家长读他人孩子 → 404（INVARIANTS #4，越权用例强制覆盖）。
  - 缓存/文件 key 含 orgId，避免跨租户串数据。
- 变困难的：
  - 归属后补要改所有表和查询（SPEC 标「高」），必须一次成型；新增集合/接口都要带上归属字段与过滤。
  - 文档库无 RLS，靠代码纪律 + 门禁兜底，任何绕过 `_lib/repo.ts` 的直查都是事故预备队。
  - 时间统一 UTC 字符串存储、按园所时区展示（INVARIANTS #11）。
- 引出的新决策：RPO/RTO（BACKUP.md）；家长可见性归属落点（SPEC §4A，机构默认 + 班级覆盖，仍受 orgId 边界约束）。

## 备选方案
| 方案 | 为什么没选 |
|---|---|
| 班级作为租户 | 园所是管理与结算主体，班级是园所下的一级实体；班级作租户无法表达园所级默认/审计 |
| 不设归属、靠前端隐藏 | 改 URL/调接口即越权，安全基线明确否决 |
| 每园一套独立数据库 | 运维成本高、MVP 阶段不可承受；共享库 + orgId 字段隔离足够 |

> **不可变**：已接受后不得修改本文件；改变主意请新建 ADR 并标注「取代」。
