import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Icon } from '../components/Icon';
import { ThemedButton } from '../components/ThemedButton';
import { ROUTE_TITLES, type RouteKey } from '../config/routes';
import { getAttendance, scoreOf, undoLastFlower, type LedgerState } from '../lib/store';

interface OtherProps {
  route: RouteKey;
  state: LedgerState;
  onChange: (next: LedgerState) => void;
  onNavigate: (hash: string) => void;
}

const DUTIES = [
  ['napkin', '餐巾归位'],
  ['towel', '毛巾整理'],
  ['table', '餐桌清洁'],
  ['sweep', '地面清扫'],
] as const;

const MEDICINES = [
  { name: '王小满', item: '氯雷他定口服液', dose: '5mL', time: '午餐后', by: '家长微信群留言' },
  { name: '郑小舟', item: '雾化药液', dose: '遵医嘱', time: '离园前', by: '服药委托书已签' },
];

const GIFTS = [
  ['一次优先排队', 5],
  ['自选睡前故事', 8],
  ['小贴纸一张', 6],
  ['值日生徽章', 12],
] as const;

function PageHead({ title, sub, action }: { title: string; sub: string; action?: ReactNode }) {
  return (
    <div className="page-head">
      <div className="page-head__text"><h2 className="hand-title">{title}</h2><p>{sub}</p></div>
      {action && <div className="page-head__ops">{action}</div>}
    </div>
  );
}

function Empty({ text }: { text: string }) { return <div className="empty">{text}</div>; }

