<script setup lang="ts">
/**
 * ChildAvatar · 孩子头像（八端共用）
 * 有照片走签名 URL（photoUrl）；无照片用名字首字 + 稳定色，色由后端下发不在组件内造色。
 * 内容图必须写 alt；装饰场景可传 decorative。
 */
withDefaults(defineProps<{
  name: string;
  color?: string;
  photoUrl?: string;
  /** sm=32 md=40 lg=48（对应设计契约的 32/48 档） */
  size?: 'sm' | 'md' | 'lg';
  decorative?: boolean;
}>(), { color: 'var(--red)', size: 'md', decorative: false });
</script>

<template>
  <span class="ca" :class="`ca--${size}`">
    <img
      v-if="photoUrl"
      class="ca__img"
      :src="photoUrl"
      :alt="decorative ? '' : `${name}的头像`"
      loading="lazy"
    />
    <span v-else class="ca__fallback" :style="{ background: color }" :aria-hidden="decorative ? 'true' : undefined">
      {{ name.slice(0, 1) }}
    </span>
  </span>
</template>

<style scoped>
.ca { display: inline-grid; place-items: center; flex: none; border-radius: 50%; overflow: hidden; }
.ca--sm { width: 32px; height: 32px; }
.ca--md { width: 40px; height: 40px; }
.ca--lg { width: 48px; height: 48px; }
.ca__img, .ca__fallback { width: 100%; height: 100%; border-radius: 50%; }
.ca__img { object-fit: cover; display: block; }
.ca__fallback { display: grid; place-items: center; color: var(--paper); font-size: var(--fs-2); font-weight: 500; }
</style>
