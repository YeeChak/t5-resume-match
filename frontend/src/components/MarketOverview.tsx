import { useState, type ReactNode } from 'react';
import type { MarketAnalysis, SalaryGroup } from '../core/contracts';
import { Badge, Button } from './ui';

function norm(value: string) {
  return value.normalize('NFKC').trim().toLocaleLowerCase();
}

export function JobSkillRequirements({
  data,
  ownedSkills,
}: {
  data: MarketAnalysis;
  ownedSkills?: Set<string>;
}) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const jobs = data.jobs.filter((job) =>
    norm(`${job.title} ${job.company || ''} ${job.skills.join(' ')}`).includes(norm(query)),
  );
  const pages = Math.max(1, Math.ceil(jobs.length / 8));
  const current = Math.min(page, pages - 1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
          <span style={{ color: 'var(--ink-secondary)' }}>查找岗位</span>
          <input
            type="search"
            style={{ width: 240 }}
            value={query}
            placeholder="岗位、公司或技能"
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
          展示各岗位已录入的技能；未列出的技能不代表岗位不要求。
        </span>
      </div>

      <div className="table-wrap" role="region" aria-label="各岗位技能要求" tabIndex={0}>
        {jobs.length ? (
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">岗位 / 公司</th>
                <th scope="col">技能要求</th>
              </tr>
            </thead>
            <tbody>
              {jobs.slice(current * 8, current * 8 + 8).map((job) => {
                const skills = [
                  ...new Map(
                    job.skills
                      .filter((skill) => skill.trim())
                      .map((skill) => [norm(skill), skill.trim()]),
                  ).values(),
                ];
                return (
                  <tr key={job.jd_id}>
                    <td style={{ minWidth: 200 }}>
                      <div style={{ fontWeight: 600, color: 'var(--ink-primary)' }}>{job.title}</div>
                      {job.company && (
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                          {job.company}
                        </div>
                      )}
                    </td>
                    <td>
                      {skills.length ? (
                        <div className="tag-row">
                          {skills.map((skill) => (
                            <span
                              key={skill}
                              className={`skill-chip ${ownedSkills?.has(norm(skill)) ? 'is-matched' : ''}`}
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>暂未提供技能</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p style={{ padding: 20, textAlign: 'center', fontSize: 13, color: 'var(--ink-muted)' }}>
            没有匹配的岗位记录。
          </p>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <span className="tabular" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
          {jobs.length} 个岗位 · 第 {current + 1} / {pages} 页
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          <Button size="sm" tone="secondary" disabled={!current} onClick={() => setPage(current - 1)}>
            上一组
          </Button>
          <Button
            size="sm"
            tone="secondary"
            disabled={current + 1 >= pages}
            onClick={() => setPage(current + 1)}
          >
            下一组
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function MarketOverview({
  data,
  ownedSkills,
  salaryGroup,
  salaryChart,
  salaryLabel,
  onSalaryChange,
  onDetails,
  onSkill,
}: {
  data: MarketAnalysis;
  ownedSkills?: Set<string>;
  salaryGroup: SalaryGroup | undefined;
  salaryChart: ReactNode;
  salaryLabel: (group: SalaryGroup) => string;
  onSalaryChange: (key: string) => void;
  onDetails: (tab: string) => void;
  onSkill: (skill: string) => void;
}) {
  const [skillView, setSkillView] = useState<'bars' | 'cloud'>('bars');
  const topSkills = data.skill_frequency.slice(0, 12);
  const maxCount = topSkills[0]?.job_count || 1;
  const ownedTopCount =
    ownedSkills && ownedSkills.size > 0
      ? data.skill_frequency
          .slice(0, 8)
          .filter((row) => ownedSkills.has(norm(row.skill))).length
      : null;

  const hasSalary = Boolean(salaryGroup && data.salary_groups.length > 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className={`analytics-overview-grid ${hasSalary ? '' : 'is-single'}`}>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>热门技能词云</h2>
              {ownedTopCount !== null && topSkills.length > 0 && (
                <p style={{ fontSize: 12.5, color: 'var(--accent)', marginTop: 3 }}>
                  你的简历已覆盖前 {Math.min(8, topSkills.length)} 项高频技能中的 {ownedTopCount} 项（陶土色标出）
                </p>
              )}
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div className="segmented" role="group" aria-label="技能视图">
                <button
                  type="button"
                  aria-pressed={skillView === 'bars'}
                  onClick={() => setSkillView('bars')}
                >
                  排行条形图
                </button>
                <button
                  type="button"
                  aria-pressed={skillView === 'cloud'}
                  onClick={() => setSkillView('cloud')}
                >
                  标签云
                </button>
              </div>
              <Button size="sm" tone="secondary" onClick={() => onDetails('skills')}>
                查看技能分布
              </Button>
            </div>
          </div>

          {topSkills.length > 0 ? (
            skillView === 'bars' ? (
              <div className="skill-rank-list">
                {topSkills.map((row) => {
                  const owned = ownedSkills?.has(norm(row.skill));
                  const barPct = Math.max(6, Math.round((row.job_count / maxCount) * 100));
                  return (
                    <button
                      key={row.skill}
                      type="button"
                      className="skill-rank-row"
                      aria-pressed={false}
                      onClick={() => onSkill(row.skill)}
                    >
                      <span className={`skill-rank-label ${owned ? 'is-owned' : ''}`}>
                        {row.skill}
                      </span>
                      <div className="skill-rank-track" aria-hidden="true">
                        <div
                          className={`skill-rank-fill ${owned ? 'is-owned' : ''}`}
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                      <span className="skill-rank-stat">
                        {row.job_count} 岗 · {Math.round(row.share_percent)}%
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="skill-cloud">
                {topSkills.map((row) => {
                  const owned = ownedSkills?.has(norm(row.skill));
                  const weight = 12.5 + Math.round((row.job_count / maxCount) * 8);
                  return (
                    <button
                      key={row.skill}
                      type="button"
                      className={`skill-cloud-btn ${owned ? 'is-owned' : ''}`}
                      style={{ fontSize: weight }}
                      onClick={() => onSkill(row.skill)}
                    >
                      <span>{row.skill}</span>
                      <span className="tabular" style={{ fontSize: 11, opacity: 0.7 }}>
                        {row.job_count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            <p style={{ fontSize: 13, color: 'var(--ink-muted)' }}>当前筛选范围内暂无技能词条。</p>
          )}
        </section>

        {hasSalary && salaryGroup && (
          <section className="panel">
            <div className="panel-head">
              <h2>岗位薪资分布</h2>
              <Button size="sm" tone="secondary" onClick={() => onDetails('salary')}>
                查看薪资明细
              </Button>
            </div>

            {data.salary_groups.length > 1 && (
              <div style={{ marginBottom: 12 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                  <span>薪资口径</span>
                  <select
                    aria-label="薪资口径"
                    style={{ width: 'auto' }}
                    value={`${salaryGroup.currency}/${salaryGroup.period}`}
                    onChange={(e) => onSalaryChange(e.target.value)}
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
            )}

            {salaryChart}
          </section>
        )}
      </div>

      {!hasSalary && (
        <div className="salary-notice-strip">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Badge>薪资样本待补充</Badge>
            <span>
              当前 {data.sample_size} 条样本中 {data.salary_coverage.missing_range_count} 条缺少完整区间、
              {data.salary_coverage.missing_unit_count} 条缺少明确单位，均未按零值画入图表。
            </span>
          </div>
          <Button size="sm" tone="secondary" onClick={() => onDetails('salary')}>
            查看薪资明细
          </Button>
        </div>
      )}

      <section className="panel">
        <div className="panel-head">
          <h2>各岗位技能对照</h2>
          <Button size="sm" tone="ghost" onClick={() => onDetails('jobs')}>
            全部样本与来源 →
          </Button>
        </div>
        <JobSkillRequirements data={data} ownedSkills={ownedSkills} />
      </section>

      {data.observations.length > 0 && (
        <section className="panel">
          <div className="panel-head">
            <h2>职业规划参考</h2>
          </div>
          <ul className="evidence-list">
            {data.observations.map((obs, idx) => (
              <li key={idx}>{obs}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
