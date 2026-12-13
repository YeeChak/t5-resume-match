import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  connectResume,
  newSuggestion,
  type ResumeController,
} from '../modules/resume/controller.ts';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useController, useWorkspace } from '../core/WorkspaceContext';
import { createApi } from '../core/api';
import type { DiagnosisRecord, JD, MatchRecord } from '../core/contracts';
import type { ResumeField, ResumeValues } from '../core/controller-types';
import { fieldStatus } from '../core/ui.ts';
import { useResumeHistory } from '../core/useResumeHistory';
import {
  applyRewriteToExperiences,
  locateRewriteIndex,
  partitionJobSkills,
} from '../core/resumeApply';
import { computeDiff, extractFactMarkers, splitByFactMarkers } from '../core/diff';
import { naturalRewrite, splitSuggestion } from '../core/presentation.ts';
import Icon from '../components/Icon';
import demoResume from '../demo/fixtures/resume-zh.ts';
import { Badge, Button, Feedback, NextLink } from '../components/ui';
import ScreenshotImport from '../components/ScreenshotImport';
import SearchSelect from '../components/SearchSelect';
import EvidenceAgent from '../components/EvidenceAgent';
import { analyzeExperience, resumeToMarkdown } from '../components/ResumeSheetPreview';

const start = (controller: ResumeController) => {
  void controller.init();
};

function normalizeSkill(value: string) {
  return value.normalize('NFKC').trim().toLowerCase();
}

