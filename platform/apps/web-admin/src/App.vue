<script setup lang="ts">
/**
 * 网页·管理端（园所级，园长管理员）—— 骨架
 * 契约：DECISIONS.md §3 + SPEC §5。管多班 / 教师 / 孩子 / 权限 / 规则 / 礼品 / 设备 / 审计。
 * 边界：D1 默认只读、日常加分不走这里（园长走独立代加端点 + 通知主班教师 + 审计）；
 *       身份可切教师但系统管理员不进切换菜单；配置入口含全园默认 + 锁定 + 任意班覆盖。
 * 此处只渲染园所概览与入口，不加载任何儿童明细（sysAdmin 默认零明细的口径同样尊重）。
 */
import { ref } from 'vue';
import { StatCard, EmptyState } from '@hhf/ui';

const classes = [
  { name: '太阳花班', kids: 24, teacher: '许老师' },
  { name: '蒲公英班', kids: 22, teacher: '周老师' },
  { name: '小树苗班', kids: 20, teacher: '林老师' },
];
const view = ref<'overview' | 'visibility'>('overview');
</script>

<template>
  <main class="admin">
    <header class="admin__head">
      <div class="admin__brand">
        <svg class="ic ic--brand" aria-hidden="true"><use href="#ic-shield" /></svg>
        <div>
          <h1>园所管理</h1>
          <p class="admin__sub">红花幼儿园 · 园长管理员 · 园所级</p>
        </div>
      </div>
      <nav class="tabs" aria-label="管理导航">
        <button type="button" class="tab" :class="{ 'tab--on': view === 'overview' }" :aria-pressed="view === 'overview'" @click="view = 'overview'">
          <svg class="ic" aria-hidden="true"><use href="#ic-group" /></svg>园所概览
        </button>
        <button type="button" class="tab" :class="{ 'tab--on': view === 'visibility' }" :aria-pressed="view === 'visibility'" @click="view = 'visibility'">
          <svg class="ic" aria-hidden="true"><use href="#ic-eye" /></svg>家长可见
        </button>
      </nav>
    </header>

    <template v-if="view === 'overview'">
      <section class="stats" aria-label="园所概览">
        <StatCard label="班级数" :value="classes.length" icon="ic-group" />
        <StatCard label="在园孩子" :value="classes.reduce((s, c) => s + c.kids, 0)" icon="ic-users" />
        <StatCard label="待处理代加通知" :value="0" icon="ic-clock" suffix="条" />
      </section>

      <section class="panel" aria-labelledby="class-title">
        <h2 id="class-title" class="panel__title">
          <svg class="ic" aria-hidden="true"><use href="#ic-group" /></svg>班级
          <span class="panel__note">园长按 orgId 查看全园；日常加分不在本端</span>
        </h2>
        <ul class="classes">
          <li v-for="c in classes" :key="c.name" class="class">
            <span class="class__name">{{ c.name }}</span>
            <span class="class__meta">{{ c.kids }} 人 · 主班 {{ c.teacher }}</span>
          </li>
        </ul>
      </section>

      <p class="foot">
        园长如需加分，走独立「代加」端点：必填目标班级、记审计、通知该班主班教师（岗位标记），
        失败不回滚账本、重试 3 次后告警；普通加分端点对园长返回 403
      </p>
    </template>

    <template v-else>
      <section class="panel" aria-labelledby="vis-title">
        <h2 id="vis-title" class="panel__title">
          <svg class="ic ic--accent" aria-hidden="true"><use href="#ic-cog" /></svg>家长可见性（全园）
        </h2>
        <EmptyState
          icon="ic-info"
          title="全园默认尚未接入"
          hint="接入后在此设置全园默认值、锁定四项敏感项，并可覆盖任意班级；变更会记审计"
        />
      </section>
      <p class="foot">配置只影响家长只读视图、不改业务数据；敏感项开启、园所锁定/解锁需二次确认并记高等级审计</p>
    </template>
  </main>
</template>

<style scoped>
.admin { max-width: 1080px; margin: 0 auto; padding: var(--space-8) var(--space-6) var(--space-12); }
.admin__head { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); flex-wrap: wrap; margin-bottom: var(--space-8); }
.admin__brand { display: flex; align-items: center; gap: var(--space-3); }
.admin__brand h1 { margin: 0; font-size: var(--fs-4); font-weight: 500; }
.admin__sub { margin: var(--space-1) 0 0; color: var(--ink2); font-size: var(--fs-1); }
.ic--brand { width: var(--fs-4); height: var(--fs-4); color: var(--red-d); }
.ic--accent { color: var(--red-d); }
.tabs { display: inline-flex; gap: var(--space-1); padding: var(--space-1); border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--paper); }
.tab { display: inline-flex; align-items: center; gap: var(--space-1); min-height: 36px; padding: 0 var(--space-3); border: 0; border-radius: var(--r-sm); background: none; color: var(--ink2); font: inherit; font-size: var(--fs-1); cursor: pointer; transition: background-color 150ms ease, color 150ms ease; }
.tab:hover { background: var(--red-soft); }
.tab--on { background: var(--red-d); color: var(--paper); }
.stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-4); margin-bottom: var(--space-6); }
.panel { padding: var(--space-6); border: 1px solid var(--line); border-radius: var(--r-card); background: var(--paper); }
.panel__title { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; margin: 0 0 var(--space-4); font-size: var(--fs-3); font-weight: 500; }
.panel__note { color: var(--ink2); font-size: var(--fs-1); font-weight: 400; }
.classes { list-style: none; margin: 0; padding: 0; }
.class { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); padding: var(--space-3) 0; border-bottom: 1px solid var(--line2); }
.class:last-child { border-bottom: 0; }
.class__name { font-size: var(--fs-2); }
.class__meta { color: var(--ink2); font-size: var(--fs-1); }
.foot { margin-top: var(--space-6); color: var(--ink2); font-size: var(--fs-1); }
@media (max-width: 720px) { .admin { padding: var(--space-4); } .stats { grid-template-columns: 1fr; } .class { flex-wrap: wrap; } }
</style>
