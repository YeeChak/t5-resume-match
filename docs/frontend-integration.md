# 前端开发与接入

前端使用 React 19、TypeScript 严格模式、Vite 8 和 React Router。生产环境由 FastAPI 同源提供 `frontend/dist`；开发环境用 Vite 代理现有 API。后端业务接口、数据库、匹配算法与 AI Prompt 不因本次迁移改变。

## 运行

开发机需要 Node.js 22+、npm 和项目 Python 环境。首次运行 `start.ps1` 时自动安装并构建缺失的前端产物；源码更新后运行 `start.ps1 -RebuildFrontend`。Windows 便携版用户无需 Node.js。

```powershell
npm --prefix frontend ci
npm --prefix frontend run build
# 终端一：仓库根目录
uv run --locked python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
# 终端二：前端热更新
npm --prefix frontend run dev
```

Vite 默认将 `/api`、`/health`、`/ready`、`/demo` 代理到 `http://127.0.0.1:8000`；可在前端开发环境中用 `T5_API_PROXY_TARGET` 更换目标。生产构建只包含静态文件，后端只挂载 `dist/assets`；未构建时根页面返回 503 和构建提示。

## 页面与状态

| 路由 | 页面职责 |
| --- | --- |
| `/#/` | 首页工作台，根据当前状态展示下一步、四步进度、简历与岗位上下文 |
| `/#/resume` | 导入、识别、受保护字段核对、保存后重读、历史选择 |
| `/#/resume/history` | 简历库，预览、选择、编辑和删除已保存版本 |
| `/#/jobs` | 岗位库，搜索、选中、查看详情、进入分析 |
| `/#/jobs/new` | 文档、截图、手动录入和创建新版本 |
| `/#/matching` | 关键词分数、命中与缺失项、综合评估 |
| `/#/diagnosis` | 证据、修改建议和人工核实 |
| `/#/analytics` | 来源筛选、外部同步、技能与分组薪资统计 |

旧 `#resume` 等入口在首次加载时归一到新路由。导航由 React Router 管理，浏览器前进/后退可用。市场洞察位于辅助导航，不打断简历到优化的主流程。

`WorkspaceProvider` 管理当前选择、结果和页面间草稿；路由离开时保留简历草稿，清理订阅并取消请求。草稿与当前选择仅在内存中保存，刷新后通过服务端历史重新选择，不向浏览器持久存储写入简历原文。切换组合时只复用与两个输入 ID 都一致且未过期的分析结果；请求取消与序号检查阻止旧结果覆盖新状态。

## 代码边界

- `src/App.tsx`：路由、导航、服务状态、页面错误边界。
- `src/pages/`：React 页面；`src/components/ui.tsx`：公共控件、反馈与空状态。
- `src/core/contracts.ts`、`api.ts`：API 类型与统一客户端，保留 JSON、multipart、Mock 标识及结构化错误。普通请求 45 秒，诊断、综合评估和联合分析 120 秒，简历与岗位模型识别 150 秒；由用户主动重试。
- `src/core/state.ts`、`WorkspaceContext.tsx`：共享选择、进度、缓存及 React 生命周期。
- `src/modules/*/controller.ts`：迁移为 TypeScript 的既有业务状态转换，继续复用行为测试；不操作 DOM。
- `src/demo/fixtures/*.ts`：合成文本，填入不触发解析、保存或付费调用。
- `src/styles.css`、`workspaces.css`、`studio.css`、`responsive.css` 依次加载。配色与布局见[设计约定](../frontend/DESIGN.md)。

新增 UI 使用 React 组件和既有类型客户端，不再使用 `mount(container, context)` 或模块动态注册表。`examples/frontend-panel.js` 仅为历史开发期示例，不是当前接入入口。

## 检查

```powershell
npm --prefix frontend run build
node scripts/check_frontend.mjs
npm --prefix frontend run test:e2e
```

公共检查执行 TypeScript、Node 行为测试和 Vitest/Testing Library 页面测试。浏览器验收脚本启动临时 SQLite 服务，使用离线 Resume、显式 Mock Diagnosis 和真实 Jobs/Analytics，默认通过本机 Edge 执行；不调用付费 AI，也不打开用户数据库。全流程报告写入 `.verification/desktop-workspace/`。可用 `node frontend/tests/product-shell-smoke.cjs routes` 快速验证按需加载和窄屏导航。

## 布局与可访问性

编辑区在 1000px 及以下改成单列，主导航在 850px 及以下固定到底部。720px 及以下进一步压缩标题、筛选控件和进度区。检查焦点不被固定栏遮挡，关闭设置后焦点回到入口。首页用四个可跳转的步骤展示进度。系统要求减少动态效果时，关闭过渡与位移动画。

桌面回归使用 1280、1366、1440 和 1920px 四档宽度。窄屏回归另检查 390px 下八条路由、岗位详情跳转、导航和弹窗焦点。历史截图只描述相应版本。
