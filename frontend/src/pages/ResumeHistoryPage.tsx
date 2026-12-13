import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../components/Icon';
import { Badge, Button, Chips, Feedback, NextLink } from '../components/ui';
import LibraryNav from '../components/LibraryNav';
import { createApi } from '../core/api';
import type { Resume } from '../core/contracts';
import type { ResumeState } from '../core/controller-types';
import { useWorkspace } from '../core/WorkspaceContext';
import { connectResume } from '../modules/resume/controller';

const PAGE_SIZE = 12;

export default function ResumeHistoryPage() {
  const { store, state, draft } = useWorkspace();
  const navigate = useNavigate();
  const [rows, setRows] = useState<Resume[]>([]);
  const [offset, setOffset] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [busy, setBusy] = useState('loading');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);
  const versionList = useRef<HTMLDivElement>(null);
  const scope = useRef<AbortController | null>(null);
  const operation = useRef(false);
  const previewPanel = useRef<HTMLElement>(null);

  async function refresh(nextOffset = offset) {
    if (!scope.current || scope.current.signal.aborted) return;
    const signal = scope.current.signal;
    const api = createApi({ signal });
    const { data } = await api.request<Resume[]>(
      `/api/v1/resumes?order=desc&limit=${PAGE_SIZE + 1}&offset=${nextOffset}`,
    );
    if (signal.aborted) return;
    if (!data.length && nextOffset > 0) return refresh(Math.max(0, nextOffset - PAGE_SIZE));
    setRows(data.slice(0, PAGE_SIZE));
    setHasNext(data.length > PAGE_SIZE);
    setOffset(nextOffset);
  }

  async function run(kind: string, action: () => Promise<void>) {
    if (operation.current) return;
    const signal = scope.current!.signal;
    operation.current = true;
    setBusy(kind);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (failure) {
      if (!signal.aborted)
        setError(failure instanceof Error ? failure.message : '操作未完成，请重试。');
    } finally {
      if (!signal.aborted) {
        operation.current = false;
        setBusy('');
      }
    }
  }

  useEffect(() => {
    const abort = new AbortController();
    scope.current = abort;
    void run('loading', () => refresh(0));
    return () => {
      abort.abort();
      operation.current = false;
    };
  }, []);

  async function open(row: Resume) {
    await run('opening', async () => {
      const signal = scope.current!.signal;
      let latest: ResumeState | undefined;
      const controller = connectResume(
        { ...store, api: createApi({ signal }), signal },
        (value) => {
          latest = value;
        },
        draft.current,
      );
      try {
        const result = await controller.load(row.id);
        if (result?.requiresConfirmation) {
          if (!window.confirm('打开这份简历会替换当前未保存修改，是否继续？')) return;
          await controller.load(row.id, true);
        }
        if (signal.aborted) return;
        if (latest?.error) throw Error(latest.error);
        draft.current = controller.getDraft();
        navigate('/resume');
      } finally {
        controller.dispose();
      }
    });
  }

  async function remove(row?: Resume) {
    const message = row
      ? `删除「${row.name || '未命名简历'}」？相关匹配与诊断记录也会删除。未保存的编辑会保留为草稿。`
      : '清空全部历史简历？所有分页中的简历及相关匹配、诊断记录都会删除。未保存的编辑会保留为草稿。';
    if (!window.confirm(message)) return;
    await run('deleting', async () => {
      const signal = scope.current!.signal;
      const { data } = await createApi({ signal }).request<{ deleted_count: number }>(
        '/api/v1/resumes' + (row ? '/' + encodeURIComponent(row.id) : ''),
        { method: 'DELETE' },
      );
      if (signal.aborted) return;
      store.invalidateResume(row?.id);
      const deleted = (id: string | null | undefined) => Boolean(id && (!row || row.id === id));
      const current = store.getState();
      if (deleted(current.resumeId)) store.updateSelection({ resumeId: null, result: null });
      else if (
        deleted(current.result?.match?.resume_id) ||
        deleted(current.result?.diagnosis?.resume_id)
      )
        store.updateSelection({ result: null });
      if (
        draft.current &&
        (deleted(draft.current.savedId) || deleted(draft.current.pendingSave?.id))
      ) {
        draft.current = { ...draft.current, savedId: null, savedSnapshot: null, pendingSave: null };
      }
      setRows((previous) => (row ? previous.filter((item) => item.id !== row.id) : []));
      setNotice(row ? '简历及关联记录已删除。' : `已清空 ${data.deleted_count} 份历史简历。`);
      await refresh(row ? offset : 0);
    });
  }

  const visibleRows = rows.filter((row) =>
    [row.name, row.education, ...row.skills, ...row.experience, row.raw_text]
      .join(' ')
      .toLocaleLowerCase()
      .includes(query.trim().toLocaleLowerCase()),
  );
  const preview = visibleRows.find((row) => row.id === previewId) || visibleRows[0];

  useEffect(() => {
    if (previewPanel.current) previewPanel.current.scrollTop = 0;
  }, [preview?.id, showSource]);

  useEffect(() => {
    if (versionList.current) versionList.current.scrollTop = 0;
  }, [offset, query]);

  function selectVersion(id: string) {
    setPreviewId(id);
    if (window.matchMedia?.('(max-width: 800px)').matches) {
      previewPanel.current?.focus({ preventScroll: true });
      previewPanel.current?.scrollIntoView({ block: 'start' });
    }
  }

  return (
    <div className="history-page" style={{ display: 'flex', flexDirection: 'column', gap: 18 }} data-module="resume-history">
      <LibraryNav
        kind="resume"
        actions={
          <>
            <Button
              size="sm"
              tone="secondary"
              disabled={Boolean(busy)}
              onClick={() => void run('loading', () => refresh())}
            >
              <Icon name="refresh" />
              刷新列表
            </Button>
            <Button
              size="sm"
              tone="danger"
              disabled={Boolean(busy) || (!rows.length && !offset)}
              onClick={() => void remove()}
            >
              <Icon name="trash" />
              清空全部
            </Button>
          </>
        }
      >
        按保存时间从新到旧排列，选择一个版本查看纸面摘要、对比原文或重新打开编辑。
      </LibraryNav>

      <Feedback error={error} busy={Boolean(busy)}>
        {busy === 'loading'
          ? '正在读取简历档案…'
          : busy === 'opening'
            ? '正在打开简历…'
            : busy === 'deleting'
              ? '正在删除简历及关联记录…'
              : notice}
      </Feedback>

      {error && (
        <div>
          <Button
            tone="secondary"
            disabled={Boolean(busy)}
            onClick={() => void run('loading', () => refresh())}
          >
            重试读取
          </Button>
        </div>
      )}

      {!rows.length && !busy && !error && (
        <section className="empty-state">
          <Icon name="history" />
          <h2>还没有保存的简历</h2>
          <p>导入并确认保存后，可在这里管理全部简历版本。</p>
          <NextLink to="/resume">创建我的简历</NextLink>
        </section>
      )}

      {rows.length > 0 && (
        <div className="history-browser">
          <section className="master-rail" aria-label="简历版本列表">
            <input
              type="search"
              aria-label="筛选简历版本"
              placeholder="搜索姓名、教育、技能或关键词…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />

            <div
              ref={versionList}
              style={{ maxHeight: 'calc(100vh - 280px)', overflowY: 'auto', paddingRight: 4 }}
            >
              <ul className="master-list history-version-list">
                {visibleRows.map((row) => {
                  const isActive = preview?.id === row.id;
                  const isCurrent = row.id === state.resumeId;
                  return (
                    <li key={row.id}>
                      <div
                        className={`master-item ${isActive ? 'is-selected' : ''}`}
                        data-selected={isActive}
                        title={row.id}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <button
                            type="button"
                            aria-pressed={isActive}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              textAlign: 'left',
                              padding: 0,
                              font: 'inherit',
                              fontWeight: 600,
                              color: 'var(--ink-primary)',
                            }}
                            onClick={() => selectVersion(row.id)}
                          >
                            {row.name || '未命名简历'}
                          </button>
                          {isCurrent && <Badge tone="accent">当前使用</Badge>}
                        </div>
                        <div className="master-item-sub">
                          <span>
                            {row.education || '教育背景待补充'} · {row.skills.length} 项技能 ·{' '}
                            {row.experience.length} 段经历
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                          <Button
                            size="sm"
                            tone="ghost"
                            disabled={Boolean(busy)}
                            onClick={() => void open(row)}
                          >
                            打开简历 →
                          </Button>
                          <Button
                            size="sm"
                            tone="danger"
                            disabled={Boolean(busy)}
                            aria-label={`删除简历 ${row.name || '未命名简历'}`}
                            onClick={() => void remove(row)}
                          >
                            删除
                          </Button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {!visibleRows.length && (
                <p className="jump-empty">没有匹配 “{query.trim()}” 的简历版本</p>
              )}
            </div>

            {(offset > 0 || hasNext) && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingTop: 10,
                  borderTop: '1px solid var(--border-hairline)',
                }}
              >
                <Button
                  size="sm"
                  tone="secondary"
                  disabled={Boolean(busy) || offset === 0}
                  onClick={() => void run('loading', () => refresh(Math.max(0, offset - PAGE_SIZE)))}
                >
                  上一页
                </Button>
                <span className="tabular history-list-count" style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                  第 {Math.floor(offset / PAGE_SIZE) + 1} 页
                </span>
                <Button
                  size="sm"
                  tone="secondary"
                  disabled={Boolean(busy) || !hasNext}
                  onClick={() => void run('loading', () => refresh(offset + PAGE_SIZE))}
                >
                  下一页 →
                </Button>
              </div>
            )}
          </section>

          <aside
            className="detail-sheet"
            id="resume-preview"
            aria-label="版本预览"
            ref={previewPanel}
            tabIndex={0}
          >
            <div className="detail-sheet-head">
              <div>
                <span className="section-label">版本预览</span>
                <h2>{preview ? preview.name || '未命名简历' : '版本预览'}</h2>
                {preview && (
                  <p className="tabular" style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>
                    版本 ID …{preview.id.slice(-8)} ·{' '}
                    {preview.id === state.resumeId ? '当前使用' : '已保存'}
                  </p>
                )}
              </div>
              {preview && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <Button
                    size="sm"
                    tone="secondary"
                    aria-pressed={showSource}
                    onClick={() => setShowSource(!showSource)}
                  >
                    {showSource ? '查看摘要' : '查看原文'}
                  </Button>
                  <Button
                    size="sm"
                    tone="primary"
                    disabled={Boolean(busy)}
                    onClick={() => void open(preview)}
                  >
                    编辑简历
                  </Button>
                </div>
              )}
            </div>

            {preview ? (
              <>
                {showSource ? (
                  <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <h3 className="doc-section-kicker">简历原文</h3>
                    <p className="detail-prose">{preview.raw_text || '这个版本未保存原文。'}</p>
                  </section>
                ) : (
                  <>
                    <section style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <h3 className="doc-section-kicker">教育背景</h3>
                      <p className="detail-prose">{preview.education || '教育背景待补充'}</p>
                    </section>
                    <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <h3 className="doc-section-kicker">技能摘要</h3>
                      {preview.skills.length ? (
                        <Chips values={preview.skills} />
                      ) : (
                        <p style={{ fontSize: 13, color: 'var(--ink-muted)' }}>尚未填写技能</p>
                      )}
                    </section>
                    <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <h3 className="doc-section-kicker">重点经历</h3>
                      {preview.experience.length ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                          {preview.experience.map((text, i) => (
                            <div
                              key={i}
                              style={{
                                paddingLeft: 14,
                                borderLeft: '2px solid var(--border-subtle)',
                              }}
                            >
                              <span
                                className="tabular"
                                style={{
                                  fontFamily: 'var(--font-mono)',
                                  fontSize: 11,
                                  color: 'var(--ink-muted)',
                                }}
                              >
                                经历 {String(i + 1).padStart(2, '0')}
                              </span>
                              <p className="detail-prose">{text}</p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p style={{ fontSize: 13, color: 'var(--ink-muted)' }}>尚未填写经历</p>
                      )}
                    </section>
                  </>
                )}

                <footer
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    paddingTop: 14,
                    borderTop: '1px solid var(--border-hairline)',
                  }}
                >
                  <Button
                    size="sm"
                    tone="ghost"
                    onClick={() => {
                      const selected = versionList.current?.querySelector<HTMLButtonElement>(
                        '[aria-pressed="true"]',
                      );
                      selected?.focus();
                      selected?.scrollIntoView({ block: 'center' });
                    }}
                  >
                    返回列表
                  </Button>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Button
                      size="sm"
                      tone="danger"
                      disabled={Boolean(busy)}
                      onClick={() => void remove(preview)}
                    >
                      删除此版本
                    </Button>
                    <Button
                      size="sm"
                      tone="primary"
                      disabled={Boolean(busy)}
                      onClick={() => void open(preview)}
                    >
                      打开简历 →
                    </Button>
                  </div>
                </footer>
              </>
            ) : (
              <p style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
                在左侧选择一个简历版本即可查看完整摘要与原文。
              </p>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
