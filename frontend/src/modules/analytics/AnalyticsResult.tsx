import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { analyticsTopics } from '../../core/analytics-navigation';
import type { AnalysisResponse } from '../../core/contracts';
import { Badge, NextLink } from '../../components/ui';
import MarketOverview from '../../components/MarketOverview';
import SalaryDetails from '../../components/SalaryDetails';
import { SalaryHistogram, salaryLabel, SkillChart, SkillColumns } from './charts';
import { SourceTable, Table, sources } from './tables';

function AnalysisSection({
  title,
  help,
  children,
  id,
}: {
  title: string;
  help?: string;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="panel-head" style={{ marginBottom: 0 }}>
        <h2>{title}</h2>
      </div>
      {help && <p style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>{help}</p>}
      {children}
    </section>
  );
}

export function AnalyticsResult({
  result,
  ownedSkills = [],
}: {
  result: AnalysisResponse;
  ownedSkills?: string[];
}) {
  const data = result.market;
  const [salaryKey, setSalaryKey] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const tabs = [{ id: 'overview', label: '分析总览' }, ...analyticsTopics];
  const tab = tabs.find((item) => item.id === searchParams.get('tab'))?.id || 'overview';
  const setTab = (id: string) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set('tab', id);
      return next;
    });
  };
  const [selectedSkill, setSelectedSkill] = useState<string | null>(null);
  const skill = data?.skill_frequency.some((row) => row.skill === selectedSkill)
    ? selectedSkill
    : null;
  const jobs = (skill ? data?.jobs.filter((job) => job.skills.includes(skill)) : data?.jobs) ?? [];
  const salaryGroup =
    data?.salary_groups.find((group) => `${group.currency}/${group.period}` === salaryKey) ||
    data?.salary_groups.find((group) => group.currency === 'CNY' && group.period === 'month') ||
    data?.salary_groups.reduce<(typeof data.salary_groups)[number] | undefined>(
      (largest, group) => (!largest || group.sample_size > largest.sample_size ? group : largest),
      undefined,
    );
  const toggleSkill = (value: string) => {
    setSelectedSkill((current) => (current === value ? null : value));
  };

  const ownedSet = new Set(
    ownedSkills.map((s) => s.normalize('NFKC').trim().toLocaleLowerCase()),
  );

  // Legacy response fallback when `market` is null
  if (!data) {
    const legacySkills = Object.entries(result.skills || {}).sort((a, b) => b[1] - a[1]);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {result.is_mock && <Badge tone="warn">Mock · 演示数据，请勿用于真实市场结论</Badge>}
        <AnalysisSection id="analytics-legacy" title="市场摘要">
          <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)' }}>{result.summary}</p>
          {legacySkills.length > 0 && (
            <Table
              headers={['技能', '出现次数']}
              rows={legacySkills.map(([name, count]) => [name, String(count)])}
            />
          )}
        </AnalysisSection>
      </div>
    );
  }

  const sourceSummary = Object.entries(data.source_counts || {})
    .filter(([, count]) => count > 0)
    .map(([key, count]) => `${sources[key] || key} ${count}`)
    .join(' · ');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {result.is_mock && <Badge tone="warn">Mock · 演示数据，请勿用于真实市场结论</Badge>}

      {/* Dense 4-Column Tabular KPI Strip */}
      <header id="analytics-metrics" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="kpi-strip">
          <div className="kpi-cell">
            <span className="kpi-label">岗位样本</span>
            <span className="kpi-value">{data.sample_size}</span>
          </div>
          <div className="kpi-cell">
            <span className="kpi-label">已知雇主</span>
            <span className="kpi-value">{data.company_count}</span>
          </div>
          <div className="kpi-cell">
            <span className="kpi-label">技能与工具</span>
            <span className="kpi-value">{data.skill_frequency.length}</span>
          </div>
          <div className="kpi-cell">
            <span className="kpi-label">薪资可比样本</span>
            <span className="kpi-value">{data.salary_coverage.comparable_count}</span>
          </div>
        </div>

        <p id="analytics-scope" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
          来源：{sourceSummary || '暂无'}
          {data.collected_from && data.collected_to
            ? ` · 采集日期：${data.collected_from} 至 ${data.collected_to}`
            : ''}
          {` · 无日期 ${data.undated_count} 条`}
          {result.scope && result.scope.excluded_mock_count > 0
            ? ` · 已排除 ${result.scope.excluded_mock_count} 条演示样本`
            : ''}
        </p>
      </header>

      {data.sample_size === 0 ? (
        <AnalysisSection id="analytics-empty" title="还没有可分析的岗位">
          <p style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
            请先录入岗位或导入公开招聘样本后查看市场洞察。
          </p>
          <div>
            <NextLink to="/jobs">添加目标岗位 →</NextLink>
          </div>
        </AnalysisSection>
      ) : (
        <>
          <div className="analytics-tabs tab-bar" role="tablist" aria-label="市场分析专题">
            {tabs.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                className="analytics-tab tab-btn"
                aria-selected={tab === item.id}
                aria-controls={`market-panel-${item.id}`}
                tabIndex={tab === item.id ? 0 : -1}
                onClick={() => setTab(item.id)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    setTab(tabs[(idx + 1) % tabs.length].id);
                  } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    setTab(tabs[(idx - 1 + tabs.length) % tabs.length].id);
                  } else if (e.key === 'Home') {
                    e.preventDefault();
                    setTab(tabs[0].id);
                  } else if (e.key === 'End') {
                    e.preventDefault();
                    setTab(tabs[tabs.length - 1].id);
                  }
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div id="market-panel-overview" role="tabpanel" hidden={tab !== 'overview'}>
            {tab === 'overview' && (
              <MarketOverview
                data={data}
                ownedSkills={ownedSet}
                salaryGroup={salaryGroup}
                salaryChart={salaryGroup ? <SalaryHistogram group={salaryGroup} /> : null}
                salaryLabel={salaryLabel}
                onSalaryChange={setSalaryKey}
                onDetails={setTab}
                onSkill={(val) => {
                  setSelectedSkill(val);
                  setTab('skills');
                }}
              />
            )}
          </div>

          <div
            id="market-panel-skills"
            role="tabpanel"
            hidden={tab !== 'skills'}
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            <AnalysisSection
              title="高频技能排行"
              help="点击任意技能可筛选下方包含该技能的岗位样本。"
            >
              <SkillColumns rows={data.skill_frequency.slice(0, 12)} ownedSkills={ownedSet} />
              <SkillChart
                rows={data.skill_frequency}
                selected={skill}
                onSelect={toggleSkill}
                ownedSkills={ownedSet}
              />
              <ul id="analytics-cloud" className="tag-row" style={{ listStyle: 'none', padding: 0 }}>
                {data.skill_frequency.map((row) => (
                  <li key={row.skill}>
                    <button
                      type="button"
                      className={`skill-chip is-interactive ${
                        skill === row.skill ||
                        ownedSet.has(row.skill.normalize('NFKC').trim().toLocaleLowerCase())
                          ? 'is-matched'
                          : ''
                      }`}
                      aria-pressed={skill === row.skill}
                      onClick={() => toggleSkill(row.skill)}
                    >
                      {row.skill} · {row.job_count}
                    </button>
                  </li>
                ))}
              </ul>
              <details>
                <summary style={{ cursor: 'pointer', fontSize: 12.5, fontWeight: 600, color: 'var(--ink-secondary)' }}>
                  完整技能频次表 ({data.skill_frequency.length})
                </summary>
                <div style={{ marginTop: 10 }}>
                  <Table
                    headers={['技能 / 工具', '岗位数量', '占样本比例']}
                    rows={data.skill_frequency.map((row) => [
                      row.skill,
                      String(row.job_count),
                      `${row.share_percent}%`,
                    ])}
                  />
                </div>
              </details>
            </AnalysisSection>
            {skill && (
              <AnalysisSection
                id="analytics-sources-filtered"
                title={`包含「${skill}」的岗位 (${jobs.length})`}
              >
                <SourceTable jobs={jobs} skill={skill} clear={() => setSelectedSkill(null)} />
              </AnalysisSection>
            )}
          </div>

          <div id="market-panel-salary" role="tabpanel" hidden={tab !== 'salary'}>
            <AnalysisSection id="analytics-salary" title="薪资分布与明细">
              <details className="helper-disclosure" style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                <summary style={{ cursor: 'pointer', fontWeight: 500 }}>薪资统计口径说明</summary>
                <p style={{ marginTop: 6 }}>
                  仅统计明确标注币种、周期和区间的岗位，按区间中位数统计，不是实际到手收入；缺失或未标明单位的岗位不会被当作“薪资为零”。
                </p>
              </details>
              {salaryGroup ? (
                <>
                  <div style={{ marginBottom: 8 }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                      <span>查看哪类薪资</span>
                      <select
                        aria-label="查看哪类薪资"
                        style={{ width: 'auto' }}
                        value={`${salaryGroup.currency}/${salaryGroup.period}`}
                        onChange={(e) => setSalaryKey(e.target.value)}
                      >
                        {data.salary_groups.map((group) => {
                          const key = `${group.currency}/${group.period}`;
                          return (
                            <option key={key} value={key}>
                              {salaryLabel(group)}
                            </option>
                          );
                        })}
                      </select>
                    </label>
                  </div>
                  <div>
                    <SalaryHistogram group={salaryGroup} />
                    <SalaryDetails
                      key={`${salaryGroup.currency}/${salaryGroup.period}`}
                      group={salaryGroup}
                      label={salaryLabel(salaryGroup)}
                    />
                  </div>
                </>
              ) : (
                <p className="analytics-empty-salary" style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                  当前样本中暂时没有信息完整的薪资数据（{data.salary_coverage.missing_range_count} 条缺少区间，
                  {data.salary_coverage.missing_unit_count} 条缺少单位）。
                </p>
              )}
            </AnalysisSection>
          </div>

          <div
            id="market-panel-jobs"
            role="tabpanel"
            hidden={tab !== 'jobs'}
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            {data.observations && data.observations.length > 0 && (
              <AnalysisSection id="analytics-observations" title="样本解读">
                <ul className="evidence-list">
                  {data.observations.map((obs, i) => (
                    <li key={i}>{obs}</li>
                  ))}
                </ul>
              </AnalysisSection>
            )}
            <AnalysisSection
              id="analytics-sources"
              title={skill ? `包含「${skill}」的岗位 (${jobs.length})` : `全部样本岗位与来源 (${jobs.length})`}
            >
              <SourceTable jobs={jobs} skill={skill} clear={() => setSelectedSkill(null)} />
            </AnalysisSection>
          </div>
        </>
      )}
    </div>
  );
}
