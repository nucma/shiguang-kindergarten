<script setup lang="ts">
/**
 * 家长可见性 · 本班设置面板（教师端）
 * 只消费 @hhf/core 的纯函数结果，面板本身不做合并判断。
 * 锁定项置 disabled 且标注「园所已锁定」；改动进入未保存态；保存向上发射 save。
 */
import { computed, reactive, ref } from 'vue';
import {
  DEFAULT_LOCKS,
  DEFAULT_VISIBILITY,
  MODULES,
  SENSITIVE_KEYS,
  SENSITIVE_PARENT,
  resolveVisibility,
  visibilityVersion,
} from '@hhf/core';
import type {
  ModuleKey,
  SensitiveKey,
  VisibilityKey,
  ParentVisibility,
  ClassVisibilityOverride,
  VisibilityLocks,
  ResolvedVisibility,
} from '@hhf/core';

const props = withDefaults(defineProps<{
  orgDefault?: ParentVisibility;
  locks?: VisibilityLocks;
  classId?: string;
  className?: string;
  initialOverride?: ClassVisibilityOverride;
  orgVersion?: number;
  classVersion?: number;
}>(), {
  orgDefault: () => ({ ...DEFAULT_VISIBILITY }),
  locks: () => ({ ...DEFAULT_LOCKS }),
  classId: 'seed',
  className: '太阳花班',
  initialOverride: () => ({}),
  orgVersion: 1,
  classVersion: 0,
});

const emit = defineEmits<{
  save: [payload: {
    classId: string;
    override: ClassVisibilityOverride;
    version: string;
    resolved: ResolvedVisibility;
  }];
}>();

const MODULE_META: Readonly<Record<ModuleKey, { label: string; desc: string; icon: string }>> = {
  flower: { label: '红花与兑换记录', desc: '仅本人孩子的红花与兑换记录，不含班级汇总', icon: 'ic-flower' },
  attendance: { label: '签到', desc: '本人连续签到记录，不含他人', icon: 'ic-calendar' },
  duty: { label: '值日', desc: '本人值日完成情况，不含同伴对比', icon: 'ic-check' },
  daily: { label: '在园动态', desc: '仅本人动态，不含其他孩子照片与姓名', icon: 'ic-eye' },
  care: { label: '保教整块入口', desc: '晨检 / 服药 / 缺勤；开启后敏感项仍各自受控', icon: 'ic-shield' },
  observation: { label: '观察速记', desc: '仅文字观察；照片受敏感项独立约束', icon: 'ic-book' },
};

const SENSITIVE_META: Readonly<Record<SensitiveKey, { label: string; desc: string }>> = {
  healthTemp: { label: '晨检体温数值', desc: '关闭时家长只看到「已晨检」摘要' },
  medicineDetail: { label: '服药明细', desc: '关闭时仅显示「已服药」，不显示药名剂量' },
  absenceReason: { label: '缺勤原因细分', desc: '关闭时只显示「缺勤」，不显示病因' },
  observationPhoto: { label: '观察照片', desc: '关闭时观察速记仅文字、无图' },
};

function canonical(override: ClassVisibilityOverride): string {
  return (Object.keys(override) as VisibilityKey[])
    .sort()
    .map((key) => `${key}:${override[key] ? 1 : 0}`)
    .join('|');
}

const baseline: ClassVisibilityOverride = { ...props.initialOverride };
const baselineKey = ref(canonical(baseline));
const draft = reactive<ClassVisibilityOverride>({ ...baseline });
const saved = ref(false);
const expanded = reactive<Record<ModuleKey, boolean>>({
  flower: false,
  attendance: false,
  duty: false,
  daily: false,
  care: true,
  observation: true,
});

const resolved = computed(() => resolveVisibility(props.orgDefault, draft, props.locks));
const version = computed(() => visibilityVersion(props.orgVersion, props.classVersion));
const dirty = computed(() => canonical(draft) !== baselineKey.value);

function isLocked(key: VisibilityKey): boolean {
  return key in SENSITIVE_PARENT && props.locks[key as SensitiveKey] === true;
}

function childrenOf(module: ModuleKey): SensitiveKey[] {
  return SENSITIVE_KEYS.filter((key) => SENSITIVE_PARENT[key] === module);
}

function onToggle(key: VisibilityKey, event: Event): void {
  if (isLocked(key)) return;
  if (key in SENSITIVE_PARENT && !resolved.value[SENSITIVE_PARENT[key as SensitiveKey]]) return;
  draft[key] = (event.target as HTMLInputElement).checked;
  saved.value = false;
}

function save(): void {
  if (!dirty.value) return;
  const override: ClassVisibilityOverride = { ...draft };
  emit('save', {
    classId: props.classId,
    override,
    version: version.value,
    resolved: { ...resolved.value },
  });
  baselineKey.value = canonical(override);
  saved.value = true;
}

