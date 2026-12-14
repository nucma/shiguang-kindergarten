# 安全规则 / 归属策略（RLS 等价物）

CloudBase 文档库无 PostgreSQL RLS，用**两层**实现同等效果（SPEC §3.2）：

## 第一层：写入唯一入口 = 云函数

客户端对云数据库**无写权限**。所有写经 `functions/*`，由 `_lib/repo.ts::scoped()`
无条件注入 `orgId`，家长再注入 `childId ∈ parentChild 绑定集`。禁止裸查。

## 第二层：只读 watch 的安全规则

仅对下列集合开放客户端只读 watch，过滤条件：

```
orgId == auth.orgId && childId in auth.allowedChildIds
```

| 集合 | watch | 说明 |
|---|---|---|
| `ledger` | 开 | 家长实时看余额变化 |
| `attendance` | 开 | 签到状态 |
| `dutyLog` | 开 | 值日 |
| `redeems` | 开 | 兑换记录 |
| `care_daily` | 开 | 在园动态 |
| `care_observations` | 开 | 观察（本班教师/该孩家长） |
| `care_health` | **关** | 敏感健康信息，走云函数按需读 + 审计 |
| `care_medicine` | **关** | 服药委托，走云函数 |
| `care_absence` | **关** | 缺勤症状，走云函数 |
| `care_handovers` | **关** | 交接班，家长端不显示 |
| `care_danger` | **关** | 物品代管，家长端不显示 |
| `auditLogs` / `switchLogs` | **关** | 仅 principal/sysAdmin 经云函数读 |

## CloudBase 安全规则示例（JSON）

```json
{
  "ledger": {
    ".read": "auth != null && doc.orgId == auth.orgId && (auth.role === 'teacher' || auth.role === 'principal' || doc.childId in auth.allowedChildIds)",
    ".write": false
  },
  "care_health": {
    ".read": false,
    ".write": false
  },
  "care_medicine": {
    ".read": false,
    ".write": false
  }
}
```

> 敏感集合的家长读一律走 `care` 云函数，服务端写 `auditLogs.sensitive_read`，
> 不依赖客户端 watch（客户端可被篡改）。
