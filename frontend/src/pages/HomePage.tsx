import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createApi } from '../core/api';
import { analyticsTopics } from '../core/analytics-navigation';
import type { AnalysisResponse, JD, Resume } from '../core/contracts';
import { useWorkspace } from '../core/WorkspaceContext';
import { completedSteps, nextStep, steps } from '../core/state';
import { partitionJobSkills } from '../core/resumeApply';
import Icon from '../components/Icon';
import { Badge, NextLink } from '../components/ui';

function norm(value: string) {
  return value.normalize('NFKC').trim().toLowerCase();
}

function formatEditorialDate() {
  const now = new Date();
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  return `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 · ${weekdays[now.getDay()]}`;
}

const stepDescriptions = [
  '导入原文，在纸感画布核对真实经历',
  '锁定目标岗位，实时计算技能重合',
  '核查原文证据、能力缺口与面试追问',
  '行内红线审查，一键接受或撤销修改',
];

export default function HomePage() {
  const { state, draft, store } = useWorkspace();
  const navigate = useNavigate();
  const active = nextStep(state);
  const complete = completedSteps(state);
  const step = steps[Math.min(active, 3)];

  const [activeResume, setActiveResume] = useState<Resume | null>(null);
  const [activeJob, setActiveJob] = useState<JD | null>(null);
  const [recentJobs, setRecentJobs] = useState<JD[]>([]);
  const [market, setMarket] = useState<AnalysisResponse['market'] | null>(null);
  const [loadErr, setLoadErr] = useState<{ resume?: boolean; job?: boolean }>({});

  useEffect(() => {
    const abort = new AbortController();
    const api = createApi({ signal: abort.signal });
    Promise.allSettled([
      state.resumeId
        ? api.request<Resume>('/api/v1/resumes/' + encodeURIComponent(state.resumeId))
        : Promise.resolve(null),
      state.jdId
        ? api.request<JD>('/api/v1/jobs/' + encodeURIComponent(state.jdId))
        : Promise.resolve(null),
      api.request<JD[]>('/api/v1/jobs?limit=24&offset=0'),
      api.analytics(),
    ]).then(([resResume, resJob, resJobs, resAnalytics]) => {
      if (abort.signal.aborted) return;
      setActiveResume(
        resResume.status === 'fulfilled' && resResume.value ? resResume.value.data : null,
      );
      setActiveJob(resJob.status === 'fulfilled' && resJob.value ? resJob.value.data : null);
      setLoadErr({
        resume: resResume.status === 'rejected',
        job: resJob.status === 'rejected',
      });
      if (resJobs.status === 'fulfilled') setRecentJobs(resJobs.value.data);
      if (resAnalytics.status === 'fulfilled') setMarket(resAnalytics.value.data.market);
    });
    return () => abort.abort();
  }, [state.resumeId, state.jdId]);

  const ownedSet = useMemo(
    () => new Set((activeResume?.skills || []).map(norm)),
    [activeResume],
  );

  const rankedJobs = useMemo(() => {
    return recentJobs
      .filter((item) => item.id !== state.jdId)
      .map((item) => {
        const { all } = partitionJobSkills(item.skills || [], item.tools || []);
        const hits = all.filter((s) => ownedSet.has(norm(s))).length;
        const pct = all.length ? Math.round((hits / all.length) * 100) : 0;
        return { job: item, hits, total: all.length, pct };
      })
      .sort((a, b) => b.pct - a.pct || b.hits - a.hits)
      .slice(0, 4);
  }, [recentJobs, ownedSet, state.jdId]);

  const draftPending = !!draft.current?.values.raw_text;
  const [title, detail, cta] = [
    draftPending
      ? ['继续整理你的简历', '草稿已保留在本地，核对真实经历后即可对照目标岗位。', '继续核对简历']
      : ['从真实经历出发，精修下一份简历', '在一个连贯工作台里完成文档打磨、岗位契合核查与 AI 差异润色。', '导入简历'],
    ['选择你的目标岗位', '从岗位库快速锁定目标，或结构化录入新的招聘要求。', '选择目标岗位'],
    ['核对简历与岗位的契合度', '看清已命中技能、能力缺口与原文依据，避免盲目修改。', '查看匹配分析'],
    ['开始 AI 差异润色', '对照原文逐句优化表达，保留事实边界并一键应用回简历。', '优化简历'],
    ['核对你的修改建议', '逐条审查差异表达，应用到文档并直接导出 PDF 成稿。', '查看建议'],
  ][active];

  const match = complete[2] ? state.result?.match : null;
  const liveJobFit = useMemo(() => {
    if (!activeJob || !activeResume) return null;
    const { all } = partitionJobSkills(activeJob.skills || [], activeJob.tools || []);
    const matched = all.filter((s) => ownedSet.has(norm(s)));
    const missing = all.filter((s) => !ownedSet.has(norm(s)));
    return {
      pct: all.length ? Math.round((matched.length / all.length) * 100) : 0,
      matched,
      missing,
      total: all.length,
    };
  }, [activeJob, activeResume, ownedSet]);

  const displayScore =
    match && !match.is_mock
      ? Math.round(match.keyword_score ?? match.score ?? 0)
      : liveJobFit
        ? liveJobFit.pct
        : null;

  const ringR = 32;
  const ringC = 2 * Math.PI * ringR;
  const ringDash = displayScore !== null ? (displayScore / 100) * ringC : 0;

  const topMarketSkills = (market?.skill_frequency || []).slice(0, 5);
  const maxSkillCount = topMarketSkills[0]?.job_count || 1;

  return (
    <div className="home-page desk" data-module="home">
      {/* Asymmetric Editorial Hero + Elevated Warm Paper Dossier */}
      <header className="home-editorial-hero journey">
        <div className="home-hero-copy">
          <span className="home-hero-date">{formatEditorialDate()}</span>
          <h1 id="home-title" className="home-hero-title" tabIndex={-1}>
            {title}
          </h1>
          <p className="home-hero-sub">{detail}</p>
          <div className="home-hero-actions">
            <NextLink id="home-next" to={step.path} className="btn-lg">
              {cta}
              <Icon name="arrow" />
            </NextLink>
            <Link className="btn btn-secondary" to="/resume">
              <Icon name="resume" />
              打开简历画布
            </Link>
            <Link className="btn btn-ghost" to="/jobs/new">
              <Icon name="plus" />
              录入岗位
            </Link>
          </div>
        </div>

        {/* Elevated Warm Paper Active Dossier Card */}
        <section className="dossier-card" aria-label="当前投递工作组">
          <div className="dossier-head">
            <span className="dossier-title">当前投递档案</span>
            <Badge tone={complete[3] ? 'success' : complete[2] ? 'accent' : 'neutral'}>
              {complete[3]
                ? '已生成建议'
                : complete[2]
                  ? '已完成匹配'
                  : complete[1]
                    ? '待匹配分析'
                    : complete[0]
                      ? '待选择岗位'
                      : '等待导入简历'}
            </Badge>
          </div>

          <div className="dossier-body">
            <div className="dossier-meta">
              <div className="dossier-row">
                <span className="dossier-row-label">简历版本</span>
                <span className="dossier-row-value">
                  {activeResume
                    ? activeResume.name || '已确认简历'
                    : loadErr.resume
                      ? '简历名称读取失败'
                      : draftPending
                        ? '本地草稿待核对'
                        : '尚未导入'}
                </span>
              </div>
              <div className="dossier-row">
                <span className="dossier-row-label">目标岗位</span>
                <span className="dossier-row-value">
                  {activeJob
                    ? activeJob.title
                    : loadErr.job
                      ? '岗位名称读取失败'
                      : '尚未选定目标岗位'}
                </span>
              </div>
              {liveJobFit && liveJobFit.total > 0 ? (
                <div className="tag-row">
                  {liveJobFit.matched.slice(0, 4).map((sk) => (
                    <span key={sk} className="skill-chip is-matched">
                      {sk}
                    </span>
                  ))}
                  {liveJobFit.missing.slice(0, 2).map((sk) => (
                    <span key={sk} className="skill-chip is-missing">
                      待补 {sk}
                    </span>
                  ))}
                </div>
              ) : (
                activeResume &&
                activeResume.skills.length > 0 && (
                  <div className="tag-row">
                    {activeResume.skills.slice(0, 5).map((sk) => (
                      <span key={sk} className="skill-chip">
                        {sk}
                      </span>
                    ))}
                  </div>
                )
              )}
            </div>

            {displayScore !== null && (
              <div className="dossier-ring" aria-label={`关键词契合度 ${displayScore}%`}>
                <svg viewBox="0 0 76 76">
                  <circle
                    cx="38"
                    cy="38"
                    r={ringR}
                    fill="none"
                    stroke="var(--bg-subtle)"
                    strokeWidth="5"
                  />
                  <circle
                    cx="38"
                    cy="38"
                    r={ringR}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={`${ringDash} ${ringC}`}
                  />
                </svg>
                <span className="dossier-ring-value">{displayScore}%</span>
              </div>
            )}
          </div>

          <div className="dossier-footer">
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
              <Link className="btn-link" to="/resume">
                编辑画布
              </Link>
              <Link className="btn-link" to="/resume/history">
                版本库
              </Link>
              <Link className="btn-link" to="/matching">
                匹配证据
              </Link>
              <Link className="btn-link" to="/diagnosis">
                AI 润色
              </Link>
            </div>
            {liveJobFit && (
              <span className="tabular" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                命中 {liveJobFit.matched.length} / {liveJobFit.total} 项
              </span>
            )}
          </div>
        </section>
      </header>

      {/* Open Horizontal 4-Step Editorial Journey Strip */}
      <nav aria-label="当前进度">
        <ol className="journey-strip trail">
          {steps.map((item, idx) => {
            const isDone = complete[idx];
            const isCurrent = active === idx;
            return (
              <li
                key={item.path}
                data-state={isDone ? 'done' : isCurrent ? 'current' : 'pending'}
                className={`journey-step-card ${isDone ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''}`}
              >
                <Link to={item.path}>
                  <span className="journey-step-num" aria-hidden="true">
                    {isDone ? '✓' : idx + 1}
                  </span>
                  <span className="journey-step-copy">
                    <span className="journey-step-title">{item.title}</span>
                    <span className="journey-step-note">{stepDescriptions[idx]}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Open Borderless Two-Column Editorial Index (ZERO 4-box dashboard grid) */}
      <div className="home-editorial-lower">
        <section className="editorial-section" aria-label="快捷切换目标岗位">
          <div className="editorial-section-head">
            <h2>目标岗位速览</h2>
            <Link className="btn-link" to="/jobs">
              全部岗位 ({recentJobs.length}) →
            </Link>
          </div>
          {rankedJobs.length > 0 ? (
            <ul className="home-job-list">
              {rankedJobs.map(({ job: item, pct, hits, total }) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="home-job-row"
                    onClick={() => {
                      store.updateSelection({ jdId: item.id });
                      navigate(state.resumeId ? '/matching' : '/jobs');
                    }}
                  >
                    <div className="home-job-row-info">
                      <div className="home-job-row-title">{item.title}</div>
                      <div className="home-job-row-sub">
                        {[item.company, item.location, item.salary].filter(Boolean).join(' · ') ||
                          `${total} 项技能要求`}
                      </div>
                    </div>
                    {activeResume && total > 0 && (
                      <span className="home-job-row-score">
                        {pct}% · {hits}/{total}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p style={{ fontSize: 13.5, color: 'var(--ink-muted)', padding: '8px 0' }}>
              还没有更多目标岗位。
              <Link className="btn-link" style={{ marginLeft: 8 }} to="/jobs/new">
                立即录入新岗位 →
              </Link>
            </p>
          )}
        </section>

        <section className="editorial-section" aria-label="市场技能脉搏">
          <div className="editorial-section-head">
            <h2>市场技能脉搏</h2>
            <Link className="btn-link" to="/analytics?tab=jobs">
              浏览岗位样本
            </Link>
          </div>

          {topMarketSkills.length > 0 ? (
            <div className="pulse-bars">
              {topMarketSkills.map((row) => {
                const owned = ownedSet.has(norm(row.skill));
                const pct = Math.max(10, Math.round((row.job_count / maxSkillCount) * 100));
                return (
                  <div key={row.skill} className="pulse-bar-row">
                    <span className={`pulse-bar-name ${owned ? 'is-owned' : ''}`}>
                      {row.skill}
                    </span>
                    <div className="pulse-bar-track" aria-hidden="true">
                      <div
                        className={`pulse-bar-fill ${owned ? 'is-owned' : ''}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="pulse-bar-count">{row.job_count} 岗</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
              录入或导入岗位样本后，这里会实时对照你的简历展示高频技能。
            </p>
          )}

          <div className="home-market-links topics">
            {analyticsTopics.map((topic) => (
              <Link
                key={topic.id}
                className="btn btn-secondary btn-sm"
                to={`/analytics?tab=${topic.id}`}
              >
                <Icon name={topic.icon} />
                <strong style={{ fontWeight: 500 }}>{topic.label}</strong>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
