import { useEffect, useRef, useState } from 'react';
import { createApi } from '../core/api';
import type { Pair } from '../core/contracts';
import { Badge, Button } from './ui';
import Icon from './Icon';

const tools = {
  audit: '核对结果与归因',
  lookup: '查找原词',
  expand: '扩展检索',
  practice: '生成追问',
  revise: '拟定修改任务',
};

const methods = {
  direct: '经历原词或别名',
  lexical: '相关词项',
  hybrid: '词项与向量',
  dense: '向量相似',
};

interface Report {
  findings: {
    skill: string;
    covered: boolean;
    method: keyof typeof methods | null;
    evidence: string | null;
    action: string;
  }[];
  trace: { tool: keyof typeof tools; source: 'model' | 'local'; focus: number[]; hits: number }[];
  notices: string[];
  total: number;
  model_calls: number;
}

function download(report: Report, done: number[], goal: string) {
  const title = goal === 'revision' ? '修改清单' : '面试追问';
  const lines = report.findings.map((item, i) =>
    [
      (done.includes(i) ? '[x] ' : '[ ] ') + item.skill,
      item.action,
      item.evidence ? '候选片段（需核实）　' + item.evidence : '未找到项目证据',
    ].join('\n'),
  );
  const url = URL.createObjectURL(
    new Blob(['\uFEFF', [title, ...report.notices, ...lines].join('\n\n')], {
      type: 'text/plain;charset=utf-8',
    }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Vitae-' + title + '.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function EvidenceAgent({ resume_id, jd_id }: Pair) {
  const [useModel, setUseModel] = useState(false);
  const [report, setReport] = useState<Report>();
  const [goal, setGoal] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<number[]>([]);
  const [excluded, setExcluded] = useState<string[]>([]);
  const current = useRef<AbortController | null>(null);

  useEffect(() => () => current.current?.abort(), []);

  async function run(next: string, exclude: string[] = []) {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    setError('');
    try {
      const { data } = await createApi({ timeoutMs: 90000 }).request<Report>('/api/v1/agent/runs', {
        method: 'POST',
        body: { resume_id, jd_id, goal: next, use_model: useModel, exclude },
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setGoal(next);
        setExcluded(exclude);
        setReport(data);
        setDone([]);
      }
    } catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e.message : '未能生成任务，请重试。');
    } finally {
      if (current.current === controller) {
        current.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <section
      className="evidence-agent evidence-workbench"
      id="evidence-agent"
      tabIndex={-1}
      aria-label="求职助手"
    >
      <div className="evidence-head" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, fontWeight: 500 }}>求职助手</h2>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12.5,
                color: 'var(--ink-secondary)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={useModel}
                disabled={busy}
                onChange={(e) => setUseModel(e.target.checked)}
              />
              启用模型规划
            </label>
          </div>
          <p aria-live="polite" style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
            {useModel
              ? '诊断模型会收到任务类型、技能编号、命中状态和步骤记录，最多请求 3 次，可能产生费用。'
              : '仅在本机检索已确认的项目经历。修改清单优先检查未命中项，面试练习优先检查已命中项。'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Button
            size="sm"
            tone={goal === 'revision' ? 'primary' : 'secondary'}
            disabled={busy}
            onClick={() => void run('revision')}
          >
            生成修改清单
          </Button>
          <Button
            size="sm"
            tone={goal === 'interview' ? 'primary' : 'secondary'}
            disabled={busy}
            onClick={() => void run('interview')}
          >
            练习面试追问
          </Button>
          {busy && (
            <Button
              size="sm"
              tone="ghost"
              onClick={() => {
                current.current?.abort();
                current.current = null;
                setBusy(false);
                setError('已停止等待，已发出的请求可能仍在执行。');
              }}
            >
              停止等待
            </Button>
          )}
        </div>
      </div>

      <div
        role="status"
        className={!busy && !error ? 'sr-only' : `feedback ${error ? 'err' : 'info'}`}
        data-error={Boolean(error)}
        data-state={error ? 'error' : busy ? 'busy' : 'neutral'}
      >
        {busy ? '正在核对项目证据并安排下一步…' : error || (report ? '已完成分析' : '')}
      </div>

      {report && (
        <>
          {report.notices.map((n) => (
            <p className="feedback info" key={n}>
              {n}
            </p>
          ))}

          {!report.findings.length && (
            <p style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
              没有可核对的任务，请检查简历中的项目经历和岗位要求。
            </p>
          )}

          {!!report.findings.length && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: 14, fontWeight: 600 }} className="tabular">
                  {goal === 'revision' ? '修改清单' : '面试追问'} · 已完成 {done.length}/
                  {report.findings.length}
                </h3>
                <Button size="sm" tone="secondary" onClick={() => download(report, done, goal)}>
                  <Icon name="download" />
                  导出清单与证据
                </Button>
              </div>

              <div className="meter-bar" aria-hidden="true">
                <div
                  className="meter-bar-fill"
                  style={{
                    width: `${(done.length / report.findings.length) * 100}%`,
                    background: 'var(--success)',
                  }}
                />
              </div>
              <progress
                className="sr-only"
                aria-label="任务完成进度"
                value={done.length}
                max={report.findings.length}
              />

              <p style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                本次选取 {report.findings.length}/{report.total}{' '}
                项。相似片段需自行核实，不改变匹配分。排除片段后会重新规划整份清单。
              </p>

              <ol className="evidence-card-list" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {report.findings.map((f, i) => {
                  const checked = done.includes(i);
                  return (
                    <li
                      className="evidence-item"
                      data-done={checked}
                      key={i}
                      style={{ opacity: checked ? 0.65 : 1 }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontWeight: 600, color: 'var(--ink-primary)' }}>
                          <input
                            type="checkbox"
                            disabled={busy}
                            checked={checked}
                            onChange={(e) =>
                              setDone(
                                e.target.checked ? [...done, i] : done.filter((id) => id !== i),
                              )
                            }
                          />
                          <span>{f.skill}</span>
                        </label>
                        <Badge tone={f.covered ? 'success' : 'warn'}>
                          {f.covered ? '技能已命中' : '技能未命中'}
                        </Badge>
                      </div>

                      {f.method && (
                        <blockquote style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <Badge tone="accent">{methods[f.method]}</Badge>
                            {f.evidence && excluded.length < 10 && (
                              <Button
                                size="sm"
                                tone="ghost"
                                disabled={busy}
                                onClick={() => void run(goal, [...excluded, f.evidence!])}
                              >
                                排除此片段并重试
                              </Button>
                            )}
                          </div>
                          <p className="evidence-quote">{f.evidence}</p>
                        </blockquote>
                      )}

                      <p style={{ fontSize: 13.5, color: 'var(--ink-primary)', lineHeight: 1.65 }}>
                        {f.action}
                      </p>
                    </li>
                  );
                })}
              </ol>

              <details style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                <summary style={{ cursor: 'pointer', fontWeight: 500 }}>
                  查看执行记录 · {report.trace.length} 步 · {report.model_calls} 次模型请求尝试
                </summary>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                  {report.trace.map((step, idx) => (
                    <Badge key={idx} tone={step.source === 'model' ? 'accent' : 'neutral'}>
                      {idx + 1}. {tools[step.tool]} · {step.source === 'model' ? '模型规划' : '本地规划'} · 命中{' '}
                      {step.hits}
                    </Badge>
                  ))}
                </div>
              </details>
            </>
          )}
        </>
      )}
    </section>
  );
}
