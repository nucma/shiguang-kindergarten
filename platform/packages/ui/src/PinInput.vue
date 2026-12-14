<script setup lang="ts">
/**
 * PinInput · 数字口令/验证码输入（家长口令、OTP、升权验证共用）
 * 无障碍硬要求：可见 label、错误就近、允许粘贴（不拦 paste）、inputmode=numeric、
 * 错误双信号 ic-warn + 文案、提交失败清输入并聚焦、焦点可见环。
 * 不在此组件判权限：PIN 校验在后端 switch-identity 执行，前端弹框成功≠权限生效。
 */
import { ref } from 'vue';

const props = withDefaults(defineProps<{
  modelValue: string;
  label?: string;
  error?: string;
  /** 4–8 位（对齐 cloud.js 的 /^\d{4,8}$/） */
  minlength?: number;
  maxlength?: number;
  autofocus?: boolean;
  disabled?: boolean;
  busy?: boolean;
}>(), {
  label: '验证码',
  error: '',
  minlength: 4,
  maxlength: 8,
  autofocus: false,
  disabled: false,
  busy: false,
});

const emit = defineEmits<{
  'update:modelValue': [value: string];
  submit: [value: string];
}>();

const inputEl = ref<HTMLInputElement | null>(null);

function onInput(e: Event): void {
  const raw = (e.target as HTMLInputElement).value.replace(/[^\d]/g, '').slice(0, props.maxlength);
  (e.target as HTMLInputElement).value = raw;
  emit('update:modelValue', raw);
}

function onSubmit(): void {
  if (props.disabled || props.busy) return;
  emit('submit', props.modelValue.trim());
}

/** 校验失败后由父级调用：清空并聚焦，留在此弹层可重试 */
function resetAndFocus(): void {
  emit('update:modelValue', '');
  const el = inputEl.value;
  if (el) { el.value = ''; el.focus(); }
}

defineExpose({ resetAndFocus, focus: () => inputEl.value?.focus() });
</script>

<template>
  <form class="pin" @submit.prevent="onSubmit">
    <label class="pin__label" for="hhf-pin-input">{{ label }}</label>
    <div class="pin__row">
      <input
        id="hhf-pin-input"
        ref="inputEl"
        class="pin__input"
        :class="{ 'pin__input--err': !!error }"
        type="text"
        inputmode="numeric"
        autocomplete="one-time-code"
        pattern="[0-9]*"
        :minlength="minlength"
        :maxlength="maxlength"
        :value="modelValue"
        :disabled="disabled || busy"
        :aria-invalid="!!error"
        :aria-describedby="error ? 'hhf-pin-error' : undefined"
        :autofocus="autofocus"
        @input="onInput"
      />
      <button class="pin__btn" type="submit" :disabled="disabled || busy || !modelValue">
        {{ busy ? '提交中' : '确定' }}
      </button>
    </div>
    <p v-if="error" id="hhf-pin-error" class="pin__err" role="alert">
      <svg class="pin__warn" aria-hidden="true"><use href="#ic-warn" /></svg>{{ error }}
    </p>
  </form>
</template>

<style scoped>
.pin { display: flex; flex-direction: column; gap: var(--space-2); }
.pin__label { color: var(--ink2); font-size: var(--fs-1); }
.pin__row { display: flex; gap: var(--space-2); }
.pin__input { flex: 1; min-width: 0; min-height: 40px; padding: var(--space-2) var(--space-3); border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--paper); color: var(--ink); font-size: var(--fs-2); font-variant-numeric: tabular-nums; letter-spacing: 0.04em; }
.pin__input:focus-visible { outline: 2px solid var(--red-d); outline-offset: 2px; }
.pin__input--err { border-color: var(--red-d); }
.pin__btn { min-height: 40px; padding: 0 var(--space-4); border: 1px solid var(--red-d); border-radius: var(--r-sm); background: var(--red-d); color: var(--paper); font-size: var(--fs-2); cursor: pointer; transition: opacity 150ms ease; }
.pin__btn:hover:not(:disabled) { opacity: 0.9; }
.pin__btn:focus-visible { outline: 2px solid var(--red-d); outline-offset: 2px; }
.pin__btn:disabled { opacity: 0.5; cursor: not-allowed; }
.pin__err { display: flex; align-items: center; gap: var(--space-1); margin: 0; color: var(--red-d); font-size: var(--fs-1); }
.pin__warn { width: var(--fs-2); height: var(--fs-2); flex: none; }
</style>
