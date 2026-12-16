import { Icon } from '../components/Icon';
import { getAttendance, scoreOf, todayISO, type LedgerState } from '../lib/store';

interface ReadonlyProps { state: LedgerState }

const STATUS_TEXT = { none: '待签到', ok: '到园', late: '迟到', leave: '请假' } as const;

export function ParentPage({ state }: ReadonlyProps) {
  return (
    <div>
      <div className="parent-banner">
        <Icon name="lock" size="sm" />
        <span>家长端只读。按钮颜色跟随教师端全局设置，本端不提供配色入口。</span>
      </div>
      <div className="page-head">
        <div className="page-head__text">
          <h2 className="hand-title">今日在园</h2>
          <p>{todayISO()} · 太阳花班 · 数据仅供查看</p>
        </div>
      </div>
      <section className="paper-card" data-testid="parent-list">
        <div className="section-title"><h3 className="hand-title">班级概览</h3><span className="muted">只读</span></div>
        <div>
          {state.children.map((c) => {
            const rec = getAttendance(state, c.id);
            return (
              <div className="kid-row" key={c.id} data-testid="parent-row" data-child-id={c.id}>
                <span className="att-avatar" style={{ background: c.tone }} aria-hidden="true">{c.name.slice(-1)}</span>
                <span>{c.name}</span>
                <span className="chip">{STATUS_TEXT[rec.status]}</span>
                <span className="flower-count tnum"><Icon name="flower" size="sm" />{scoreOf(state, c.id)}</span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function ClassroomPage({ state }: ReadonlyProps) {
  return (
    <div>
      <div className="page-head">
        <div className="page-head__text">
          <h2 className="hand-title">幼儿视图 · 脸墙</h2>
          <p>教室大屏只读展示 · 动效降级 · 跟随全局配色</p>
        </div>
      </div>
      <section className="paper-card" data-testid="classroom-wall">
        <div className="section-body" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, padding: 24 }}>
          {state.children.map((c) => (
            <div key={c.id} data-testid="wall-tile" data-child-id={c.id} style={{ textAlign: 'center', width: 92 }}>
              <span className="att-avatar" style={{ background: c.tone, width: 64, height: 64, fontSize: 22 }} aria-hidden="true">{c.name.slice(-1)}</span>
              <div style={{ marginTop: 8, fontFamily: 'var(--font-hand)' }}>{c.name}</div>
              <div className="flower-count tnum" style={{ justifyContent: 'center' }}>
                <Icon name="flower" size="sm" />{scoreOf(state, c.id)}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
