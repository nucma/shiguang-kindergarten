<script setup lang="ts">
/**
 * 网页·班级端（教室大屏 / 门口机）—— 设备身份，只读看板
 * 契约：DECISIONS.md §3 + SPEC §5。只显示红花树 / 签到 / 值日 / 喝水 / 倒计时；
 * 禁加分、名册明细、体温/服药/物品代管明细、管理入口、身份切换（公开场合不显敏感，D9）。
 * 投影用 @hhf/core 纯函数（余额不落库）；此处为迁移前占位数据，接入后换 watch 增量。
 */
import { computed } from 'vue';
import { GRADE_RULES, balance, bigOf } from '@hhf/core';
import type { Ledger } from '@hhf/core';
import { StatCard, FlowerBadge } from '@hhf/ui';

interface Row { id: string; name: string; color: string; delta: number }

// 占位数据：接入后由 GET /api/v1/ledger/entries 的设备只读看板令牌替换（仅本班）
const seed: Row[] = [
  { id: 'k1', name: '陈奕礼', color: 'var(--red)', delta: 6 },
  { id: 'k2', name: '王小满', color: 'var(--gold)', delta: 5 },
  { id: 'k3', name: '李知遥', color: 'var(--ok)', delta: 4 },
  { id: 'k4', name: '周予安', color: 'var(--blue)', delta: 3 },
  { id: 'k5', name: '林可心', color: 'var(--red)', delta: 3 },
  { id: 'k6', name: '赵一诺', color: 'var(--gold)', delta: 2 },
];
const ratio = GRADE_RULES.big.mergeRatio;
// 用 core 纯函数投影：余额/大红花由流水现算，不落库、不在前端缓存为真相源
const ledger: Ledger[] = seed.map((r) => ({
  id: `l_${r.id}`, orgId: 'seed', classId: 'seed', childId: r.id,
  delta: r.delta, reason: '', tags: [], batchId: '', operatorId: 'seed',
  onBehalfOfClassId: null, notifiedAt: null, at: '2026-12-09T09:00:00.000Z',
  settleDate: '', void: false, voidAt: '', voidBy: '',
}));
const kids = computed(() => seed.map((r, i) => ({
  ...r,
  rank: i + 1,
  small: balance(ledger, r.id),
  big: bigOf(ledger, r.id, ratio),
})));
const totalSmall = computed(() => seed.reduce((s, r) => s + balance(ledger, r.id), 0));
</script>

<template>
  <main class="board">
    <header class="board__head">
      <div class="board__brand">
        <svg class="ic ic--brand" aria-hidden="true"><use href="#ic-tree" /></svg>
        <div>
          <h1>红花树 · 太阳花班</h1>
          <p class="board__sub">班级大屏 · 只读看板 · 设备已授权</p>
        </div>
      </div>
      <span class="board__badge" role="status">
        <svg class="ic" aria-hidden="true"><use href="#ic-screen" /></svg>只读展示 · 不提供加分入口
      </span>
    </header>

    <section class="stats" aria-label="本班红花概览">
      <StatCard label="本班小红花" :value="totalSmall" icon="ic-flower" />
      <StatCard label="今日已签到" value="20 / 24" icon="ic-calendar" />
      <StatCard label="值日完成" value="3 / 3" icon="ic-broom" />
    </section>

    <section class="tree" aria-labelledby="tree-title">
      <h2 id="tree-title" class="tree__title">
        <svg class="ic" aria-hidden="true"><use href="#ic-flower" /></svg>孩子们的红花
        <span class="tree__note">仅显示本班，不含健康与服药明细</span>
      </h2>
      <ol class="kids">
        <li v-for="k in kids" :key="k.id" class="kid">
          <span class="kid__no" aria-hidden="true">{{ k.rank }}</span>
          <span class="kid__dot" :style="{ background: k.color }" aria-hidden="true">{{ k.name.slice(0, 1) }}</span>
          <span class="kid__name">{{ k.name }}</span>
          <FlowerBadge :count="k.small" label="朵" />
        </li>
      </ol>
    </section>

    <footer class="board__foot">
      <p>数据随云端增量更新；此为迁移前占位。公开屏幕只展示红花与签到，不展示任何敏感保教信息</p>
    </footer>
  </main>
</template>

<style scoped>
.board { max-width: 1280px; margin: 0 auto; padding: var(--space-8) var(--space-6) var(--space-12); }
.board__head { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); flex-wrap: wrap; margin-bottom: var(--space-8); }
.board__brand { display: flex; align-items: center; gap: var(--space-3); }
.board__brand h1 { margin: 0; font-size: var(--fs-4); font-weight: 500; }
.board__sub { margin: var(--space-1) 0 0; color: var(--ink2); font-size: var(--fs-1); }
.ic--brand { width: var(--fs-4); height: var(--fs-4); color: var(--gold); }
.board__badge { display: inline-flex; align-items: center; gap: var(--space-2); padding: var(--space-2) var(--space-3); border: 1px solid var(--line); border-radius: var(--r-sm); color: var(--ink2); font-size: var(--fs-1); }
.stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-4); margin-bottom: var(--space-8); }
.tree__title { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; margin: 0 0 var(--space-4); font-size: var(--fs-3); font-weight: 500; }
.tree__note { color: var(--ink2); font-size: var(--fs-1); font-weight: 400; }
.kids { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-3); }
.kid { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-4); border: 1px solid var(--line); border-radius: var(--r-card); background: var(--paper); }
.kid__no { color: var(--ink2); font-size: var(--fs-1); font-variant-numeric: tabular-nums; }
.kid__dot { width: 40px; height: 40px; flex: none; display: grid; place-items: center; border-radius: 50%; color: var(--paper); font-size: var(--fs-2); font-weight: 500; }
.kid__name { flex: 1; font-size: var(--fs-3); }
.board__foot { margin-top: var(--space-8); color: var(--ink2); font-size: var(--fs-1); }
@media (max-width: 720px) {
  .board { padding: var(--space-4); }
  .stats, .kids { grid-template-columns: 1fr; }
}
</style>
