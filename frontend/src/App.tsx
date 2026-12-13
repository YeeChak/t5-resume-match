import vitaeLogo from './assets/vitae.svg';
import { lazy, Suspense, Component, useEffect, useState, useRef, type ReactNode } from 'react';
import { HashRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { WorkspaceProvider } from './core/WorkspaceContext';
import { createApi } from './core/api';
import JumpMenu from './components/JumpMenu';
import HomePage from './pages/HomePage';
import Icon, { type IconName } from './components/Icon';
import AISettingsPanel from './components/AISettingsPanel';
import { Button, Kbd } from './components/ui';
import { applyTheme, getInitialTheme, type ThemeMode } from './design-system/theme';

const ResumePage = lazy(() => import('./pages/ResumePage'));
const JobsPage = lazy(() => import('./pages/JobsPage'));
const JobCreatePage = lazy(() => import('./pages/JobCreatePage'));
const MatchingPage = lazy(() => import('./pages/MatchingPage'));
const DiagnosisPage = lazy(() => import('./pages/DiagnosisPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const ResumeHistoryPage = lazy(() => import('./pages/ResumeHistoryPage'));

const navigation: [string, string, IconName][] = [
  ['home', '首页', 'home'],
  ['resume', '简历', 'resume'],
  ['jobs', '岗位', 'jobs'],
  ['matching', '匹配分析', 'matching'],
  ['diagnosis', 'AI 优化', 'diagnosis'],
  ['analytics', '市场洞察', 'analytics'],
];

class PageBoundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <section className="empty-state" role="alert">
        <Icon name="info" />
        <h2>页面暂时无法显示</h2>
        <p>本地数据仍保留，刷新或重新进入后可继续操作。</p>
        <Button tone="primary" onClick={() => this.setState({ error: false })}>
          重试
        </Button>
      </section>
    );
  }
}