function discard(): void {
  for (const key of Object.keys(draft) as VisibilityKey[]) delete draft[key];
  Object.assign(draft, baseline);
  saved.value = false;
}
</script>

<template>
  <section class="panel" aria-labelledby="vis-title">
    <header class="panel__head">
      <div class="panel__title">
        <svg class="ic ic--accent" aria-hidden="true"><use href="#ic-cog" /></svg>
        <div>
          <h2 id="vis-title" class="panel__h2">家长可见性</h2>
          <p class="panel__sub">{{ className }} · 只影响家长只读视图，不改任何业务数据</p>
        </div>
      </div>
      <span v-if="dirty" class="badge badge--warn">未保存</span>
      <span v-else-if="saved" class="badge badge--ok">
        <svg class="ic ic--tiny" aria-hidden="true"><use href="#ic-check" /></svg>已保存
      </span>
      <span v-else class="badge">已同步</span>
    </header>

    <p class="notice">
      <svg class="ic ic--tiny" aria-hidden="true"><use href="#ic-lock" /></svg>
      带「园所已锁定」的项继承全园默认，本班不可覆盖、不可解锁；敏感项须先开启所属模块。
    </p>

    <ul class="rows">
      <li v-for="key in MODULES" :key="key" class="row">
        <div class="row__main">
          <div class="row__text">
            <p class="row__label">{{ MODULE_META[key].label }}</p>
            <p class="row__desc">{{ MODULE_META[key].desc }}</p>
          </div>
          <span v-if="isLocked(key)" class="lock">
            <svg class="ic ic--tiny" aria-hidden="true"><use href="#ic-lock" /></svg>园所已锁定
          </span>
          <label class="switch">
            <input
              type="checkbox"
              :checked="resolved[key]"
              :disabled="isLocked(key)"
              :aria-label="`${MODULE_META[key].label} 对家长可见${isLocked(key) ? '（园所已锁定）' : ''}`"
              @change="onToggle(key, $event)"
            />
            <span class="switch__track" aria-hidden="true"></span>
          </label>
        </div>

        <div v-if="childrenOf(key).length > 0" class="subs">
          <button
            type="button"
            class="disclose"
            :aria-expanded="expanded[key]"
            :aria-controls="`subs-${key}`"
            @click="expanded[key] = !expanded[key]"
          >
            <svg class="ic ic--tiny ic--chev" :class="{ 'ic--open': expanded[key] }" aria-hidden="true">
              <use href="#ic-next" />
            </svg>
            {{ expanded[key] ? '收起敏感项' : `展开敏感项（${childrenOf(key).length}）` }}
          </button>
          <ul v-show="expanded[key]" :id="`subs-${key}`" class="sublist">
            <li v-for="s in childrenOf(key)" :key="s" class="subrow">
              <div class="subrow__text">
                <p class="subrow__label">{{ SENSITIVE_META[s].label }}</p>
                <p class="subrow__desc">{{ SENSITIVE_META[s].desc }}</p>
              </div>
              <span v-if="isLocked(s)" class="lock">
                <svg class="ic ic--tiny" aria-hidden="true"><use href="#ic-lock" /></svg>园所已锁定
              </span>
              <span v-else-if="!resolved[key]" class="hint">需先开启所属模块</span>
              <label class="switch switch--sm">
                <input
                  type="checkbox"
                  :checked="resolved[s]"
                  :disabled="isLocked(s) || !resolved[key]"
                  :aria-label="`${SENSITIVE_META[s].label} 对家长可见${isLocked(s) ? '（园所已锁定）' : ''}`"
                  @change="onToggle(s, $event)"
                />
                <span class="switch__track" aria-hidden="true"></span>
              </label>
            </li>
          </ul>
        </div>
      </li>
    </ul>

    <footer class="panel__foot">
      <p class="foot__note">配置指纹 <code>{{ version }}</code> · 家长端据此失效缓存</p>
      <div class="foot__actions">
        <button type="button" class="btn btn--ghost" :disabled="!dirty" @click="discard">放弃更改</button>
        <button type="button" class="btn btn--primary" :disabled="!dirty" @click="save">
          <svg class="ic ic--tiny" aria-hidden="true"><use href="#ic-save" /></svg>保存本班设置
        </button>
      </div>
    </footer>
  </section>
</template>

