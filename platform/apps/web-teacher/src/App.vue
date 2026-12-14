<script setup lang="ts">
import { computed, ref } from 'vue';
import { DEFAULT_LOCKS, DEFAULT_VISIBILITY, GRADE_RULES, balance, bigOf, progressToNext } from '@hhf/core';
import type {
  Ledger,
  ParentVisibility,
  VisibilityLocks,
  ClassVisibilityOverride,
  ResolvedVisibility,
} from '@hhf/core';
import VisibilityPanel from './VisibilityPanel.vue';

/**
 * 迁移前占位，服务端接入后替换。
 * 替换为 GET /api/v1/children + GET /api/v1/ledger/entries 的实时数据；
 * 投影逻辑（balance / bigOf / progressToNext）保持不变，服务端权威重算。
 */
const SEED: {
  children: Array<{ id: string; name: string; color: string }>;
  ledger: Array<{ childId: string; delta: number; reason: string; at: string; void: boolean; tags: string[] }>;
} = {
  children: [
    { id: 'c1', name: '陈奕礼', color: '#E59597' },
    { id: 'c2', name: '王小满', color: '#D9A441' },
    { id: 'c3', name: '李知遥', color: '#8FB08F' },
    { id: 'c4', name: '周予安', color: '#8AA6BE' },
  ],
  ledger: [
    { childId: 'c1', delta: 1, reason: '帮小朋友系鞋带', at: '2026-12-08T09:12:00.000Z', void: false, tags: ['help'] },
    { childId: 'c1', delta: 1, reason: '午睡后自己叠被子', at: '2026-12-08T12:40:00.000Z', void: false, tags: ['self'] },
    { childId: 'c1', delta: 1, reason: '把玩具分给大家', at: '2026-12-09T10:04:00.000Z', void: false, tags: ['share'] },
    { childId: 'c1', delta: 1, reason: '重复点击误加', at: '2026-12-09T10:04:20.000Z', void: true, tags: [] },
    { childId: 'c2', delta: 1, reason: '讲故事声音很响亮', at: '2026-12-07T10:20:00.000Z', void: false, tags: ['brave'] },
    { childId: 'c2', delta: 1, reason: '一整个上午都很专心', at: '2026-12-08T11:00:00.000Z', void: false, tags: ['focus'] },
    { childId: 'c3', delta: 1, reason: '主动把椅子摆好', at: '2026-12-08T15:10:00.000Z', void: false, tags: ['tidy'] },
    { childId: 'c4', delta: 1, reason: '看见老师主动问好', at: '2026-12-09T08:30:00.000Z', void: false, tags: ['polite'] },
    { childId: 'c4', delta: -10, reason: '兑换：恐龙贴纸一张', at: '2026-12-09T09:00:00.000Z', void: false, tags: [] },
  ],
};

function toLedger(rows: typeof SEED.ledger): Ledger[] {
  return rows.map((r, i) => ({
    id: `l_seed_${i}`,
    orgId: 'seed',
    classId: 'seed',
    childId: r.childId,
    delta: r.delta,
    reason: r.reason,
    tags: r.tags,
    batchId: '',
    operatorId: 'seed',
    onBehalfOfClassId: null,
    notifiedAt: null,
    at: r.at,
    settleDate: '',
    void: r.void,
    voidAt: '',
    voidBy: '',
  }));
}

const ledger = toLedger(SEED.ledger);
const ratio = GRADE_RULES.big.mergeRatio;

const children = computed(() =>
  SEED.children.map((c) => ({
    ...c,
    small: balance(ledger, c.id),
    big: bigOf(ledger, c.id, ratio),
    progress: progressToNext(ledger, c.id, ratio),
  })),
);

const totalSmall = computed(() => SEED.children.reduce((sum, c) => sum + balance(ledger, c.id), 0));
const totalBig = computed(() => SEED.children.reduce((sum, c) => sum + bigOf(ledger, c.id, ratio), 0));

