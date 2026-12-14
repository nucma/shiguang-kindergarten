<script setup lang="ts">
/**
 * 网页·家长端 —— 只读、仅自己孩子（骨架）
 * 契约：DECISIONS.md §2.1/§3/§5 + DESIGN-parent-visibility.md §4 + DESIGN-identity.md §0。
 * 硬红线：无身份切换入口、无配置入口、无他人/汇总/排名、无写操作。
 * 降级：模块关→入口不显示；敏感项关→字段自然降级（已晨检/今日有服药安排/今日缺勤/观察无图）。
 * 不出现「部分内容不可见 / 联系老师开启」等暴露配置的误导提示。
 * 真实 scope 由后端 GET /api/v1/parent/scope 每次重算下发；此处用 core 纯函数演示渲染分支。
 */
import { computed, ref } from 'vue';
import {
  DEFAULT_VISIBILITY, DEFAULT_LOCKS, MODULES, resolveVisibility, visibilityVersion,
} from '@hhf/core';
import type { ModuleKey, ResolvedVisibility } from '@hhf/core';
import { ChildAvatar, FlowerBadge, EmptyState } from '@hhf/ui';
import { parentCache } from './cache';

// 演示用有效配置：红花/签到/值日/动态/保教开、观察关；四项敏感默认关且锁定
const orgDefault = { ...DEFAULT_VISIBILITY, care: true } as typeof DEFAULT_VISIBILITY;
const classOverride = { flower: true, attendance: true, duty: true, daily: true, care: true, observation: false };
const resolved: ResolvedVisibility = resolveVisibility(orgDefault, classOverride, DEFAULT_LOCKS);

// 一家长绑多娃：切孩子=范围切换，免重验、留审计；姓名常驻
const children = [
  { id: 'c1', name: '陈奕礼', color: 'var(--red)', v: visibilityVersion(1, 1) },
  { id: 'c2', name: '陈奕安', color: 'var(--gold)', v: visibilityVersion(1, 2) },
];
const currentId = ref(children[0]!.id);
const current = computed(() => children.find((c) => c.id === currentId.value)!);
const cacheHit = computed(() => parentCache.get<string>(current.value.id, current.value.v, 'flower') !== null);

/** 入口只按 allowedKeys 渲染；模块关不出现（不是置灰） */
function moduleOn(key: ModuleKey): boolean {
  return resolved[key] === true;
}

function switchChild(id: string): void {
  if (id === currentId.value) return;
  // 先清旧孩子缓存 → 再切；严禁加载态闪现上一个孩子的记录
  parentCache.clearChild(current.value.id);
  currentId.value = id;
}
</script>

