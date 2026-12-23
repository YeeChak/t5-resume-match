# Vitae 开发手册

[运行维护](operations.md) · [架构和职责](architecture.md) · [HTTP 契约](api-contract.md) · [前端接入](frontend-integration.md) · [设计约定](../frontend/DESIGN.md)

本文对应合并 [PR #23](https://github.com/YeeChak/t5-resume-match/pull/23) 后的项目。重点是如何在本地复现、定位请求和安全地改动功能。接口字段以当前进程的 [OpenAPI](http://127.0.0.1:8000/openapi.json) 为准，历史评估与验收结果按各自的版本阅读。

## 本地开发

先完成[依赖安装](operations.md#从源码启动)。在项目根目录开两个终端，分别运行下面两条命令。第一个终端没有热重载，更改 Python 后需要重启。

```sh
uv run --locked python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

```sh
npm --prefix frontend run dev
```

前端开发时访问 Vite 打印的本地地址。Vite 代理 `/api`、`/health`、`/ready` 和 `/demo`。要切换后端端口，在启动 Vite 的终端设置 `T5_API_PROXY_TARGET`，例如 PowerShell 下执行 `$env:T5_API_PROXY_TARGET = 'http://127.0.0.1:8001'`。完整接口文档、同源设置校验以及生产资源加载应在后端地址检查。

直接访问 8000 时使用的是 Vite 上次构建的静态文件。改了 TSX 或 CSS 但界面不更新时，先检查浏览器连接的是哪个端口。

## 从一次操作找到代码

```mermaid
flowchart TD
    Page["React 页面与工作区"] --> Request["类型化客户端与请求取消"]
    Request --> Route["FastAPI 路由"]
    Route --> Draft["识别预览"]
    Route --> Service["保存与分析服务"]
    Draft --> Provider["业务模块公开接口"]
    Service --> Provider
    Service --> Session["请求级数据库事务"]
    Session --> Store["SQLite 或 PostgreSQL"]
    Provider --> Model["按功能选择的模型服务"]
```

| 改动目标 | 页面和状态 | 服务端入口 | 核心约束 |
| --- | --- | --- | --- |
| 首页进度与路由 | [HomePage](../frontend/src/pages/HomePage.tsx)、[state](../frontend/src/core/state.ts)、[App](../frontend/src/App.tsx) | [模块状态](../backend/api/routes.py) | 结果必须同时匹配当前简历和岗位 ID |
| 简历导入和版本 | [编辑器](../frontend/src/pages/ResumePage.tsx)、[控制器](../frontend/src/modules/resume/controller.ts) | [简历路由](../backend/api/resumes.py)、[简历服务](../backend/core/resumes.py) | 预览与保存分开，保留原文和人工确认字段 |
| 岗位创建 | [创建页](../frontend/src/pages/JobCreatePage.tsx)、[草稿转换](../frontend/src/modules/jobs/draft.ts) | [岗位路由](../backend/api/jobs.py)、[岗位服务](../backend/core/jobs.py) | 分开保存原文和用户核对过的要求 |
| 匹配、评估、诊断 | [匹配页](../frontend/src/pages/MatchingPage.tsx)、[优化页](../frontend/src/pages/DiagnosisPage.tsx) | [分析路由](../backend/api/analysis.py)、[流程编排](../backend/core/services.py) | 关键词得分与 AI 评估分开，禁止拼接不同输入的结果 |
| 市场统计 | [洞察页](../frontend/src/pages/AnalyticsPage.tsx) | [市场路由](../backend/api/analytics.py)、[筛选](../backend/core/analytics.py)、[同步](../backend/core/external_jobs.py) | 保留采集时间与来源，不混算币种和薪资周期 |
| 配置与退出 | [设置面板](../frontend/src/components/AISettingsPanel.tsx) | [本机接口](../backend/api/ai_settings.py)、[配置服务](../backend/core/ai_settings.py)、[文件存储](../backend/core/profile_store.py) | 只有本机同源请求可以操作，revision 防止覆盖其他窗口的修改 |

### 页面请求和状态

首页直接加载，其余七个业务页按需加载。共享状态位于页面加载边界外。草稿在同一个页面会话内跨路由保留，切换历史条目时应处理未保存修改。

[工作区](../frontend/src/core/state.ts)按简历 ID 和岗位 ID 共同缓存结果，最多 20 组，有效期 30 分钟。在状态更新时清理超期条目。切换组合时只复用对应结果，删除简历后清理关联缓存。缓存是浏览器内存中的副本，数据库中的历史记录有独立生命周期。

[请求层](../frontend/src/core/transport.ts)同时接受页面和单次操作的取消信号。普通请求默认 45 秒，诊断、联合流程和综合评估 120 秒，简历识别及岗位文本或截图识别 150 秒。页面离开后不能继续应用旧响应。客户端超时并不保证服务端已撤销写入，重试创建前先查库。

### 数据写入和失败恢复

| 操作 | 正常写入 | 失败时的处理 |
| --- | --- | --- |
| 简历预览 | 不创建记录 | 文档已提取文字时保留原文，允许手填 |
| 确认简历或岗位 | 创建版本，前端再按 ID 读取核对 | 已取得 ID 时优先重试读取，避免重复创建 |
| 单独匹配 | 创建关联两个输入 ID 的匹配记录 | 检查输入是否仍存在、技能标签是否正确 |
| 综合评估 | 将经过校验的评估写回匹配记录 | 保留关键词结果，已有评估可复用 |
| 联合分析 | 同一事务写入匹配和诊断 | 任一阶段失败都回滚此次联合写入 |
| 删除简历 | 同一事务移除简历及相关匹配、诊断 | 删除失败回滚，岗位独立保留 |

前端逐步点击匹配、优化会发出不同的请求，所以诊断失败不会撤销先前已提交的匹配。需要两项一起成功才保存的调用方，应使用 `POST /api/v1/workflow`。该接口可能调用外部模型，数据库回滚无法撤回已经发送的请求。

[请求依赖](../backend/api/dependencies.py)打开 Session 和事务，结束时提交或回滚。联合流程只加载一次输入，将独立副本传给匹配逻辑。不要在 provider 内部自行提交事务，或跨请求保存 Session。向量仓储通过 [MatchContext](../backend/core/matching.py) 按需获取，SQLite 下返回空值。

## 可执行的接口示例

启动[独立练习库](operations.md#隔离练习库)并保持 8001 端口运行。以下示例仅使用 Python 标准库，走实际 HTTP 接口。默认匹配配置下无需模型密钥。每次执行都会新增一组记录，建议保存为临时文件后用 `uv run --locked python 文件名.py` 运行。

```python
import json
from urllib.request import Request, urlopen

base = "http://127.0.0.1:8001/api/v1"

def call(path, payload=None, expected=200):
    body = None if payload is None else json.dumps(payload).encode("utf-8")
    request = Request(base + path, data=body, headers={"Content-Type": "application/json"})
    with urlopen(request, timeout=15) as response:
        assert response.status == expected, response.status
        return json.load(response)

resume = call("/resumes", {
    "name": "林青",
    "raw_text": "林青，使用 Python 和 SQL 清洗订单分析项目中的数据。",
    "skills": ["Python", "SQL"],
}, 201)
job = call("/jobs", {
    "title": "数据开发实习生",
    "jd_text": "使用 Python、SQL 和 Docker 维护数据处理任务。",
    "skills": ["Python", "SQL", "Docker"],
    "source_type": "synthetic",
}, 201)
pair = {"resume_id": resume["id"], "jd_id": job["id"]}
match = call("/matches", pair, 201)
saved = call("/matches/" + match["id"])
assert saved["resume_id"] == resume["id"] and saved["jd_id"] == job["id"]
assert saved["is_mock"] is False
assert saved["keyword_score"] == 66.67
assert set(saved["matched_skills"]) == {"Python", "SQL"}
assert saved["missing_skills"] == ["Docker"]
print(saved["keyword_score"], saved["missing_skills"])
```

预期输出为 `66.67 ['Docker']`。此例显式把岗位标为合成数据。界面练习中的手工岗位可能为未知来源，因此应在隔离库运行。若要验证统计，可以请求 `GET /api/v1/analytics?source_type=synthetic`。结果数量取决于该库已有记录。

### 接口排错

- 先检查路径和方法。特别注意 `POST /resumes/preview` 只预览，`POST /resumes/parse` 会解析并保存，`POST /resumes` 保存传入的确认字段。这里省略统一的 `/api/v1` 前缀。
- 422 优先对照 [Pydantic 契约](../backend/schemas/contracts.py) 和响应中的字段位置。前端显示错误时处理字符串和对象两种 `error.message`，不要直接渲染上游原始响应。
- 404 检查两个 ID 是否来自当前数据库。409 检查配置版本、资源使用状态或 Mock 限制。413 检查上传大小。
- 502、503、504 应结合具体接口判断。先用健康检查排除数据库与静态资源问题，再检查模块配置、模型协议、输出格式、限流和超时。上传错误可能带有已提取的简历原文，不要整包写入日志。
- 接口清单与请求字段见 [API 契约](api-contract.md)。AI 设置操作有单独的[同源和版本要求](ai-settings.md#接口)。

## 如何扩展项目

**新增业务字段**时，从请求、保存记录和返回值三个方向检查。同步修改后端契约、前端类型与表单转换。旧 JSON 记录可能缺少新字段，优先给出明确默认值。必须回填时，在迁移中追加版本，用已有旧库和新建空库分别验证。不要把含密钥的模型设置加入业务数据表。

**新增业务接口**时，在对应领域路由中接收参数，通过请求依赖取得数据库会话。跨模块流程在公共服务组合。实现类通过 [ports](../backend/core/ports.py) 和 [provider 加载器](../backend/core/providers.py) 接入，避免一个业务模块导入另一模块的内部实现。更改环境变量后应验证启动时签名检查和失败提示。

**调整界面**时，先读[设计约定](../frontend/DESIGN.md)。共享样式、业务布局、工作台细节、窄屏适配按 [main.tsx](../frontend/src/main.tsx) 的顺序加载。需要覆盖的样式放在对应层，检查焦点可见性、长文本、表单输入、减少动态效果和路由切换后的草稿状态。

## 个人维护流程

功能分支可同时修改界面、接口、测试和文档，不按个人代号限制路径。持续集成接受 `feat/`、`fix/`、`chore/`、`docs/`、`test/` 和 `refactor/` 开头的维护分支，合并目标为 `main`。例如从已同步的 main 执行 `git switch -c feat/job-filters`。

提交前用 `git diff --cached --check` 检查暂存差异，再用 `uv run --locked python -m scripts.check_scope` 检查跟踪文件。密钥配置、运行目录、数据库、Python 缓存和超过 5 MiB 的文件不进入仓库。检查脚本不能发现所有敏感内容，仍需人工检查暂存差异。

只验证一个模块时可运行 `uv run --locked python -m scripts.check_modules jobs`，模块名还可以是 `resume`、`diagnosis` 或 `analytics`。单模块模式执行公开入口检查及对应测试。加 `--examples` 时使用离线示例。CI 通过 pytest 运行测试，再用 `--ci` 核对四个模块的测试文件及入口。

## 交付前验证

| 验证范围 | 在仓库根目录运行 | 关键观察点 |
| --- | --- | --- |
| 构建 | `npm --prefix frontend run build` | 类型通过，生成前端入口和按需加载资源 |
| 模块依赖 | `uv run --locked lint-imports --no-cache` | 四条依赖约束无违规 |
| Python 回归 | `uv run --locked pytest -q` | 关注跳过条件和失败项，数据库类型要与测试目标一致 |
| 静态检查 | `uv run --locked ruff check backend tests scripts examples` | 检查代码质量 |
| 格式 | `uv run --locked ruff format --check backend tests scripts examples` | 只检查，不重写文件 |
| 前端行为 | `node scripts/check_frontend.mjs` | 类型、控制器、页面交互 |
| 快速路由验收 | `node frontend/tests/product-shell-smoke.cjs routes` | 已构建的八条路由、窄屏导航、弹窗焦点、按需加载 |
| 浏览器全流程 | `npm --prefix frontend run test:e2e` | 隔离数据库、离线 AI、主流程和失败恢复 |
| 历史分页基准 | `uv run --locked python -m scripts.benchmark_history` | 对比同一查询结果和执行计划，仅测内存 SQLite |

浏览器测试默认使用本机 Edge。需要指定 Chromium 时在当前终端设置 `T5_BROWSER_EXECUTABLE` 为可执行文件绝对路径。端到端测试使用离线模型替身，不能据此判断真实输出质量。连接实际供应商的测试需单独准备密钥、预算和脱敏数据。

### Windows 交付

主分支推送或手动运行 Maintenance CI 时，测试矩阵、PostgreSQL 和依赖审计通过后才构建 Windows 压缩包。工作流只上传保留 14 天的构建产物，不创建公开 Release。前端浏览器验收在 Windows Edge 上运行。求职助手的离线指标和用例见[执行与评测](agent.md)。

在 Windows 构建机运行 `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build_windows.ps1`。构建脚本以白名单打包前端产物、运行依赖及固定资源。不要把正在使用的便携目录当作构建输出目录。

在干净目录中验证整份 `dist/Vitae`，检查首次启动、保存读回、退出重启和无密钥练习。分发时使用未包含用户记录、密钥和个人配置的原始构建目录。完整步骤见[便携版说明](windows-portable.md)。

构建后运行 `uv run --locked --group build python -m scripts.package_windows`。验证器需要本机 8000 端口空闲，在临时解压副本上执行 `Vitae.exe --no-browser`，使用占位密钥和合成数据。验证成功后可用 `Get-FileHash dist/Vitae-windows-x64.zip -Algorithm SHA256` 对照同目录的校验文件。校验和只能检查内容一致性，不能证明发布者身份。
