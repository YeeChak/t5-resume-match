import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createApi, type Api } from '../core/api';
import type { JD, JDCreate } from '../core/contracts';
import { failureMessage } from '../core/errors';
import { useWorkspace } from '../core/WorkspaceContext';
import {
  applyJobPreview,
  emptyJobDraft,
  jobLabels,
  jobPayload,
  jobDraftDirty,
  type JobField,
} from '../modules/jobs/draft';
import LibraryNav from '../components/LibraryNav';
import ScreenshotImport from '../components/ScreenshotImport';
import { Badge, Button, Feedback } from '../components/ui';
import Icon from '../components/Icon';
import cpp from '../demo/fixtures/job-cpp';
import go from '../demo/fixtures/job-go';
import ml from '../demo/fixtures/job-ml';

const groups: { name: string; fields: JobField[] }[] = [
  {
    name: '基本信息',
    fields: [
      'title',
      'company',
      'source_url',
      'location',
      'salary',
      'education_requirement',
      'experience_requirement',
    ],
  },
  { name: '职责与要求', fields: ['responsibilities', 'requirements', 'preferred_qualifications'] },
  { name: '技能与工具', fields: ['skills', 'tools'] },
];

const multiline = new Set<JobField>([
  'responsibilities',
  'requirements',
  'preferred_qualifications',
]);

