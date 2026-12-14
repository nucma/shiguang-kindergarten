<script setup lang="ts">
/**
 * FlowerBadge · 小红花计数徽标（八端共用）
 * 数字用整数（小红花），等宽数字 + tabular-nums；大红花为显示态由 core 投影。
 * 图标只用锁定 sprite 的 ic-flower；尺寸档 16 / 20 / 24；禁 emoji。
 */
withDefaults(defineProps<{
  count: number;
  /** 大红花（金色）还是小红花（花红），默认小红花 */
  kind?: 'small' | 'big';
  /** 数字字号档：sm=12 md=14 lg=18 */
  size?: 'sm' | 'md' | 'lg';
  label?: string;
}>(), { kind: 'small', size: 'md', label: '朵' });
</script>

<template>
  <span class="fb" :class="[`fb--${kind}`, `fb--${size}`]">
    <svg class="fb__ic" aria-hidden="true"><use href="#ic-flower" /></svg>
    <span class="fb__num">{{ count }}</span>
    <span v-if="label" class="fb__unit">{{ label }}</span>
  </span>
</template>

<style scoped>
/* 只用 token；间距取 4/8 网格；字重 ≤500；无阴影无渐变 */
.fb { display: inline-flex; align-items: center; gap: var(--space-1); color: var(--ink); font-variant-numeric: tabular-nums; }
.fb__ic { width: var(--fs-3); height: var(--fs-3); flex: none; color: var(--red-d); }
.fb--big .fb__ic { color: var(--gold); }
.fb__num { font-weight: 500; }
.fb__unit { color: var(--ink2); font-size: var(--fs-1); }
.fb--sm { font-size: var(--fs-1); }
.fb--sm .fb__ic { width: var(--fs-2); height: var(--fs-2); }
.fb--md { font-size: var(--fs-2); }
.fb--lg { font-size: var(--fs-4); }
.fb--lg .fb__ic { width: var(--fs-4); height: var(--fs-4); }
</style>
