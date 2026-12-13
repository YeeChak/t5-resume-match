import { useMemo, useState } from 'react';
import type { ResumeValues } from '../core/controller-types';
import { Button } from './ui';
import Icon from './Icon';

const METRIC_RE = /\d+(?:\.\d+)?\s*(?:%|倍|万|千|亿|ms|s|小时|天|月|人|次|个|条|k|K|M|\+)/;
const ACTION_RE =
  /(?:主导|负责|设计|构建|优化|重构|推动|实现|提升|降低|搭建|开发|完成|落地|led|built|designed|improved|reduced|shipped|architected)/i;

export function analyzeExperience(text: string) {
  const trimmed = text.trim();
  return {
    hasMetric: METRIC_RE.test(trimmed),
    hasAction: ACTION_RE.test(trimmed),
    length: trimmed.length,
  };
}

export function resumeToMarkdown(values: ResumeValues) {
  const skills = values.skills
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const exp = values.experience.map((e) => e.trim()).filter(Boolean);
  const lines = [`# ${values.name.trim() || '未命名简历'}`];
  if (values.education.trim()) {
    lines.push('', '## 教育背景', values.education.trim());
  }
  if (skills.length) {
    lines.push('', '## 专业技能', skills.join(' · '));
  }
  if (exp.length) {
    lines.push('', '## 项目与工作经历', ...exp.map((item) => `- ${item.replace(/\n+/g, '\n  ')}`));
  }
  return lines.join('\n');
}

export default function ResumeSheetPreview({ values }: { values: ResumeValues }) {
  const [style, setStyle] = useState<'modern' | 'editorial'>('modern');
  const [copied, setCopied] = useState(false);

  const skills = useMemo(
    () =>
      values.skills
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean),
    [values.skills],
  );

  const experiences = useMemo(
    () => values.experience.map((e) => e.trim()).filter(Boolean),
    [values.experience],
  );

  const metricsCount = useMemo(
    () => experiences.filter((item) => analyzeExperience(item).hasMetric).length,
    [experiences],
  );

  async function copyMarkdown() {
    try {
      await navigator.clipboard.writeText(resumeToMarkdown(values));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore clipboard denial */
    }
  }

  return (
    <aside className="resume-preview-pane" aria-label="实时简历排版预览">
      <div className="resume-preview-bar no-print">
        <div className="segmented" role="group" aria-label="版式风格">
          <button
            type="button"
            aria-pressed={style === 'modern'}
            onClick={() => setStyle('modern')}
          >
            现代无衬线
          </button>
          <button
            type="button"
            aria-pressed={style === 'editorial'}
            onClick={() => setStyle('editorial')}
          >
            编辑衬线
          </button>
        </div>
        <div className="studio-toolbar-right">
          <Button size="sm" tone="secondary" onClick={() => void copyMarkdown()}>
            <Icon name={copied ? 'check' : 'copy'} />
            {copied ? '已复制 MD' : '复制 Markdown'}
          </Button>
          <Button size="sm" tone="secondary" onClick={() => window.print()}>
            <Icon name="printer" />
            导出 PDF
          </Button>
        </div>
      </div>

      <div className="quality-strip no-print" aria-label="简历信号摘要">
        <div className="quality-signals">
          <span className="quality-metric">
            技能 <strong>{skills.length}</strong>
          </span>
          <span className="quality-metric">
            经历 <strong>{experiences.length}</strong>
          </span>
          <span className="quality-metric">
            含量化指标 <strong>{metricsCount}/{experiences.length}</strong>
          </span>
        </div>
        <span className="helper-text">A4 打印就绪</span>
      </div>

      <article className="resume-sheet" data-style={style}>
        <header className="resume-sheet-header">
          <div className="resume-sheet-name">{values.name.trim() || '候选人姓名'}</div>
          {values.education.trim() ? (
            <div className="resume-sheet-sub">{values.education.trim()}</div>
          ) : (
            <div className="resume-sheet-empty">填写教育背景后将在此显示</div>
          )}
        </header>

        <section className="resume-sheet-section">
          <h3>专业技能 · Skills</h3>
          {skills.length ? (
            <div className="resume-sheet-skills">
              {skills.map((skill, idx) => (
                <span className="resume-sheet-skill" key={`${skill}-${idx}`}>
                  {skill}
                </span>
              ))}
            </div>
          ) : (
            <p className="resume-sheet-empty">在左侧补充技能与工具，将自动按标签排版</p>
          )}
        </section>

        <section className="resume-sheet-section">
          <h3>项目与工作经历 · Experience</h3>
          {experiences.length ? (
            <ul className="resume-sheet-exp">
              {experiences.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="resume-sheet-empty">添加实习、项目或工作经历，实时查看成稿效果</p>
          )}
        </section>
      </article>
    </aside>
  );
}