export default function JobCreatePage() {
  const { store, jobDraft, jobLibrary } = useWorkspace();
  const navigate = useNavigate();
  const [draft, setDraft] = useState(() => structuredClone(jobDraft.current || emptyJobDraft()));
  const [tab, setTab] = useState(0);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [invalid, setInvalid] = useState<JobField | null>(null);
  const [imageKey, setImageKey] = useState(0);

  useEffect(() => {
    if (invalid) document.getElementById(`jobs-${invalid}`)?.focus();
  }, [invalid, error]);

  const fail = (field: JobField, message: string): never => {
    setTab(groups.findIndex((group) => group.fields.includes(field)));
    setInvalid(field);
    throw Error(message);
  };

  const documentPicker = useRef<HTMLInputElement>(null);
  const api = useRef<Api | null>(null);
  const alive = useRef(false);
  const locked = useRef(false);

  useEffect(() => {
    const abort = new AbortController();
    api.current = createApi({ signal: abort.signal });
    alive.current = true;
    return () => {
      alive.current = false;
      abort.abort();
    };
  }, []);

  useEffect(() => {
    jobDraft.current = draft;
  }, [draft, jobDraft]);

  const dirty = jobDraftDirty(draft);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const edit = (key: JobField, value: string) => {
    if (invalid) {
      setError('');
      setInvalid(null);
    }
    setDraft((previous) => ({
      ...previous,
      values: { ...previous.values, [key]: value },
      protectedFields:
        key === 'jd_text'
          ? previous.protectedFields
          : [...new Set([...previous.protectedFields, key])],
    }));
  };

  async function task(kind: string, work: () => Promise<void>) {
    if (locked.current || !api.current) return;
    locked.current = true;
    setBusy(kind);
    setError('');
    setInvalid(null);
    setNotice('');
    try {
      await work();
    } catch (err) {
      if (alive.current) setError(failureMessage(err));
    } finally {
      locked.current = false;
      if (alive.current) setBusy('');
    }
  }

  const recognize = (file?: File) =>
    task('recognize', async () => {
      let body: FormData | { raw_text: string };
      if (file) {
        body = new FormData();
        body.append('file', file);
      } else {
        if (!draft.values.jd_text.trim()) throw Error('请先粘贴岗位原文或导入文档。');
        body = { raw_text: draft.values.jd_text };
      }
      const response = await api.current!.request<JDCreate>(
        file ? '/api/v1/jobs/upload-preview' : '/api/v1/jobs/preview',
        { method: 'POST', body },
      );
      if (!alive.current) return;
      if (response.isMock) throw Error('本次返回演示数据，未作为真实识别结果填入。');
      setDraft((previous) =>
        applyJobPreview(
          { ...previous, synthetic: file ? false : previous.synthetic },
          response.data,
        ),
      );
      setNotice('已识别为可编辑草稿。手动填写过的字段保持不变，可逐项采用本次建议。');
      if (window.matchMedia?.('(max-width: 1000px)').matches)
        requestAnimationFrame(() => document.getElementById('jobs-title')?.focus());
    });

  const importDocument = (file?: File) =>
    task('document', async () => {
      if (!file) return;
      if (!/\.(pdf|docx|txt)$/i.test(file.name) || !file.size || file.size > 10 * 1024 * 1024)
        throw Error('请选择 PDF、DOCX 或 TXT 文档，文件须非空且不超过 10 MB。');
      const body = new FormData();
      body.append('file', file);
      const response = await api.current!.request<{ raw_text: string }>(
        '/api/v1/jobs/extract-text',
        { method: 'POST', body },
      );
      if (!alive.current) return;
      setDraft((previous) => ({
        ...previous,
        synthetic: false,
        values: { ...previous.values, jd_text: response.data.raw_text },
      }));
      setNotice('已导入文档原文。点击“用 AI 识别岗位”即可提取字段。');
    });

  const save = () =>
    task('save', async () => {
      if (!draft.values.title.trim()) fail('title', '请填写岗位名称。');
      const url = draft.values.source_url.trim();
      if (url) {
        try {
          const parsed = new URL(url);
          if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password)
            throw Error('invalid');
        } catch {
          fail('source_url', '岗位链接请填写不含账号密码的 http:// 或 https:// 地址。');
        }
      }
      const payload = jobPayload(draft);
      if (!payload.jd_text.trim()) throw Error('请先提供岗位原文或填写任职要求。');
      const snapshot = JSON.stringify(payload);
      let id = draft.savedSnapshot === snapshot ? draft.savedId : null;
      if (!id) {
        const created = await api.current!.createJob(payload);
        if (!alive.current) return;
        id = created.data.id;
        setDraft((previous) => ({ ...previous, savedId: id, savedSnapshot: snapshot }));
      }
      const saved = await api.current!.request<JD>('/api/v1/jobs/' + encodeURIComponent(id));
      if (!alive.current) return;
      if (jobLibrary.current) {
        jobLibrary.current = {
          ...jobLibrary.current,
          jobs: [
            saved.data,
            ...jobLibrary.current.jobs.filter((row) => row.id !== saved.data.id),
          ],
        };
      }
      store.updateSelection({ jdId: saved.data.id });
      jobDraft.current = null;
      navigate('/jobs');
    });

  return (
    <div className="job-create-page" style={{ display: 'flex', flexDirection: 'column', gap: 18 }} data-module="jobs-create">
      <LibraryNav kind="jobs" editing={Boolean(draft.sourceRecord)}>
        粘贴招聘原文、导入文档或上传截图，核对结构化字段后保存到岗位库。
      </LibraryNav>

      <Feedback id="job-create-status" error={invalid ? '' : error} busy={Boolean(busy)}>
        {busy === 'recognize'
          ? '正在识别岗位要求…'
          : busy === 'document'
            ? '正在读取文档原文…'
            : busy === 'save'
              ? '正在保存岗位…'
              : notice}
      </Feedback>

      <div className="resume-grid is-source-mode">
        <section className="resume-source-workspace" aria-labelledby="job-source-title">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <h2 id="job-source-title" style={{ fontFamily: 'var(--font-display)', fontSize: 22 }}>
              岗位原文
            </h2>
            <Button
              size="sm"
              tone="secondary"
              disabled={Boolean(busy)}
              onClick={() => documentPicker.current?.click()}
            >
              <Icon name="upload" />
              导入文档
            </Button>
          </div>

          <input
            hidden
            ref={documentPicker}
            aria-label="导入岗位文档"
            type="file"
            accept=".pdf,.docx,.txt"
            disabled={Boolean(busy)}
            onChange={(e) => {
              void importDocument(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          <div className="field-group">
            <label className="sr-only" htmlFor="jobs-text">
              岗位原文（保留备查）
            </label>
            <textarea
              id="jobs-text"
              value={draft.values.jd_text}
              maxLength={50000}
              rows={9}
              readOnly={Boolean(busy)}
              placeholder="在这里粘贴岗位介绍、职责和任职要求…"
              onChange={(e) => edit('jd_text', e.target.value)}
            />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <span className="tabular" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                {draft.values.jd_text.length.toLocaleString()} / 50,000 字符 · PDF / DOCX / TXT
              </span>
              <Button
                size="sm"
                tone="secondary"
                disabled={Boolean(busy) || !draft.values.jd_text.trim()}
                onClick={() => void recognize()}
              >
                <Icon name="diagnosis" />
                用 AI 识别岗位
              </Button>
            </div>
          </div>

          <ScreenshotImport
            key={imageKey}
            subject="岗位"
            busy={Boolean(busy)}
            onRecognize={recognize}
          />

          <details style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 500 }}>使用合成示例</summary>
            <p style={{ fontSize: 12, color: 'var(--ink-muted)', margin: '6px 0 8px' }}>
              只填入原文，识别与保存均需主动发起。
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {[cpp, go, ml].map((sample) => (
                <Button
                  key={sample.id}
                  size="sm"
                  tone="secondary"
                  id={`jobs-demo-${sample.id}`}
                  disabled={Boolean(busy)}
                  onClick={() => {
                    if (dirty && !window.confirm('填入示例会替换当前草稿，是否继续？')) return;
                    setDraft({
                      ...emptyJobDraft(),
                      synthetic: true,
                      values: {
                        ...emptyJobDraft().values,
                        title: sample.title,
                        jd_text: sample.text,
                      },
                    });
                    setImageKey((k) => k + 1);
                    setError('');
                    setNotice(`已填入合成示例：${sample.title}`);
                  }}
                >
                  {sample.title}
                </Button>
              ))}
            </div>
          </details>
        </section>

        <form
          className="detail-sheet"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 24 }}>确认岗位内容</h2>
            <Badge tone={draft.synthetic ? 'warn' : dirty ? 'accent' : 'neutral'}>
              {draft.synthetic
                ? '合成演示'
                : dirty
                  ? '草稿未保存'
                  : draft.savedId
                    ? '已保存'
                    : '可直接填写'}
            </Badge>
          </div>

          <div className="segmented" role="tablist" aria-label="岗位字段分组" style={{ width: 'fit-content' }}>
            {groups.map((group, index) => (
              <button
                key={group.name}
                type="button"
                role="tab"
                id={`job-editor-tab-${index}`}
                aria-controls="job-editor-fields"
                aria-selected={index === tab}
                tabIndex={index === tab ? 0 : -1}
                onKeyDown={(event) => {
                  const next = {
                    ArrowRight: (index + 1) % groups.length,
                    ArrowLeft: (index - 1 + groups.length) % groups.length,
                    Home: 0,
                    End: groups.length - 1,
                  }[event.key];
                  if (typeof next !== 'number') return;
                  event.preventDefault();
                  setTab(next);
                  document.getElementById(`job-editor-tab-${next}`)?.focus();
                }}
                onClick={() => setTab(index)}
              >
                {group.name}{' '}
                <span className="tabular" style={{ opacity: 0.65, fontSize: 12 }} aria-hidden="true">
                  {group.fields.filter((key) => draft.values[key].trim()).length}/
                  {group.fields.length}
                </span>
              </button>
            ))}
          </div>

          <div
            id="job-editor-fields"
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
            role="tabpanel"
            aria-labelledby={`job-editor-tab-${tab}`}
          >
            {groups[tab].fields.map((key) => (
              <div className="field-group" key={key} data-field={key}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <label htmlFor={`jobs-${key}`}>
                    {jobLabels[key]}
                    {key === 'title' && (
                      <span style={{ marginLeft: 6, fontSize: 11.5, color: 'var(--accent)' }} aria-hidden="true">
                        必填
                      </span>
                    )}
                  </label>
                  {draft.protectedFields.includes(key) && !draft.sourceRecord && (
                    <Badge tone="neutral">已手动编辑</Badge>
                  )}
                </div>

                {multiline.has(key) ? (
                  <textarea
                    id={`jobs-${key}`}
                    aria-invalid={invalid === key}
                    aria-describedby={invalid === key ? 'job-field-error' : undefined}
                    rows={5}
                    maxLength={12000}
                    value={draft.values[key]}
                    readOnly={Boolean(busy)}
                    onChange={(e) => edit(key, e.target.value)}
                  />
                ) : (
                  <input
                    id={`jobs-${key}`}
                    type="text"
                    aria-required={key === 'title'}
                    aria-invalid={invalid === key}
                    aria-describedby={invalid === key ? 'job-field-error' : undefined}
                    maxLength={
                      key === 'skills' || key === 'tools'
                        ? 50000
                        : key === 'source_url' || key === 'salary'
                          ? 2000
                          : 200
                    }
                    placeholder={key === 'source_url' ? 'https://…' : undefined}
                    value={draft.values[key]}
                    readOnly={Boolean(busy)}
                    onChange={(e) => edit(key, e.target.value)}
                  />
                )}

                {invalid === key && (
                  <p className="feedback err" id="job-field-error" role="alert" data-error="true">
                    {error}
                  </p>
                )}

                {draft.candidate &&
                  draft.protectedFields.includes(key) &&
                  draft.candidate[key] !== draft.values[key] && (
                    <div
                      style={{
                        padding: '10px 14px',
                        borderRadius: 10,
                        background: 'var(--accent-soft)',
                        border: '1px solid var(--accent-border)',
                        fontSize: 13,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                        <strong style={{ color: 'var(--accent)' }}>AI 识别建议</strong>
                        <Button
                          size="sm"
                          tone="primary"
                          disabled={Boolean(busy)}
                          onClick={() =>
                            setDraft((previous) => ({
                              ...previous,
                              values: { ...previous.values, [key]: previous.candidate![key] },
                            }))
                          }
                        >
                          采用建议
                        </Button>
                      </div>
                      <p>{draft.candidate[key] || '（空）'}</p>
                    </div>
                  )}
              </div>
            ))}
          </div>

          <footer
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              paddingTop: 16,
              borderTop: '1px solid var(--border-hairline)',
            }}
          >
            <Button
              tone="ghost"
              disabled={Boolean(busy)}
              onClick={() => {
                if (dirty && !window.confirm('清空当前岗位草稿？')) return;
                setDraft(emptyJobDraft());
                setImageKey((k) => k + 1);
                setError('');
                setNotice('');
              }}
            >
              清空草稿
            </Button>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button tone="secondary" disabled={Boolean(busy)} onClick={() => navigate('/jobs')}>
                返回岗位库
              </Button>
              <Button id="jobs-save" type="submit" tone="primary" disabled={Boolean(busy)}>
                {busy === 'save' ? '保存中…' : draft.sourceRecord ? '保存新版本并选中' : '保存并选中'}
              </Button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
}
