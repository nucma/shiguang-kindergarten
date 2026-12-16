import { useState } from 'react';
import { toast } from 'sonner';
import { Icon } from '../components/Icon';
import { ThemedButton } from '../components/ThemedButton';
import { giveFlower, scoreOf, type LedgerState } from '../lib/store';

interface ToolsProps { state: LedgerState; onChange: (next: LedgerState) => void }

interface Flying { key: number; childId: string }

export function Tools({ state, onChange }: ToolsProps) {
  const [waters, setWaters] = useState<Record<string, boolean>>({});
  const [flying, setFlying] = useState<Flying[]>([]);

  const water = (childId: string, name: string) => {
    const done = !waters[childId];
    setWaters((prev) => ({ ...prev, [childId]: done }));
    if (!done) return;
    // 只传 id：落地前不持有 DOM 节点，重绘后仍能正确落到当前卡片
    const key = Date.now();
    setFlying((prev) => [...prev, { key, childId }]);
    const result = giveFlower(state, childId, '主动喝水');
    onChange(result.state);
    toast.success(`${name} 喝水打卡 +1 朵`);
  };

  return (
    <div>
      <div className="page-head">
        <div className="page-head__text">
          <h2 className="hand-title">喝水打卡 · 班级工具箱</h2>
          <p>杯子点一下即打卡，飞花动画与账本局部更新互不打断</p>
        </div>
      </div>
      <div className="stat-grid">
        <section className="paper-card stat"><div className="stat__label">今日喝水</div><div className="stat__value tnum">{Object.values(waters).filter(Boolean).length}</div></section>
        <section className="paper-card stat"><div className="stat__label">班级人数</div><div className="stat__value tnum">{state.children.length}</div></section>
        <section className="paper-card stat"><div className="stat__label">今日红花</div><div className="stat__value tnum">{state.ledger.filter((e) => !e.void).length}</div></section>
        <section className="paper-card stat"><div className="stat__label">工具状态</div><div className="stat__value" style={{ fontSize: 18 }}>离线可用</div></section>
      </div>
      <section className="paper-card" data-testid="tools-list">
        <div className="section-title"><h3 className="hand-title">水杯点名</h3><span className="muted">飞花 180ms 可关</span></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12, padding: 16 }}>
          {state.children.map((c) => (
            <div className="paper-card paper-card--flat" key={c.id} data-testid="water-card" data-child-id={c.id} style={{ position: 'relative', padding: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="att-avatar" style={{ background: c.tone }} aria-hidden="true">{c.name.slice(-1)}</span>
                <span style={{ flex: 1 }}><strong>{c.name}</strong><br /><span className="muted" style={{ fontSize: 12 }}>红花 {scoreOf(state, c.id)}</span></span>
                <span className={waters[c.id] ? 'chip chip--green' : 'chip'}>
                  <Icon name={waters[c.id] ? 'water' : 'bowl'} size="sm" />{waters[c.id] ? '已喝' : '未喝'}
                </span>
              </div>
              <ThemedButton
                variant="quiet"
                className="btn-sm"
                style={{ marginTop: 12, width: '100%' }}
                data-testid={`water-${c.id}`}
                onClick={() => water(c.id, c.name)}
              >
                <Icon name="water" size="sm" />{waters[c.id] ? '取消打卡' : '喝水打卡'}
              </ThemedButton>
              {flying.filter((f) => f.childId === c.id).map((f) => (
                <span
                  key={f.key}
                  data-testid="flying-flower"
                  className="flying-flower"
                  aria-hidden="true"
                  onAnimationEnd={() => setFlying((prev) => prev.filter((x) => x.key !== f.key))}
                ><Icon name="flower" size="sm" /></span>
              ))}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
