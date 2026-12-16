import { useState } from 'react';
import { toast } from 'sonner';
import { Icon } from '../components/Icon';
import { Stamp } from '../components/Stamp';
import { ThemedButton } from '../components/ThemedButton';
import { activeCount, giveFlower, scoreOf, todayISO, type LedgerState } from '../lib/store';

interface OverviewProps {
  state: LedgerState;
  onChange: (next: LedgerState) => void;
  stampEnabled: boolean;
  onNavigate: (hash: string) => void;
}

export function Overview({ state, onChange, stampEnabled, onNavigate }: OverviewProps) {
  const [stampedFor, setStampedFor] = useState('');
  const totalFlowers = state.ledger.filter((e) => !e.void).length;
  const pending = state.children.length - activeCount(state, todayISO());

  const give = (childId: string, name: string) => {
    const result = giveFlower(state, childId, '主动举手发言');
    onChange(result.state);
    setStampedFor(childId);
    toast.success(`已给 ${name} 一朵红花`);
  };

  return (
    <div>
      <div className="page-head">
        <div className="page-head__text">
          <h2 className="hand-title">全班状态 · 晨检工位</h2>
          <p>太阳花班 · {state.children.length} 名幼儿 · 单击即选，不增加操作步骤</p>
        </div>
        <div className="page-head__ops">
          <ThemedButton onClick={() => onNavigate('#/attend')} data-testid="go-attend">
            <Icon name="calendar" size="sm" />开始签到
          </ThemedButton>
        </div>
      </div>

      <div className="stat-grid">
        <section className="paper-card stat stat--accent">
          <div className="stat__label">今日在园</div>
          <div className="stat__value tnum">{activeCount(state, todayISO())}</div>
          <div className="stat__foot">签到后即时更新</div>
        </section>
        <section className="paper-card stat">
          <div className="stat__label">待签到</div>
          <div className="stat__value tnum">{pending}</div>
          <div className="stat__foot">未到 + 请假</div>
        </section>
        <section className="paper-card stat">
          <div className="stat__label">累计红花</div>
          <div className="stat__value tnum">{totalFlowers}</div>
          <div className="stat__foot">可撤销，记录可追溯</div>
        </section>
        <section className="paper-card stat">
          <div className="stat__label">晨检完成</div>
          <div className="stat__value tnum">{state.attendance.filter((a) => a.date === todayISO() && a.temp).length}</div>
          <div className="stat__foot">体温已填人数</div>
        </section>
      </div>

      <div className="two-col">
        <section className="paper-card" data-testid="overview-roster">
          <div className="section-title">
            <h3 className="hand-title">名册 · 发花</h3>
            <span className="muted">单击发花，立即可撤销</span>
          </div>
          <div>
            {state.children.map((c) => (
              <div className="kid-row" key={c.id} data-testid="kid-row" data-child-id={c.id}>
                <span className="att-avatar" style={{ background: c.tone }} aria-hidden="true">{c.name.slice(-1)}</span>
                <span><strong>{c.name}</strong></span>
                <span className="flower-count tnum"><Icon name="flower" size="sm" />{scoreOf(state, c.id)}</span>
                <ThemedButton
                  variant="quiet"
                  className="btn-sm"
                  data-testid={`give-${c.id}`}
                  aria-label={`给${c.name}一朵红花`}
                  onClick={() => give(c.id, c.name)}
                >
                  <Icon name="flower" size="sm" />发花
                </ThemedButton>
                <Stamp enabled={stampEnabled} text="红花" visible={stampedFor === c.id} />
              </div>
            ))}
          </div>
        </section>

        <div className="stack">
          <section className="paper-card paper-card--taped" style={{ position: 'relative', overflow: 'hidden', paddingBottom: 18 }}>
            <div className="polaroid" aria-hidden="true" style={{ top: 44, right: -18, transform: 'rotate(6deg)' }}>
              <div className="polaroid__frame"><Icon name="flower" size="lg" /></div>
              <div className="polaroid__caption">今天的红花墙</div>
            </div>
            <div className="section-title"><h3 className="hand-title">手账一角</h3></div>
            <div className="section-body">
              <p className="soft">纸卡留白给高频操作，装饰裁片不进命中区。</p>
              <p className="muted" style={{ marginTop: 8, fontSize: 12 }}>点名、晨检、发花三步都在同一屏完成。</p>
            </div>
          </section>
          <section className="paper-card">
            <div className="section-title"><h3 className="hand-title">快捷入口</h3></div>
            <div className="section-body" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <ThemedButton variant="quiet" className="btn-sm" onClick={() => onNavigate('#/tools')}>喝水打卡</ThemedButton>
              <ThemedButton variant="quiet" className="btn-sm" onClick={() => onNavigate('#/gift')}>兑换台</ThemedButton>
              <ThemedButton variant="quiet" className="btn-sm" onClick={() => onNavigate('#/setting')}>按钮配色</ThemedButton>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