/** 两个真实可切换的页面：红花树 / 家长可见性设置。 */
type View = 'tree' | 'settings';
const view = ref<View>('tree');
const orgDefault: ParentVisibility = { ...DEFAULT_VISIBILITY };
const locks: VisibilityLocks = { ...DEFAULT_LOCKS };
const saveMessage = ref('');

function onVisibilitySave(payload: {
  classId: string;
  override: ClassVisibilityOverride;
  version: string;
  resolved: ResolvedVisibility;
}): void {
  saveMessage.value = `本班设置已提交（指纹 ${payload.version}，覆盖 ${Object.keys(payload.override).length} 项）；后端接入后由服务端持久化并权威重算。`;
}
</script>

<template>
  <main class="page">
    <header class="head">
      <div class="brand">
        <svg class="ic ic--brand" aria-hidden="true"><use href="#ic-flower" /></svg>
        <div>
          <h1>红花树</h1>
          <p class="sub">太阳花班 · 大班 · 教师端</p>
        </div>
      </div>
      <div class="head__right">
        <span class="chip">迁移前占位数据</span>
        <div class="views" role="group" aria-label="页面切换">
          <button
            type="button"
            class="view-btn"
            :class="{ 'view-btn--on': view === 'tree' }"
            :aria-pressed="view === 'tree'"
            @click="view = 'tree'"
          >
            <svg class="ic ic--tiny" aria-hidden="true"><use href="#ic-flower" /></svg>红花树
          </button>
          <button
            type="button"
            class="view-btn"
            :class="{ 'view-btn--on': view === 'settings' }"
            :aria-pressed="view === 'settings'"
            @click="view = 'settings'"
          >
            <svg class="ic ic--tiny" aria-hidden="true"><use href="#ic-cog" /></svg>可见性设置
          </button>
        </div>
      </div>
    </header>

    <template v-if="view === 'tree'">
    <section class="summary" aria-label="本班红花概览">
      <div class="stat">
        <span class="stat__label">本班小红花</span>
        <strong class="stat__value">{{ totalSmall }}</strong>
      </div>
      <div class="stat">
        <span class="stat__label">已合成大红花</span>
        <strong class="stat__value stat__value--accent">{{ totalBig }}</strong>
      </div>
      <div class="stat">
        <span class="stat__label">合成比</span>
        <strong class="stat__value">{{ ratio }} : 1</strong>
      </div>
    </section>

    <section class="section" aria-labelledby="tree-title">
      <h2 id="tree-title" class="section__title">
        <svg class="ic" aria-hidden="true"><use href="#ic-users" /></svg>
        孩子们<span class="count">{{ children.length }} 人</span>
      </h2>

      <ul class="tree">
        <li v-for="c in children" :key="c.id" class="card">
          <div class="avatar" :style="{ background: c.color }" aria-hidden="true">{{ c.name.slice(0, 1) }}</div>
          <div class="card__body">
            <div class="card__row">
              <span class="name">{{ c.name }}</span>
              <span class="flowers">
                <svg class="ic ic--red" aria-hidden="true"><use href="#ic-flower" /></svg>
                {{ c.small }}
              </span>
            </div>
            <div class="card__row card__row--sub">
              <span>大红花 {{ c.big }} 朵</span>
              <span>再得 {{ ratio - c.progress.have }} 朵合 1 朵</span>
            </div>
            <div
              class="bar"
              role="progressbar"
              :aria-valuenow="c.progress.have"
              :aria-valuemin="0"
              :aria-valuemax="c.progress.ratio"
              :aria-label="`${c.name} 合成进度`"
            >
              <span class="bar__fill" :style="{ width: `${c.progress.pct}%` }"></span>
            </div>
          </div>
        </li>
      </ul>
    </section>

    <p class="foot">
      余额、大红花与进度均由 <code>@hhf/core/ledger</code> 从流水投影，未落库缓存；服务端接入后由
      <code>GET /api/v1/ledger/entries</code> 替换以上占位数据，并由服务端权威重算。
    </p>
    </template>

    <template v-else>
      <VisibilityPanel
        :org-default="orgDefault"
        :locks="locks"
        class-id="seed"
        class-name="太阳花班"
        :org-version="1"
        :class-version="1"
        @save="onVisibilitySave"
      />
      <p v-if="saveMessage" class="foot" role="status">{{ saveMessage }}</p>
      <p class="foot">
        合并规则由 <code>@hhf/core/visibility</code> 纯函数计算：园所默认 → 班级覆盖 → 园所锁定 →
        敏感项父模块闸口 → 硬红线恒 false。教师只能改本班未锁定项。
      </p>
    </template>
  </main>
