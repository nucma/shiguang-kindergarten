import { useState } from 'react';
import { toast } from 'sonner';
import { Icon } from '../components/Icon';
import { Listbox, type ListOption } from '../components/Listbox';
import { Stamp } from '../components/Stamp';
import { ThemedButton } from '../components/ThemedButton';
import { getAttendance, setAttendance, todayISO, type AttRecord, type AttStatus, type LedgerState } from '../lib/store';

interface AttendProps {
  state: LedgerState;
  onChange: (next: LedgerState) => void;
  stampEnabled: boolean;
}

const THROAT: readonly ListOption[] = [
  { value: 'ok', label: '正常' }, { value: 'red', label: '咽红' },
  { value: 'red2', label: '咽红已告知' }, { value: 'other', label: '其他' },
];
const HAND: readonly ListOption[] = [
  { value: 'ok', label: '正常' }, { value: 'rash', label: '有疹' }, { value: 'cut', label: '有破损' },
];
const STATUS: Array<{ value: AttStatus; label: string; stamp: string }> = [
  { value: 'ok', label: '到', stamp: '到园' },
  { value: 'late', label: '迟', stamp: '迟到' },
  { value: 'leave', label: '假', stamp: '请假' },
];

export function Attend({ state, onChange, stampEnabled }: AttendProps) {
  const [date, setDate] = useState(todayISO());
  const counts = { ok: 0, late: 0, leave: 0, none: 0 };
  state.children.forEach((c) => { counts[getAttendance(state, c.id, date).status]++; });

  const patch = (childId: string, data: Partial<AttRecord>) => onChange(setAttendance(state, childId, data, date));

  return (
    <div>
      <div className="page-head">
        <div className="page-head__text">
          <h2 className="hand-title">每日签到</h2>
          <p>{date} · 在园 {counts.ok + counts.late} 人 · 迟到 {counts.late} · 请假 {counts.leave} · 待签到 {counts.none}</p>
        </div>
        <div className="page-head__ops">
          <ThemedButton variant="quiet" data-testid="date-today" onClick={() => setDate(todayISO())}>
            <Icon name="refresh" size="sm" />回到今天
          </ThemedButton>
        </div>
      </div>

      <section className="paper-card" data-testid="attendance-list">
        <div className="section-title">
          <h3 className="hand-title">单击即选 · 无需二次确认</h3>
          <span className="muted">44px 命中区 · 无 stagger</span>
        </div>
        <div>
          {state.children.map((c) => {
            const rec = getAttendance(state, c.id, date);
            const active = STATUS.find((s) => s.value === rec.status);
            return (
              <div className="att-row" key={c.id} data-testid="att-row" data-child-id={c.id} data-status={rec.status}>
                <span className="att-avatar" style={{ background: c.tone }} aria-hidden="true">{c.name.slice(-1)}</span>
                <span className="att-name">
                  <strong>{c.name}</strong>
                  <small>{rec.at ? `已记录 ${rec.at}` : '待签到 · 晨检待填'}</small>
                </span>
                <div className="att-health-fields">
                  <div className="health-cell">
                    <label className="sr-only" htmlFor={`temp-${c.id}`}>{c.name}体温</label>
                    <input
                      id={`temp-${c.id}`}
                      className="field"
                      data-testid={`temp-${c.id}`}
                      value={rec.temp}
                      placeholder="36.5"
                      inputMode="decimal"
                      onChange={(e) => patch(c.id, { temp: e.target.value })}
                    />
                  </div>
                  <div className="health-cell">
                    <span className="sr-only">{c.name}咽部</span>
                    <Listbox
                      label={`${c.name}咽部`}
                      testId={`throat-${c.id}`}
                      value={rec.throat}
                      options={THROAT}
                      onChange={(v) => patch(c.id, { throat: v as AttRecord['throat'] })}
                    />
                  </div>
                  <div className="health-cell">
                    <span className="sr-only">{c.name}手部</span>
                    <Listbox
                      label={`${c.name}手部`}
                      testId={`hand-${c.id}`}
                      value={rec.hand}
                      options={HAND}
                      onChange={(v) => patch(c.id, { hand: v as AttRecord['hand'] })}
                    />
                  </div>
                </div>
                <div className="att-op-group">
                  {STATUS.map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      className={`att-op ${rec.status === s.value ? 'on' : ''}`}
                      data-testid={`att-${s.value}-${c.id}`}
                      aria-label={`${c.name}${s.label}`}
                      aria-pressed={rec.status === s.value}
                      onClick={() => patch(c.id, { status: s.value, at: new Date().toTimeString().slice(0, 5) })}
                    >{s.label}</button>
                  ))}
                </div>
                <Stamp enabled={stampEnabled} text={active?.stamp ?? '已盖章'} visible={rec.status !== 'none'} />
              </div>
            );
          })}
        </div>
      </section>

      <div style={{ marginTop: 16, display: 'flex', gap: 8 }}>
        <ThemedButton onClick={() => toast.success('晨检记录已保存')} data-testid="att-save">
          <Icon name="save" size="sm" />保存晨检
        </ThemedButton>
      </div>
    </div>
  );
}
