import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon, { type IconName } from './Icon';
import { Kbd } from './ui';
import { analyticsTopics } from '../core/analytics-navigation';

type Destination = [string, string, IconName];

interface PaletteItem {
  id: string;
  label: string;
  sub: string;
  icon: IconName;
  keywords: string;
  run: () => void;
}

export default function JumpMenu({
  items,
  onToggleTheme,
  onOpenSettings,
}: {
  items: Destination[];
  onToggleTheme?: () => void;
  onOpenSettings?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const routes: Destination[] = [
    ...items,
    ['resume/history', '历史简历', 'history'],
    ['jobs/new', '创建岗位', 'plus'],
    ...analyticsTopics.map(({ id, label, icon }): Destination => [
      'analytics?tab=' + id,
      label,
      icon,
    ]),
  ];

  const close = () => dialog.current?.close();

  const paletteItems: PaletteItem[] = [
    ...routes.map(([path, label, icon]) => ({
      id: `route:${path}`,
      label,
      sub: `/${path}`,
      icon,
      keywords: `${label} ${path}`,
      run: () => {
        close();
        navigate('/' + path);
      },
    })),
    {
      id: 'action:print',
      label: '导出当前页面 / 打印简历 PDF',
      sub: 'Print PDF',
      icon: 'printer',
      keywords: 'print pdf export 导出 打印 简历',
      run: () => {
        close();
        setTimeout(() => window.print(), 60);
      },
    },
    ...(onOpenSettings
      ? [
          {
            id: 'action:settings',
            label: '打开 AI 模型设置',
            sub: 'Settings',
            icon: 'settings' as IconName,
            keywords: 'ai model settings 设置 模型',
            run: () => {
              close();
              onOpenSettings();
            },
          },
        ]
      : []),
    ...(onToggleTheme
      ? [
          {
            id: 'action:theme',
            label: '切换浅色 / 深色主题',
            sub: 'Theme',
            icon: 'moon' as IconName,
            keywords: 'dark light theme 深色 浅色 主题',
            run: () => {
              close();
              onToggleTheme();
            },
          },
        ]
      : []),
  ];

  const norm = query.trim().toLowerCase();
  const filtered = norm
    ? paletteItems.filter((item) => item.keywords.toLowerCase().includes(norm))
    : paletteItems;
  const clamped = Math.min(active, Math.max(0, filtered.length - 1));

  function open() {
    setQuery('');
    setActive(0);
    if (!dialog.current?.open) dialog.current?.showModal();
    requestAnimationFrame(() => search.current?.focus());
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (dialog.current?.open) close();
        else open();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <button
        type="button"
        className="cmdk-trigger"
        aria-label="快速跳转"
        title="快速跳转 (⌘K / Ctrl+K)"
        onClick={open}
      >
        <Icon name="search" />
        <Kbd>⌘K</Kbd>
      </button>

      <dialog
        ref={dialog}
        className="cmdk-dialog"
        aria-label="命令面板与快速跳转"
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        <div className="cmdk-search">
          <Icon name="search" />
          <input
            ref={search}
            type="text"
            aria-label="查找页面"
            placeholder="跳转页面、搜索功能或执行命令…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((v) => Math.min(filtered.length - 1, v + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((v) => Math.max(0, v - 1));
              } else if (e.key === 'Enter' && filtered[clamped]) {
                e.preventDefault();
                filtered[clamped].run();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                close();
              }
            }}
          />
          <Kbd>ESC</Kbd>
        </div>

        {filtered.length ? (
          <ul className="cmdk-list" role="listbox" aria-label="快捷入口">
            {filtered.map((item, idx) => (
              <li key={item.id} role="option" aria-selected={idx === clamped}>
                <button
                  type="button"
                  className={`cmdk-item ${idx === clamped ? 'is-active' : ''}`}
                  onMouseEnter={() => setActive(idx)}
                  onClick={() => item.run()}
                >
                  <span className="cmdk-item-main">
                    <Icon name={item.icon} />
                    <span>{item.label}</span>
                  </span>
                  <span className="cmdk-item-sub">{item.sub}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div style={{ padding: '24px 16px', textAlign: 'center', fontSize: 13, color: 'var(--ink-muted)' }}>
            没有找到页面或命令“{query}”
          </div>
        )}

        <div className="cmdk-foot">
          <span>↑↓ 选择 · Enter 确认</span>
          <span>Vitae Command</span>
        </div>
      </dialog>
    </>
  );
}