export default function ResumePage() {
  const { state: s, controller } = useController(connectResume, start, 'resume');
  const navigate = useNavigate();
  const { state: workspace, store } = useWorkspace();

  const file = useRef<HTMLInputElement>(null);
  const historyDetails = useRef<HTMLDetailsElement>(null);
  const pendingFocus = useRef<string | null>(null);
  const lastOperation = useRef('');

  const [dragging, setDragging] = useState(false);
  const [documentError, setDocumentError] = useState('');
  const [dockMode, setDockMode] = useState<'source' | 'fit' | 'ai'>('source');
  const [paperFont, setPaperFont] = useState<'sans' | 'serif'>('sans');
  const [copied, setCopied] = useState(false);

  // Contextual Copilot state (Target Job + inline Match + inline AI Rewrite)
  const [jobs, setJobs] = useState<JD[]>([]);
  const [jobsLoaded, setJobsLoaded] = useState(false);
  const [copilotBusy, setCopilotBusy] = useState<'' | 'match' | 'assess' | 'diagnose'>('');
  const [copilotError, setCopilotError] = useState('');
  const [appliedIndices, setAppliedIndices] = useState<number[]>([]);
  const [rejectedIndices, setRejectedIndices] = useState<number[]>([]);
  const [linkedIndex, setLinkedIndex] = useState<number | null>(null);
  const [copilotDiffMode, setCopilotDiffMode] = useState<'inline' | 'compare'>('inline');
  const [flashIndex, setFlashIndex] = useState<number | null>(null);
  const [toast, setToast] = useState<{ text: string; undoable?: boolean } | null>(null);
  const [newSkillText, setNewSkillText] = useState('');
  const [sessionDiagnosis, setSessionDiagnosis] = useState<DiagnosisRecord | null>(null);

  const imported = Boolean(s?.imported || s?.savedId || s?.candidate);

  const showToast = useCallback((text: string, undoable = false) => {
    setToast({ text, undoable });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  // Restore full snapshot on Undo/Redo
  const restoreSnapshot = useCallback(
    (snap: ResumeValues) => {
      const c = controller.current;
      if (!c) return;
      c.edit('name', snap.name);
      c.edit('education', snap.education);
      c.edit('skills', snap.skills);
      c.edit('experience', snap.experience);
    },
    [controller],
  );

  const { canUndo, canRedo, undo, redo, snapshotNow } = useResumeHistory(
    s?.values,
    restoreSnapshot,
  );

  // Keyboard shortcuts: Cmd/Ctrl+Z (Undo), Cmd/Ctrl+Shift+Z (Redo)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.altKey) {
        const tag = (event.target as HTMLElement | null)?.tagName;
        // Let native text input undo work unless Shift or non-text focus, or always use history when stack exists
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  // Load jobs list for live Fit & Copilot selector
  useEffect(() => {
    const abort = new AbortController();
    const api = createApi({ signal: abort.signal });
    api
      .request<JD[]>('/api/v1/jobs?limit=100&offset=0')
      .then((res) => {
        if (!abort.signal.aborted) {
          setJobs(res.data);
          setJobsLoaded(true);
        }
      })
      .catch(() => {
        if (!abort.signal.aborted) setJobsLoaded(true);
      });
    return () => abort.abort();
  }, [workspace.jdId]);

  const targetJob = useMemo(
    () => jobs.find((item) => item.id === workspace.jdId) ?? null,
    [jobs, workspace.jdId],
  );

  // Preserve AI suggestions in the Copilot dock even after inline edits make the resume dirty
  useEffect(() => {
    const d = workspace.result?.diagnosis;
    if (d && targetJob && d.jd_id === targetJob.id) {
      setSessionDiagnosis(d);
    }
  }, [workspace.result?.diagnosis, targetJob]);

  useEffect(() => {
    setSessionDiagnosis((curr) => (curr && targetJob && curr.jd_id === targetJob.id ? curr : null));
    setAppliedIndices([]);
    setRejectedIndices([]);
  }, [targetJob?.id]);

  useEffect(() => {
    const finished = lastOperation.current;
    lastOperation.current = s?.busy ?? '';
    if (!finished || !s || s.busy) return;
    if (s.error) {
      document.getElementById('resume-status')?.scrollIntoView?.({ block: 'nearest' });
      return;
    }
    if (finished === 'save' && s.savedId) {
      document.getElementById('resume-next')?.focus();
    } else if (
      ['parse', 'upload'].includes(finished) &&
      ['success', 'mock'].includes(s.aiStatus) &&
      window.matchMedia?.('(max-width: 1000px)').matches &&
      !document.activeElement?.closest('.resume-fields, #resume-raw')
    ) {
      document.getElementById('resume-name')?.focus();
    }
  }, [s]);

  useEffect(() => {
    if (!pendingFocus.current) return;
    const id = pendingFocus.current;
    pendingFocus.current = null;
    document.getElementById(id)?.focus();
  }, [s?.values.experience.length]);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (s?.dirty) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [s?.dirty]);

  const parsedSkills = useMemo(() => {
    if (!s) return [];
    const seen = new Set<string>();
    return s.values.skills
      .split(/[\n,，、;；]+/)
      .map((item) => item.trim())
      .filter((item) => {
        const key = normalizeSkill(item);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }, [s]);

  const liveFit = useMemo(() => {
    if (!targetJob) return null;
    const owned = new Set(parsedSkills.map(normalizeSkill));
    const { all: jdSkills } = partitionJobSkills(targetJob.skills || [], targetJob.tools || []);
    const matched: string[] = [];
    const missing: string[] = [];
    for (const term of jdSkills) {
      const k = normalizeSkill(term);
      if (owned.has(k)) matched.push(term);
      else missing.push(term);
    }
    const pct = jdSkills.length ? Math.round((matched.length / jdSkills.length) * 100) : 0;
    return { pct, matched, missing, total: jdSkills.length, matchedSet: new Set(matched.map(normalizeSkill)) };
  }, [targetJob, parsedSkills]);

  if (!s) {
    return (
      <p style={{ color: 'var(--ink-muted)', fontSize: 13 }} role="status">
        正在载入简历工作台…
      </p>
    );
  }

  const c = controller.current!;
  const locked = Boolean(s.busy) || s.aiStatus === 'failed';
  const saved = Boolean(s.savedId && !s.dirty);
  const demoFilled = s.values.raw_text.trim() === demoResume.trim();

  const uploadDocument = (selected?: File) => {
    if (!selected) return;
    if (selected.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(selected.name)) {
      setDocumentError('检测到图片文件，请使用下方「导入简历截图」识别图片内容。');
      return;
    }
    setDocumentError('');
    void c.upload(selected);
  };

  const status =
    s.aiStatus === 'failed'
      ? `AI 暂时无法识别${s.error ? `（${s.error}）` : ''}，原文已完整保留。可重新识别或切换手动填写。`
      : s.error ||
        (s.busy === 'upload'
          ? '正在用 AI 识别简历内容…'
          : s.busy === 'parse'
            ? '正在用 AI 识别简历内容…'
            : s.busy === 'save'
              ? '正在保存并核对简历版本…'
              : s.busy === 'load'
                ? '正在载入历史简历…'
                : s.aiStatus === 'mock'
                  ? '演示识别结果已填入，请在右侧文档画布核对每项真实经历。'
                  : s.aiStatus === 'success'
                    ? 'AI 已完成结构化识别，请在右侧文档画布核对每项真实经历。'
                    : '');

  const nonEmptyExperiences = s.values.experience.filter((item) => item.trim());
  const metricCount = nonEmptyExperiences.filter((item) => analyzeExperience(item).hasMetric).length;

  async function copyMarkdown() {
    const md = resumeToMarkdown(s!.values);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      showToast('已复制 Markdown 格式简历');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  async function load(id: string) {
    await c.load(id);
    if (c.getDraft().savedId === id) {
      if (historyDetails.current) historyDetails.current.open = false;
      document.getElementById('resume-name')?.focus();
    }
  }

  function reset() {
    if (window.confirm('清空当前草稿？已保存的历史版本不会受影响。')) c.reset(true);
  }

  async function saveAndContinue() {
    await c.save();
    const current = c.getDraft();
    if (current.savedId && store.getState().resumeId === current.savedId) {
      navigate('/jobs');
    }
  }

  function addSkillToken(skill: string) {
    if (locked) return;
    const clean = skill.trim();
    if (!clean) return;
    if (parsedSkills.some((item) => normalizeSkill(item) === normalizeSkill(clean))) return;
    snapshotNow(s!.values);
    const next = [...parsedSkills, clean].join('\n');
    c.edit('skills', next);
    showToast(`已将「${clean}」加入简历技能`, true);
  }

  function removeSkillToken(skill: string) {
    if (locked) return;
    snapshotNow(s!.values);
    const next = parsedSkills
      .filter((item) => normalizeSkill(item) !== normalizeSkill(skill))
      .join('\n');
    c.edit('skills', next);
    showToast(`已移除「${skill}」`, true);
  }

  function moveExperience(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (locked || target < 0 || target >= s!.values.experience.length) return;
    snapshotNow(s!.values);
    const next = [...s!.values.experience];
    [next[index], next[target]] = [next[target], next[index]];
    c.edit('experience', next);
  }

  async function runInlineMatch(withAssessment = false) {
    if (!s?.savedId || !targetJob) {
      setCopilotError('请先保存当前简历并选择目标岗位。');
      return;
    }
    setCopilotError('');
    setCopilotBusy(withAssessment ? 'assess' : 'match');
    try {
      const api = createApi();
      let match = workspace.result?.match;
      if (!match || match.resume_id !== s.savedId || match.jd_id !== targetJob.id || !withAssessment) {
        const res = await api.request<MatchRecord>('/api/v1/matches', {
          method: 'POST',
          body: { resume_id: s.savedId, jd_id: targetJob.id },
        });
        match = res.data;
        store.updateSelection({
          resumeId: s.savedId,
          jdId: targetJob.id,
          result: { ...store.getState().result, match },
        });
      }
      if (withAssessment && match) {
        const assessed = await api.request<MatchRecord>(
          `/api/v1/matches/${encodeURIComponent(match.id)}/assessment`,
          { method: 'POST' },
        );
        store.updateSelection({
          result: { ...store.getState().result, match: assessed.data },
        });
      }
    } catch (err) {
      setCopilotError(err instanceof Error ? err.message : '匹配分析失败，请重试。');
    } finally {
      setCopilotBusy('');
    }
  }

  async function runInlineDiagnosis() {
    if (!s?.savedId || !targetJob) {
      setCopilotError('请先保存当前简历并选择目标岗位。');
      return;
    }
    setCopilotError('');
    setCopilotBusy('diagnose');
    try {
      const api = createApi();
      const res = await api.request<DiagnosisRecord>('/api/v1/diagnoses', {
        method: 'POST',
        body: { resume_id: s.savedId, jd_id: targetJob.id },
      });
      setAppliedIndices([]);
      setRejectedIndices([]);
      store.updateSelection({
        resumeId: s.savedId,
        jdId: targetJob.id,
        result: { ...store.getState().result, diagnosis: res.data },
      });
    } catch (err) {
      setCopilotError(err instanceof Error ? err.message : '生成 AI 润色建议失败，请重试。');
    } finally {
      setCopilotBusy('');
    }
  }

  function focusExperienceBullet(targetIndex: number) {
    if (targetIndex < 0) return;
    setFlashIndex(targetIndex);
    setTimeout(() => setFlashIndex((curr) => (curr === targetIndex ? null : curr)), 1600);
    const el = document.getElementById(`resume-experience-${targetIndex}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el?.focus();
  }

  function applyCopilotSuggestion(idx: number, original: string, rewrite: string) {
    snapshotNow(s!.values);
    const { next, appliedIndex } = applyRewriteToExperiences(s!.values.experience, original, rewrite);
    c.edit('experience', next);
    setAppliedIndices((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
    setRejectedIndices((prev) => prev.filter((item) => item !== idx));
    setFlashIndex(appliedIndex);
    setTimeout(() => setFlashIndex((curr) => (curr === appliedIndex ? null : curr)), 1800);
    showToast(`已接受并应用到经历 #${appliedIndex + 1}`, true);
    document.getElementById(`resume-experience-${appliedIndex}`)?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  }

  function rejectCopilotSuggestion(idx: number) {
    setRejectedIndices((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
    showToast(`已忽略建议 #${idx + 1}`);
  }

  function restoreCopilotSuggestion(idx: number) {
    setRejectedIndices((prev) => prev.filter((item) => item !== idx));
  }

  function renderSuggestionDrawer(key: ResumeField) {
    const candidate = newSuggestion(s!, key);
    const differs = candidate !== null;
    return (
      <details
        id={`resume-suggestion-${key}`}
        className="candidate-drawer"
        hidden={!differs}
      >
        <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--accent)' }}>
          发现新的 AI 识别建议
        </summary>
        <pre
          style={{
            margin: 0,
            whiteSpace: 'pre-wrap',
            fontFamily: 'var(--font-sans)',
            fontSize: 13,
            color: 'var(--ink-primary)',
          }}
        >
          {(Array.isArray(candidate) ? candidate.join('\n\n') : candidate) || '（解析结果为空）'}
        </pre>
        <div className="candidate-drawer-actions">
          <Button
            size="sm"
            tone="secondary"
            data-field={key}
            disabled={Boolean(s!.busy)}
            onClick={() => {
              snapshotNow(s!.values);
              c.apply(key);
            }}
          >
            采用这项建议
          </Button>
        </div>
      </details>
    );
  }

  function renderFieldCheck(key: ResumeField) {
    const badge = fieldStatus(s!.values[key], s!.protectedFields.includes(key), s!.reviewed);
    // Quiet Confirmation Discipline: hide redundant green/modified stamps so the sheet stays calm
    if (badge.tone === 'success') return null;
    if (badge.text === '已修改') {
      return (
        <span className="sr-only field-state">
          {badge.text}
        </span>
      );
    }
    return (
      <Badge tone={badge.tone === 'warn' ? 'warn' : 'neutral'} className="doc-check-pill field-state">
        {badge.text}
      </Badge>
    );
  }

  const inlineMatch =
    workspace.result?.match &&
    workspace.result.match.resume_id === s.savedId &&
    workspace.result.match.jd_id === targetJob?.id
      ? workspace.result.match
      : null;

  const inlineDiagnosis =
    (workspace.result?.diagnosis && workspace.result.diagnosis.jd_id === targetJob?.id
      ? workspace.result.diagnosis
      : null) ?? sessionDiagnosis;

  const rewriteSuggestions = (inlineDiagnosis?.suggestions || [])
    .map((raw, idx) => ({ raw, idx, parts: splitSuggestion(raw) }))
    .filter((item) => item.parts !== null);

  return (
    <div className="studio-shell resume-editor" data-module="resume">
      {/* Single Compact 44px Studio Toolbar */}
      <header className="studio-toolbar no-print">
        <div className="studio-toolbar-left">
          <nav className="segmented library-nav" aria-label="简历工作区">
            <NavLink to="/resume" end>
              {({ isActive }) =>
                isActive ? (
                  <h1
                    tabIndex={-1}
                    style={{
                      fontFamily: 'inherit',
                      fontSize: 'inherit',
                      fontWeight: 'inherit',
                      margin: 0,
                      lineHeight: 'inherit',
                    }}
                  >
                    编辑简历
                  </h1>
                ) : (
                  <span>编辑简历</span>
                )
              }
            </NavLink>
            <NavLink to="/resume/history" end>
              <span>简历库</span>
            </NavLink>
          </nav>

          <span className="studio-sep" aria-hidden="true" />

          <Badge tone={saved ? 'success' : s.dirty ? 'modified' : 'neutral'}>
            {saved ? '已保存' : s.dirty ? '未保存更改' : '草稿'}
          </Badge>

          <span className="tabular" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
            {parsedSkills.length} 技能 · {nonEmptyExperiences.length} 经历 · 量化 {metricCount}/{nonEmptyExperiences.length || 0}
          </span>

          <span className="studio-sep" aria-hidden="true" />

          <div style={{ display: 'inline-flex', gap: 2 }}>
            <button
              type="button"
              className="icon-btn"
              aria-label="撤销 (⌘Z)"
              title="撤销 (⌘Z)"
              disabled={!canUndo || locked}
              onClick={() => undo()}
            >
              <Icon name="undo" />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="重做 (⌘⇧Z)"
              title="重做 (⌘⇧Z)"
              disabled={!canRedo || locked}
              onClick={() => redo()}
            >
              <Icon name="redo" />
            </button>
          </div>
        </div>

        <div className="studio-toolbar-right">
          <div className="segmented" role="group" aria-label="工作台辅助面板">
            <button
              type="button"
              aria-pressed={dockMode === 'source'}
              onClick={() => setDockMode('source')}
            >
              <Icon name="upload" />
              原文对照
            </button>
            <button
              type="button"
              aria-pressed={dockMode === 'fit'}
              onClick={() => setDockMode('fit')}
            >
              <Icon name="target" />
              岗位匹配
              {liveFit && (
                <span className="tabular" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                  {liveFit.pct}%
                </span>
              )}
            </button>
            <button
              type="button"
              aria-pressed={dockMode === 'ai'}
              onClick={() => setDockMode('ai')}
            >
              <Icon name="diagnosis" />
              AI 润色
            </button>
          </div>

          <div className="segmented" role="group" aria-label="文档排版字体">
            <button
              type="button"
              aria-pressed={paperFont === 'sans'}
              onClick={() => setPaperFont('sans')}
            >
              无衬线
            </button>
            <button
              type="button"
              aria-pressed={paperFont === 'serif'}
              onClick={() => setPaperFont('serif')}
            >
              衬线
            </button>
          </div>

          <Button size="sm" tone="secondary" onClick={() => void copyMarkdown()}>
            <Icon name={copied ? 'check' : 'copy'} />
            {copied ? '已复制' : 'MD'}
          </Button>
          <Button size="sm" tone="secondary" onClick={() => window.print()}>
            <Icon name="printer" />
            PDF
          </Button>
        </div>
      </header>

      {status && (
        <Feedback id="resume-status" error={s.error ? status : undefined} busy={Boolean(s.busy)}>
          {status}
        </Feedback>
      )}

      <div
        id="resume-ai-recovery"
        style={{ display: 'flex', gap: 8, alignItems: 'center' }}
        hidden={s.aiStatus !== 'failed'}
      >
        <Button
          id="resume-ai-retry"
          size="sm"
          tone="secondary"
          disabled={Boolean(s.busy)}
          onClick={() => void c.parse()}
        >
          <Icon name="refresh" />
          重新识别
        </Button>
        <Button id="resume-manual" size="sm" tone="ghost" disabled={Boolean(s.busy)} onClick={c.manual}>
          手动填写
        </Button>
      </div>

      <p
        id="resume-mode"
        className="badge badge-warning"
        data-tone="warn"
        style={{ width: 'fit-content' }}
        hidden={s.parseMock !== true}
      >
        Mock · 演示识别，请自行核对事实
      </p>

      {/* Main Studio Grid */}
      <div className={`studio-grid resume-grid ${dockMode !== 'source' ? 'mode-copilot' : 'mode-source'}`}>
        {/* Left Dock: Source & Import (default on initial load) */}
        {dockMode === 'source' && (
          <section className="studio-source resume-import" aria-labelledby="source-title">
            <div className="resume-source-workspace">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <h2 id="source-title" style={{ fontSize: 14, fontWeight: 600 }}>
                  原文与导入
                </h2>
                <Button
                  id="resume-demo-fill"
                  size="sm"
                  tone="ghost"
                  data-filled={demoFilled}
                  aria-live="polite"
                  disabled={Boolean(s.busy)}
                  onClick={() => {
                    if (
                      s.values.raw_text.trim() &&
                      s.values.raw_text !== demoResume &&
                      !window.confirm('填入示例简历会替换当前原文，是否继续？')
                    )
                      return;
                    c.edit('raw_text', demoResume);
                  }}
                >
                  {demoFilled ? '✓ 已填入示例' : '填入示例'}
                </Button>
              </div>

              <input
                ref={file}
                id="resume-file"
                type="file"
                hidden
                accept=".pdf,.docx,.txt"
                disabled={Boolean(s.busy)}
                onChange={(e) => {
                  uploadDocument(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />

              <button
                id="resume-dropzone"
                type="button"
                className={`dropzone ${dragging ? 'is-dragging' : ''}`}
                disabled={Boolean(s.busy)}
                aria-label="上传文档"
                onClick={() => file.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  uploadDocument(e.dataTransfer.files?.[0]);
                }}
              >
                <Icon name="upload" />
                <span>上传文档</span>
                <span style={{ fontSize: 12, color: 'var(--ink-muted)', fontWeight: 400 }}>
                  PDF / DOCX / TXT
                </span>
              </button>

              {documentError && <Feedback error={documentError} />}

              <ScreenshotImport
                subject="简历"
                busy={Boolean(s.busy)}
                onRecognize={(selected) => c.upload(selected)}
              />

              <div className="field-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <label htmlFor="resume-raw">{imported ? '简历原文' : '粘贴简历文本'}</label>
                  <span id="raw-count" className="tabular" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                    {s.values.raw_text.length.toLocaleString()} / 50,000
                  </span>
                </div>
                <textarea
                  id="resume-raw"
                  aria-describedby="raw-count"
                  rows={8}
                  maxLength={50000}
                  value={s.values.raw_text}
                  readOnly={locked}
                  placeholder="从 Word、PDF 或网页复制简历，粘贴到这里…"
                  onChange={(e) => c.edit('raw_text', e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <Button
                  id="resume-parse"
                  hidden={s.aiStatus === 'failed'}
                  tone={imported ? 'secondary' : 'primary'}
                  disabled={Boolean(s.busy) || !s.values.raw_text.trim()}
                  onClick={() => void c.parse()}
                >
                  <Icon name="diagnosis" />
                  {s.busy === 'parse' ? '识别中…' : imported ? '重新识别原文' : 'AI 识别简历'}
                </Button>

                <details className="resume-secondary-tools" style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                  <summary style={{ cursor: 'pointer', fontWeight: 500 }}>更多选项</summary>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
                    <details id="resume-history" ref={historyDetails}>
                      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>历史简历</summary>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
                        <Link className="btn-link" to="/resume/history">
                          管理全部版本 →
                        </Link>
                        {s.historyError && (
                          <Button
                            size="sm"
                            tone="secondary"
                            disabled={Boolean(s.busy)}
                            onClick={() => void c.refresh(s.offset)}
                          >
                            重试读取历史简历
                          </Button>
                        )}
                        {s.rows.map((row) => (
                          <button
                            type="button"
                            key={row.id}
                            data-resume-id={row.id}
                            className={`master-item ${row.id === s.savedId ? 'is-selected' : ''}`}
                            disabled={Boolean(s.busy)}
                            onClick={() => void load(row.id)}
                          >
                            <span className="master-item-title">{row.name || '未命名简历'}</span>
                            <span className="master-item-sub">
                              {row.education || `${row.skills.length} 项技能`}
                            </span>
                          </button>
                        ))}
                        {!s.rows.length && !s.historyError && (
                          <p style={{ fontSize: 12, color: 'var(--ink-muted)' }}>还没有已保存的历史简历。</p>
                        )}
                        {(s.rows.length === 20 || s.offset > 0) && (
                          <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                            <Button
                              size="sm"
                              tone="secondary"
                              disabled={Boolean(s.busy) || s.offset === 0}
                              onClick={() => void c.refresh(Math.max(0, s.offset - 20))}
                            >
                              较新的简历
                            </Button>
                            <Button
                              size="sm"
                              tone="secondary"
                              disabled={Boolean(s.busy) || s.rows.length < 20}
                              onClick={() => void c.refresh(s.offset + 20)}
                            >
                              更早的简历
                            </Button>
                          </div>
                        )}
                      </div>
                    </details>

                    <details className="resume-draft-tools">
                      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>草稿操作</summary>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                        <Button
                          id="resume-clear-fields"
                          size="sm"
                          tone="danger"
                          disabled={Boolean(s.busy)}
                          onClick={() => {
                            if (window.confirm('清空已解析字段？保留原文，之后可重新识别。'))
                              c.clearFields();
                          }}
                        >
                          清空字段
                        </Button>
                        <Button
                          id="resume-clear-draft"
                          size="sm"
                          tone="danger"
                          disabled={Boolean(s.busy)}
                          onClick={reset}
                        >
                          清空草稿
                        </Button>
                      </div>
                    </details>
                  </div>
                </details>
              </div>
            </div>
          </section>
        )}

        {/* Living Archival Resume Document Canvas */}
        <section className="resume-fields" aria-label="简历文档画布">
          <article className={`doc-sheet ${paperFont === 'serif' ? 'is-serif' : ''}`}>
            {/* Header Block: Name & Education */}
            <header className="doc-header-block">
              <div className="doc-field-row resume-field">
                <label className="sr-only" htmlFor="resume-name">
                  姓名
                </label>
                <input
                  id="resume-name"
                  className="doc-name-input"
                  type="text"
                  maxLength={120}
                  value={s.values.name}
                  readOnly={locked}
                  placeholder="输入你的姓名"
                  onChange={(e) => c.edit('name', e.target.value)}
                />
                {renderFieldCheck('name')}
              </div>
              {renderSuggestionDrawer('name')}

              <div className="doc-field-row resume-field">
                <label className="sr-only" htmlFor="resume-education">
                  教育背景
                </label>
                <textarea
                  id="resume-education"
                  className="doc-edu-input"
                  rows={1}
                  maxLength={2000}
                  value={s.values.education}
                  readOnly={locked}
                  placeholder="学校 · 专业 · 学历 · 就读时间"
                  onChange={(e) => c.edit('education', e.target.value)}
                />
                {renderFieldCheck('education')}
              </div>
              {renderSuggestionDrawer('education')}
            </header>

            {/* Single-Source Interactive Skills Section */}
            <section id="field-skills" className="doc-section resume-field">
              <div className="doc-section-head">
                <h3 className="doc-section-title">专业技能</h3>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  {liveFit && liveFit.total > 0 && (
                    <span className="tabular" style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 500 }}>
                      命中目标岗位 {liveFit.matched.length}/{liveFit.total}
                    </span>
                  )}
                  {renderFieldCheck('skills')}
                </div>
              </div>

              {parsedSkills.length > 0 && (
                <div className="doc-skills-chips" role="list" aria-label="已录入技能">
                  {parsedSkills.map((skill) => {
                    const hit = liveFit?.matchedSet.has(normalizeSkill(skill));
                    return (
                      <span
                        key={skill}
                        role="listitem"
                        className={`skill-chip ${hit ? 'is-matched' : ''}`}
                      >
                        {skill}
                        {!locked && (
                          <button
                            type="button"
                            className="skill-token-remove"
                            aria-label={`移除技能 ${skill}`}
                            onClick={() => removeSkillToken(skill)}
                          >
                            ×
                          </button>
                        )}
                      </span>
                    );
                  })}
                  {!locked && (
                    <input
                      type="text"
                      className="doc-skill-inline-input no-print"
                      aria-label="快捷添加技能"
                      placeholder="+ 添加技能"
                      value={newSkillText}
                      onChange={(e) => setNewSkillText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && newSkillText.trim()) {
                          e.preventDefault();
                          addSkillToken(newSkillText);
                          setNewSkillText('');
                        }
                      }}
                    />
                  )}
                </div>
              )}

              <div className="doc-skill-batch-box doc-skill-add-row no-print">
                <div className="doc-skill-batch-head">
                  <label htmlFor="resume-skills">技能 / 工具（支持逗号或换行批量粘贴）</label>
                  {!locked && /[,，、;；]/.test(s.values.skills) && (
                    <Button
                      size="sm"
                      tone="secondary"
                      onClick={() => {
                        snapshotNow(s.values);
                        const lines = s.values.skills
                          .split(/[\n,，、;；]+/)
                          .map((item) => item.trim())
                          .filter(Boolean)
                          .join('\n');
                        c.edit('skills', lines);
                        document.getElementById('resume-skills')?.focus();
                      }}
                    >
                      拆成多行
                    </Button>
                  )}
                </div>
                <textarea
                  id="resume-skills"
                  className="doc-skills-raw"
                  rows={1}
                  maxLength={5000}
                  value={s.values.skills}
                  readOnly={locked}
                  placeholder="点击此处批量粘贴或编辑技能列表…"
                  onChange={(e) => c.edit('skills', e.target.value)}
                />
              </div>
              {renderSuggestionDrawer('skills')}
            </section>

            {/* Flowing Numbered Experience Section */}
            <section id="field-experience" className="doc-section resume-field">
              <div className="doc-section-head">
                <h3 className="doc-section-title">项目与工作经历</h3>
                {renderFieldCheck('experience')}
              </div>

              <div id="resume-experiences" className="doc-exp-list">
                {s.values.experience.map((value, index) => {
                  const sig = analyzeExperience(value);
                  const hitTerms = liveFit
                    ? liveFit.matched.filter((term) =>
                        value.toLowerCase().includes(normalizeSkill(term)),
                      )
                    : [];
                  return (
                    <div
                      className={`doc-exp-item ${flashIndex === index ? 'is-flash' : ''} ${linkedIndex === index ? 'is-linked' : ''}`}
                      key={index}
                    >
                      <span className="doc-exp-bullet" aria-hidden="true">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <div className="doc-exp-body">
                        <label className="sr-only" htmlFor={`resume-experience-${index}`}>
                          经历 {index + 1}
                        </label>
                        <textarea
                          id={`resume-experience-${index}`}
                          className="doc-exp-textarea"
                          rows={2}
                          placeholder="写下你主导的关键任务、技术方案与可量化的结果…"
                          maxLength={50000}
                          value={value}
                          readOnly={locked}
                          onChange={(e) =>
                            c.edit(
                              'experience',
                              s.values.experience.map((v, i) => (i === index ? e.target.value : v)),
                            )
                          }
                        />
                        <div className="doc-exp-foot no-print">
                          <div className="doc-exp-signals">
                            {value.trim().length > 0 && (
                              <>
                                {!sig.hasAction && <span className="signal-dot">建议以强动词开头</span>}
                                {!sig.hasMetric && <span className="signal-dot">可补充量化指标</span>}
                                {sig.hasAction && sig.hasMetric && (
                                  <span className="signal-dot is-ok">动词与量化齐全</span>
                                )}
                              </>
                            )}
                            {hitTerms.length > 0 && (
                              <span className="signal-dot is-accent">
                                命中 {hitTerms.slice(0, 3).join(' · ')}
                              </span>
                            )}
                          </div>

                          <div className="doc-exp-actions">
                            <button
                              type="button"
                              className="icon-btn"
                              aria-label={`上移经历 ${index + 1}`}
                              title="上移"
                              disabled={locked || index === 0}
                              onClick={() => moveExperience(index, -1)}
                            >
                              <Icon name="arrowUp" />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              aria-label={`下移经历 ${index + 1}`}
                              title="下移"
                              disabled={locked || index === s.values.experience.length - 1}
                              onClick={() => moveExperience(index, 1)}
                            >
                              <Icon name="arrowDown" />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              aria-label={`删除经历 ${index + 1}`}
                              title="删除这段"
                              disabled={locked}
                              onClick={() => {
                                snapshotNow(s.values);
                                pendingFocus.current =
                                  s.values.experience.length === 1
                                    ? 'resume-add-experience'
                                    : `resume-experience-${Math.min(index, s.values.experience.length - 2)}`;
                                c.edit(
                                  'experience',
                                  s.values.experience.filter((_, i) => i !== index),
                                );
                              }}
                            >
                              <Icon name="trash" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {!s.values.experience.length && (
                  <p style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                    暂无经历条目，点击下方按钮开始添加。
                  </p>
                )}
              </div>

              <button
                id="resume-add-experience"
                type="button"
                className="doc-add-btn no-print"
                disabled={locked || s.values.experience.length >= 500}
                onClick={() => {
                  snapshotNow(s.values);
                  pendingFocus.current = `resume-experience-${s.values.experience.length}`;
                  c.edit('experience', [...s.values.experience, '']);
                }}
              >
                <Icon name="plus" />
                添加一段经历
              </button>
              {renderSuggestionDrawer('experience')}
            </section>

            {/* Quiet Document Footer Save Bar */}
            {saved ? (
              <div className="doc-save-bar no-print">
                <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--success)' }}>
                  已保存并设为当前工作版本
                </span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {dockMode === 'source' && (
                    <Button size="sm" tone="secondary" onClick={() => setDockMode('fit')}>
                      <Icon name="target" />
                      在侧栏核对岗位
                    </Button>
                  )}
                  <NextLink id="resume-next" to="/jobs">
                    确认并进入目标岗位
                    <Icon name="arrow" />
                  </NextLink>
                </div>
              </div>
            ) : (
              <div className="doc-save-bar no-print">
                <label className="doc-review-check">
                  <input
                    id="resume-reviewed"
                    type="checkbox"
                    checked={s.reviewed}
                    disabled={Boolean(s.busy)}
                    onChange={(e) => c.review(e.target.checked)}
                  />
                  <span>我已核对以上简历内容，未确认的信息保持空白。</span>
                </label>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Button
                    id="resume-save"
                    size="sm"
                    tone="secondary"
                    disabled={Boolean(s.busy) || !s.reviewed || !s.values.raw_text.trim()}
                    onClick={() => void c.save()}
                  >
                    {s.busy === 'save'
                      ? '保存中…'
                      : s.pendingSave
                        ? '重试确认保存'
                        : '确认并保存'}
                  </Button>
                  <Button
                    id="resume-save-next"
                    size="sm"
                    tone="primary"
                    disabled={Boolean(s.busy) || !s.reviewed || !s.values.raw_text.trim()}
                    onClick={() => void saveAndContinue()}
                  >
                    保存并进入目标岗位
                    <Icon name="arrow" />
                  </Button>
                </div>
              </div>
            )}
          </article>
        </section>

        {/* Right Contextual Copilot Dock: Fit & Evidence OR Inline AI Rewrite */}
        {dockMode !== 'source' && (
          <aside className="studio-dock no-print" aria-label="岗位契合与 AI 协作">
            <div className="field-group">
              <label htmlFor="studio-target-job">对照目标岗位</label>
              <SearchSelect
                id="studio-target-job"
                value={workspace.jdId || ''}
                disabled={!jobsLoaded}
                placeholder={jobsLoaded ? '选择目标岗位' : '载入岗位库…'}
                fallback="岗位库为空，请先录入岗位"
                choices={jobs.map((j) => ({
                  value: j.id,
                  label: j.title,
                  detail: [j.company, j.location].filter(Boolean).join(' · ') || `${j.skills.length} 项技能`,
                }))}
                onChange={(val) => store.updateSelection({ jdId: val || null })}
              />
            </div>

            {copilotError && <Feedback error={copilotError} />}

            {!targetJob ? (
              <div className="empty-state" style={{ padding: '24px 16px' }}>
                <Icon name="target" />
                <h3>选择一个目标岗位</h3>
                <p>选定后，右侧会实时核对关键词契合度并支持一键生成与应用 AI 润色。</p>
                <Link className="btn btn-secondary btn-sm" to="/jobs">
                  浏览岗位库
                </Link>
              </div>
            ) : dockMode === 'fit' ? (
              <>
                {liveFit && (
                  <>
                    <div className="copilot-score-row">
                      <span className="copilot-score-big">{liveFit.pct}%</span>
                      <span className="tabular" style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                        命中 {liveFit.matched.length} / {liveFit.total} 项技能
                      </span>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${liveFit.pct}%` }} />
                    </div>

                    {liveFit.missing.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <span className="section-label">岗位要求但简历尚未体现（点击直接加入）</span>
                        <div className="tag-row">
                          {liveFit.missing.map((skill) => (
                            <button
                              key={skill}
                              type="button"
                              className="skill-chip is-missing is-interactive"
                              disabled={locked}
                              onClick={() => addSkillToken(skill)}
                            >
                              + {skill}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 4 }}>
                  <Button
                    size="sm"
                    tone="primary"
                    disabled={Boolean(copilotBusy) || !s.savedId}
                    onClick={() => void runInlineMatch(false)}
                  >
                    {copilotBusy === 'match' ? '分析中…' : inlineMatch ? '刷新正式匹配' : '运行正式匹配'}
                  </Button>
                  {inlineMatch && (
                    <Button
                      size="sm"
                      tone="secondary"
                      disabled={Boolean(copilotBusy)}
                      onClick={() => void runInlineMatch(true)}
                    >
                      {copilotBusy === 'assess' ? '评估中…' : 'AI 综合评估'}
                    </Button>
                  )}
                </div>

                {!s.savedId && (
                  <p style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    提示：先在左下角保存简历，即可在此运行完整匹配与 DeepSeek 综合评估。
                  </p>
                )}

                {inlineMatch?.ai_assessment && (
                  <div className="copilot-suggestion-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>DeepSeek 综合评估</strong>
                      <Badge tone="accent">{Math.round(inlineMatch.ai_assessment.score)} 分</Badge>
                    </div>
                    <p style={{ color: 'var(--ink-secondary)' }}>{inlineMatch.ai_assessment.summary}</p>
                  </div>
                )}

                {inlineMatch && s.savedId && (
                  <details style={{ fontSize: 12.5 }}>
                    <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--ink-primary)' }}>
                      展开证据核查与面试追问
                    </summary>
                    <div style={{ marginTop: 10 }}>
                      <EvidenceAgent resume_id={s.savedId} jd_id={targetJob.id} />
                    </div>
                  </details>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid var(--border-subtle)' }}>
                  <button type="button" className="btn-link" onClick={() => setDockMode('ai')}>
                    切换到 AI 润色 →
                  </button>
                  <Link className="btn-link" to="/matching">
                    全屏匹配视图
                  </Link>
                </div>
              </>
            ) : (
              /* AI Rewrite Copilot Mode: Inline Diff + Traceability + Fact-Check + Accept / Reject */
              <>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <span className="section-label">边写边审 · 差异润色</span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    {rewriteSuggestions.length > 0 && (
                      <div className="segmented" role="group" aria-label="侧栏差异模式">
                        <button
                          type="button"
                          aria-pressed={copilotDiffMode === 'inline'}
                          onClick={() => setCopilotDiffMode('inline')}
                        >
                          行内红线
                        </button>
                        <button
                          type="button"
                          aria-pressed={copilotDiffMode === 'compare'}
                          onClick={() => setCopilotDiffMode('compare')}
                        >
                          对照
                        </button>
                      </div>
                    )}
                    <Button
                      size="sm"
                      tone="primary"
                      disabled={Boolean(copilotBusy) || !s.savedId}
                      onClick={() => void runInlineDiagnosis()}
                    >
                      <Icon name="diagnosis" />
                      {copilotBusy === 'diagnose'
                        ? '生成中…'
                        : inlineDiagnosis
                          ? '重新生成'
                          : '生成润色建议'}
                    </Button>
                  </div>
                </div>

                {!s.savedId && (
                  <p style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    先保存当前简历后，即可在此生成润色建议并一键应用到画布。
                  </p>
                )}

                {rewriteSuggestions.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {rewriteSuggestions.map(({ idx, parts }) => {
                      const rewrite = naturalRewrite(parts!.suggested);
                      const isApplied = appliedIndices.includes(idx);
                      const isRejected = rejectedIndices.includes(idx);
                      const targetBulletIdx = locateRewriteIndex(s.values.experience, parts!.original);
                      const factMarkers = extractFactMarkers(rewrite);
                      const diffSegs =
                        copilotDiffMode === 'inline' ? computeDiff(parts!.original, rewrite) : [];

                      if (isRejected) {
                        return (
                          <div key={idx} className="copilot-suggestion-card is-rejected">
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                                建议 #{idx + 1} · 已忽略
                              </span>
                              <button
                                type="button"
                                className="btn-link"
                                style={{ fontSize: 12 }}
                                onClick={() => restoreCopilotSuggestion(idx)}
                              >
                                恢复审查
                              </button>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={idx}
                          className={`copilot-suggestion-card ${isApplied ? 'is-applied' : ''}`}
                          onMouseEnter={() => setLinkedIndex(targetBulletIdx >= 0 ? targetBulletIdx : null)}
                          onMouseLeave={() => setLinkedIndex(null)}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ fontWeight: 600, fontSize: 12.5 }}>建议 #{idx + 1}</span>
                              {targetBulletIdx >= 0 && (
                                <button
                                  type="button"
                                  className="copilot-trace-pill"
                                  onClick={() => focusExperienceBullet(targetBulletIdx)}
                                  title="定位到画布中的对应经历"
                                >
                                  关联经历 #{targetBulletIdx + 1}
                                </button>
                              )}
                            </div>
                            {isApplied && <Badge tone="success">已接受</Badge>}
                          </div>

                          {copilotDiffMode === 'inline' ? (
                            <div className="copilot-diff-box" aria-label={`建议 ${idx + 1} 行内差异`}>
                              {diffSegs.map((seg, i) =>
                                seg.type === 'del' ? (
                                  <del key={i} className="diff-del">
                                    {seg.text}
                                  </del>
                                ) : seg.type === 'ins' ? (
                                  <ins key={i} className="diff-ins" style={{ textDecoration: 'none' }}>
                                    {splitByFactMarkers(seg.text).map((chunk, j) =>
                                      chunk.isMarker ? (
                                        <mark key={j} className="diff-marker">
                                          {chunk.text}
                                        </mark>
                                      ) : (
                                        <span key={j}>{chunk.text}</span>
                                      ),
                                    )}
                                  </ins>
                                ) : (
                                  <span key={i}>{seg.text}</span>
                                ),
                              )}
                            </div>
                          ) : (
                            <div className="copilot-diff-box" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                              <p style={{ color: 'var(--ink-muted)', textDecoration: 'line-through', fontSize: 12 }}>
                                {parts!.original}
                              </p>
                              <p style={{ color: 'var(--ink-primary)' }}>
                                {splitByFactMarkers(rewrite).map((chunk, j) =>
                                  chunk.isMarker ? (
                                    <mark key={j} className="diff-marker">
                                      {chunk.text}
                                    </mark>
                                  ) : (
                                    <span key={j}>{chunk.text}</span>
                                  ),
                                )}
                              </p>
                            </div>
                          )}

                          {factMarkers.length > 0 && (
                            <div className="copilot-fact-alert" role="note">
                              <span>
                                事实核查：含 {factMarkers.length} 处待补充占位符（{factMarkers[0]}），应用后请核对真实数据再保存。
                              </span>
                            </div>
                          )}

                          {parts!.reason && (
                            <p className="copilot-reason">
                              <strong style={{ color: 'var(--ink-primary)' }}>证据依据：</strong>
                              {parts!.reason}
                            </p>
                          )}

                          <div className="copilot-actions-row">
                            <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
                              <Button
                                size="sm"
                                tone={isApplied ? 'secondary' : 'primary'}
                                disabled={locked}
                                onClick={() => applyCopilotSuggestion(idx, parts!.original, rewrite)}
                              >
                                <Icon name="check" />
                                {isApplied ? '再次应用' : '接受并应用'}
                              </Button>
                              {isApplied && canUndo && (
                                <Button
                                  size="sm"
                                  tone="ghost"
                                  disabled={locked}
                                  onClick={() => undo()}
                                >
                                  撤销
                                </Button>
                              )}
                            </div>
                            {!isApplied && (
                              <Button
                                size="sm"
                                tone="ghost"
                                disabled={locked}
                                onClick={() => rejectCopilotSuggestion(idx)}
                              >
                                忽略
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  inlineDiagnosis && (
                    <p style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                      暂无经历改写条目，可前往全屏 AI 优化页查看岗位重点建议。
                    </p>
                  )
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
                  <button type="button" className="btn-link" onClick={() => setDockMode('source')}>
                    ← 返回原文对照
                  </button>
                  <Link className="btn-link" to="/diagnosis">
                    全屏红线审查工作台
                  </Link>
                </div>
              </>
            )}
          </aside>
        )}
      </div>

      {/* Undoable Action Toast */}
      {toast && (
        <div className="studio-toast no-print" role="status" aria-live="polite">
          <span>{toast.text}</span>
          {toast.undoable && canUndo && (
            <button
              type="button"
              onClick={() => {
                undo();
                setToast(null);
              }}
            >
              撤销 ⌘Z
            </button>
          )}
        </div>
      )}
    </div>
  );
}
