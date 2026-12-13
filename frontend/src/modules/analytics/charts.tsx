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
  `${currencies[group.currency] || group.currency}${
    ({ hour: '时薪', day: '日薪', month: '月薪', year: '年薪' } as Record<string, string>)[
      group.period
    ] || ` / ${group.period}`
  }`;

const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format;

export function SkillColumns({
  rows,
  ownedSkills,
}: {
  rows: SkillFrequency[];
  ownedSkills?: Set<string>;
}) {
  const shown = rows.slice(0, 6);
  const ceiling = Math.max(4, Math.ceil(Math.max(0, ...shown.map((row) => row.job_count)) / 4) * 4);
  return (
    <div style={{ width: '100%' }}>
      <svg
        viewBox="0 0 380 232"
        style={{ width: '100%', height: 'auto', display: 'block' }}
        role="img"
        aria-label="热门技能岗位数量柱状图"
      >
        {[0, 1, 2, 3, 4].map((tick) => (
          <g key={tick}>
            <line
              x1="36"
              x2="368"
              y1={190 - tick * 40}
              y2={190 - tick * 40}
              stroke="var(--border-hairline)"
              strokeDasharray={tick === 0 ? undefined : '3 3'}
            />
            <text
              x="28"
              y={194 - tick * 40}
              textAnchor="end"
              fill="var(--ink-muted)"
              fontSize="10.5"
              fontFamily="var(--font-mono)"
            >
              {(ceiling * tick) / 4}
            </text>
          </g>
        ))}
        {shown.map((row, index) => {
          const slot = 326 / Math.max(1, shown.length);
          const width = Math.min(34, slot * 0.56);
          const x = 44 + index * slot + (slot - width) / 2;
          const height = (row.job_count / ceiling) * 160;
          const isOwned = ownedSkills?.has(row.skill.normalize('NFKC').trim().toLocaleLowerCase());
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
                rx="6"
                fill={isOwned ? 'var(--accent)' : 'var(--ink-primary)'}
                fillOpacity={isOwned ? 0.92 : 0.72}
              />
              <text
                x={x + width / 2}
                y={182 - height}
                textAnchor="middle"
                fill="var(--ink-primary)"
                fontSize="11"
                fontFamily="var(--font-mono)"
              >
                {row.job_count}
              </text>
              <text
                x={x + width / 2}
                y="212"
                textAnchor="middle"
                fill="var(--ink-secondary)"
                fontSize="11"
              >
                {row.skill.length > 8 ? row.skill.slice(0, 7) + '…' : row.skill}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function SkillChart({
  rows,
  selected,
  ownedSkills,
  onSelect,
}: {
  rows: SkillFrequency[];
  selected: string | null;
  ownedSkills?: Set<string>;
  onSelect: (skill: string) => void;
}) {
  return (
    <ul id="analytics-skills" className="skill-rank-list" aria-label="热门技能岗位覆盖率">
      {rows.slice(0, 10).map((row, index) => {
        const isOwned = ownedSkills?.has(row.skill.normalize('NFKC').trim().toLocaleLowerCase());
        return (
          <li key={row.skill}>
            <button
              type="button"
              className={`skill-rank-btn ${selected === row.skill ? 'is-active' : ''}`}
              aria-pressed={selected === row.skill}
              onClick={() => onSelect(row.skill)}
            >
              <div className="skill-rank-meta">
                <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--ink-muted)' }}>
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <strong style={{ fontWeight: 600, color: isOwned ? 'var(--accent)' : 'var(--ink-primary)' }}>
                    {row.skill}
                  </strong>
                </span>
                <span className="tabular" style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink-muted)' }}>
                  {row.job_count} 条 · {row.share_percent}%
                </span>
              </div>
              <div className="skill-rank-bar" aria-hidden="true">
                <div
                  className={`skill-rank-fill ${isOwned ? 'is-owned' : ''}`}
                  style={{ width: `${row.share_percent}%` }}
                />
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function SalaryHistogram({ group }: { group: SalaryGroup }) {
  const midpoints = group.ranges.map((row) => row.lower / 2 + row.upper / 2);
  const maximum = Math.max(1, ...midpoints);
  const magnitude = 10 ** Math.floor(Math.log10(maximum / 6));
  const step = Math.ceil(maximum / 6 / magnitude) * magnitude;
  const counts = Array.from({ length: 6 }, () => 0);
  for (const value of midpoints) {
    counts[Math.min(5, Math.floor(value / step))] += 1;
  }
  const ceiling = Math.max(4, Math.ceil(Math.max(...counts) / 4) * 4);
  const label = salaryLabel(group);

  return (
    <svg
      viewBox="0 0 384 228"
      style={{ width: '100%', height: 'auto', display: 'block' }}
      role="img"
      aria-label={`${label}分布柱状图，共 ${group.sample_size} 个岗位`}
    >
      {[0, 1, 2, 3, 4].map((tick) => (
        <g key={tick}>
          <line
            x1="34"
            x2="374"
            y1={182 - tick * 38}
            y2={182 - tick * 38}
            stroke="var(--border-hairline)"
            strokeDasharray={tick === 0 ? undefined : '3 3'}
          />
          <text
            x="26"
            y={186 - tick * 38}
            textAnchor="end"
            fill="var(--ink-muted)"
            fontSize="10.5"
            fontFamily="var(--font-mono)"
          >
            {(ceiling * tick) / 4}
          </text>
        </g>
      ))}
      {counts.map((count, index) => {
        const x = 44 + index * 54;
        const height = (count / ceiling) * 152;
        const lower = index * step;
        const upper = (index + 1) * step;
        return (
          <g key={index}>
            <title>
              {number(lower)} - {number(upper)}：{count} 个岗位
            </title>
            <rect
              x={x}
              y={182 - height}
              width="34"
              height={height}
              rx="6"
              fill="var(--accent)"
              fillOpacity="0.86"
            />
            {count > 0 && (
              <text
                x={x + 17}
                y={175 - height}
                textAnchor="middle"
                fill="var(--ink-primary)"
                fontSize="11"
                fontFamily="var(--font-mono)"
              >
                {count}
              </text>
            )}
            <text
              x={x + 17}
              y="204"
              textAnchor="middle"
              fill="var(--ink-secondary)"
              fontSize="10.5"
              fontFamily="var(--font-mono)"
            >
              {number(lower)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
