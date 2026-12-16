import { useState } from 'react';
import { toast } from 'sonner';
import { BOUNDARY_SAMPLES, COLOR, PRESET_COLORS, type ThemeId } from '../config/colors';
import { evaluateColor, gateSummary, normalizeHex } from '../lib/color';
import type { UiPref } from '../lib/prefs';
import { Icon } from '../components/Icon';
import { ThemedButton } from '../components/ThemedButton';

interface SettingsProps {
  pref: UiPref;
  onSave: (color: string, themeId: ThemeId, source: string) => { ok: boolean; reason: string };
  onReset: () => void;
  stampEnabled: boolean;
  onToggleStamp: () => void;
}

function GateRow({ label, value, min, ok }: { label: string; value: number; min: number; ok: boolean }) {
  return (
    <tr>
      <th scope="row">{label}</th>
      <td className="num" data-testid={`gate-${label}`}>{value.toFixed(2)}:1</td>
      <td className="num">≥ {min.toFixed(1)}</td>
      <td className={ok ? 'gate-ok' : 'gate-bad'}>{ok ? '通过' : '未通过'}</td>
    </tr>
  );
}

export function Settings({ pref, onSave, onReset, stampEnabled, onToggleStamp }: SettingsProps) {
  const [draft, setDraft] = useState(pref.themeColor);
  const [source, setSource] = useState('settings-input');
  const [lastMessage, setLastMessage] = useState('');

  const normalized = normalizeHex(draft);
  const effective = normalized ?? '';
  const ev = evaluateColor(effective || COLOR.DEFAULT_PRIMARY);
  const current = normalizeHex(pref.themeColor) ?? '';

  const save = (color: string, from: string) => {
    const result = onSave(color, normalized ? 'custom' : 'system', from);
    setLastMessage(result.reason);
    if (result.ok) toast.success(result.reason);
    else toast.error(result.reason);
  };

  return (
    <div>
      <div className="page-head">
        <div className="page-head__text">
          <h2 className="hand-title">按钮配色</h2>
          <p>仅教师可写。空值跟随 CSS 墨蓝默认；家长端只读跟随同一全局色。</p>
        </div>
        <div className="page-head__ops">
          <span className="chip chip--gold"><Icon name="shield" size="sm" />教师权限</span>
        </div>
      </div>

      <div className="setting-grid">
        <section className="paper-card" data-testid="settings-panel">
          <div className="section-title"><h3 className="hand-title">选一个颜色</h3><span className="readable muted">预设色均留 ≥0.3 余量</span></div>
          <div className="section-body">
            <div className="swatch-grid">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  className="swatch"
                  aria-pressed={current === c.value}
                  data-testid={`swatch-${c.value}`}
                  onClick={() => { setDraft(c.value); setSource('settings-swatch'); }}
                >
                  <span className="swatch__chip" style={{ background: c.value }} aria-hidden="true" />
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
            <div className="color-input-row">
              <label className="sr-only" htmlFor="color-input">自定义 hex 色值</label>
              <input
                id="color-input"
                className="field"
                data-testid="settings-color-input"
                value={draft}
                placeholder={`${COLOR.DEFAULT_PRIMARY} 或留空跟随系统`}
                onChange={(e) => { setDraft(e.target.value); setSource('settings-input'); }}
              />
              <ThemedButton data-testid="save-color" onClick={() => save(draft, source)}>
                <Icon name="save" size="sm" />保存配色
              </ThemedButton>
              <ThemedButton variant="quiet" data-testid="reset-color" onClick={() => { setDraft(''); onReset(); }}
                title="留空并恢复 CSS 默认墨蓝">
                <Icon name="refresh" size="sm" />跟随系统
              </ThemedButton>
            </div>
            <p className="readable muted" style={{ marginTop: 12 }}>
              边界样本（仅演示拦截，不入预设）：{BOUNDARY_SAMPLES.join(' · ')}
            </p>
          </div>
        </section>

        <section className="paper-card" data-testid="gate-panel">
          <div className="section-title"><h3 className="hand-title">三重对比门</h3><span className="muted">实时校验</span></div>
          <div className="section-body">
            <div
              data-testid="gate-report"
              data-valid={ev.valid ? 'true' : 'false'}
              data-summary={gateSummary(ev)}
              data-base={ev.base.bg}
              data-base-fg={ev.base.fg}
              data-hover={ev.hover.bg}
              data-hover-fg={ev.hover.fg}
              data-active={ev.active.bg}
              data-active-fg={ev.active.fg}
              data-current={current || 'system'}
            >
              <table className="gate-table">
                <thead><tr><th>门</th><th>静态</th><th>要求</th><th>结果</th></tr></thead>
                <tbody>
                  <GateRow label="文字" value={Math.min(ev.base.textContrast, ev.hover.textContrast)} min={4.5} ok={ev.base.textContrast >= 4.5 && ev.hover.textContrast >= 4.5} />
                  <GateRow label="卡底" value={Math.min(ev.base.surfaceContrast, ev.hover.surfaceContrast)} min={3} ok={ev.base.surfaceContrast >= 3 && ev.hover.surfaceContrast >= 3} />
                  <GateRow label="焦点" value={ev.focusOuterContrast} min={3} ok={ev.focusOuterContrast >= 3} />
                </tbody>
              </table>
            </div>
            <p
              className={ev.valid ? 'gate-ok' : 'gate-bad'}
              data-testid="gate-message"
              role="status"
              style={{ marginTop: 12, minHeight: 22 }}
            >
              {lastMessage || (ev.valid ? `安全 · 悬停色 ${ev.hover.bg} 由主色派生` : ev.reason)}
            </p>
            <div className="preview-btn">
              <ThemedButton data-testid="preview-btn"><Icon name="check" size="sm" />保存后生效的按钮</ThemedButton>
            </div>
          </div>
        </section>
      </div>

      <section className="paper-card" style={{ marginTop: 16 }}>
        <div className="section-title"><h3 className="hand-title">盖章反馈</h3><span className="muted">签到与发花时 180ms</span></div>
        <div className="section-body" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <ThemedButton
            variant="quiet"
            data-testid="stamp-toggle"
            aria-pressed={stampEnabled}
            onClick={onToggleStamp}
          >
            <Icon name={stampEnabled ? 'check' : 'close'} size="sm" />
            {stampEnabled ? '已开启' : '已关闭'}
          </ThemedButton>
          <span className="muted">关闭后盖章直接显示终态，不播放动画。</span>
        </div>
      </section>
    </div>
  );
}
