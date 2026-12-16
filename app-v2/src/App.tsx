import { useEffect, useState } from 'react';
import { Toaster } from 'sonner';
import { Shell } from './components/Shell';
import { COLOR, type ThemeId } from './config/colors';
import { parseHash, type RouteKey } from './config/routes';
import { trackStampFeedback, trackThemeChanged } from './lib/analytics';
import { themeVars } from './lib/color';
import { defaultPref, PREF_EVENT, readPref, writePref, type Role, type UiPref } from './lib/prefs';
import { loadLedger, saveLedger, type LedgerState } from './lib/store';
import { Attend } from './pages/Attend';
import { Overview } from './pages/Overview';
import { OtherPages } from './pages/OtherPages';
import { Settings } from './pages/Settings';
import { ClassroomPage, ParentPage } from './pages/ReadOnlyPages';
import { Tools } from './pages/Tools';

const STAMP_KEY = 'sg_stamp_enabled';

function roleOf(route: RouteKey): Role {
  if (route === 'parent') return 'parent';
  if (route === 'classroom' || route === 'kidwall') return 'classroom';
  return 'teacher';
}

function readStamp(): boolean {
  try { return window.localStorage.getItem(STAMP_KEY) !== 'off'; } catch { return true; }
}

export default function App() {
  const [route, setRoute] = useState<RouteKey>(() => parseHash(window.location.hash));
  const [pref, setPref] = useState<UiPref>(() => readPref());
  const [ledger, setLedger] = useState<LedgerState>(() => loadLedger());
  const [stampEnabled, setStampEnabled] = useState(readStamp);
  const role = roleOf(route);

  useEffect(() => {
    const onHash = () => {
      const next = parseHash(window.location.hash);
      const nextRole = roleOf(next);
      if (nextRole !== role) {
        const target = nextRole === 'teacher' ? '#/' : `#/${nextRole}`;
        const already = window.location.hash === target || (target === '#/' && window.location.hash === '');
        if (already) setRoute(nextRole === 'teacher' ? 'overview' : next);
        else window.location.hash = target;
        return;
      }
      setRoute(next);
    };
    const onPref = () => setPref(readPref());
    window.addEventListener('hashchange', onHash);
    window.addEventListener(PREF_EVENT, onPref);
    window.addEventListener('storage', onPref);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener(PREF_EVENT, onPref);
      window.removeEventListener('storage', onPref);
    };
  }, [role]);

  useEffect(() => {
    // 空色 = 跟随 CSS 默认墨蓝；hover/active 永远由主色派生，不写死。
    const vars = themeVars(pref.themeColor || COLOR.DEFAULT_PRIMARY);
    const root = document.documentElement;
    Object.entries(vars).forEach(([key, value]) => root.style.setProperty(key, value));
    root.dataset.theme = pref.themeColor ? 'custom' : 'system';
    root.dataset.role = role;
  }, [pref, role]);

  useEffect(() => { saveLedger(ledger); }, [ledger]);

  const navigate = (hash: string) => { window.location.hash = hash; };

  const saveColor = (color: string, themeId: ThemeId, source: string) => {
    const result = writePref(color, 'teacher', themeId);
    if (result.ok) {
      setPref(result.pref);
      trackThemeChanged(source, 'teacher', result.pref.themeColor || 'system');
    }
    return { ok: result.ok, reason: result.reason };
  };

  const resetColor = () => {
    const result = writePref('', 'teacher', 'system');
    if (result.ok) {
      setPref(result.pref);
      trackThemeChanged('settings-reset', 'teacher', 'system');
    }
  };

  const toggleStamp = () => {
    const next = !stampEnabled;
    setStampEnabled(next);
    try { window.localStorage.setItem(STAMP_KEY, next ? 'on' : 'off'); } catch { /* 存储不可用不影响本次会话 */ }
    trackStampFeedback(next, 'settings');
  };

  const renderPage = () => {
    if (role !== 'teacher') {
      return role === 'parent' ? <ParentPage state={ledger} /> : <ClassroomPage state={ledger} />;
    }
    switch (route) {
      case 'overview': return <Overview state={ledger} onChange={setLedger} stampEnabled={stampEnabled} onNavigate={navigate} />;
      case 'attend': return <Attend state={ledger} onChange={setLedger} stampEnabled={stampEnabled} />;
      case 'tools': return <Tools state={ledger} onChange={setLedger} />;
      case 'setting': return (
        <Settings
          pref={pref}
          onSave={saveColor}
          onReset={resetColor}
          stampEnabled={stampEnabled}
          onToggleStamp={toggleStamp}
        />
      );
      default: return <OtherPages route={route} state={ledger} onChange={setLedger} onNavigate={navigate} />;
    }
  };

  return (
    <>
      <Shell route={route} role={role} onNavigate={navigate}>{renderPage()}</Shell>
      <Toaster position="bottom-right" richColors closeButton />
    </>
  );
}

export { defaultPref };
