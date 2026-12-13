import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { createApi } from '../core/api';
import type { JD, Resume } from '../core/contracts';
import { useWorkspace } from '../core/WorkspaceContext';
import Icon from './Icon';
import SearchSelect from './SearchSelect';
import { Button } from './ui';

export default function PairSelector({
  onChange,
  mode,
}: {
  onChange?: (key: 'resumeId' | 'jdId', value: string) => void;
  mode?: 'matching' | 'diagnosis';
}) {
  const { state, store } = useWorkspace();
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [jobs, setJobs] = useState<JD[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    const api = createApi({ signal: abort.signal });
    setLoading(true);
    setError('');

    async function rows<T extends { id: string }>(path: string, selected: string | null) {
      const result: T[] = [];
      for (let offset = 0; ; offset += 100) {
        const batch = (await api.request<T[]>(`${path}?limit=100&offset=${offset}`)).data;
        result.push(...batch);
        if (batch.length < 100) break;
      }
      if (selected && !result.some((row) => row.id === selected))
        result.push((await api.request<T>(`${path}/${encodeURIComponent(selected)}`)).data);
      return result;
    }

    Promise.all([
      rows<Resume>('/api/v1/resumes', store.getState().resumeId),
      rows<JD>('/api/v1/jobs', store.getState().jdId),
    ])
      .then(([r, j]) => {
        if (!abort.signal.aborted) {
          setResumes(r);
          setJobs(j);
        }
      })
      .catch((err) => {
        if (!abort.signal.aborted) {
          setError(err instanceof Error ? err.message : '读取简历或岗位列表失败，请重试。');
        }
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });

    return () => abort.abort();
  }, [revision, state.resumeId, state.jdId, store]);

  function select(key: 'resumeId' | 'jdId', value: string) {
    if (onChange) onChange(key, value);
    else store.updateSelection({ [key]: value || null });
  }

  return (
    <section className="pair-bar pair-selector" aria-label="当前分析对象">
      {error ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%' }}>
          <span role="alert" style={{ fontSize: 13, color: 'var(--danger)' }}>
            {error}
          </span>
          <Button size="sm" tone="secondary" onClick={() => setRevision((v) => v + 1)}>
            重试
          </Button>
        </div>
      ) : (
        <>
          <div className="pair-bar-selectors">
            <div className="pair-bar-field">
              <label htmlFor="quick-resume">当前简历</label>
              <SearchSelect
                id="quick-resume"
                value={state.resumeId || ''}
                disabled={loading}
                placeholder={loading ? '读取中…' : '选择已确认简历'}
                fallback="还没有已确认简历"
                choices={resumes.map((r, i) => ({
                  value: r.id,
                  label: `${r.name || '未命名简历'} · 版本 ${i + 1}`,
                  detail: r.education || `${r.skills.length} 项技能`,
                }))}
                onChange={(value) => select('resumeId', value)}
              />
            </div>

            <span className="pair-bar-sep" aria-hidden="true">
              ×
            </span>

            <div className="pair-bar-field">
              <label htmlFor="quick-job">目标岗位</label>
              <SearchSelect
                id="quick-job"
                value={state.jdId || ''}
                disabled={loading}
                placeholder={loading ? '读取中…' : '选择目标岗位'}
                fallback="岗位库为空"
                choices={jobs.map((j) => ({
                  value: j.id,
                  label: j.title,
                  detail: [j.company, j.location].filter(Boolean).join(' · ') || `${j.skills.length} 项技能`,
                  search: [...(j.skills || []), ...(j.tools || []), j.company || '', j.location || ''].join(' '),
                }))}
                onChange={(value) => select('jdId', value)}
              />
              <Link className="btn-link" to="/jobs" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                岗位库
              </Link>
            </div>
          </div>

          {mode && (
            <nav className="segmented" aria-label="分析模式切换">
              <NavLink to="/matching" end>
                匹配与证据
              </NavLink>
              <NavLink to="/diagnosis" end>
                AI 润色
              </NavLink>
            </nav>
          )}
        </>
      )}
    </section>
  );
}

export function AnalysisStart({
  resumeReady,
  jobReady,
  busy,
  action,
  onRun,
  note,
  id,
  emptyTitle,
}: {
  resumeReady: boolean;
  jobReady: boolean;
  busy: boolean;
  action: string;
  onRun: () => void;
  note?: ReactNode;
  id?: string;
  emptyTitle?: string;
}) {
  if (!resumeReady || !jobReady) {
    return (
      <section className="empty-state">
        <Icon name={!resumeReady ? 'resume' : 'jobs'} />
        <h2>{emptyTitle || '先选择简历和目标岗位'}</h2>
        <p>
          {!resumeReady
            ? '导入并核对简历后，即可对照岗位要求开展匹配分析与 AI 润色。'
            : '从岗位库挑选或录入目标岗位，系统会自动核对技能与经历契合度。'}
        </p>
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          {!resumeReady && (
            <Link className="btn button primary btn-primary" to="/resume">
              前往导入简历
              <Icon name="arrow" />
            </Link>
          )}
          {resumeReady && !jobReady && (
            <Link className="btn button primary btn-primary" to="/jobs">
              选择目标岗位
              <Icon name="arrow" />
            </Link>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="empty-state">
      <Icon name="diagnosis" />
      <h2>{emptyTitle || '已选定简历与目标岗位'}</h2>
      {note && <p>{note}</p>}
      <Button id={id} tone="primary" disabled={busy} onClick={onRun}>
        <Icon name="diagnosis" />
        {busy ? '分析中…' : action}
      </Button>
    </section>
  );
}
