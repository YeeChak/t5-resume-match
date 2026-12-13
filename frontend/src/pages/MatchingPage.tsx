import PairSelector, { AnalysisStart } from '../components/PairSelector';
import EvidenceAgent from '../components/EvidenceAgent';
import Icon from '../components/Icon';
import { Link, useNavigate } from 'react-router-dom';
import { connectJobs, type JobsController } from '../modules/jobs/controller.ts';
import { useController, useWorkspace } from '../core/WorkspaceContext';
import { Badge, Button, Feedback, PageHeading } from '../components/ui';

const start = (controller: JobsController) => {
  void controller.load();
};

const dimNames = {
  skills: '技能深度',
  experience: '项目与工作经历',
  education: '教育要求',
} as const;

export default function MatchingPage() {
  const { state: s, controller } = useController(connectJobs, start, 'matching');
  const { store, draft } = useWorkspace();
  const navigate = useNavigate();

  if (!s) {
    return (
      <p style={{ color: 'var(--ink-muted)', fontSize: 13 }} role="status">
        正在读取匹配分析…
      </p>
    );
  }

  const c = controller.current!;
  const job = s.jobs.find((row) => row.id === s.jdId);
  const resume = s.resumes.find((row) => row.id === s.resumeId);
  const r = s.result;
  const rawScore = r?.keyword_score ?? r?.score ?? 0;
  const scoreDisplay = Number.isInteger(rawScore) ? `${rawScore}%` : `${Number(rawScore.toFixed(2))}%`;
  const ai = r?.ai_assessment;
  const ready = Boolean(s.resumeId && s.jdId);

  const ringR = 36;
  const ringC = 2 * Math.PI * ringR;
  const ringDash = r && !r.is_mock ? (Math.max(0, Math.min(100, rawScore)) / 100) * ringC : 0;

  function addMissingSkillToResume(skill: string) {
    if (!resume) {
      navigate('/resume');
      return;
    }
    const existing = resume.skills || [];
    const nextSkills = existing.includes(skill) ? existing : [...existing, skill];
    draft.current = {
      values: {
        raw_text: resume.raw_text,
        name: resume.name || '',
        education: resume.education || '',
        skills: nextSkills.join('\n'),
        experience: [...(resume.experience || [])],
      },
      savedId: resume.id,
      savedSnapshot: null,
      reviewed: false,
      imported: true,
      protectedFields: ['name', 'education', 'skills', 'experience'],
      candidate: null,
      aiStatus: 'idle',
      parseMock: null,
      pendingSave: null,
    };
    navigate('/resume');
  }

  return (
    <div className="matching-page" data-module="matching">
      <PageHeading
        title="匹配分析"
        meta={
          job
            ? `深度核查原文证据与面试追问 · 当前目标：${job.title}`
            : '深度核查简历原文证据、三维度能力评估与面试追问'
        }
        actions={
          r && (
            <>
              <Button
                size="sm"
                tone="secondary"
                disabled={s.busy || s.assessmentBusy}
                onClick={() => void c.match()}
              >
                <Icon name="refresh" />
                重新匹配
              </Button>
              <Link
                id="matching-optimize"
                className="btn button primary btn-primary btn-sm"
                to="/diagnosis"
                onClick={() =>
                  store.updateSelection({
                    result: { ...store.getState().result, diagnosisRequested: true },
                  })
                }
              >
                针对这个岗位优化简历
                <Icon name="arrow" />
              </Link>
            </>
          )
        }
      />

      {(ready || s.resumes.length > 0 || s.jobs.length > 0) && (
        <PairSelector mode="matching" onChange={(key, value) => c.choose(key, value)} />
      )}

      {(s.error || s.assessmentError) && (
        <div style={{ marginBottom: 14 }}>
          <Feedback id="jobs-status" error={s.error || s.assessmentError} />
        </div>
      )}

      {!r ? (
        <AnalysisStart
          id="jobs-run"
          resumeReady={Boolean(s.resumeId)}
          jobReady={Boolean(s.jdId)}
          busy={s.busy}
          emptyTitle="还没有匹配结果"
          action={s.error ? '重试匹配' : '开始匹配'}
          note="根据已确认的简历技能与岗位要求计算关键词覆盖率，并支持 DeepSeek 原文证据综合评估。"
          onRun={() => void c.match()}
        />
      ) : (
        <div id="jobs-result" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {/* Unified Editorial Hero Card: Sculptural Fit Ring + DeepSeek 3D Assessment */}
          <section className="match-hero-card" aria-label="契合度总览">
            <div className="score-summary-card">
              <div className="score-ring-lg">
                <svg viewBox="0 0 88 88" aria-hidden="true">
                  <circle
                    cx="44"
                    cy="44"
                    r={ringR}
                    fill="none"
                    stroke="var(--bg-subtle)"
                    strokeWidth="6"
                  />
                  <circle
                    cx="44"
                    cy="44"
                    r={ringR}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={`${ringDash} ${ringC}`}
                  />
                </svg>
                <span id="match-score" className="score-ring-value match-score">
                  {r.is_mock ? '—' : scoreDisplay}
                </span>
              </div>

              <div className="score-copy">
                <span className="section-label">关键词覆盖率</span>
                {r.is_mock ? (
                  <p id="score-caption" style={{ fontSize: 14, fontWeight: 600, color: 'var(--warning)' }}>
                    Mock · 演示数据，不展示真实分数
                  </p>
                ) : (
                  <>
                    <p id="score-caption" style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink-primary)' }}>
                      {`已命中 ${r.matched_skills.length} 项岗位关键词，还有 ${r.missing_skills.length} 项未直接命中。`}
                    </p>
                    <p>基于已确认技能与岗位技能词表计算，仅衡量字面覆盖。</p>
                  </>
                )}
              </div>
            </div>

            {!r.is_mock && <div className="match-hero-divider" aria-hidden="true" />}

            {!r.is_mock && (
              <div aria-label="DeepSeek 综合评估" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span className="section-label">DeepSeek 三维度综合评估</span>
                  {ai ? (
                    <Badge tone="accent" className="match-ai-score">
                      {ai.score} / 100
                    </Badge>
                  ) : (
                    <Button
                      id="match-assess"
                      size="sm"
                      tone="secondary"
                      disabled={s.busy || s.assessmentBusy}
                      onClick={() => void c.assess()}
                    >
                      <Icon name="diagnosis" />
                      {s.assessmentBusy ? '评估中…' : s.assessmentError ? '重试综合评估' : '开始综合评估'}
                    </Button>
                  )}
                </div>

                {ai ? (
                  <div className="match-ai-dimensions">
                    <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', lineHeight: 1.65 }}>
                      {ai.summary}
                    </p>
                    {ai.dimensions.map((dim) => (
                      <div key={dim.dimension} className="dim-row">
                        <div className="dim-row-head">
                          <strong>{dimNames[dim.dimension] || dim.dimension}</strong>
                          <span className="tabular" style={{ color: 'var(--ink-muted)' }}>
                            {dim.applicable ? `${dim.score} / 100` : '不适用'}
                          </span>
                        </div>
                        {dim.applicable && (
                          <div className="progress-track">
                            <div
                              className={`progress-fill ${dim.score >= 70 ? 'is-success' : ''}`}
                              style={{ width: `${Math.max(0, Math.min(100, dim.score))}%` }}
                            />
                          </div>
                        )}
                        <p style={{ fontSize: 12.5, color: 'var(--ink-muted)', lineHeight: 1.55 }}>
                          {dim.reason}
                        </p>
                        {(dim.resume_quotes.length > 0 || dim.jd_quotes.length > 0) && (
                          <details style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                            <summary style={{ cursor: 'pointer', color: 'var(--accent)', fontWeight: 500 }}>
                              查看引用原文 ({dim.resume_quotes.length + dim.jd_quotes.length})
                            </summary>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
                              {dim.resume_quotes.map((q, qi) => (
                                <blockquote key={`r-${qi}`} className="dim-evidence-quote">
                                  {q}
                                </blockquote>
                              ))}
                              {dim.jd_quotes.map((q, qi) => (
                                <blockquote key={`j-${qi}`} className="dim-evidence-quote">
                                  {q}
                                </blockquote>
                              ))}
                            </div>
                          </details>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', lineHeight: 1.6 }}>
                    从技能深度、项目经历与教育背景三维度核查原文证据，不代表录用概率。
                  </p>
                )}
              </div>
            )}
          </section>

          {/* Open Borderless Two-Column Skill Audit */}
          <div className="ability-grid">
            <section className="ability-col" aria-label="已命中关键词">
              <div className="ability-col-head">
                <h2>已命中关键词</h2>
                <Badge tone="success">{r.matched_skills.length} 项</Badge>
              </div>
              {r.matched_skills.length > 0 ? (
                <ul className="ability-list">
                  {r.matched_skills.map((skill) => (
                    <li key={skill} className="skill-chip is-success">
                      <strong>{skill}</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p style={{ fontSize: 13, color: 'var(--ink-muted)' }}>暂无直接命中的关键词。</p>
              )}
            </section>

            <section className="ability-col" aria-label="未直接命中">
              <div className="ability-col-head">
                <h2>未直接命中</h2>
                <Badge tone="warn">{r.missing_skills.length} 项</Badge>
              </div>
              {r.missing_skills.length > 0 ? (
                <ul className="ability-list">
                  {r.missing_skills.map((skill) => (
                    <li key={skill}>
                      <button
                        type="button"
                        className="skill-chip is-missing is-interactive"
                        title="如真实具备此技能，点击加入简历草稿"
                        onClick={() => addMissingSkillToResume(skill)}
                      >
                        + {skill}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p style={{ fontSize: 13, color: 'var(--success)' }}>全部岗位关键词均已覆盖。</p>
              )}
              <p id="match-context-note" style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                关键词未命中不代表你不会。请核实项目经历，如真实掌握可点击上方标签直接补充进简历草稿。
              </p>
            </section>
          </div>

          {/* Open Hairline Scoring Evidence */}
          <section className="evidence-section" aria-label="评分依据">
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
              <h2>评分依据</h2>
              <span className="tabular" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                {r.gap_analysis.length} 条
              </span>
            </div>
            <ol id="gap-analysis" className="evidence-list">
              {r.gap_analysis.slice(0, 3).map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ol>
            {r.gap_analysis.length > 3 && (
              <details className="more-evidence helper-disclosure">
                <summary>展开其余 {r.gap_analysis.length - 3} 条评分依据</summary>
                <ol className="evidence-list" start={4} style={{ marginTop: 8 }}>
                  {r.gap_analysis.slice(3).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ol>
              </details>
            )}
          </section>

          {/* Full-Width Interactive Evidence & Interview Prep Agent */}
          {ready && s.resumeId && s.jdId && (
            <EvidenceAgent resume_id={s.resumeId} jd_id={s.jdId} />
          )}
        </div>
      )}
    </div>
  );
}
