import { useState, useEffect, useRef } from 'react';
import { Button, Feedback, NextLink, PageHeading, SafeSource } from '../components/ui';
import Icon from '../components/Icon';
import { AnalyticsResult } from '../modules/analytics/AnalyticsResult';
import { sources } from '../modules/analytics/tables';
import {
  connectAnalytics,
  initialFilters,
  recentDates,
  type AnalyticsController,
} from '../modules/analytics/controller.ts';
import { useController, useWorkspace } from '../core/WorkspaceContext';
import { createApi } from '../core/api';
import type { Resume } from '../core/contracts';

export { AnalyticsResult };

const start = (controller: AnalyticsController) => {
  void controller.load();
};

export default function AnalyticsPage() {
  const { state: s, controller } = useController(connectAnalytics, start, 'analytics');
  const { state: workspace, draft } = useWorkspace();
  const [filters, setFilters] = useState(initialFilters);
  const [wide, setWide] = useState(false);
  const dashboard = useRef<HTMLDivElement>(null);
  const [feedSource, setFeedSource] = useState<'ncss' | 'jobicy'>('ncss');
  const [ownedSkills, setOwnedSkills] = useState<string[]>([]);

  useEffect(() => {
    const draftSkills = (draft.current?.values.skills || '')
      .split(/[\n,，、;；]+/)
      .map((item) => item.trim())
      .filter(Boolean);
    if (!workspace.resumeId) {
      setOwnedSkills(draftSkills);
      return;
    }
    const abort = new AbortController();
    const api = createApi({ signal: abort.signal });
    api
      .request<Resume>('/api/v1/resumes/' + encodeURIComponent(workspace.resumeId))
      .then((res) => {
        if (!abort.signal.aborted) setOwnedSkills(res.data.skills || draftSkills);
      })
      .catch(() => {
        if (!abort.signal.aborted) setOwnedSkills(draftSkills);
      });
    return () => abort.abort();
  }, [workspace.resumeId, draft]);

  useEffect(() => {
    if (!wide) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const background: HTMLElement[] = [];
    let current: HTMLElement | null = dashboard.current;
    while (current?.parentElement && current.parentElement !== document.body) {
      for (const sibling of current.parentElement.children) {
        if (sibling !== current && sibling instanceof HTMLElement && !sibling.inert) {
          sibling.inert = true;
          background.push(sibling);
        }
      }
      current = current.parentElement;
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setWide(false);
    };
    window.addEventListener('keydown', escape);
    return () => {
      document.body.style.overflow = previous;
      background.forEach((item) => {
        item.inert = false;
      });
      window.removeEventListener('keydown', escape);
    };
  }, [wide]);

  if (!s) {
    return (
      <p style={{ color: 'var(--ink-muted)', fontSize: 13 }} role="status">
        正在读取市场洞察…
      </p>
    );
  }

  const c = controller.current!;

  return (
    <div
      ref={dashboard}
      role={wide ? 'dialog' : undefined}
      aria-modal={wide || undefined}
      aria-label={wide ? '市场洞察大屏' : undefined}
      className={`market-dashboard ${wide ? 'market-dashboard-wide' : ''}`}
      data-wide={wide}
      data-module="analytics"
    >
      <PageHeading
        title="市场洞察"
        actions={
          <Button size="sm" tone="secondary" onClick={() => setWide(!wide)}>
            <Icon name="panel" />
            {wide ? '退出大屏' : '大屏模式'}
          </Button>
        }
      />

      <div className="analytics-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }} aria-label="采集时间范围">
          <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>采集时间</span>
          <div className="segmented">
            {[
              { days: 0, label: '不限日期' },
              { days: 30, label: '近 30 天' },
              { days: 90, label: '近 90 天' },
            ].map(({ days, label }) => {
              const dates = recentDates(days);
              return (
                <button
                  type="button"
                  key={days}
                  disabled={Boolean(s.busy)}
                  aria-pressed={
                    s.filters.date_from === dates.date_from && s.filters.date_to === dates.date_to
                  }
                  onClick={() => {
                    const next = { ...s.filters, ...dates };
                    setFilters(next);
                    void c.load(next);
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="market-controls-right">
          <details
            className="market-import-options"
            id="market-import"
            style={{ position: 'relative' }}
            onToggle={(e) => {
              if (e.currentTarget.open) {
                const other = document.getElementById('analytics-filters') as HTMLDetailsElement | null;
                if (other) other.open = false;
              }
            }}
          >
            <summary className="btn button secondary btn-sm" style={{ listStyle: 'none', cursor: 'pointer' }}>
              <Icon name="plus" />
              补充岗位数据
            </summary>
            <div className="market-popover">
              <p style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                手动录入岗位，或选择一个公开招聘平台同步最新岗位数据。
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <NextLink to="/jobs/new" primary={false}>
                  录入目标岗位 →
                </NextLink>
                <select
                  aria-label="外部招聘来源"
                  value={feedSource}
                  disabled={Boolean(s.busy)}
                  onChange={(event) => setFeedSource(event.target.value as 'ncss' | 'jobicy')}
                >
                  <option value="ncss">中国 · 国家就业平台</option>
                  <option value="jobicy">全球 · Jobicy 远程岗位</option>
                </select>
                <Button
                  id="analytics-external-import"
                  size="sm"
                  tone="primary"
                  disabled={Boolean(s.busy)}
                  onClick={async () => {
                    if (await c.importExternal(feedSource)) setFilters(initialFilters());
                  }}
                >
                  {s.busy === 'external' ? '正在同步…' : '同步外部岗位'}
                </Button>
              </div>
              <p style={{ fontSize: 11.5, color: 'var(--ink-muted)', lineHeight: 1.55 }}>
                {feedSource === 'ncss' ? (
                  <>
                    <SafeSource url="https://www.ncss.cn/student/jobs/index.html">
                      国家大学生就业服务平台
                    </SafeSource>{' '}
                    · 国内招聘，手动同步最新最多 30 条公开记录
                  </>
                ) : (
                  <>
                    <SafeSource url="https://jobicy.com">Jobicy</SafeSource> · 全球远程岗位，手动同步最新最多 200 条
                  </>
                )}
                。缓存 1 小时；保留首次采集的岗位详情与来源。
              </p>
            </div>
          </details>

          <details
            id="analytics-filters"
            style={{ position: 'relative' }}
            onToggle={(e) => {
              if (e.currentTarget.open) {
                const other = document.getElementById('market-import') as HTMLDetailsElement | null;
                if (other) other.open = false;
              }
            }}
          >
            <summary className="btn button secondary btn-sm" style={{ listStyle: 'none', cursor: 'pointer' }}>
              <Icon name="sliders" />
              {sources[s.filters.source_type] || '全部来源'} · 筛选
            </summary>
            <div className="market-popover">
              <p style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                按采集日期筛选。缺少采集日期的岗位只计入不限日期的分析。
              </p>
              <form
                style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  void c.load(filters);
                }}
              >
                <div className="field-group">
                  <label htmlFor="analytics-source">数据来源</label>
                  <select
                    id="analytics-source"
                    value={filters.source_type}
                    disabled={Boolean(s.busy)}
                    onChange={(e) => setFilters({ ...filters, source_type: e.target.value })}
                  >
                    <option value="">全部来源</option>
                    {Object.entries(sources).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                {(['date_from', 'date_to'] as const).map((key, i) => (
                  <div className="field-group" key={key}>
                    <label htmlFor={i ? 'analytics-to' : 'analytics-from'}>
                      采集日期 · {i ? '止' : '起'}
                    </label>
                    <input
                      id={i ? 'analytics-to' : 'analytics-from'}
                      type="date"
                      min={i ? filters.date_from : undefined}
                      max={i ? undefined : filters.date_to}
                      value={filters[key]}
                      disabled={Boolean(s.busy)}
                      onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}
                    />
                  </div>
                ))}
                <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                  <Button size="sm" type="submit" tone="primary" disabled={Boolean(s.busy)}>
                    {s.busy ? '正在更新…' : '应用筛选'}
                  </Button>
                  <Button
                    size="sm"
                    tone="ghost"
                    disabled={Boolean(s.busy)}
                    onClick={() => {
                      const reset = initialFilters();
                      setFilters(reset);
                      void c.load(reset);
                    }}
                  >
                    清除筛选
                  </Button>
                </div>
              </form>
            </div>
          </details>
        </div>
      </div>

      <Feedback id="analytics-status" error={s.error} busy={Boolean(s.busy)}>
        {s.notice ||
          (s.busy === 'import' ? '正在导入真实快照…' : s.busy ? '正在整理市场信息…' : '')}
      </Feedback>

      {s.error && (
        <div>
          <Button tone="secondary" disabled={Boolean(s.busy)} onClick={() => void c.load(filters)}>
            重试加载
          </Button>
        </div>
      )}

      <div id="analytics-results" aria-busy={Boolean(s.busy)}>
        {s.result && <AnalyticsResult result={s.result} ownedSkills={ownedSkills} />}
      </div>
    </div>
  );
}