</template>

<style scoped>
.page { max-width: 960px; margin: 0 auto; padding: var(--space-8) var(--space-4); }
.head { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); margin-bottom: var(--space-6); }
.brand { display: flex; align-items: center; gap: var(--space-3); }
.brand h1 { margin: 0; font-size: var(--fs-4); line-height: 1.2; font-weight: 600; }
.sub { margin: var(--space-1) 0 0; color: var(--ink2); font-size: var(--fs-1); }
.chip { padding: var(--space-1) var(--space-2); border: 1px solid var(--line); border-radius: var(--r-sm); color: var(--ink2); font-size: var(--fs-1); }
.head__right { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; justify-content: flex-end; }
.views { display: inline-flex; gap: var(--space-1); padding: var(--space-1); border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--surface); }
.view-btn { display: inline-flex; align-items: center; gap: var(--space-1); min-height: 36px; padding: 0 var(--space-3); border: 0; border-radius: var(--r-sm); background: none; color: var(--ink2); font: inherit; font-size: var(--fs-1); cursor: pointer; transition: background-color 150ms ease, color 150ms ease; }
.view-btn:hover { background: var(--red-soft); }
.view-btn--on { background: var(--red-d); color: var(--surface); }
.view-btn--on:hover { background: var(--red-d); }
.ic { width: var(--fs-3); height: var(--fs-3); flex: none; }
.ic--tiny { width: var(--fs-2); height: var(--fs-2); }
.ic--brand { width: var(--fs-4); height: var(--fs-4); color: var(--red-d); }
.ic--red { width: var(--fs-2); height: var(--fs-2); color: var(--red-d); }
.summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); margin-bottom: var(--space-8); }
.stat { padding: var(--space-4); border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); }
.stat__label { display: block; color: var(--ink2); font-size: var(--fs-1); }
.stat__value { display: block; margin-top: var(--space-2); font-size: var(--fs-4); font-weight: 600; font-variant-numeric: tabular-nums; }
.stat__value--accent { color: var(--red-d); }
.section__title { display: flex; align-items: center; gap: var(--space-2); margin: 0 0 var(--space-4); font-size: var(--fs-3); font-weight: 600; }
.count { margin-left: var(--space-2); color: var(--ink2); font-size: var(--fs-1); font-weight: 400; }
.tree { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-3); }
.card { display: flex; align-items: center; gap: var(--space-4); padding: var(--space-4); border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); }
.avatar { width: 40px; height: 40px; flex: none; display: grid; place-items: center; border-radius: 50%; color: var(--surface); font-size: var(--fs-2); font-weight: 600; }
.card__body { flex: 1; min-width: 0; }
.card__row { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); }
.card__row--sub { margin-top: var(--space-1); color: var(--ink2); font-size: var(--fs-1); }
.name { font-size: var(--fs-2); font-weight: 500; }
.flowers { display: inline-flex; align-items: center; gap: var(--space-1); font-size: var(--fs-2); font-weight: 600; font-variant-numeric: tabular-nums; }
.bar { height: var(--space-1); margin-top: var(--space-2); border-radius: 999px; background: var(--red-soft); overflow: hidden; }
.bar__fill { display: block; height: 100%; border-radius: 999px; background: var(--red-d); }
.foot { margin-top: var(--space-8); color: var(--ink2); font-size: var(--fs-1); }
code { font-family: ui-monospace, "JetBrains Mono", monospace; }
@media (max-width: 640px) {
  .summary { grid-template-columns: 1fr; }
  .page { padding: var(--space-4); }
  .head { flex-wrap: wrap; }
  .head__right { flex-wrap: wrap; }
}
</style>
