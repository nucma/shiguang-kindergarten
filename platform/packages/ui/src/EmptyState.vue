<script setup lang="ts">
/**
 * EmptyState · 空/错误态（八端共用）
 * 空态必须有下一步（action 插槽）；错误态传 kind=error，图标 ic-warn 双重信号（不只靠颜色）。
 * 文案只用「人话」，不写「部分内容不可见」等暴露配置的提示（DESIGN-parent-visibility §4.2）。
 */
withDefaults(defineProps<{
  title: string;
  hint?: string;
  icon?: string;
  kind?: 'empty' | 'error';
}>(), { icon: 'ic-info', kind: 'empty' });
</script>

<template>
  <div class="es" :class="`es--${kind}`" role="status">
    <svg class="es__ic" aria-hidden="true"><use :href="`#${icon}`" /></svg>
    <p class="es__title">{{ title }}</p>
    <p v-if="hint" class="es__hint">{{ hint }}</p>
    <div v-if="$slots.action" class="es__action"><slot name="action" /></div>
  </div>
</template>

<style scoped>
.es { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-2); padding: var(--space-8) var(--space-4); text-align: center; }
.es__ic { width: var(--fs-4); height: var(--fs-4); color: var(--ink2); }
.es--error .es__ic { color: var(--red-d); }
.es__title { margin: 0; font-size: var(--fs-2); font-weight: 500; }
.es__hint { margin: 0; color: var(--ink2); font-size: var(--fs-1); }
.es__action { margin-top: var(--space-2); }
</style>