<style scoped>
.panel { max-width: 760px; padding: var(--space-6); border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); }
.panel__head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-4); }
.panel__title { display: flex; align-items: flex-start; gap: var(--space-3); }
.panel__h2 { margin: 0; font-size: var(--fs-3); font-weight: 600; }
.panel__sub { margin: var(--space-1) 0 0; color: var(--ink2); font-size: var(--fs-1); }
.ic { width: var(--fs-3); height: var(--fs-3); flex: none; }
.ic--accent { color: var(--red-d); }
.ic--tiny { width: var(--fs-2); height: var(--fs-2); }
.ic--chev { transition: transform 150ms ease; }
.ic--open { transform: rotate(90deg); }
.badge { display: inline-flex; align-items: center; gap: var(--space-1); padding: var(--space-1) var(--space-2); border: 1px solid var(--line); border-radius: var(--r-sm); color: var(--ink2); font-size: var(--fs-1); white-space: nowrap; }
.badge--warn { border-color: var(--gold); color: var(--ink); }
.badge--ok { border-color: var(--ok); color: var(--ok); }
.notice { display: flex; align-items: center; gap: var(--space-2); margin: var(--space-4) 0 0; padding: var(--space-3); border-radius: var(--r-sm); background: var(--red-soft); color: var(--ink2); font-size: var(--fs-1); }
.rows { list-style: none; margin: var(--space-4) 0 0; padding: 0; border-top: 1px solid var(--line); }
.row { padding: var(--space-4) 0; border-bottom: 1px solid var(--line); }
.row__main { display: flex; align-items: center; gap: var(--space-4); }
.row__text { flex: 1; min-width: 0; }
.row__label { margin: 0; font-size: var(--fs-2); font-weight: 600; }
.row__desc { margin: var(--space-1) 0 0; color: var(--ink2); font-size: var(--fs-1); }
.lock, .hint { display: inline-flex; align-items: center; gap: var(--space-1); color: var(--ink2); font-size: var(--fs-1); white-space: nowrap; }
.hint { color: var(--gold); }
.subs { margin: var(--space-3) 0 0 var(--space-8); }
.disclose { display: inline-flex; align-items: center; gap: var(--space-1); min-height: var(--space-6); padding: 0; border: 0; background: none; color: var(--red-d); font: inherit; font-size: var(--fs-1); cursor: pointer; }
.sublist { list-style: none; margin: var(--space-2) 0 0; padding: var(--space-2) 0 0 var(--space-4); border-left: 1px solid var(--line); }
.subrow { display: flex; align-items: center; gap: var(--space-4); min-height: var(--space-8); padding: var(--space-2) 0; }
.subrow__text { flex: 1; min-width: 0; }
.subrow__label { margin: 0; font-size: var(--fs-2); }
.subrow__desc { margin: var(--space-1) 0 0; color: var(--ink2); font-size: var(--fs-1); }
.switch { position: relative; display: grid; place-items: center; width: 44px; height: 44px; flex: none; cursor: pointer; }
.switch--sm { width: 44px; height: 44px; }
.switch input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: inherit; }
.switch__track { position: relative; width: 40px; height: 24px; border-radius: 999px; background: var(--line); transition: background-color 150ms ease; }
.switch__track::after { content: ''; position: absolute; top: var(--space-1); left: var(--space-1); width: 16px; height: 16px; border-radius: 50%; background: var(--surface); transition: transform 150ms ease; }
.switch input:checked + .switch__track { background: var(--red-d); }
.switch input:checked + .switch__track::after { transform: translateX(16px); }
.switch input:focus-visible + .switch__track { outline: 2px solid var(--red-d); outline-offset: 2px; }
.switch input:disabled + .switch__track { opacity: 0.5; }
.switch:has(input:disabled) { cursor: not-allowed; }
.panel__foot { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); margin-top: var(--space-4); padding-top: var(--space-4); border-top: 1px solid var(--line); }
.foot__note { margin: 0; color: var(--ink2); font-size: var(--fs-1); }
code { font-family: ui-monospace, "JetBrains Mono", monospace; }
.foot__actions { display: flex; gap: var(--space-2); }
.btn { display: inline-flex; align-items: center; justify-content: center; gap: var(--space-2); min-height: 36px; padding: 0 var(--space-4); border-radius: var(--r-sm); font: inherit; font-size: var(--fs-2); cursor: pointer; transition: background-color 150ms ease, opacity 150ms ease; }
.btn--ghost { border: 1px solid var(--line); background: var(--surface); color: var(--ink); }
.btn--ghost:hover:not(:disabled) { background: var(--paper); }
.btn--primary { border: 1px solid var(--red-d); background: var(--red-d); color: var(--surface); }
.btn--primary:hover:not(:disabled) { opacity: 0.9; }
.btn:disabled { opacity: 0.5; cursor: not-allowed; }
@media (max-width: 640px) {
  .panel { padding: var(--space-4); }
  .row__main, .subrow { flex-wrap: wrap; }
  .panel__foot { flex-direction: column; align-items: stretch; }
}
</style>