<template>
  <main class="parent">
    <header class="parent__head">
      <div class="parent__brand">
        <svg class="ic ic--brand" aria-hidden="true"><use href="#ic-flower" /></svg>
        <h1>红花树</h1>
      </div>
      <!-- 家长端无身份切换控件；当前孩子姓名常驻 -->
      <div class="child-pick">
        <ChildAvatar :name="current.name" :color="current.color" size="sm" decorative />
        <span class="child-pick__name">{{ current.name }}</span>
        <svg class="ic" aria-hidden="true"><use href="#ic-next" /></svg>
        <label class="sr-only" for="child-select">切换孩子</label>
        <select id="child-select" class="child-pick__select" :value="currentId" @change="switchChild(($event.target as HTMLSelectElement).value)">
          <option v-for="c in children" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
      </div>
    </header>

    <section v-if="moduleOn('flower')" class="card" aria-labelledby="flower-title">
      <h2 id="flower-title" class="card__title"><svg class="ic" aria-hidden="true"><use href="#ic-flower" /></svg>我的红花</h2>
      <div class="card__body">
        <FlowerBadge :count="6" label="朵" size="lg" />
        <p class="card__note">已合成大红花 1 朵 · 兑换记录 1 笔</p>
      </div>
      <p class="card__hint">切换孩子后数据按该孩子重新加载，不显示上一个孩子的记录</p>
    </section>

    <section v-if="moduleOn('attendance')" class="card" aria-labelledby="att-title">
      <h2 id="att-title" class="card__title"><svg class="ic" aria-hidden="true"><use href="#ic-calendar" /></svg>我的签到</h2>
      <div class="card__body"><p class="card__value">本周连续签到 5 天</p></div>
    </section>

    <section v-if="moduleOn('duty')" class="card" aria-labelledby="duty-title">
      <h2 id="duty-title" class="card__title"><svg class="ic" aria-hidden="true"><use href="#ic-broom" /></svg>为班级做过</h2>
      <div class="card__body"><p class="card__value">本周值日 1 次 · 发书 2 次</p></div>
    </section>

    <section v-if="moduleOn('daily')" class="card" aria-labelledby="daily-title">
      <h2 id="daily-title" class="card__title"><svg class="ic" aria-hidden="true"><use href="#ic-book" /></svg>在园动态</h2>
      <div class="card__body"><p class="card__value">今天午睡后自己叠了被子</p></div>
    </section>

    <!-- 保教模块开、四项敏感关：字段自然降级，读起来像本来就没这项 -->
    <section v-if="moduleOn('care')" class="card" aria-labelledby="care-title">
      <h2 id="care-title" class="card__title"><svg class="ic" aria-hidden="true"><use href="#ic-heart" /></svg>今日保教</h2>
      <ul class="care-list">
        <li>晨检 · 已晨检</li>
        <li>服药 · 今日有服药安排</li>
        <li>缺勤 · 今日正常到园</li>
      </ul>
      <p class="card__note">按需读取，非实时推送；加载失败时保留当前孩子已读内容并就地提示重试</p>
    </section>

    <!-- observation 模块关 → 入口根本不渲染（无置灰、无「部分内容对你不可见」提示） -->

    <EmptyState
      v-if="!cacheHit"
      icon="ic-info"
      title="数据来自实时同步"
      hint="切换孩子或首次进入时会重新加载该孩子的记录"
    />

    <footer class="parent__foot">家长端只读 · 仅 {{ current.name }} 的数据 · 无身份切换与设置入口</footer>
  </main>
</template>

<style scoped>
.parent { max-width: 720px; margin: 0 auto; padding: var(--space-6) var(--space-4) var(--space-12); }
.parent__head { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); flex-wrap: wrap; margin-bottom: var(--space-6); }
.parent__brand { display: flex; align-items: center; gap: var(--space-2); }
.parent__brand h1 { margin: 0; font-size: var(--fs-3); font-weight: 500; }
.ic--brand { width: var(--fs-3); height: var(--fs-3); color: var(--red-d); }
.child-pick { position: relative; display: inline-flex; align-items: center; gap: var(--space-2); min-height: 44px; padding: var(--space-1) var(--space-2); border: 1px solid var(--line); border-radius: var(--r-sm); }
.child-pick__name { font-size: var(--fs-2); }
.child-pick__select { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.child-pick__select:focus-visible { outline: 2px solid var(--red-d); outline-offset: 2px; border-radius: var(--r-sm); }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; }
.card { margin-bottom: var(--space-4); padding: var(--space-4); border: 1px solid var(--line); border-radius: var(--r-card); background: var(--paper); }
.card__title { display: flex; align-items: center; gap: var(--space-2); margin: 0; font-size: var(--fs-2); font-weight: 500; }
.card__body { margin-top: var(--space-3); }
.card__value { margin: 0; font-size: var(--fs-2); }
.card__note { margin: var(--space-2) 0 0; color: var(--ink2); font-size: var(--fs-1); }
.card__hint { margin: var(--space-4) 0 0; padding: var(--space-2); border-radius: var(--r-sm); background: var(--paper2); color: var(--ink2); font-size: var(--fs-1); }
.care-list { list-style: none; margin: var(--space-3) 0 0; padding: 0; }
.care-list li { padding: var(--space-2) 0; border-bottom: 1px solid var(--line2); font-size: var(--fs-2); }
.parent__foot { margin-top: var(--space-8); color: var(--ink2); font-size: var(--fs-1); text-align: center; }
</style>
