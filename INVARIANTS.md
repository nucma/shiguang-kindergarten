# 全局不变量（INVARIANTS）

> 只写**可判定**的约束。每条给一个「能在代码里搜到」的正例，否则不算。
> 本文件对应幼儿积分多端化项目；每个 Phase 结束跑 `coherence_check.py`，违反即不得进入下一阶段。

| # | 不变量 | 反例（禁止） | 正例（照做） |
|---|--------|--------------|--------------|
| 1 | 账本是唯一真相源：余额、大红花、进度全是投影，不落库缓存 | `children.redFlowers = 7` 或缓存 balance 字段 | `balance(ledger, childId)` 由流水纯函数计算 |
| 2 | 流水只追加 + 软撤，永不物理删除 | `DELETE FROM ledger WHERE id=...` | `ledger.void=true; voidAt; voidBy` 留痕 |
| 3 | 所有业务表带归属字段 orgId；班级级再带 classIds | `collection('ledger').get()` 裸查 | `_lib/repo.ts` 无条件拼 `orgId`，家长再拼 `childId ∈ 绑定集` |
| 4 | 家长只读且仅限绑定孩子，服务端过滤 | 前端传 `childId` 由客户端决定可见范围 | `parentChild` 绑定表服务端生成 `allowedChildIds`，越界返回 404 |
| 5 | 口令令牌是 scope 不是成员角色，不可切换身份 | `memberships` 里插 `pin:readonly` 行 | `token.scope='pin:readonly'`；固定 childId；调 switch-identity 一律 403 |
| 6 | 自然人角色固定四级，不设独立班主任身份 | `memberships.role='headTeacher'` | `parent(0)/teacher(1)/principal(2)/sysAdmin(3)`；主班仅 `classes.headTeacherId` 岗位标记 |
| 7 | 升权 Δ≥1 服务端重验并重签令牌，旧令牌立即失效 | 前端弹框成功即提升权限 | `POST /me/switch-identity` 后端校验 + 重签；失败写 auditLogs |
| 8 | 七类保教记录不进账本、不计分、不排名 | 晨检体温写入 `ledger` | `care_*` 七集合独立；不给花；交接班/物品代管家长端不可见 |
| 9 | 对外错误带机器可读 code | `throw new Error('失败')` | `{ code: 'FORBIDDEN_CROSS_ORG' }` |
| 10 | 兑换/撤销三件事同事务，按 ledgerId 精确对冲 | 按「孩子+理由」模糊匹配流水 | 事务内 ledger + redeems + 库存，幂等键去重 |
| 11 | 时间统一 UTC 存储、按园所时区展示 | `new Date()` 直接入库当本地时间 | `iso()` 产 UTC；展示层按 org 时区格式化 |
| 12 | ID 只用一种生成方式 | 混用自增 id 和随机串 | 全端 `uid(prefix)` 统一生成 |
| 13 | 图标只用本地 Remix Icon SVG sprite，不用 emoji | `<span>😊</span>` 作功能图标 | `<svg><use href="#ic-flower"/></svg>` |
| 14 | 布局间距全部为 4 的倍数（8px 网格） | `padding: 13px` / `gap: 7px` | `padding: 12px` / `gap: 8px`；边框 1px 与视效不受限 |
| 15 | 桌面壳不自带 Chromium | Electron 打包 100+MB 浏览器 | Tauri 2 用系统 WebView2 |
