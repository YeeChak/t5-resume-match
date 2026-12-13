import PairSelector, { AnalysisStart } from '../components/PairSelector';
import Icon from '../components/Icon';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { connectDiagnosis, type DiagnosisController } from '../modules/diagnosis/controller.ts';
import { useController, useWorkspace } from '../core/WorkspaceContext';
import { createApi } from '../core/api';
import type { Resume } from '../core/contracts';
import { applyRewriteToExperiences } from '../core/resumeApply';
import { computeDiff, extractFactMarkers, splitByFactMarkers } from '../core/diff';
import {
  diagnosisNote,
  jobSuggestion,
  naturalRewrite,
  splitSuggestion,
} from '../core/presentation.ts';
import { Badge, Button, Feedback, NextLink, PageHeading } from '../components/ui';

const start = (controller: DiagnosisController) => {
  void controller.startRequested();
};

function renderWithMarkers(text: string) {
  return splitByFactMarkers(text).map((part, i) =>
    part.isMarker ? (
      <mark key={i} className="diff-marker verify-flag">
        {part.text}
      </mark>
    ) : (
      <span key={i}>{part.text}</span>
    ),
  );
}

function SuggestionWorkbench({ suggestions }: { suggestions: string[] }) {
  const { state: workspace, draft, store } = useWorkspace();
  const navigate = useNavigate();

  const unique = [...new Set(suggestions.filter((s) => s.trim()))];
  const keywords = unique.filter((text) => text.startsWith('【关键词·待核实】'));
  const rewrites = unique
    .map((text) => ({ raw: text, parts: splitSuggestion(text) }))
    .filter((item) => item.parts !== null);
  const actions = unique.filter(
    (text) =>
      !text.startsWith('【关键词·待核实】') &&
      !text.startsWith('【风险提醒】') &&
      !text.startsWith('【提醒】') &&
      !text.includes('不要虚构') &&
      !splitSuggestion(text) &&
      Boolean(diagnosisNote(text)),
  );
  const reminders = unique.filter(
    (text) => text.startsWith('【风险提醒】') || text.startsWith('【提醒】'),
  );

  const [section, setSection] = useState<'rewrites' | 'actions'>(
    rewrites.length > 0 ? 'rewrites' : 'actions',
  );
  const [activeIdx, setActiveIdx] = useState(0);
  const [viewMode, setViewMode] = useState<'compare' | 'diff'>('compare');
  const [reviewed, setReviewed] = useState<number[]>([]);
  const [applied, setApplied] = useState<number[]>([]);
  const [rejected, setRejected] = useState<number[]>([]);
  const [copyStatus, setCopyStatus] = useState('');
  const [applyBusy, setApplyBusy] = useState(false);
  const [applyMessage, setApplyMessage] = useState('');

  const clampedIdx = Math.min(activeIdx, Math.max(0, rewrites.length - 1));
  const activeItem = rewrites[clampedIdx] ?? null;

  useEffect(() => {
    if (!rewrites.length || section !== 'rewrites') return;
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIdx((v) => Math.min(rewrites.length - 1, v + 1));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIdx((v) => Math.max(0, v - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rewrites.length, section]);

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopyStatus('已复制');
      setTimeout(() => setCopyStatus(''), 1800);
    } catch {
      setCopyStatus('复制失败');
    }
  }

  async function applyToDraftAndOpen(original: string, rewrite: string) {
    if (!workspace.resumeId) {
      navigate('/resume');
      return;
    }
    setApplyBusy(true);
    setApplyMessage('');
    try {
      const api = createApi();
      const { data: resume } = await api.request<Resume>(
        `/api/v1/resumes/${encodeURIComponent(workspace.resumeId)}`,
      );
      const { next } = applyRewriteToExperiences(resume.experience || [], original, rewrite);
      draft.current = {
        values: {
          raw_text: resume.raw_text,
          name: resume.name || '',
          education: resume.education || '',
          skills: (resume.skills || []).join('\n'),
          experience: next,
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
    } catch (err) {
      setApplyMessage(err instanceof Error ? err.message : '读取当前简历失败');
    } finally {
      setApplyBusy(false);
    }
  }

  async function applyAndSaveDirect(index: number, original: string, rewrite: string) {
    if (!workspace.resumeId) return;
    setApplyBusy(true);
    setApplyMessage('');
    try {
      const api = createApi();
      const { data: resume } = await api.request<Resume>(
        `/api/v1/resumes/${encodeURIComponent(workspace.resumeId)}`,
      );
      const { next, appliedIndex } = applyRewriteToExperiences(
        resume.experience || [],
        original,
        rewrite,
      );
      const { data: saved } = await api.request<Resume>('/api/v1/resumes', {
        method: 'POST',
        body: {
          raw_text: resume.raw_text,
          name: resume.name,
          education: resume.education,
          skills: resume.skills,
          experience: next,
        },
      });
      store.updateSelection({ resumeId: saved.id });
      setApplied((prev) => (prev.includes(index) ? prev : [...prev, index]));
      setReviewed((prev) => (prev.includes(index) ? prev : [...prev, index]));
      setApplyMessage(`已直接应用到经历 #${appliedIndex + 1} 并保存为新简历版本。`);
    } catch (err) {
      setApplyMessage(err instanceof Error ? err.message : '保存新版本失败，请重试。');
    } finally {
      setApplyBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {applyMessage && (
        <Feedback
          success={!applyMessage.includes('失败')}
          error={applyMessage.includes('失败') ? applyMessage : undefined}
        >
          {applyMessage}
        </Feedback>
      )}

      {/* Clean Section Switcher between Rewrites & Job Focus */}
      {rewrites.length > 0 && actions.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div className="segmented suggestion-categories" role="group" aria-label="建议分类">
            <button
              type="button"
              aria-pressed={section === 'rewrites'}
              onClick={() => setSection('rewrites')}
            >
              经历表达 ({rewrites.length})
            </button>
            <button
              type="button"
              aria-pressed={section === 'actions'}
              onClick={() => setSection('actions')}
            >
              岗位重点 ({actions.length})
            </button>
          </div>
          {section === 'rewrites' && (
            <span className="tabular" style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
              已核对 {reviewed.length} / {rewrites.length} 条 · ↑↓ 切换
            </span>
          )}
        </div>
      )}

      {section === 'rewrites' && rewrites.length > 0 && activeItem && (
        <section aria-label="经历表达">
          <h2 className="sr-only">经历表达 · {rewrites.length} 条</h2>
          <div className="diagnosis-workbench">
            {/* Left Index */}
            <aside className="suggestion-index" aria-label="经历表达建议列表">
              <div className="suggestion-index-head">
                <span>经历改写 ({rewrites.length})</span>
                <span className="tabular">
                  {reviewed.length}/{rewrites.length}
                </span>
              </div>
              {rewrites.map((item, idx) => {
                const isSelected = idx === clampedIdx;
                const isDone = reviewed.includes(idx);
                const isApplied = applied.includes(idx);
                const isRejected = rejected.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-pressed={isSelected}
                    className={`suggestion-index-btn ${isSelected ? 'is-active' : ''} ${isRejected ? 'is-rejected' : ''}`}
                    onClick={() => setActiveIdx(idx)}
                  >
                    <div className="suggestion-index-title">
                      <span>建议 #{idx + 1}</span>
                      {isApplied ? (
                        <Badge tone="success">已接受</Badge>
                      ) : isRejected ? (
                        <Badge tone="neutral">已忽略</Badge>
                      ) : isDone ? (
                        <Badge tone="neutral">已核对</Badge>
                      ) : null}
                    </div>
                    <span className="suggestion-index-preview">{item.parts!.original}</span>
                  </button>
                );
              })}
            </aside>

            {/* Right Redline Reader */}
            <section className="suggestion-reader" aria-label="当前建议">
              <div className="suggestion-entry" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <h3 style={{ fontSize: 16 }}>建议 #{clampedIdx + 1}</h3>
                  {applied.includes(clampedIdx) && <Badge tone="success">已写回简历</Badge>}
                  {rejected.includes(clampedIdx) && <Badge tone="neutral">已忽略</Badge>}
                </div>

                <div className="segmented" role="group" aria-label="对比视图">
                  <button
                    type="button"
                    aria-pressed={viewMode === 'compare'}
                    onClick={() => setViewMode('compare')}
                  >
                    分栏对比
                  </button>
                  <button
                    type="button"
                    aria-pressed={viewMode === 'diff'}
                    onClick={() => setViewMode('diff')}
                  >
                    行内红线
                  </button>
                </div>
              </div>

              {(() => {
                const parts = activeItem.parts!;
                const rewrite = naturalRewrite(parts.suggested);
                const diffParts = viewMode === 'diff' ? computeDiff(parts.original, rewrite) : [];
                const isReviewed = reviewed.includes(clampedIdx);
                const isRejected = rejected.includes(clampedIdx);
                const factMarkers = extractFactMarkers(rewrite);

                return (
                  <>
                    {viewMode === 'compare' ? (
                      <div className="suggestion-compare">
                        <section className="diff-pane">
                          <span className="section-label" style={{ display: 'block', marginBottom: 6 }}>
                            当前原文
                          </span>
                          <p>{parts.original}</p>
                        </section>
                        <section className="diff-pane is-suggested">
                          <span
                            className="section-label"
                            style={{ display: 'block', marginBottom: 6, color: 'var(--accent)' }}
                          >
                            建议表达
                          </span>
                          <p>{renderWithMarkers(rewrite)}</p>
                        </section>
                      </div>
                    ) : (
                      <div className="suggestion-compare" style={{ display: 'block' }}>
                        <div className="diff-inline">
                          {diffParts.map((seg, i) =>
                            seg.type === 'del' ? (
                              <del key={i} className="diff-del">
                                {seg.text}
                              </del>
                            ) : seg.type === 'ins' ? (
                              <ins key={i} className="diff-ins" style={{ textDecoration: 'none' }}>
                                {renderWithMarkers(seg.text)}
                              </ins>
                            ) : (
                              <span key={i}>{seg.text}</span>
                            ),
                          )}
                        </div>
                      </div>
                    )}

                    {factMarkers.length > 0 && (
                      <div className="copilot-fact-alert" role="note">
                        <span>
                          事实核查提示：此条包含 {factMarkers.length} 处待补充占位符（{factMarkers.join('、')}），请核对真实数据后再保存。
                        </span>
                      </div>
                    )}

                    {parts.reason && (
                      <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', lineHeight: 1.65 }}>
                        <strong style={{ color: 'var(--ink-primary)' }}>证据与修改依据：</strong>
                        {parts.reason}
                      </p>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <Button
                          size="sm"
                          tone="primary"
                          disabled={applyBusy || !workspace.resumeId}
                          onClick={() => {
                            setRejected((prev) => prev.filter((x) => x !== clampedIdx));
                            void applyAndSaveDirect(clampedIdx, parts.original, rewrite);
                          }}
                        >
                          <Icon name="check" />
                          {applyBusy ? '应用中…' : '应用并保存新版本'}
                        </Button>
                        <Button
                          size="sm"
                          tone="secondary"
                          disabled={applyBusy}
                          onClick={() => void applyToDraftAndOpen(parts.original, rewrite)}
                        >
                          <Icon name="resume" />
                          带入画布编辑
                        </Button>
                        <Button
                          size="sm"
                          tone="ghost"
                          onClick={() =>
                            setRejected((prev) =>
                              prev.includes(clampedIdx)
                                ? prev.filter((x) => x !== clampedIdx)
                                : [...prev, clampedIdx],
                            )
                          }
                        >
                          {isRejected ? '恢复此条' : '忽略此条'}
                        </Button>
                        <Button size="sm" tone="ghost" onClick={() => void copyText(rewrite)}>
                          <Icon name="copy" />
                          {copyStatus || '复制建议'}
                        </Button>
                      </div>

                      <label className="doc-review-check review-check">
                        <input
                          type="checkbox"
                          checked={isReviewed}
                          onChange={() =>
                            setReviewed((prev) =>
                              prev.includes(clampedIdx)
                                ? prev.filter((x) => x !== clampedIdx)
                                : [...prev, clampedIdx],
                            )
                          }
                        />
                        <span>已核对</span>
                      </label>
                    </div>
                  </>
                );
              })()}
              </div>
            </section>
          </div>
        </section>
      )}

      {/* Job-Targeted Action Items + Keywords */}
      {(section === 'actions' || rewrites.length === 0) && (actions.length > 0 || keywords.length > 0) && (
        <section className="panel" aria-label="岗位重点" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="panel-head" style={{ marginBottom: 0 }}>
            <h2>岗位重点</h2>
            <span className="tabular" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              {actions.length} 条
            </span>
          </div>

          {actions.length > 0 && (
            <ol className="suggestion-list job-actions">
              {actions.map((text, idx) => {
                const parsed = jobSuggestion(text);
                return (
                  <li key={idx}>
                    {parsed.detail ? (
                      <details>
                        <summary style={{ cursor: 'pointer', fontWeight: 500, color: 'var(--ink-primary)' }}>
                          {parsed.headline}
                        </summary>
                        <p style={{ marginTop: 6, fontSize: 13, color: 'var(--ink-secondary)' }}>
                          {parsed.detail}
                        </p>
                      </details>
                    ) : (
                      <strong>{parsed.headline}</strong>
                    )}
                  </li>
                );
              })}
            </ol>
          )}

          {keywords.length > 0 && (
            <details className="suggestion-extra suggestion-keywords">
              <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
                岗位相关技能 · {keywords.length} 项（待核实）
              </summary>
              <p style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 8 }}>
                用过的技能可以补一个实际案例，未接触过的保持空白。
              </p>
              <ul className="tag-row" style={{ listStyle: 'none', padding: 0, marginTop: 8 }}>
                {keywords.map((text, idx) => (
                  <li key={idx} className="skill-chip is-missing">
                    {text.replace(/^【关键词·待核实】\s*/, '')}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}

      {/* Reminders */}
      {reminders.length > 0 && (
        <details className="panel suggestion-extra suggestion-reminders">
          <summary style={{ cursor: 'pointer', fontSize: 13.5, fontWeight: 600 }}>
            修改前的补充提示 · {reminders.length} 条
          </summary>
          <p style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 8 }}>
            请核实与自己经历相关的内容，不要虚构经历。
          </p>
          <ul className="evidence-list" style={{ marginTop: 8 }}>
            {reminders.map((text, idx) => (
              <li key={idx}>{diagnosisNote(text.replace(/^【(?:风险)?提醒】\s*/, ''))}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export default function DiagnosisPage() {
  const { state: s, controller } = useController(connectDiagnosis, start, 'diagnosis');
  if (!s) {
    return (
      <p style={{ color: 'var(--ink-muted)', fontSize: 13 }} role="status">
        正在准备 AI 优化工作台…
      </p>
    );
  }

  const r = s.record;
  const ready = Boolean(s.current.resumeId && s.current.jdId);
  const runButton = (
    <Button
      id="diagnosis-run"
      tone={r ? 'secondary' : 'primary'}
      size={r ? 'sm' : 'md'}
      disabled={s.busy}
      onClick={() => void controller.current?.run()}
    >
      <Icon name="diagnosis" />
      {s.busy ? '正在生成建议…' : s.error ? '重试生成建议' : r ? '重新生成建议' : '生成优化建议'}
    </Button>
  );

  return (
    <div className="diagnosis-page" data-module="diagnosis">
      <PageHeading
        title="AI 优化"
        actions={
          s.canRun &&
          r && (
            <>
              {runButton}
              <NextLink to="/resume" primary={false}>
                返回简历修改
              </NextLink>
            </>
          )
        }
      />

      <PairSelector mode="diagnosis" />

      {s.error && (
        <div style={{ marginBottom: 14 }}>
          <Feedback id="diagnosis-status" error={s.error} />
        </div>
      )}

      {!r ? (
        <AnalysisStart
          id="diagnosis-run"
          resumeReady={Boolean(s.current.resumeId)}
          jobReady={Boolean(s.current.jdId)}
          busy={s.busy}
          emptyTitle={ready ? '还没有优化建议' : '先选择简历和目标岗位'}
          action={s.error ? '重试生成建议' : '生成优化建议'}
          note="对照岗位要求逐句润色简历表达，自动标出待核实事实边界，支持一键写回简历。"
          onRun={() => void controller.current?.run()}
        />
      ) : (
        <div id="diagnosis-result" data-testid="diagnosis-result" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {r.is_mock && (
            <div>
              <Badge tone="warn">
                <span data-testid="diagnosis-result-mode">Mock · 演示数据，请自行核对事实</span>
              </Badge>
            </div>
          )}
          {r.summary && (
            <p id="diagnosis-summary" className="diagnosis-summary-strip">
              {r.summary}
            </p>
          )}
          <SuggestionWorkbench suggestions={r.suggestions} />
        </div>
      )}
    </div>
  );
}
