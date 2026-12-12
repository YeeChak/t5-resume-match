import { useId } from 'react';
import type { SkillFrequency, SalaryGroup } from '../../core/contracts';
const currencies: Record<string, string> = {
  CNY: '人民币',
  USD: '美元',
  EUR: '欧元',
  GBP: '英镑',
  HKD: '港币',
  JPY: '日元',
};
export const salaryLabel = (group: SalaryGroup) =>
  `${currencies[group.currency] || group.currency}${({ hour: '时薪', day: '日薪', month: '月薪', year: '年薪' } as Record<string, string>)[group.period] || ` / ${group.period}`}`;
const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format;
export function SkillColumns({ rows }: { rows: SkillFrequency[] }) {
  const gradient = useId();
  const shown = rows.slice(0, 6);
  const ceiling = Math.max(4, Math.ceil(Math.max(0, ...shown.map((row) => row.job_count)) / 4) * 4);
  return (
    <div className="skill-chart-layout">
      <svg
        viewBox="0 0 370 230"
        className="skill-column-chart"
        role="img"
        aria-label="热门技能岗位数量柱状图"
      >
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#80adff" />
            <stop offset="1" stopColor="#d3e4ff" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((tick) => (
          <g key={tick}>
            <line x1="35" x2="363" y1={190 - tick * 40} y2={190 - tick * 40} stroke="#e7effb" />
            <text x="27" y={194 - tick * 40} textAnchor="end">
              {(ceiling * tick) / 4}
            </text>
          </g>
        ))}
        {shown.map((row, index) => {
          const x = 43 + index * (320 / shown.length);
          const height = (row.job_count / ceiling) * 160;
          const width = Math.min(33, 240 / shown.length);
          return (
            <g key={row.skill}>
              <title>
                {row.skill}：{row.job_count} 条岗位，占 {row.share_percent}%
              </title>
              <rect
                x={x}
                y={190 - height}
                width={width}
                height={height}
                rx="2"
                fill={`url(#${gradient})`}
              />
              <text x={x + width / 2} y={182 - height} textAnchor="middle">
                {row.job_count}
              </text>
              <text x={x + width / 2} y="211" textAnchor="middle">
                {row.skill.length > 7 ? row.skill.slice(0, 6) + '…' : row.skill}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="skill-ranking">
        <h3>热门技能 TOP {Math.min(5, rows.length)}</h3>
        <ol>
          {rows.slice(0, 5).map((row, index) => (
            <li key={row.skill}>
              <span>{index + 1}</span>
              <strong>{row.skill}</strong>
              <small>{row.job_count}</small>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
export function SkillChart({
  rows,
  selected,
  onSelect,
}: {
  rows: SkillFrequency[];
  selected: string | null;
  onSelect: (skill: string) => void;
}) {
  return (
    <ul id="analytics-skills" className="analytics-skill-list" aria-label="热门技能岗位覆盖率">
      {rows.slice(0, 10).map((row, index) => (
        <li key={row.skill}>
          <button
            type="button"
            aria-pressed={selected === row.skill}
            onClick={() => onSelect(row.skill)}
          >
            <span className="skill-position">{String(index + 1).padStart(2, '0')}</span>
            <span className="skill-bar-content">
              <span className="analytics-bar-label">
                <strong>{row.skill}</strong>
                <span>
                  {row.job_count} 条 · {row.share_percent}%
                </span>
              </span>
              <span className="analytics-bar-track" aria-hidden="true">
                <span className="analytics-bar-fill" style={{ width: `${row.share_percent}%` }} />
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
export function SalaryHistogram({ group }: { group: SalaryGroup }) {
  const gradient = useId();
  const midpoints = group.ranges.map((row) => row.lower / 2 + row.upper / 2);
  const maximum = Math.max(1, ...midpoints);
  const magnitude = 10 ** Math.floor(Math.log10(maximum / 6));
  const step = Math.ceil(maximum / 6 / magnitude) * magnitude;
  const counts = Array.from({ length: 6 }, () => 0);
  for (const value of midpoints) counts[Math.min(5, Math.floor(value / step))]++;
  const ceiling = Math.max(2, Math.ceil(Math.max(0, ...counts) / 2) * 2);
  const compact = (value: number) => (value >= 1000 ? `${number(value / 1000)}千` : number(value));
  return (
    <svg
      viewBox="0 0 420 180"
      className="salary-histogram"
      role="img"
      aria-label={`${salaryLabel(group)}分布，${group.sample_size}个岗位，按招聘薪资范围的中间值归类`}
    >
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#367bff" />
          <stop offset="1" stopColor="#d3e4ff" />
        </linearGradient>
      </defs>
      {[0, 1, 2].map((tick) => (
        <g key={tick}>
          <line x1="24" x2="415" y1={140 - tick * 55} y2={140 - tick * 55} stroke="#e7effb" />
          <text x="19" y={144 - tick * 55} textAnchor="end">
            {number((ceiling * tick) / 2)}
          </text>
        </g>
      ))}
      {counts.map((count, index) => (
        <g key={index}>
          <title>
            {number(index * step)}–{number((index + 1) * step)}{' '}
            {currencies[group.currency] || group.currency}：{count} 个岗位（按薪资范围的中间值归类）
          </title>
          <rect
            x={35 + index * 64}
            y={140 - (count / ceiling) * 110}
            width="40"
            height={(count / ceiling) * 110}
            rx="3"
            fill={`url(#${gradient})`}
          />
          <text x={55 + index * 64} y={133 - (count / ceiling) * 110} textAnchor="middle">
            {count}
          </text>
          <text x={55 + index * 64} y="160" textAnchor="middle">
            {compact(index * step)}–{compact((index + 1) * step)}
          </text>
        </g>
      ))}
    </svg>
  );
}
