<script setup lang="ts">
/**
 * StatCard · 统计卡（班级大屏 / 管理端 / 教师端共用）
 * 数字等宽右对齐、tabular-nums；缺值用破折号 — 而非 0 或空（后台数据展示门禁）。
 * 强调值每屏至多一处（accent），默认中性。
 */
withDefaults(defineProps<{
  label: string;
  value: number | string | null;
  suffix?: string;
  icon?: string;
  accent?: boolean;
}>(), { accent: false });
</script>

<template>
  <div class="sc" :class="{ 'sc--accent': accent }">
    <div class="sc__head">
      <svg v-if="icon" class="sc__ic" aria-hidden="true"><use :href="`#${icon}`" /></svg>
      <span class="sc__label">{{ label }}</span>
    </div>
    <div class="sc__value">
      <span class="sc__num">{{ value === null || value === '' ? '—' : value }}</span>
      <span v-if="suffix && value !== null && value !== ''" class="sc__suffix">{{ suffix }}</span>
    </div>
  </div>
</template>

<style scoped>
.sc { padding: var(--space-4); border: 1px solid var(--line); border-radius: var(--r-card); background: var(--paper); }
.sc__head { display: flex; align-items: center; gap: var(--space-2); }
.sc__ic { width: var(--fs-3); height: var(--fs-3); color: var(--ink2); flex: none; }
.sc__label { color: var(--ink2); font-size: var(--fs-1); }
.sc__value { display: flex; align-items: baseline; gap: var(--space-1); margin-top: var(--space-2); text-align: right; }
.sc__num { font-size: var(--fs-4); font-weight: 500; font-variant-numeric: tabular-nums; }
.sc--accent .sc__num { color: var(--red-d); }
.sc__suffix { color: var(--ink2); font-size: var(--fs-1); }
</style>
