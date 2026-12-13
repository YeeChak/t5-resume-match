import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Icon, { type IconName } from './Icon';

export function Button({
  tone = 'ghost',
  size = 'md',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}) {
  const sizeClass = size === 'sm' ? 'btn-sm' : '';
  return (
    <button
      type="button"
      className={`btn button ${tone} btn-${tone} ${sizeClass} ${className}`.trim()}
      {...props}
    />
  );
}

export function NextLink({
  to,
  children,
  id,
  primary = true,
  className = '',
}: {
  to: string;
  children: ReactNode;
  id?: string;
  primary?: boolean;
  className?: string;
}) {
  return (
    <Link
      id={id}
      className={`${primary ? 'btn button primary btn-primary' : 'btn-link'} ${className}`.trim()}
      to={to}
    >
      {children}
    </Link>
  );
}

export function Badge({
  tone = 'neutral',
  children,
  className = '',
}: {
  tone?: 'neutral' | 'accent' | 'success' | 'warn' | 'modified' | 'danger';
  children: ReactNode;
  className?: string;
}) {
  const toneClass =
    tone === 'accent'
      ? 'badge-accent'
      : tone === 'success'
        ? 'badge-success'
        : tone === 'warn'
          ? 'badge-warning'
          : tone === 'modified'
            ? 'badge-modified'
            : tone === 'danger'
              ? 'badge-danger'
              : 'badge-neutral';
  return (
    <span className={`badge ${toneClass} ${className}`.trim()} data-tone={tone}>
      {children}
    </span>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}

export function Feedback({
  id,
  error,
  busy,
  success,
  children,
}: {
  id?: string;
  error?: string;
  busy?: boolean;
  success?: boolean;
  children?: ReactNode;
}) {
  const state = error ? 'error' : busy ? 'busy' : success ? 'success' : 'idle';
  const text = error || children;
  if (!text) return null;
  const stateClass = error ? 'is-error' : success ? 'is-success' : '';
  return (
    <div
      id={id}
      className={`feedback ${stateClass}`.trim()}
      data-state={state}
      role={error ? 'alert' : 'status'}
      aria-live={error ? 'assertive' : 'polite'}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
        <Icon name={error ? 'info' : success ? 'check' : 'diagnosis'} />
        <span>{text}</span>
      </span>
    </div>
  );
}

export function PageHeading({
  title,
  meta,
  actions,
  id,
}: {
  eyebrow?: string;
  title: string;
  meta?: string;
  actions?: ReactNode;
  children?: ReactNode;
  id?: string;
}) {
  return (
    <header className="page-header">
      <div className="page-header-copy">
        <h1 id={id} tabIndex={-1}>
          {title}
        </h1>
        {meta && <span className="page-header-meta">{meta}</span>}
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
    </header>
  );
}

export function EmptyState({
  icon = 'info',
  title,
  description,
  actions,
}: {
  icon?: IconName;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <section className="empty-state">
      <Icon name={icon} />
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {actions && <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>{actions}</div>}
    </section>
  );
}

export function Chips({
  items,
  values,
  empty = '未识别',
  tone = 'neutral',
}: {
  items?: string[];
  values?: string[];
  empty?: string;
  tone?: 'neutral' | 'accent' | 'success' | 'warn';
}) {
  const list = values ?? items ?? [];
  if (!list.length) {
    return <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>{empty}</span>;
  }
  const cls =
    tone === 'accent'
      ? 'is-matched'
      : tone === 'success'
        ? 'is-success'
        : tone === 'warn'
          ? 'is-missing'
          : '';
  return (
    <div className="tag-row">
      {list.map((item) => (
        <span key={item} className={`skill-chip ${cls}`.trim()}>
          {item}
        </span>
      ))}
    </div>
  );
}

export function SafeSource({
  url,
  label,
  children,
}: {
  url?: string | null;
  label?: string | null;
  children?: ReactNode;
}) {
  const safe = url && /^https?:\/\//i.test(url) ? url : null;
  const content = children ?? label;
  if (!safe) {
    return <span style={{ color: 'var(--ink-muted)' }}>{content || '本地录入'}</span>;
  }
  return (
    <a className="btn-link" href={safe} target="_blank" rel="noreferrer">
      {content || safe}
      <Icon name="external" />
    </a>
  );
}

