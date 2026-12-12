import { useState, useEffect } from 'react';
import { Button, Feedback, NextLink, PageHeading, SafeSource } from '../components/ui';
import { AnalyticsResult } from '../modules/analytics/AnalyticsResult';
import { sources } from '../modules/analytics/tables';
import {
  connectAnalytics,
  initialFilters,
  recentDates,
  type AnalyticsController,
} from '../modules/analytics/controller.ts';
import { useController } from '../core/WorkspaceContext';

export { AnalyticsResult };

const start = (controller: AnalyticsController) => {
  void controller.load();
};
export default function AnalyticsPage() {
  const { state: s, controller } = useController(connectAnalytics, start, 'analytics');
  const [filters, setFilters] = useState(initialFilters);
  const [wide, setWide] = useState(false);
  const [feedSource, setFeedSource] = useState<'ncss' | 'jobicy'>('ncss');
  useEffect(() => {
    if (!wide) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setWide(false);
    };
    window.addEventListener('keydown', escape);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', escape);
    };
  }, [wide]);
  if (!s) return <p role="status">正在读取市场洞察…</p>;
  const c = controller.current!;
  return (
    <div
      className={`analytics-page market-dashboard ${wide ? 'market-dashboard-wide' : ''}`}
      data-module="analytics"
    >
      <div className="market-heading">
        <PageHeading title="市场洞察">
          聚合已录入 JD，了解技能需求、岗位薪资与职业准备方向。
        </PageHeading>
        <div className="inline-actions">
          <Button className="secondary" onClick={() => setWide(!wide)}>
            {wide ? '退出大屏' : '大屏模式'}
          </Button>
        </div>
      </div>
      <details className="market-import-options">
        <summary>补充岗位数据</summary>
        <p>已有岗位会直接参与分析；需要更多样本时，可前往目标岗位录入，或手动同步外部来源。</p>
        <div className="inline-actions">
          <NextLink to="/jobs" primary={false}>
            录入目标岗位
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
            disabled={Boolean(s.busy)}
            onClick={async () => {
              if (await c.importExternal(feedSource)) setFilters(initialFilters());
            }}
          >
            {s.busy === 'external' ? '正在同步…' : '同步外部岗位'}
          </Button>
        </div>
        <p className="market-feed-note">
          {feedSource === 'ncss' ? (
            <>
              <SafeSource url="https://www.ncss.cn/student/jobs/index.html">
                国家大学生就业服务平台
              </SafeSource>{' '}
              · 国内招聘，手动同步最新最多 30 条公开记录
            </>
          ) : (
            <>
              <SafeSource url="https://jobicy.com">Jobicy</SafeSource> ·
              全球远程岗位，手动同步最新最多 200 条
            </>
          )}
          。缓存 1 小时；保留首次采集的岗位详情与来源。
        </p>
      </details>
      <div className="market-period-controls" aria-label="采集时间范围">
        <span>采集时间</span>
        {[
          { days: 0, label: '不限日期' },
          { days: 30, label: '近 30 天采集' },
          { days: 90, label: '近 90 天采集' },
        ].map(({ days, label }) => {
          const dates = recentDates(days);
          return (
            <Button
              key={days}
              disabled={Boolean(s.busy)}
              aria-pressed={
                s.filters.date_from === dates.date_from && s.filters.date_to === dates.date_to
              }
              onClick={() => {
                const next = { ...filters, ...dates };
                setFilters(next);
                void c.load(next);
              }}
            >
              {label}
            </Button>
          );
        })}
      </div>
      <p className="analytics-help">
        默认聚合全部来源的已录入岗位。近期按采集日期筛选，不是职位发布日期；无采集日期的岗位只进入不限日期的分析。
      </p>
      <details id="analytics-filters" className="analytics-filter-panel">
        <summary>筛选来源与日期 · 当前{sources[s.filters.source_type] || '全部来源'}</summary>
        <form
          className="analytics-filters"
          onSubmit={(e) => {
            e.preventDefault();
            void c.load(filters);
          }}
        >
          <div>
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
            <div key={key}>
              <label htmlFor={i ? 'analytics-to' : 'analytics-from'}>
                采集日期 · {i ? '止' : '起'}
              </label>
              <input
                id={i ? 'analytics-to' : 'analytics-from'}
                type="date"
                value={filters[key]}
                disabled={Boolean(s.busy)}
                onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}
              />
            </div>
          ))}
          <Button type="submit" disabled={Boolean(s.busy)}>
            {s.busy ? '正在更新…' : '应用筛选'}
          </Button>
        </form>
      </details>
      <Feedback id="analytics-status" error={s.error} busy={Boolean(s.busy)}>
        {s.notice ||
          (s.busy === 'import' ? '正在导入真实快照…' : s.busy ? '正在整理市场信息…' : '')}
      </Feedback>
      {s.error && (
        <Button disabled={Boolean(s.busy)} onClick={() => void c.load(filters)}>
          重试加载
        </Button>
      )}
      <div id="analytics-results" aria-busy={Boolean(s.busy)}>
        {s.result && <AnalyticsResult result={s.result} />}
      </div>
    </div>
  );
}
