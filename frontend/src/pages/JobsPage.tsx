import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { connectJobs, type JobsController } from '../modules/jobs/controller.ts';
import { jobDraftDirty, openJobDraft } from '../modules/jobs/draft.ts';
import { useController, useWorkspace } from '../core/WorkspaceContext';
import { partitionJobSkills } from '../core/resumeApply';
import type { JD } from '../core/contracts';
import Icon from '../components/Icon';
import LibraryNav from '../components/LibraryNav';
import { Badge, Button, EmptyState, Feedback } from '../components/ui';

const start = (controller: JobsController) => {
  void controller.load();
};

function norm(value: string) {
  return value.normalize('NFKC').trim().toLowerCase();
}

export default function JobsPage() {
  const { state: s, controller } = useController(connectJobs, start, 'jobs');
  const { store, jobDraft } = useWorkspace();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');
  const [salaryOnly, setSalaryOnly] = useState(false);

  const c = controller.current;
  const resume = s?.resumes.find((row) => row.id === s.resumeId);
  const ownedSkills = useMemo(
    () => new Set((resume?.skills || []).map(norm)),
    [resume],
  );

  const cities = useMemo(
    () => [...new Set((s?.jobs || []).map((row) => row.location?.trim()).filter(Boolean))].sort(),
    [s?.jobs],
  );

  const visibleJobs = useMemo(() => {
    if (!s) return [];
    const q = norm(query);
    return s.jobs.filter((row) => {
      if (salaryOnly && !row.salary && row.salary_min === null && row.salary_max === null)
        return false;
      if (city && (row.location || '').trim() !== city) return false;
      if (!q) return true;
      const hay = norm(
        `${row.title} ${row.company || ''} ${row.location || ''} ${row.skills.join(' ')} ${row.tools.join(' ')}`,
      );
      return hay.includes(q);
    });
  }, [s, query, city, salaryOnly]);

  const job = s?.jobs.find((row) => row.id === s.jdId) || null;

  useEffect(() => {
    if (!visibleJobs.length || !c) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      const idx = visibleJobs.findIndex((item) => item.id === job?.id);
      const nextIdx =
        event.key === 'ArrowDown'
          ? Math.min(visibleJobs.length - 1, idx + 1)
          : Math.max(0, idx - 1);
      if (nextIdx !== idx && visibleJobs[nextIdx]) {
        event.preventDefault();
        c.choose('jdId', visibleJobs[nextIdx].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visibleJobs, job?.id, c]);

  if (!s) {
    return (
      <p style={{ color: 'var(--ink-muted)', fontSize: 13 }} role="status">
        正在载入岗位库…
      </p>
    );
  }

  function resetFilters() {
    setQuery('');
    setCity('');
    setSalaryOnly(false);
  }

  function editJob(record: JD) {
    if (
      jobDraft.current &&
      jobDraft.current.savedId !== record.id &&
      jobDraftDirty(jobDraft.current) &&
      !window.confirm('当前还有未保存的岗位草稿，打开该岗位会覆盖草稿，是否继续？')
    ) {
      return;
    }
    jobDraft.current = openJobDraft(record);
    navigate('/jobs/new');
  }

  async function runMatchAndOpen() {
    if (!c || !job) return;
    if (s!.jdId !== job.id) c.choose('jdId', job.id);
    await c.match();
    if (store.getState().result?.match?.jd_id === job.id) navigate('/matching');
  }

  const jobParts = job ? partitionJobSkills(job.skills || [], job.tools || []) : null;
  const matchedList = jobParts ? jobParts.all.filter((k) => ownedSkills.has(norm(k))) : [];
  const missingList = jobParts ? jobParts.all.filter((k) => !ownedSkills.has(norm(k))) : [];
  const matchPct =
    jobParts && jobParts.all.length
      ? Math.round((matchedList.length / jobParts.all.length) * 100)
      : null;

  return (
    <div className="jobs-page" data-module="jobs">
      <LibraryNav
        kind="jobs"
        context={
          resume ? (
            <div className="jobs-resume-context">
              <Icon name="resume" />
              <span>对照简历：</span>
              <strong>{resume.name || '我的简历'}</strong>
              <span style={{ color: 'var(--ink-muted)' }}>· {resume.skills.length} 项技能</span>
              <Link className="btn-link" style={{ fontSize: 12 }} to="/resume">
                切换
              </Link>
            </div>
          ) : (
            <div className="jobs-resume-context">
              <Icon name="resume" />
              <span>尚未选定简历</span>
              <Link className="btn-link" style={{ fontSize: 12 }} to="/resume">
                导入简历
              </Link>
            </div>
          )
        }
        actions={
          <Button id="jobs-add" tone="primary" size="sm" onClick={() => navigate('/jobs/new')}>
            <Icon name="plus" />
            添加岗位
          </Button>
        }
      />

      <div id="jobs-status" hidden={!s.error && !s.notice} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <Feedback error={s.error}>{s.notice}</Feedback>
        {s.error && (
          <Button size="sm" tone="secondary" onClick={() => void c?.load()}>
            重试加载
          </Button>
        )}
      </div>

      {!s.jobs.length ? (
        <EmptyState
          icon="jobs"
          title="岗位库为空"
          description="录入或截图识别你的第一个目标岗位，系统将自动提取技能要求并对照你的简历。"
          actions={
            <Button tone="primary" onClick={() => navigate('/jobs/new')}>
              <Icon name="plus" />
              创建第一个岗位
            </Button>
          }
        />
      ) : (
        <div className="job-browser">
          {/* Left Master List */}
          <aside className="job-list-pane" aria-label="岗位列表">
            <div className="job-search-controls">
              <input
                id="job-search"
                className="input"
                type="search"
                aria-label="搜索已录入岗位"
                placeholder="搜索岗位、公司、城市或技能…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <div className="job-search-meta">
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={salaryOnly}
                      onChange={(e) => setSalaryOnly(e.target.checked)}
                    />
                    有薪资
                  </label>
                  {cities.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ height: 24, padding: '0 8px', fontSize: 12 }}
                      onClick={() => {
                        const idx = cities.indexOf(city);
                        setCity(
                          (idx === -1 ? cities[0] : idx + 1 < cities.length ? cities[idx + 1] : '') ||
                            '',
                        );
                      }}
                    >
                      {city || '全部城市'}
                    </button>
                  )}
                </div>
                <span className="tabular">
                  {visibleJobs.length} / {s.jobs.length}
                </span>
              </div>
            </div>

            <div className="job-list-scroll">
              {visibleJobs.map((row) => {
                const selected = row.id === job?.id;
                const { all } = partitionJobSkills(row.skills || [], row.tools || []);
                const hits = all.filter((k) => ownedSkills.has(norm(k))).length;
                const pct = all.length ? Math.round((hits / all.length) * 100) : null;
                return (
                  <button
                    key={row.id}
                    type="button"
                    data-job-id={row.id}
                    aria-pressed={selected}
                    className={`job-option ${selected ? 'is-selected' : ''}`}
                    onClick={() => c?.choose('jdId', row.id)}
                  >
                    <div className="job-option-top">
                      <span className="job-option-title">{row.title}</span>
                      {resume && pct !== null && (
                        <span className="job-option-pct">{pct}%</span>
                      )}
                    </div>
                    <div className="job-option-sub">
                      <span>{[row.company, row.location].filter(Boolean).join(' · ') || '未注明公司'}</span>
                      {row.salary && <span> · {row.salary}</span>}
                    </div>
                    {all.length > 0 && (
                      <div className="job-option-tags">
                        {all.slice(0, 3).map((sk) => (
                          <span
                            key={sk}
                            className={`job-option-tag ${ownedSkills.has(norm(sk)) ? 'is-hit' : ''}`}
                          >
                            {sk}
                          </span>
                        ))}
                        {all.length > 3 && (
                          <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                            +{all.length - 3}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}

              {!visibleJobs.length && (
                <div style={{ padding: 20, textAlign: 'center', fontSize: 13, color: 'var(--ink-muted)' }}>
                  <p>没有相符岗位，试试其他关键词。</p>
                  <Button size="sm" tone="secondary" style={{ marginTop: 8 }} onClick={resetFilters}>
                    清除筛选
                  </Button>
                </div>
              )}
            </div>
          </aside>

          {/* Right Warm Paper Editorial Job Reader */}
          <section className="job-reader" data-testid="selected-job" aria-label="岗位详情">
            {job && jobParts ? (
              <>
                <header className="job-reader-head">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0, flex: 1 }}>
                    <h2 className="job-reader-title">{job.title}</h2>
                    <div className="tag-row" style={{ alignItems: 'center' }}>
                      {job.company && <Badge>{job.company}</Badge>}
                      {job.location && <Badge>{job.location}</Badge>}
                      {job.salary && <Badge tone="accent">{job.salary}</Badge>}
                      {job.education_requirement && <Badge>{job.education_requirement}</Badge>}
                      {job.experience_requirement && <Badge>{job.experience_requirement}</Badge>}
                    </div>
                  </div>

                  <div
                    className="job-detail-actions"
                    tabIndex={-1}
                    id="job-detail-actions"
                  >
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm job-action-jump"
                      onClick={() => {
                        const target = document.getElementById('job-detail-actions');
                        target?.scrollIntoView({ block: 'center' });
                        target?.focus();
                      }}
                    >
                      跳到匹配操作
                    </button>
                    <Button
                      id="jobs-run"
                      tone="primary"
                      size="sm"
                      disabled={s.busy || !s.resumeId}
                      title={!s.resumeId ? '请先确认一份简历' : undefined}
                      onClick={() => void runMatchAndOpen()}
                    >
                      <Icon name="matching" />
                      {s.busy ? '匹配中…' : '开始匹配'}
                    </Button>
                    <Button
                      size="sm"
                      tone="secondary"
                      onClick={() => {
                        store.updateSelection({ jdId: job.id });
                        navigate('/resume');
                      }}
                    >
                      针对优化
                    </Button>
                    <Button
                      size="sm"
                      tone="ghost"
                      disabled={s.busy}
                      onClick={() => editJob(job)}
                    >
                      编辑岗位
                    </Button>
                  </div>
                </header>

                <div className="job-reader-body">
                  {resume && jobParts.all.length > 0 && (
                    <div className="job-fit-strip">
                      <div className="job-fit-strip-top">
                        <span className="section-label">
                          与「{resume.name || '当前简历'}」实时技能契合
                        </span>
                        <span className="tabular" style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--accent)' }}>
                          {matchPct}% · 命中 {matchedList.length} / {jobParts.all.length}
                        </span>
                      </div>
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${matchPct}%` }} />
                      </div>
                      {missingList.length > 0 && (
                        <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                          尚未直接体现：{missingList.join('、')}
                        </div>
                      )}
                    </div>
                  )}

                  {jobParts.skills.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <span className="section-label">技能要求</span>
                      <div className="tag-row">
                        {jobParts.skills.map((sk) => (
                          <span
                            key={sk}
                            className={`skill-chip ${ownedSkills.has(norm(sk)) ? 'is-matched' : ''}`}
                          >
                            {sk}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {jobParts.extraTools.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <span className="section-label">工具与栈</span>
                      <div className="tag-row">
                        {jobParts.extraTools.map((tool) => (
                          <span
                            key={tool}
                            className={`skill-chip ${ownedSkills.has(norm(tool)) ? 'is-matched' : ''}`}
                          >
                            {tool}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {job.responsibilities && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <span className="section-label">岗位职责</span>
                      <div className="job-description-prose">{job.responsibilities}</div>
                    </div>
                  )}

                  {job.requirements && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <span className="section-label">任职要求</span>
                      <div className="job-description-prose">{job.requirements}</div>
                    </div>
                  )}

                  {job.preferred_qualifications && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <span className="section-label">加分项</span>
                      <div className="jd-prose">{job.preferred_qualifications}</div>
                    </div>
                  )}

                  <details open={!job.responsibilities && !job.requirements}>
                    <summary style={{ cursor: 'pointer', fontSize: 12.5, fontWeight: 600, color: 'var(--ink-muted)' }}>
                      岗位原文
                    </summary>
                    <div id="jobs-original" className="jd-prose" style={{ marginTop: 10 }}>
                      {job.original_text || job.jd_text}
                    </div>
                  </details>

                  {job.source_url && (
                    <a
                      className="btn-link"
                      href={job.source_url}
                      target="_blank"
                      rel="noreferrer"
                      style={{ fontSize: 12.5 }}
                    >
                      打开岗位链接 ↗
                    </a>
                  )}
                </div>
              </>
            ) : (
              <div style={{ padding: 32 }}>
                <EmptyState icon="jobs" title="选择左侧岗位查看详情" />
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
