/**
 * @hhf/ui 统一出口（Vue3 八端共用）。
 * 约束：组件只引用 token（--space-* 4/8 网格、--fs-*、--red/--gold 暖白红金），
 * 图标只用 @hhf/icons 的 #ic-* sprite，零 emoji、零紫粉渐变、零硬编码色。
 * 宿主应用需在 index.html 注入 sprite 并定义 token（参照 web-teacher）。
 */
export { default as FlowerBadge } from './FlowerBadge.vue';
export { default as ChildAvatar } from './ChildAvatar.vue';
export { default as StatCard } from './StatCard.vue';
export { default as EmptyState } from './EmptyState.vue';
export { default as PinInput } from './PinInput.vue';
