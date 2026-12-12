import { useState, type ReactNode } from 'react';
import type { MarketJob } from '../../core/contracts';
import { Button, Chips, SafeSource } from '../../components/ui';
export const sources: Record<string, string> = {
  real: '真实采样',
  course: '历史样本',
  synthetic: '合成演示',
  unknown: '来源暂未提供',
};
export function Table({ headers, rows }: { headers: string[]; rows: ReactNode[][] }) {
  return (
    <div
      className="analytics-table-scroll"
      tabIndex={0}
      role="region"
      aria-label={headers.join('、')}
    >
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th scope="col" key={h}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const PAGE_SIZE = 25;
export function SourceTable({
  jobs,
  skill,
  clear,
}: {
  jobs: MarketJob[];
  skill: string | null;
  clear: () => void;
}) {
  const [page, setPage] = useState(0);
  const pages = Math.ceil(jobs.length / PAGE_SIZE);
  const active = Math.max(0, Math.min(page, pages - 1));
  const visible = jobs.slice(active * PAGE_SIZE, (active + 1) * PAGE_SIZE);
  return (
    <details className="analytics-details" open>
      <summary>
        {skill ? `${skill} · ${jobs.length} 条相关岗位` : `共 ${jobs.length} 条岗位来源`}
      </summary>
      {skill && <Button onClick={clear}>清除技能筛选</Button>}
      <Table
        headers={['岗位 / 雇主', '已确认或解析的技能', '来源与采集日期', '薪资状态']}
        rows={visible.map((job) => [
          <>
            <strong>{job.title}</strong>
            <small>{job.company || '雇主未知'}</small>
          </>,
          <Chips values={job.skills} empty="未识别 / 未确认" />,
          <>
            <span>{sources[job.source_type] || job.source_type}</span>
            {job.source_url && (
              <SafeSource url={job.source_url}>{job.source_name || '查看来源'}</SafeSource>
            )}
            <small>{job.collected_at || '采集日期未知'}</small>
          </>,
          <>
            {
              {
                comparable: '已进入对应分组',
                missing_range: '暂未提供完整区间',
                missing_unit: '暂未提供薪资单位',
              }[job.salary_status]
            }
            {job.salary && <small>{job.salary}</small>}
          </>,
        ])}
      />
      {pages > 1 && (
        <nav className="inline-actions" aria-label="岗位样本分页">
          <Button disabled={!active} onClick={() => setPage(active - 1)}>
            上一页
          </Button>
          <span aria-live="polite">
            第 {active + 1} / {pages} 页
          </span>
          <Button disabled={active + 1 >= pages} onClick={() => setPage(active + 1)}>
            下一页
          </Button>
        </nav>
      )}
    </details>
  );
}
