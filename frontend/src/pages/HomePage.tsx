import ProgressDial from '../components/ProgressDial';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { createApi } from '../core/api';
import { analyticsTopics } from '../core/analytics-navigation';
import type { JD, Resume } from '../core/contracts';
import { useWorkspace } from '../core/WorkspaceContext';
import { completedSteps, nextStep, steps } from '../core/state';
import Icon from '../components/Icon';
import { NextLink } from '../components/ui';

export default function HomePage() {
  const { state, draft } = useWorkspace();
  const active = nextStep(state);
  const complete = completedSteps(state);
  const step = steps[Math.min(active, 3)];
  const [names, setNames] = useState({ resume: '', job: '' });
  useEffect(() => {
    const abort = new AbortController();
    const api = createApi({ signal: abort.signal });
    Promise.all([
      state.resumeId
        ? api
            .request<Resume>('/api/v1/resumes/' + encodeURIComponent(state.resumeId))
            .then((r) => r.data.name || '已确认简历')
        : Promise.resolve(''),
      state.jdId
        ? api
            .request<JD>('/api/v1/jobs/' + encodeURIComponent(state.jdId))
            .then((r) => r.data.title)
        : Promise.resolve(''),
    ])
      .then(([resume, job]) => {
        if (!abort.signal.aborted) setNames({ resume, job });
      })
      .catch(() => {
        if (!abort.signal.aborted)
          setNames({
            resume: state.resumeId ? '已选择的确认版本' : '',
            job: state.jdId ? '已选择的目标岗位' : '',
          });
      });
    return () => abort.abort();
  }, [state.resumeId, state.jdId]);
  const ctas = [
    draft.current?.values.raw_text ? '继续核对简历' : '从导入简历开始',
    '继续选择目标岗位',
    '查看匹配分析',
    '针对岗位优化简历',
    '查看建议并核实修改',
  ];
  const hasDraft = Boolean(draft.current?.values.raw_text);
  const headlines = [
    hasDraft ? '继续整理你的简历' : '导入并确认简历',
    '选择目标岗位',
    '查看岗位匹配结果',
    '优化简历内容',
    '核对建议，完善简历',
  ];
  const descriptions = [
    hasDraft
      ? '草稿还在。核对原文和经历，确认后即可选择岗位。'
      : '上传文件或粘贴简历原文，核对关键信息后即可开始岗位匹配。',
    '从岗位库选择目标，或粘贴一份新的招聘要求。',
    '对照简历和岗位要求，查看关键词命中情况和需要补充的技能。',
    '结合匹配结果，逐条查看经历描述和关键词建议。',
    '对照原文检查每一条建议，只采用符合真实经历的修改。',
  ];
  const done = complete.filter(Boolean).length;
  return (
    <div className="home-page" data-module="home">
      <header className="home-heading">
        <h1 id="home-title" tabIndex={-1}>
          求职工作台
        </h1>
        <time>
          {new Intl.DateTimeFormat('zh-CN', {
            month: 'long',
            day: 'numeric',
            weekday: 'long',
          }).format(new Date())}
        </time>
      </header>
      <div className="home-task">
        <section className="home-hero" aria-labelledby="next-title">
          <ProgressDial completed={complete} />
          <div className="hero-copy">
            <p className="hero-greeting">
              {active === 4 ? '核对建议' : '下一步'} <span aria-hidden="true">/</span> {step.title}
            </p>
            <h2 id="next-title">{headlines[active]}</h2>
            <p>{descriptions[active]}</p>
            <div className="inline-actions">
              <NextLink id="home-next" to={step.path}>
                {ctas[active]} <Icon name="arrow" />
              </NextLink>
              <Link to={active === 0 ? '/jobs' : '/resume'} className="hero-secondary">
                {active === 0 ? '选择目标岗位' : '查看简历'}
              </Link>
            </div>
          </div>
        </section>
        <section className="home-progress" aria-labelledby="progress-title">
          <header>
            <h2 id="progress-title">当前进度</h2>
            <span>{done} / 4 已完成</span>
          </header>
          <ol className="workflow-steps">
            {steps.map((item, i) => (
              <li
                key={item.path}
                data-state={complete[i] ? 'complete' : i === active ? 'current' : 'pending'}
              >
                <Link to={item.path} aria-current={i === active ? 'step' : undefined}>
                  <span className="step-number">{complete[i] ? <Icon name="check" /> : i + 1}</span>
                  <span>
                    <strong>{['确认简历', '选择岗位', '查看匹配', 'AI 优化'][i]}</strong>
                    <small>
                      {complete[i]
                        ? [
                            '已确认',
                            '已选择',
                            state.result?.match?.is_mock ? '已查看演示' : '已生成分析',
                            state.result?.diagnosis?.is_mock ? '已生成演示建议' : '已生成建议',
                          ][i]
                        : ['上传或编辑', '设定目标', '尚未分析', '生成建议'][i]}
                    </small>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <section className="home-materials" aria-labelledby="home-materials-title">
        <h2 id="home-materials-title" className="materials-heading">
          申请材料
        </h2>
        <div className="home-material-row">
          <span className="material-icon">
            <Icon name="resume" />
          </span>
          <div>
            <h2>
              {names.resume ||
                (state.resumeId
                  ? '正在读取…'
                  : draft.current?.values.raw_text
                    ? '有待核对的简历草稿'
                    : '尚未确认简历')}
            </h2>
            <p>
              {state.resumeId ? '已确认，可用于岗位分析。' : '支持 PDF、DOCX、TXT 或直接粘贴原文。'}
            </p>
          </div>
          <div className="material-actions">
            <Link className="button secondary accent" to="/resume">
              {state.resumeId ? '查看确认版本' : hasDraft ? '继续编辑' : '上传简历'}{' '}
              <Icon name="arrow" />
            </Link>
            <Link className="button secondary" to="/resume/history">
              历史简历
            </Link>
          </div>
        </div>
        <div className="home-material-row">
          <span className="material-icon">
            <Icon name="jobs" />
          </span>
          <div>
            <h2>{names.job || (state.jdId ? '正在读取…' : '尚未选择目标岗位')}</h2>
            <p>
              {state.result?.match
                ? state.result.match.is_mock
                  ? 'Mock · 本次匹配为演示结果，不提供真实评分。'
                  : `当前匹配度 ${state.result.match.score}% · ${state.result.match.missing_skills.length} 项技能尚未在简历中体现。`
                : '选择准备申请的岗位。'}
            </p>
          </div>
          <div className="material-actions">
            <Link className="button secondary accent" to="/jobs">
              {state.jdId ? '查看或更换目标' : '选择岗位'} <Icon name="arrow" />
            </Link>
            <Link className="button secondary" to="/analytics?tab=jobs">
              浏览岗位样本
            </Link>
          </div>
        </div>
      </section>
      <aside className="home-insight">
        <div className="section-heading">
          <div>
            <h2>市场洞察</h2>
          </div>
          <Link className="insight-overview" to="/analytics">
            查看洞察 <Icon name="arrow" />
          </Link>
        </div>
        <div className="insight-links">
          {analyticsTopics.map((topic) => (
            <Link key={topic.id} to={`/analytics?tab=${topic.id}`}>
              <span className="material-icon">
                <Icon name={topic.icon} />
              </span>
              <span>
                <strong>{topic.label}</strong>
                <small>{topic.description}</small>
              </span>
              <Icon name="arrow" />
            </Link>
          ))}
        </div>
      </aside>
    </div>
  );
}
