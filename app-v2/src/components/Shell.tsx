import type { ReactNode } from 'react';
import { NAV, ROUTE_TITLES, hashFor, type RouteKey } from '../config/routes';
import type { Role } from '../lib/prefs';
import { Icon } from './Icon';

interface ShellProps {
  route: RouteKey;
  role: Role;
  children: ReactNode;
  onNavigate: (hash: string) => void;
}

const ROLE_LABEL: Record<Role, string> = { teacher: '教师端', parent: '家长端', classroom: '教室大屏' };

export function Shell({ route, role, children, onNavigate }: ShellProps) {
  const readonly = role !== 'teacher';
  const title = ROUTE_TITLES[route];
  const today = new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });

  if (readonly) {
    return (
      <div className="app-shell" data-role={role}>
        <main className="main">
          <header className="topbar">
            <div>
              <div className="topbar__title">{title}</div>
              <div className="topbar__sub">拾光班级工作台 · 只读跟随全局配色</div>
            </div>
            <div className="topbar__spacer" />
            <span className="theme-dot" data-testid="theme-dot" aria-label="当前按钮主色" />
            <div className="role-tabs" role="tablist" aria-label="端切换">
              {(['teacher', 'parent', 'classroom'] as Role[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  role="tab"
                  aria-current={r === role ? 'page' : undefined}
                  aria-selected={r === role}
                  className="role-tab"
                  onClick={() => onNavigate(hashFor(r === 'teacher' ? 'overview' : r))}
                >{ROLE_LABEL[r]}</button>
              ))}
            </div>
          </header>
          <div className="view"><div className="view__inner">{children}</div></div>
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell" data-role={role}>
      <aside className="sidebar">
        <div className="brand">
          <span className="brand__logo"><Icon name="flower" /></span>
          <span>
            <span className="brand__name">太阳花班</span>
            <span className="brand__sub">拾光班级工作台 · v1.3</span>
          </span>
        </div>
        <nav className="nav" aria-label="主导航">
          {NAV.map((section) => (
            <div key={section.sec}>
              <div className="nav-sec">{section.sec}</div>
              {section.items.map((item) => (
                <button
                  key={item.r}
                  type="button"
                  className={`nav-item ${route === item.r ? 'on' : ''}`}
                  aria-current={route === item.r ? 'page' : undefined}
                  onClick={() => onNavigate(hashFor(item.r))}
                >
                  <Icon name={item.i} size="sm" />
                  {item.n}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="nav-foot">数据存在本机浏览器<br />记得定期导出备份</div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div>
            <div className="topbar__title" data-testid="page-title">{title}</div>
            <div className="topbar__sub">{today} · 晨间 8:00–8:30 高频工位</div>
          </div>
          <div className="topbar__spacer" />
          <span className="theme-dot" data-testid="theme-dot" aria-label="当前按钮主色" />
          <button
            type="button"
            className="btn btn-quiet btn-sm"
            onClick={() => onNavigate(hashFor('setting'))}
            data-testid="settings-entry"
          >
            <Icon name="cog" size="sm" />按钮配色
          </button>
          <div className="role-tabs" role="tablist" aria-label="端切换">
            {(['teacher', 'parent', 'classroom'] as Role[]).map((r) => (
              <button
                key={r}
                type="button"
                role="tab"
                aria-current={r === role ? 'page' : undefined}
                aria-selected={r === role}
                className="role-tab"
                onClick={() => onNavigate(hashFor(r === 'teacher' ? 'overview' : r))}
              >{ROLE_LABEL[r]}</button>
            ))}
          </div>
        </header>
        <div className="view"><div className="view__inner">{children}</div></div>
      </main>
    </div>
  );
}

export type { RouteKey };