export function OtherPages({ route, state, onChange, onNavigate }: OtherProps) {
  const [picked, setPicked] = useState('');
  const [groups, setGroups] = useState<string[][]>([]);
  const [note, setNote] = useState('');
  const [notes, setNotes] = useState<Array<{ at: string; text: string }>>([]);
  const nameOf = (id: string) => state.children.find((c) => c.id === id)?.name ?? id;
  const visibleLedger = state.ledger.filter((e) => !e.void).slice().reverse();

  if (route === 'score') {
    return (
      <div>
        <PageHead title="积分明细" sub={`共 ${visibleLedger.length} 条未作废流水`}
          action={<ThemedButton variant="quiet" data-testid="undo-flower" onClick={() => { const next = undoLastFlower(state); onChange(next); toast.success('已撤销最后一条红花'); }}><Icon name="undo" size="sm" />撤销</ThemedButton>} />
        <section className="paper-card" data-testid="score-list">
          <div className="section-title"><h3 className="hand-title">流水</h3><span className="muted">撤销只写 void，历史可追溯</span></div>
          {visibleLedger.length === 0 ? <Empty text="还没有发放记录，去全班状态点一下发花" /> :
            visibleLedger.slice(0, 40).map((e) => (
              <div className="data-row" key={e.id} data-testid="score-row" data-entry-id={e.id}>
                <Icon name="flower" size="sm" />
                <span className="data-row__main">{nameOf(e.childId)} · {e.reason}</span>
                <span className="data-row__side">{new Date(e.at).toLocaleString('zh-CN')}</span>
                <span className="flower-count tnum">+{e.delta}</span>
              </div>
            ))}
        </section>
      </div>
    );
  }

  if (route === 'kids') {
    return (
      <div>
        <PageHead title="孩子名册" sub="单班制 · 不混龄 · 共 12 名幼儿" />
        <section className="paper-card" data-testid="kids-list">
          <div className="section-title"><h3 className="hand-title">太阳花班</h3><span className="muted">按座位顺序</span></div>
          {state.children.map((c) => (
            <div className="kid-row" key={c.id} data-testid="kid-row">
              <span className="att-avatar" style={{ background: c.tone }} aria-hidden="true">{c.name.slice(-1)}</span>
              <span>{c.name}</span><span className="chip">在册</span>
              <span className="flower-count tnum"><Icon name="flower" size="sm" />{scoreOf(state, c.id)}</span>
            </div>
          ))}
        </section>
      </div>
    );
  }

  if (route === 'health') {
    return (
      <div>
        <PageHead title="晨检与体温" sub="咽部 / 手部使用自绘下拉，无系统蓝" />
        <section className="paper-card" data-testid="health-list">
          <div className="section-title"><h3 className="hand-title">今日晨检</h3><span className="muted">35–42℃ 为有效区间</span></div>
          {state.children.map((c) => {
            const rec = getAttendance(state, c.id);
            return (
              <div className="data-row" key={c.id} data-testid="health-row">
                <span className="att-avatar" style={{ background: c.tone, width: 32, height: 32 }} aria-hidden="true">{c.name.slice(-1)}</span>
                <span className="data-row__main">{c.name}</span>
                <span className="data-row__side tnum">{rec.temp ? `${rec.temp}℃` : '未填'}</span>
                <span className="chip">{rec.throat === 'ok' ? '咽部正常' : '咽部异常'}</span>
                <span className="chip">{rec.hand === 'ok' ? '手部正常' : '手部异常'}</span>
              </div>
            );
          })}
        </section>
      </div>
    );
  }

  if (route === 'duty') {
    return (
      <div>
        <PageHead title="值日生" sub="每项 1 朵，全部完成额外 +1" />
        <section className="paper-card" data-testid="duty-list">
          <div className="section-title"><h3 className="hand-title">今日岗位</h3><span className="muted">自动轮值</span></div>
          {DUTIES.map(([id, label], i) => (
            <div className="data-row" key={id}>
              <Icon name="check" size="sm" />
              <span className="data-row__main">{label}</span>
              <span className="data-row__side">{state.children[(i * 3) % state.children.length]?.name}</span>
              <span className={i < 2 ? 'chip chip--green' : 'chip'}>{i < 2 ? '已完成' : '待完成'}</span>
            </div>
          ))}
        </section>
      </div>
    );
  }

  if (route === 'medicine') {
    return (
      <div>
        <PageHead title="服药委托" sub="只展示当班委托，剂量以家长书面说明为准" />
        <section className="paper-card" data-testid="medicine-list">
          <div className="section-title"><h3 className="hand-title">今日委托</h3><span className="muted">共 {MEDICINES.length} 项</span></div>
          {MEDICINES.map((m) => (
            <div className="data-row" key={m.name}>
              <Icon name="shield" size="sm" />
              <span className="data-row__main">{m.name} · {m.item} · {m.dose}</span>
              <span className="data-row__side">{m.time} · {m.by}</span>
            </div>
          ))}
        </section>
      </div>
    );
  }

  if (route === 'absence') {
    const leave = state.attendance.filter((a) => a.status === 'leave');
    return (
      <div>
        <PageHead title="缺勤追踪" sub="请假记录实时来自签到三态" />
        <section className="paper-card">
          <div className="section-title"><h3 className="hand-title">请假与未到</h3></div>
          {leave.length === 0 ? <Empty text="今天没有请假记录" /> : leave.map((a) => (
            <div className="data-row" key={a.childId}><Icon name="calendar" size="sm" /><span className="data-row__main">{nameOf(a.childId)}</span><span className="data-row__side">{a.date} · 请假</span></div>
          ))}
        </section>
      </div>
    );
  }

  if (route === 'daily' || route === 'observe') {
    return (
      <div>
        <PageHead title={ROUTE_TITLES[route]} sub={route === 'daily' ? '在园动态来自红花流水与晨检' : '观察速记只存本机，不上传隐私字段'} />
        <section className="paper-card">
          <div className="section-title"><h3 className="hand-title">{route === 'daily' ? '最近动态' : '写下一条观察'}</h3></div>
          <div className="section-body" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input className="field" style={{ maxWidth: 460 }} value={note} placeholder="例：主动帮同伴收椅子" aria-label="观察内容" onChange={(e) => setNote(e.target.value)} />
            <ThemedButton onClick={() => { if (!note.trim()) return; setNotes((p) => [{ at: new Date().toLocaleTimeString('zh-CN'), text: note }, ...p]); setNote(''); toast.success('观察已记录'); }}>记录</ThemedButton>
          </div>
          {notes.length === 0 && route === 'daily' && visibleLedger.length === 0 ? <Empty text="今天还没有动态" /> : null}
          {notes.map((n, i) => <div className="data-row" key={i}><span className="data-row__main">{n.text}</span><span className="data-row__side">{n.at}</span></div>)}
          {route === 'daily' && visibleLedger.slice(0, 10).map((e) => (
            <div className="data-row" key={e.id}><Icon name="flower" size="sm" /><span className="data-row__main">{nameOf(e.childId)} · {e.reason}</span><span className="data-row__side">{new Date(e.at).toLocaleTimeString('zh-CN')}</span></div>
          ))}
        </section>
      </div>
    );
  }

  if (route === 'pick') {
    return (
      <div>
        <PageHead title="随机选人" sub="单击即抽，不弹二次确认" />
        <section className="paper-card" style={{ padding: 28, textAlign: 'center' }} data-testid="pick-panel">
          <div className="hand-title" style={{ fontSize: 34, minHeight: 48 }}>{picked || '准备好了吗'}</div>
          <p className="muted" style={{ margin: '12px 0 20px' }}>{picked ? '被选中的小朋友' : '从 12 名幼儿中随机抽取'}</p>
          <ThemedButton data-testid="pick-btn" onClick={() => setPicked(state.children[Math.floor(Math.random() * state.children.length)].name)}><Icon name="wheel" size="sm" />抽一位</ThemedButton>
        </section>
      </div>
    );
  }

  if (route === 'group') {
    const makeGroups = () => {
      const shuffled = state.children.slice().sort(() => Math.random() - 0.5);
      const next: string[][] = [[], [], [], []];
      shuffled.forEach((c, i) => next[i % 4].push(c.name));
      setGroups(next);
    };
    return (
      <div>
        <PageHead title="随机分组" sub="四组均衡，单击重排" action={<ThemedButton data-testid="group-btn" onClick={makeGroups}><Icon name="group" size="sm" />重新分组</ThemedButton>} />
        <div className="stat-grid">
          {groups.map((g, i) => (
            <section className="paper-card stat" key={i} data-testid="group-card">
              <div className="stat__label">第 {i + 1} 组</div>
              <div style={{ marginTop: 10 }}>{g.map((n) => <div key={n} className="data-row__main">{n}</div>)}</div>
            </section>
          ))}
        </div>
      </div>
    );
  }

  if (route === 'gift') {
    return (
      <div>
        <PageHead title="兑换台" sub="大班预约制，即时反馈为主" />
        <section className="paper-card" data-testid="gift-list">
          <div className="section-title"><h3 className="hand-title">荣誉与小物</h3><span className="muted">按红花数兑换</span></div>
          {GIFTS.map(([label, cost]) => (
            <div className="data-row" key={label}>
              <Icon name="gift" size="sm" /><span className="data-row__main">{label}</span>
              <span className="data-row__side tnum">{cost} 朵</span>
              <ThemedButton variant="quiet" className="btn-sm" onClick={() => toast.success(`已登记兑换：${label}`)}>登记</ThemedButton>
            </div>
          ))}
        </section>
      </div>
    );
  }

  if (route === 'data') {
    return (
      <div>
        <PageHead title="班级数据" sub="本机统计，配色偏好不入账本" />
        <div className="stat-grid">
          <section className="paper-card stat"><div className="stat__label">幼儿</div><div className="stat__value tnum">{state.children.length}</div></section>
          <section className="paper-card stat"><div className="stat__label">红花流水</div><div className="stat__value tnum">{state.ledger.length}</div></section>
          <section className="paper-card stat"><div className="stat__label">晨检记录</div><div className="stat__value tnum">{state.attendance.length}</div></section>
          <section className="paper-card stat"><div className="stat__label">已撤销</div><div className="stat__value tnum">{state.ledger.filter((e) => e.void).length}</div></section>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHead title="关于" sub="拾光班级工作台 v1.3 · 红花手账皮肤 + 晨检工位骨架" />
      <section className="paper-card" data-testid="about-panel">
        <div className="section-body stack">
          <p className="soft">本地离线运行；账本、媒体与 UI 偏好分开存储，互不污染。</p>
          <p className="muted">按钮配色保存在 sg_ui_pref，云端同步端点仅预留未调用。</p>
          <ThemedButton variant="quiet" className="btn-sm" onClick={() => onNavigate('#/setting')}>前往按钮配色</ThemedButton>
        </div>
      </section>
    </div>
  );
}
