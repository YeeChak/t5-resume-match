import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { analyticsTopics } from '../../core/analytics-navigation';
import type { AnalysisResponse } from '../../core/contracts';
import { NextLink } from '../../components/ui';
import Icon from '../../components/Icon';
import MarketOverview from '../../components/MarketOverview';
import SalaryDetails from '../../components/SalaryDetails';
import { SalaryHistogram, salaryLabel, SkillChart, SkillColumns } from './charts';
import { Table, SourceTable, sources } from './tables';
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
    <section id={id} className="analysis-section">
      <h2>
        <Icon
          name={
            id === 'analytics-salary' ? 'target' : id === 'analytics-sources' ? 'resume' : 'chart'
          }
        />
        {title}
      </h2>
      {help && <p className="analytics-help">{help}</p>}
      {children}
    </section>
  );
}
export function AnalyticsResult({ result }: { result: AnalysisResponse }) {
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
    setTab('jobs');
  };
  return (
    <>
      {result.is_mock && <p className="status-badge">Mock · 演示数据，请勿用于真实市场结论</p>}
      {!data ? (
        <AnalysisSection title="市场摘要" help="当前服务未提供完整市场指标。">
          <p>{result.summary}</p>
          <Table
            headers={['技能', '岗位数']}
            rows={Object.entries(result.skills).map(([skill, count]) => [skill, String(count)])}
          />
        </AnalysisSection>
      ) : (
        <>
          <header id="analytics-metrics" className="analytics-metrics">
            <div className="metric-card panel">
              <span className="material-icon">
                <Icon name="jobs" />
              </span>
              <div>
                <span>已记录岗位</span>
                <strong>{data.sample_size}</strong>
                <small>
                  全库 {result.scope?.available_count ?? data.sample_size} 条 · 已知雇主{' '}
                  {data.company_count} 家
                </small>
              </div>
            </div>
            <div className="metric-card panel">
              <span className="material-icon">
                <Icon name="trend" />
              </span>
              <div>
                <span>热门技能</span>
                <strong>{data.skill_frequency.length}</strong>
                <small>当前岗位样本中的技能 / 工具</small>
              </div>
            </div>
            <div className="metric-card panel">
              <span className="material-icon">
                <Icon name="resume" />
              </span>
              <div>
                <span>可比较薪资样本</span>
                <strong>{data.salary_coverage.comparable_count}</strong>
                <small>
                  未知或单位不明{' '}
                  {data.salary_coverage.missing_range_count +
                    data.salary_coverage.missing_unit_count}{' '}
                  条
                </small>
              </div>
            </div>
          </header>
          <p id="analytics-scope" className="analytics-scope">
            来源：
            {Object.entries(data.source_counts)
              .filter(([, count]) => count)
              .map(([key, count]) => `${sources[key] || key} ${count}`)
              .join(' · ') || '暂无'}
            。采集日期：
            {data.collected_from ? `${data.collected_from} 至 ${data.collected_to}` : '未知'}
            ；无日期 {data.undated_count} 条。已知雇主 {data.company_count} 家。
          </p>
          {Boolean(result.scope?.excluded_mock_count) && (
            <p className="analytics-help">
              已排除 {result.scope?.excluded_mock_count} 条标记为演示数据的记录。
            </p>
          )}
          {!data.sample_size ? (
            <AnalysisSection id="analytics-empty" title="还没有可分析的岗位">
              <p>{result.summary}</p>
              <p>添加岗位后即可了解技能需求；已有岗位可在筛选中选择“全部来源”。</p>
              <NextLink to="/jobs">添加目标岗位 →</NextLink>
            </AnalysisSection>
          ) : (
            <>
              <div className="market-tabs" role="tablist" aria-label="市场分析主题">
                {tabs.map((item, index) => (
                  <button
                    type="button"
                    role="tab"
                    key={item.id}
                    id={`market-tab-${item.id}`}
                    aria-controls={`market-panel-${item.id}`}
                    aria-selected={tab === item.id}
                    tabIndex={tab === item.id ? 0 : -1}
                    onClick={() => setTab(item.id)}
                    onKeyDown={(event) => {
                      const next =
                        event.key === 'ArrowRight'
                          ? (index + 1) % tabs.length
                          : event.key === 'ArrowLeft'
                            ? (index + tabs.length - 1) % tabs.length
                            : event.key === 'Home'
                              ? 0
                              : event.key === 'End'
                                ? tabs.length - 1
                                : -1;
                      if (next < 0) return;
                      event.preventDefault();
                      setTab(tabs[next].id);
                      document.getElementById(`market-tab-${tabs[next].id}`)?.focus();
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div
                className="market-topic"
                role="tabpanel"
                id="market-panel-overview"
                aria-labelledby="market-tab-overview"
                hidden={tab !== 'overview'}
                tabIndex={0}
              >
                {tab === 'overview' && (
                  <MarketOverview
                    data={data}
                    salaryGroup={salaryGroup}
                    salaryChart={salaryGroup && <SalaryHistogram group={salaryGroup} />}
                    salaryLabel={salaryLabel}
                    onSalaryChange={setSalaryKey}
                    onDetails={setTab}
                  />
                )}
              </div>
              <div
                className="market-topic"
                role="tabpanel"
                id="market-panel-skills"
                aria-labelledby="market-tab-skills"
                hidden={tab !== 'skills'}
                tabIndex={0}
              >
                <AnalysisSection
                  title="热门技能"
                  help={`当前 ${data.sample_size} 条岗位中的技能要求分布 · 柱状图前 ${Math.min(6, data.skill_frequency.length)} 项`}
                >
                  <p className="analytics-help">
                    展开覆盖率可按技能筛选岗位；自动识别关键词，比例以全部样本为分母。
                  </p>
                  <SkillColumns rows={data.skill_frequency} />
                  <details className="analytics-details" open>
                    <summary>技能覆盖率与岗位筛选</summary>
                    <SkillChart
                      rows={data.skill_frequency}
                      selected={skill}
                      onSelect={toggleSkill}
                    />
                  </details>
                  {!data.skill_frequency.length && <p>尚无已识别或确认的技能关键词。</p>}
                  <details className="analytics-details">
                    <summary>查看全部 {data.skill_frequency.length} 项技能频率</summary>
                    <Table
                      headers={['技能 / 工具', '岗位数量', '占样本比例']}
                      rows={data.skill_frequency.map((row) => [
                        row.skill,
                        String(row.job_count),
                        `${row.share_percent}%`,
                      ])}
                    />
                  </details>
                </AnalysisSection>
                <details className="analytics-cloud-panel" open>
                  <summary>热门技能词云</summary>
                  <p className="analytics-help">
                    字号随岗位数量变化 · 前 {Math.min(30, data.skill_frequency.length)} 项
                  </p>
                  <ul id="analytics-cloud" className="analytics-cloud">
                    {data.skill_frequency.slice(0, 30).map((row) => (
                      <li
                        className="analytics-cloud-word"
                        key={row.skill}
                        style={{
                          fontSize: `${14 + (17 * row.job_count) / (data.skill_frequency[0]?.job_count || 1)}px`,
                        }}
                        title={`${row.skill}：${row.job_count}/${data.sample_size} 条岗位，${row.share_percent}%`}
                      >
                        <span>{row.skill}</span>
                        <small>{row.job_count} 条</small>
                      </li>
                    ))}
                  </ul>
                  {!data.skill_frequency.length && <p>尚无已识别或确认的技能关键词。</p>}
                </details>
              </div>
              <div
                className="market-topic"
                role="tabpanel"
                id="market-panel-salary"
                aria-labelledby="market-tab-salary"
                hidden={tab !== 'salary'}
                tabIndex={0}
              >
                <AnalysisSection
                  id="analytics-salary"
                  title="岗位薪资分布"
                  help="看看招聘岗位主要集中在哪些薪资范围。月薪、年薪和不同货币分别展示。"
                >
                  {!data.salary_groups.length && (
                    <div className="analytics-empty-salary">
                      <strong>暂时没有信息完整的薪资可供展示</strong>
                      <p>
                        {data.salary_coverage.missing_range_count} 个岗位未提供完整薪资范围，
                        {data.salary_coverage.missing_unit_count}{' '}
                        个岗位未说明货币或按月、按年等计薪方式。
                      </p>
                      <NextLink to="/jobs">录入带薪资的岗位 →</NextLink>
                    </div>
                  )}
                  {data.salary_groups.length > 0 && (
                    <label className="salary-unit-select">
                      查看哪类薪资
                      <select
                        aria-label="查看哪类薪资"
                        value={salaryGroup ? `${salaryGroup.currency}/${salaryGroup.period}` : ''}
                        onChange={(e) => setSalaryKey(e.target.value)}
                      >
                        {data.salary_groups.map((group) => (
                          <option
                            key={`${group.currency}/${group.period}`}
                            value={`${group.currency}/${group.period}`}
                          >
                            {salaryLabel(group)} · {group.sample_size} 个岗位
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {salaryGroup && (
                    <>
                      <p className="salary-histogram-note">
                        横轴是薪资范围，柱子上的数字是岗位数量。例如招聘月薪 8,000–12,000 元，
                        会按中间值 10,000 元归类；这里展示的是招聘薪资，不是实际到手收入。
                      </p>
                      <SalaryHistogram group={salaryGroup} />
                    </>
                  )}
                  {salaryGroup && (
                    <SalaryDetails
                      label={salaryLabel(salaryGroup)}
                      key={`${salaryGroup.currency}/${salaryGroup.period}`}
                      group={salaryGroup}
                    />
                  )}
                  <details className="helper-disclosure">
                    <summary>为什么有些岗位没有出现在图里？</summary>
                    <p>
                      {data.salary_coverage.missing_range_count} 个岗位缺少完整薪资范围；
                      {data.salary_coverage.missing_unit_count}{' '}
                      个岗位的货币或计薪方式不明确，或暂不支持。
                      它们仍计入技能分析，但不会被当作“薪资为零”画进图里。
                    </p>
                    <p>
                      月薪、年薪和不同货币各自展示，图表从零开始。系统不会自动换算汇率、把年薪转成月薪，
                      也不会把这些金额混在一起算平均值。
                    </p>
                  </details>
                </AnalysisSection>
              </div>
              <div
                className="market-topic"
                role="tabpanel"
                id="market-panel-jobs"
                aria-labelledby="market-tab-jobs"
                hidden={tab !== 'jobs'}
                tabIndex={0}
              >
                <AnalysisSection
                  id="analytics-sources"
                  title="岗位样本"
                  help="统计单位是已保存岗位记录；重复手动录入分别计数，固定快照导入会去重。来源标签来自录入资料，不等于独立事实核验。"
                >
                  <SourceTable
                    key={skill ?? ''}
                    jobs={jobs}
                    skill={skill}
                    clear={() => setSelectedSkill(null)}
                  />
                </AnalysisSection>
              </div>
              <details className="market-methodology">
                <summary>如何理解这些数据？</summary>
                <AnalysisSection id="analytics-observations" title="样本解读">
                  <div className="market-findings">
                    <p>
                      <strong>{data.skill_frequency[0]?.skill || '暂无技能'}</strong>
                      <span>
                        最高覆盖 {data.skill_frequency[0]?.share_percent ?? 0}% 的岗位样本
                      </span>
                    </p>
                    <p>
                      <strong>{data.company_count} 家雇主</strong>
                      <span>已知雇主覆盖；不代表全部就业市场</span>
                    </p>
                    <p>
                      <strong>
                        {Math.round(
                          (100 * data.salary_coverage.comparable_count) / data.sample_size,
                        )}
                        % 薪资披露
                      </strong>
                      <span>币种与周期明确的样本占比</span>
                    </p>
                  </div>
                  <details className="analytics-details">
                    <summary>这些数据包含什么？</summary>
                    <ul>
                      {data.observations.map((text, i) => (
                        <li key={i}>{text}</li>
                      ))}
                    </ul>
                  </details>
                </AnalysisSection>
              </details>
            </>
          )}
        </>
      )}
    </>
  );
}
