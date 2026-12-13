import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';

export default function LibraryNav({
  kind,
  editing = false,
  actions,
  context,
}: {
  kind: 'resume' | 'jobs';
  children?: ReactNode;
  editing?: boolean;
  actions?: ReactNode;
  context?: ReactNode;
}) {
  const links =
    kind === 'resume'
      ? [
          ['/resume', '编辑简历'],
          ['/resume/history', '简历库'],
        ]
      : [
          ['/jobs', '岗位库'],
          ['/jobs/new', editing ? '编辑岗位' : '创建岗位'],
        ];
  return (
    <header className="jobs-header-bar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <nav
          className="segmented library-nav"
          aria-label={kind === 'resume' ? '简历工作区' : '岗位工作区'}
        >
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} end>
              {({ isActive }) =>
                isActive ? (
                  <h1
                    tabIndex={-1}
                    style={{
                      fontFamily: 'inherit',
                      fontSize: 'inherit',
                      fontWeight: 'inherit',
                      margin: 0,
                      lineHeight: 'inherit',
                    }}
                  >
                    {label}
                  </h1>
                ) : (
                  <span>{label}</span>
                )
              }
            </NavLink>
          ))}
        </nav>
        {context}
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
    </header>
  );
}
