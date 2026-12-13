/**
 * Vitae Visual & Core Workflow Regression Test Suite
 * Runs in real Chromium via Playwright against the built dist/ bundle with deterministic
 * API fixtures to permanently guard against:
 *   1. Visual aesthetic regressions (cold gray admin UI, lost Warm Rag Paper / Serif craft, dark mode drift, overflow)
 *   2. Core Studio workflow regressions (real SPA flow: Resume load -> Jobs -> Match -> Diagnosis -> Home ->
 *      Resume Studio inline Fit & inline AI diff + traceability + fact-check + Accept/Reject/Undo -> Analytics -> Mobile)
 *
 * Optional: pass `--screenshots <dir>` to capture fresh 2x visual inspection screenshots.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const browserOptions = require('./browser-options.cjs');

const distDir = path.resolve(__dirname, '..', 'dist');
const args = process.argv.slice(2);
const ssIdx = args.indexOf('--screenshots');
const screenshotDir = ssIdx >= 0 && args[ssIdx + 1] ? path.resolve(args[ssIdx + 1]) : null;
if (screenshotDir) fs.mkdirSync(screenshotDir, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
};

const FIXTURE_RESUME = {
  id: 'res_regression_1',
  name: '林知远',
  education: '复旦大学 · 计算机科学与技术 · 工学学士（2017 - 2021）',
  skills: ['TypeScript', 'React', 'Python', 'Go', 'Linux', 'Docker', 'Kubernetes', 'PostgreSQL'],
  experience: [
    '主导文档协作工作台前端架构重构，将首屏渲染耗时从 2.4s 降至 620ms，文档保存成功率提升至 99.96%。',
    '设计并落地语义化设计系统与自动化可访问性检查，覆盖 42 个核心业务组件，减少 38% 样式回归缺陷。',
    '使用 Go 与 PostgreSQL 搭建高可用任务调度网关，支撑日均 180 万次异步作业，P99 延迟稳定在 45ms 以内。',
  ],
  raw_text:
    '林知远\n复旦大学 · 计算机科学与技术 · 工学学士（2017 - 2021）\n技能：TypeScript, React, Python, Go, Linux, Docker, Kubernetes, PostgreSQL\n经历：\n1. 主导文档协作工作台前端架构重构，将首屏渲染耗时从 2.4s 降至 620ms，文档保存成功率提升至 99.96%。\n2. 设计并落地语义化设计系统与自动化可访问性检查，覆盖 42 个核心业务组件，减少 38% 样式回归缺陷。\n3. 使用 Go 与 PostgreSQL 搭建高可用任务调度网关，支撑日均 180 万次异步作业，P99 延迟稳定在 45ms 以内。',
  created_at: '2026-12-13T08:00:00Z',
  updated_at: '2026-12-13T09:30:00Z',
};

const FIXTURE_JOBS = [
  {
    id: 'jd_canonical_1',
    title: 'Graduate Software Engineer, Open Source and Linux, Canonical Ubuntu',
    company: 'Canonical',
    location: 'Remote',
    salary: '',
    skills: ['C++', 'Go', 'Java', 'JavaScript', 'Kubernetes', 'Linux', 'Python'],
    tools: ['C++', 'Go', 'Java', 'JavaScript', 'Kubernetes', 'Linux', 'Python'],
    responsibilities: '',
    requirements: '',
    original_text:
      'Canonical is a leading provider of open source software and operating systems to the global enterprise and technology markets. Our platform, Ubuntu, is very widely used in breakthrough enterprise initiatives such as public cloud, data science, AI, engineering innovation, and IoT.\n\nWe are hiring Graduate Software Engineers across Python, Go, C++, JavaScript, Linux, and Kubernetes engineering teams.',
    jd_text:
      'Canonical is a leading provider of open source software and operating systems to the global enterprise and technology markets.',
    source_type: 'manual',
    source_url: 'https://canonical.com/careers',
    created_at: '2026-09-08T00:00:00Z',
  },
  {
    id: 'jd_canonical_2',
    title: 'Distributed Systems Testing Software Engineer, Python / Go',
    company: 'Canonical',
    location: 'Remote',
    salary: '',
    skills: ['Go', 'Kubernetes', 'Linux', 'Python'],
    tools: ['Go', 'Kubernetes', 'Linux', 'Python'],
    original_text: 'Build distributed reliability testing harnesses in Python and Go on Kubernetes clusters.',
    jd_text: 'Build distributed reliability testing harnesses in Python and Go.',
    source_type: 'manual',
    created_at: '2026-09-08T00:00:00Z',
  },
  {
    id: 'jd_canonical_3',
    title: 'Junior Ubuntu Software Engineer',
    company: 'Canonical',
    location: 'Remote',
    salary: '',
    skills: ['C++', 'Go', 'Linux', 'Python'],
    tools: ['Linux', 'Python'],
    original_text: 'Contribute to Ubuntu desktop and cloud tooling.',
    jd_text: 'Contribute to Ubuntu desktop and cloud tooling.',
    source_type: 'manual',
    created_at: '2026-09-08T00:00:00Z',
  },
  {
    id: 'jd_canonical_4',
    title: 'Junior Linux Kernel Engineer - Ubuntu',
    company: 'Canonical',
    location: 'Remote',
    salary: '',
    skills: ['Git', 'Linux', 'Python'],
    tools: ['Git', 'Linux'],
    original_text: 'Maintain and improve Ubuntu Linux kernel subsystems.',
    jd_text: 'Maintain and improve Ubuntu Linux kernel subsystems.',
    source_type: 'manual',
    created_at: '2026-09-08T00:00:00Z',
  },
];

const FIXTURE_MATCH = {
  id: 'match_reg_1',
  resume_id: FIXTURE_RESUME.id,
  jd_id: FIXTURE_JOBS[0].id,
  score: 57.14,
  keyword_score: 57.14,
  matched_skills: ['Go', 'Kubernetes', 'Linux', 'Python'],
  missing_skills: ['C++', 'Java', 'JavaScript'],
  gap_analysis: [
    '关键词覆盖率：4/7 × 100 = 57.14%。从已确认技能描述识别关键词，技能与工具等权；别名归一化、去重。',
    '缺失关键词共 3 项，详见缺失清单。',
    '仅衡量已确认结构化关键词覆盖，不代表录用概率或实际能力；未启用向量增强。',
  ],
  is_mock: false,
  ai_assessment: null,
};

const FIXTURE_DIAGNOSIS = {
  id: 'diag_reg_1',
  resume_id: FIXTURE_RESUME.id,
  jd_id: FIXTURE_JOBS[0].id,
  summary:
    '简历在 Go、Linux 与容器化方面已有扎实落地；建议突出开源协作、系统级排障与跨团队交付影响，进一步对齐岗位核心诉求。',
  suggestions: [
    '【STAR】原文：使用 Go 与 PostgreSQL 搭建高可用任务调度网关，支撑日均 180 万次异步作业，P99 延迟稳定在 45ms 以内。\n优化：在 Linux 与 Kubernetes 生产环境中使用 Go 与 PostgreSQL 构建分布式任务调度网关，支撑日均 180 万次异步作业，P99 延迟稳定在 45ms 以内，并实现零宕机滚动升级。【待补充：集群节点规模】\n理由：显式点出 Linux/Kubernetes 生产运维上下文，直接响应目标岗位的系统工程诉求。',
    '【STAR】原文：主导文档协作工作台前端架构重构，将首屏渲染耗时从 2.4s 降至 620ms，文档保存成功率提升至 99.96%。\n优化：主导文档协作工作台端到端性能优化与状态架构重构，首屏渲染耗时降低 74%（2.4s → 620ms），核心保存链路成功率提升至 99.96%。\n理由：量化降幅百分比，让技术成果在 3 秒快速浏览中更具说服力。',
    '【提醒】补充系统级排障或开源社区 PR 案例时，请核对真实仓库与指标，避免保留待补充占位符。',
  ],
  is_mock: false,
};

const FIXTURE_ANALYTICS = {
  summary: '已汇总 5 份岗位样本，高频技能集中于 Linux、Go、Python 与 Kubernetes。',
  skills: { Linux: 5, Go: 4, Python: 4, Kubernetes: 3, 'C++': 2 },
  market: {
    sample_size: 5,
    company_count: 1,
    unknown_company_count: 0,
    collected_from: '2026-09-08',
    collected_to: '2026-09-08',
    undated_count: 0,
    source_counts: { real: 5 },
    observations: ['当前岗位样本集中于开源系统与后端工程方向，Linux、Go、Python 为核心高频技能。'],
    skill_frequency: [
      { skill: 'Linux', job_count: 5, share_percent: 100 },
      { skill: 'Go', job_count: 4, share_percent: 80 },
      { skill: 'Python', job_count: 4, share_percent: 80 },
      { skill: 'Kubernetes', job_count: 3, share_percent: 60 },
      { skill: 'C++', job_count: 2, share_percent: 40 },
      { skill: 'Docker', job_count: 1, share_percent: 20 },
      { skill: 'Java', job_count: 1, share_percent: 20 },
      { skill: 'JavaScript', job_count: 1, share_percent: 20 },
    ],
    salary_coverage: {
      comparable_count: 0,
      missing_range_count: 5,
      missing_unit_count: 0,
    },
    salary_groups: [],
    jobs: FIXTURE_JOBS.map((j) => ({
      jd_id: j.id,
      title: j.title,
      company: j.company,
      location: j.location,
      salary: j.salary,
      source_type: 'real',
      source_name: 'Canonical Careers',
      source_url: j.source_url,
      collected_at: '2026-09-08',
      salary_status: 'missing_range',
      skills: j.skills,
    })),
  },
  scope: { excluded_mock_count: 0 },
  is_mock: false,
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const filePath = path.join(distDir, urlPath === '/' ? 'index.html' : urlPath);
      const target =
        fs.existsSync(filePath) && fs.statSync(filePath).isFile()
          ? filePath
          : path.join(distDir, 'index.html');
      const ext = path.extname(target);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(target).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function main() {
  assert.ok(fs.existsSync(path.join(distDir, 'index.html')), 'dist/index.html missing — run npm run build first');
  const { server, baseUrl } = await startStaticServer();
  const browser = await chromium.launch(browserOptions);
  const consoleErrors = [];
  const pageErrors = [];

  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: screenshotDir ? 2 : 1,
    });
    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      localStorage.setItem('vitae_theme', 'light');
    });

    await page.route('**/api/**', async (route) => {
      const url = new URL(route.request().url());
      const method = route.request().method();
      const json = (data, status = 200) =>
        route.fulfill({
          status,
          contentType: 'application/json',
          body: JSON.stringify(data),
        });

      if (url.pathname === '/api/v1/modules') {
        return json({
          modules: {
            resumes: { status: 'ready', mode: 'live' },
            jobs: { status: 'ready', mode: 'live' },
            matching: { status: 'ready', mode: 'live' },
            diagnosis: { status: 'ready', mode: 'live' },
            analytics: { status: 'ready', mode: 'live' },
          },
        });
      }
      if (url.pathname === '/api/v1/health') return json({ status: 'ok', ai: { configured: true, mode: 'live' } });
      if (url.pathname === '/api/v1/ai/settings') return json({ provider: 'deepseek', configured: true, model: 'deepseek-chat' });
      if (url.pathname === '/api/v1/resumes' && method === 'GET') return json([FIXTURE_RESUME]);
      if (url.pathname === `/api/v1/resumes/${FIXTURE_RESUME.id}`) return json(FIXTURE_RESUME);
      if (url.pathname === '/api/v1/jobs' && method === 'GET') return json(FIXTURE_JOBS);
      if (url.pathname.startsWith('/api/v1/jobs/')) {
        const id = url.pathname.split('/').pop();
        return json(FIXTURE_JOBS.find((j) => j.id === id) || FIXTURE_JOBS[0]);
      }
      if (url.pathname === '/api/v1/matches' && method === 'POST') return json(FIXTURE_MATCH);
      if (url.pathname === '/api/v1/diagnoses' && method === 'POST') return json(FIXTURE_DIAGNOSIS);
      if (url.pathname === '/api/v1/analytics') return json(FIXTURE_ANALYTICS);
      return json({});
    });

    const checkNoOverflow = async (label) => {
      const metrics = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
      }));
      assert.ok(
        metrics.scrollW <= metrics.innerW + 1,
        `Horizontal overflow on ${label}: scrollWidth=${metrics.scrollW} > innerWidth=${metrics.innerW}`,
      );
    };

    const navTo = async (href) => {
      await page.locator(`#primary-navigation a[href="#${href}"]`).click();
      await page.waitForTimeout(250);
    };

    // --- 1. LOAD SAVED RESUME VIA RESUME LIBRARY ---
    await page.goto(`${baseUrl}/#/resume/history`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.history-version-list');
    await page.getByRole('button', { name: '编辑简历' }).click();
    await page.waitForSelector('.doc-sheet');
    await checkNoOverflow('resume-source');
    if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, 'v5-resume-source.png') });

    // --- 2. JOBS EDITORIAL READING ROOM -> RUN MATCH ---
    await navTo('/jobs');
    await page.waitForSelector('.job-option');
    await page.locator('.job-option').first().click();
    await page.waitForSelector('.job-reader-title');
    await checkNoOverflow('jobs');
    const jobsAudit = await page.evaluate(() => ({
      titleFont: getComputedStyle(document.querySelector('.job-reader-title')).fontFamily,
      hasReaderHead: Boolean(document.querySelector('.job-reader-head')),
    }));
    assert.match(jobsAudit.titleFont, /Instrument Serif|Noto Serif SC|serif/i, 'Job Reader title must use editorial serif');
    assert.ok(jobsAudit.hasReaderHead, 'Jobs page must render editorial reader header');
    if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, 'v5-jobs.png') });

    // Click Start Match -> lands on /matching
    await page.locator('#jobs-run').click();
    await page.waitForSelector('.match-hero-card');
    await checkNoOverflow('matching');
    if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, 'v5-matching.png') });

    // --- 3. DIAGNOSIS FULL-SCREEN REDLINE WORKBENCH ---
    await page.locator('#matching-optimize').click();
    await page.waitForSelector('.suggestion-reader');
    await checkNoOverflow('diagnosis');
    await page.getByRole('button', { name: '行内红线' }).click();
    await page.waitForSelector('.diff-inline');
    assert.ok((await page.locator('.copilot-fact-alert').count()) >= 1, 'Diagnosis reader must show fact-check alert');
    await page.getByRole('button', { name: '忽略此条' }).click();
    assert.ok(await page.getByRole('button', { name: '恢复此条' }).isVisible(), 'Diagnosis reject toggle must work');
    await page.getByRole('button', { name: '恢复此条' }).click();
    await page.getByRole('button', { name: '分栏对比' }).click();
    if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, 'v5-diagnosis.png') });

    // --- 4. HOME EDITORIAL CAREER DESK (FULL POPULATED DOSSIER) ---
    await navTo('/home');
    await page.waitForSelector('#home-title');
    await page.waitForSelector('.dossier-card');
    await checkNoOverflow('home-desktop');

    const homeTokens = await page.evaluate(() => {
      const htmlStyle = getComputedStyle(document.documentElement);
      const dossierStyle = getComputedStyle(document.querySelector('.dossier-card'));
      const h1Style = getComputedStyle(document.querySelector('#home-title'));
      return {
        canvasBg: htmlStyle.backgroundColor,
        accent: htmlStyle.getPropertyValue('--accent').trim().toUpperCase(),
        paperBg: dossierStyle.backgroundColor,
        h1Font: h1Style.fontFamily,
        h1Size: parseFloat(h1Style.fontSize),
        hasEditorialHero: Boolean(document.querySelector('.home-editorial-hero')),
        hasJourneyStrip: Boolean(document.querySelector('.journey-strip')),
        hasOldBoxGrid: Boolean(document.querySelector('.home-grid')),
      };
    });

    assert.equal(homeTokens.canvasBg, 'rgb(246, 243, 236)', 'Home canvas must be Warm Rag Paper #F6F3EC');
    assert.equal(homeTokens.paperBg, 'rgb(255, 254, 251)', 'Dossier paper must be Warm Archival #FFFEFB');
    assert.equal(homeTokens.accent, '#B34522', 'Brand accent must be Burnished Terracotta #B34522');
    assert.match(homeTokens.h1Font, /Instrument Serif|Noto Serif SC|serif/i, 'Home title must use editorial serif');
    assert.ok(homeTokens.h1Size >= 28, `Home display headline too small: ${homeTokens.h1Size}px`);
    assert.ok(homeTokens.hasEditorialHero && homeTokens.hasJourneyStrip, 'Editorial hero + horizontal journey strip required');
    assert.equal(homeTokens.hasOldBoxGrid, false, 'Old 2x2 boxed dashboard .home-grid must not exist');
    if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, 'v5-home.png') });

    // --- 5. RESUME STUDIO: INLINE FIT + INLINE AI DIFF / TRACEABILITY / FACT-CHECK / ACCEPT / REJECT / UNDO ---
    await navTo('/resume');
    await page.waitForSelector('.doc-sheet');

    // Switch to Inline Fit Dock
    await page.getByRole('button', { name: /岗位匹配/ }).click();
    await page.waitForSelector('.studio-dock');
    await checkNoOverflow('resume-fit');
    if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, 'v5-resume-fit.png') });

    // Switch to Inline AI Rewrite Dock
    await page.getByRole('button', { name: 'AI 润色', exact: true }).click();
    await page.waitForSelector('.copilot-diff-box');
    const inlineAiAudit = await page.evaluate(() => ({
      delCount: document.querySelectorAll('.copilot-diff-box del.diff-del').length,
      insCount: document.querySelectorAll('.copilot-diff-box ins.diff-ins').length,
      tracePills: document.querySelectorAll('.copilot-trace-pill').length,
      factAlerts: document.querySelectorAll('.copilot-fact-alert').length,
      factMarks: document.querySelectorAll('.copilot-diff-box mark.diff-marker').length,
    }));
    assert.ok(inlineAiAudit.delCount > 0 && inlineAiAudit.insCount > 0, 'Inline AI dock must render word-level redline diff');
    assert.ok(inlineAiAudit.tracePills >= 1, 'Inline AI dock must render bullet traceability pills');
    assert.ok(inlineAiAudit.factAlerts >= 1 && inlineAiAudit.factMarks >= 1, 'Inline AI dock must surface fact-check placeholder alerts');

    // Reject & Restore suggestion #2 first
    await page.getByRole('button', { name: '忽略' }).nth(1).click();
    await page.waitForSelector('.copilot-suggestion-card.is-rejected');
    await page.getByRole('button', { name: '恢复审查' }).click();
    assert.equal(await page.locator('.copilot-suggestion-card.is-rejected').count(), 0, 'Restore must bring back rejected suggestion');

    // Accept & Apply suggestion #1 -> verify exact bullet #3 patched -> Undo toast restores exact original
    const origBullet3 = await page.locator('#resume-experience-2').inputValue();
    await page.getByRole('button', { name: '接受并应用' }).first().click();
    await page.waitForSelector('.studio-toast');
    const patchedBullet3 = await page.locator('#resume-experience-2').inputValue();
    assert.notEqual(patchedBullet3, origBullet3, '1-click Accept must patch exact experience bullet on canvas');
    assert.ok(patchedBullet3.includes('Linux 与 Kubernetes'), 'Patched bullet must contain suggested rewrite');
    if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, 'v5-resume-ai.png') });

    // Undo restores exact bullet #3
    await page.getByRole('button', { name: '撤销 ⌘Z' }).click();
    const restoredBullet3 = await page.locator('#resume-experience-2').inputValue();
    assert.equal(restoredBullet3, origBullet3, 'Undo must restore exact original experience bullet');

    // Dark Mode ("Evening Study") check on Resume Studio
    await page.getByRole('button', { name: /深色|夜间|切换主题/ }).click();
    await page.waitForTimeout(320);
    const darkColors = await page.evaluate(() => ({
      theme: document.documentElement.dataset.theme,
      canvasBg: getComputedStyle(document.documentElement).backgroundColor,
      paperBg: getComputedStyle(document.querySelector('.doc-sheet')).backgroundColor,
    }));
    assert.equal(darkColors.theme, 'dark');
    assert.equal(darkColors.canvasBg, 'rgb(20, 18, 16)', 'Dark canvas must be Evening Study Walnut #141210');
    assert.equal(darkColors.paperBg, 'rgb(29, 26, 23)', 'Dark paper must be Warm Walnut #1D1A17');
    if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, 'v5-resume-dark.png') });

    // Switch back to Light mode
    await page.getByRole('button', { name: /浅色|日间|切换主题/ }).click();

    // --- 6. ANALYTICS EDITORIAL MARKET INTELLIGENCE ---
    await navTo('/analytics');
    await page.waitForSelector('.kpi-strip');
    await checkNoOverflow('analytics');
    const analyticsAudit = await page.evaluate(() => ({
      kpiBg: getComputedStyle(document.querySelector('.kpi-strip')).backgroundColor,
      rankRows: document.querySelectorAll('.skill-rank-row').length,
    }));
    assert.equal(analyticsAudit.kpiBg, 'rgba(0, 0, 0, 0)', 'KPI strip must remain borderless/open on warm canvas');
    assert.ok(analyticsAudit.rankRows >= 5, 'Analytics must render ranked skill bars');
    if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, 'v5-analytics.png') });

    // --- 7. MOBILE VIEWPORT (390x844) ---
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#primary-navigation a[href="#/home"]').click();
    await page.waitForTimeout(250);
    await checkNoOverflow('mobile-home');
    if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, 'v5-mobile-home.png') });

    assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors.join('; ')}`);
    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
    console.log(
      'PASS: Vitae Visual & Core Workflow Regression Suite verified (Warm Rag Paper Light & Evening Study Dark, Editorial Serif, Inline Diff/Traceability/Fact-Check/Accept/Reject/Undo, 6 routes desktop + mobile, 0 errors).',
    );
  } catch (err) {
    if (pageErrors.length) console.error('PageErrors:', pageErrors);
    if (consoleErrors.length) console.error('ConsoleErrors:', consoleErrors);
    throw err;
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