function ServiceStatus({ onOpenSettings }: { onOpenSettings: () => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<{
    mode: 'ready' | 'mock' | 'error';
    label: string;
    detail: string;
    modules: { name: string; label: string; is_mock: boolean }[];
  }>({
    mode: 'ready',
    label: '检查服务中',
    detail: '正在检查本地服务连接。',
    modules: [],
  });

  useEffect(() => {
    const abort = new AbortController();
    const api = createApi({ signal: abort.signal });
    const labels: Record<string, string> = {
      resume: '简历解析',
      jobs: '岗位与匹配',
      diagnosis: 'AI 优化',
      analytics: '市场洞察',
    };
    const refresh = async () => {
      try {
        const [{ data: modules }] = await Promise.all([api.modules()]);
        if (abort.signal.aborted) return;
        const rows = Object.entries(modules).map(([name, info]) => ({
          name,
          label: labels[name] || name,
          is_mock: Boolean(info.is_mock),
        }));
        const anyMock = rows.some((row) => row.is_mock);
        setStatus({
          mode: anyMock ? 'mock' : 'ready',
          label: anyMock ? '演示模式 · 部分 Mock' : '本地服务已连接',
          detail: anyMock
            ? '部分模块运行在离线演示模式，可在 AI 设置中接入真实模型。'
            : '本地服务与数据存储正常运行。',
          modules: rows,
        });
      } catch {
        if (!abort.signal.aborted) {
          setStatus({
            mode: 'error',
            label: '本地服务未响应',
            detail: '暂时无法连接后端 API，请确认服务已启动。',
            modules: [],
          });
        }
      }
    };
    void refresh();
    const onRefresh = () => void refresh();
    window.addEventListener('vitae-settings-updated', onRefresh);
    return () => {
      abort.abort();
      window.removeEventListener('vitae-settings-updated', onRefresh);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onOutside = (event: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(event.target as Node)) setOpen(false);
    };
    const onEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  return (
    <div className="status-wrap" ref={wrap}>
      <button
        type="button"
        className="status-dot-btn"
        aria-label={`服务状态：${status.label}`}
        aria-expanded={open}
        title={status.label}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="status-dot" data-mode={status.mode} />
      </button>

      {open && (
        <div className="status-popover" role="dialog" aria-label="本地服务状态">
          <div className="status-popover-head">
            <span>{status.label}</span>
            <span className="status-dot" data-mode={status.mode} />
          </div>
          <p>{status.detail}</p>
          {status.modules.length > 0 && (
            <ul className="status-module-list">
              {status.modules.map((m) => (
                <li key={m.name}>
                  <span>{m.label}</span>
                  <span style={{ color: m.is_mock ? 'var(--warning)' : 'var(--success)', fontWeight: 500 }}>
                    {m.is_mock ? 'Mock' : '就绪'}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Button
            size="sm"
            tone="secondary"
            onClick={() => {
              setOpen(false);
              onOpenSettings();
            }}
          >
            <Icon name="settings" />
            配置 AI 模型
          </Button>
        </div>
      )}
    </div>
  );
}

function RouteFocus() {
  const { pathname } = useLocation();
  const prev = useRef(pathname);
  useEffect(() => {
    if (prev.current === pathname) return;
    prev.current = pathname;
    const target =
      document.querySelector<HTMLElement>('#module-view h1[tabindex="-1"]') ||
      document.querySelector<HTMLElement>('#module-view');
    target?.focus({ preventScroll: true });
  }, [pathname]);
  return null;
}

export function ProductShell() {
  const location = useLocation();
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [info, setInfo] = useState<'settings' | 'help'>('help');
  const infoDialog = useRef<HTMLDialogElement>(null);
  const exitDialog = useRef<HTMLDialogElement>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [exitBusy, setExitBusy] = useState(false);
  const [exitError, setExitError] = useState('');

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    const exit = () => setExiting(true);
    window.addEventListener('vitae-exiting', exit);
    return () => window.removeEventListener('vitae-exiting', exit);
  }, []);

  function openInfo(tab: 'settings' | 'help') {
    setInfo(tab);
    setInfoOpen(true);
    infoDialog.current?.showModal();
  }

  function closeInfo() {
    setInfoOpen(false);
    infoDialog.current?.close();
  }

  async function saveAndExit() {
    if (exitBusy) return;
    setExitBusy(true);
    setExitError('');
    try {
      const api = createApi();
      const { data } = await api.request<{ revision: string }>('/api/v1/settings/ai');
      await api.request('/api/v1/settings/ai/save-exit', {
        method: 'POST',
        body: { revision: data.revision },
      });
      setExiting(true);
    } catch (error) {
      setExitError(error instanceof Error ? error.message : '保存退出失败，请重试。');
    } finally {
      setExitBusy(false);
    }
  }

  const key = location.pathname.slice(1) || 'home';
  const section = key.split('/')[0];
  const isWide = ['resume', 'jobs', 'matching', 'diagnosis'].includes(section);
  const title =
    key === 'jobs/new'
      ? '创建岗位'
      : key === 'resume/history'
        ? '历史简历'
        : navigation.find(([value]) => value === section)?.[1] || '市场洞察';

  useEffect(() => {
    document.title = `${title} · Vitae`;
  }, [location.pathname, title]);

  if (exiting) {
    return (
      <main className="app-main" role="status">
        <section className="empty-state">
          <img src={vitaeLogo} alt="" width="36" height="36" />
          <h1>Vitae 已安全保存并关闭</h1>
          <p>本地数据与配置已写入磁盘，你可以关闭此窗口或随时重新启动。</p>
        </section>
      </main>
    );
  }

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        跳到主内容
      </a>

      <header className="app-topbar">
        <Link className="brand-link wordmark" to="/home" aria-label="Vitae 首页">
          <img src={vitaeLogo} alt="" width="22" height="22" />
          <span className="brand-wordmark">Vitae</span>
        </Link>

        <nav id="primary-navigation" aria-label="主要导航">
          {navigation.map(([id, label, icon]) => {
            const active = section === id;
            return (
              <Link
                key={id}
                to={`/${id}`}
                data-view={id}
                aria-current={active ? 'page' : undefined}
                className={active ? 'active' : undefined}
              >
                <Icon name={icon} className="nav-icon" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="topbar-tools">
          <JumpMenu
            items={navigation}
            onToggleTheme={toggleTheme}
            onOpenSettings={() => openInfo('settings')}
          />
          <ServiceStatus onOpenSettings={() => openInfo('settings')} />
          <button
            type="button"
            className="icon-btn"
            aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
            title={theme === 'dark' ? '浅色模式' : '深色模式'}
            onClick={toggleTheme}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="设置"
            title="AI 模型设置"
            onClick={() => openInfo('settings')}
          >
            <Icon name="settings" />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="使用说明与快捷键"
            title="帮助与快捷键"
            onClick={() => openInfo('help')}
          >
            <Icon name="help" />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="保存并退出"
            title="保存并退出"
            onClick={() => {
              setExitError('');
              exitDialog.current?.showModal();
            }}
          >
            <Icon name="power" />
          </button>
        </div>
      </header>

      <main id="main-content" className={`app-main ${isWide ? 'is-wide' : ''}`} tabIndex={-1}>
        <div id="module-view">
        <RouteFocus />
        <PageBoundary>
          <Suspense
            fallback={
              <p style={{ color: 'var(--ink-muted)', fontSize: 13 }} role="status">
                正在载入工作区…
              </p>
            }
          >
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/home" element={<HomePage />} />
              <Route path="/resume" element={<ResumePage />} />
              <Route path="/resume/history" element={<ResumeHistoryPage />} />
              <Route path="/jobs" element={<JobsPage />} />
              <Route path="/jobs/new" element={<JobCreatePage />} />
              <Route path="/matching" element={<MatchingPage />} />
              <Route path="/diagnosis" element={<DiagnosisPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="*" element={<Navigate to="/home" replace />} />
            </Routes>
          </Suspense>
        </PageBoundary>
        </div>
      </main>

      <dialog
        ref={infoDialog}
        aria-label={info === 'settings' ? 'AI 模型设置' : '使用说明与快捷键'}
        onClose={() => setInfoOpen(false)}
        onClick={(e) => {
          if (e.target === infoDialog.current) closeInfo();
        }}
      >
        <div className="dialog-head">
          <h2>{info === 'settings' ? 'AI 模型设置' : '快捷键与说明'}</h2>
          <button type="button" className="icon-btn" aria-label="关闭" onClick={closeInfo}>
            <Icon name="close" />
          </button>
        </div>
        <div className="dialog-body">
          {info === 'settings' ? (
            infoOpen && <AISettingsPanel />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 13.5 }}>
              <p style={{ color: 'var(--ink-secondary)', lineHeight: 1.65 }}>
                Vitae 是本地优先的 AI 职业工作空间。在「简历工作台」内即可同时完成原文导入、岗位契合核对与 AI 差异润色并一键写回文档，无需频繁切换页面。
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>快速跳转 / 命令面板</span>
                  <Kbd>⌘K / Ctrl+K</Kbd>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>简历编辑撤销 / 重做</span>
                  <Kbd>⌘Z / ⌘⇧Z</Kbd>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>岗位库 / 建议列表切换</span>
                  <Kbd>↑ / ↓</Kbd>
                </div>
              </div>
              <p style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                所有 AI 润色均保留原文事实边界；若未配置外部模型，系统会在本地运行离线规则与演示回退，不会上传你的数据。
              </p>
            </div>
          )}
        </div>
      </dialog>

      <dialog
        ref={exitDialog}
        aria-label="保存并退出"
        onClick={(e) => {
          if (e.target === exitDialog.current) exitDialog.current?.close();
        }}
      >
        <div className="dialog-head">
          <h2>保存并退出 Vitae？</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="关闭"
            onClick={() => exitDialog.current?.close()}
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="dialog-body">
          <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)' }}>
            将安全保存当前配置并关闭本地服务。你的所有简历版本与岗位数据都保留在本地数据库中。
          </p>
          {exitError && (
            <p role="alert" style={{ marginTop: 10, fontSize: 13, color: 'var(--danger)' }}>
              {exitError}
            </p>
          )}
        </div>
        <div className="dialog-foot">
          <Button tone="secondary" onClick={() => exitDialog.current?.close()}>
            继续使用
          </Button>
          <Button tone="primary" disabled={exitBusy} onClick={() => void saveAndExit()}>
            {exitBusy ? '正在保存…' : '确认退出'}
          </Button>
        </div>
      </dialog>
    </div>
  );
}

export default function App() {
  return (
    <WorkspaceProvider>
      <HashRouter>
        <ProductShell />
      </HashRouter>
    </WorkspaceProvider>
  );
}
