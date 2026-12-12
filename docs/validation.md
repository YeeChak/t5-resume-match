# 验证指南

开发命令和检查范围见[开发手册](developer-guide.md#交付前验证)。每次验证应记录提交、环境、数据库、模型是否为替身、实际通过与跳过的检查。

## 本地最短路径

```sh
uv sync --locked
npm --prefix frontend ci
npm --prefix frontend run build
uv run --locked python -m scripts.check_scope
uv run --locked python -m scripts.check_modules --ci
uv run --locked python -m scripts.validate_data
uv run --locked pytest -q
node scripts/check_frontend.mjs
node frontend/tests/product-shell-smoke.cjs routes
```

本地文件检查扫描 Git 跟踪文件，与目录归属无关。CI 另检查维护分支与合并目标。模块检查逐一检查四个模块的测试文件和公开入口，模块用例由 pytest 执行，默认不请求付费模型。

## 选择验证环境

| 范围 | 方法 | 限制 |
| --- | --- | --- |
| 应用操作 | [功能回归清单](acceptance.md)，运行 `npm --prefix frontend run test:e2e` | 临时 SQLite、离线模型，不能替代真实模型测试 |
| 数据库 | [PostgreSQL 与 pgvector](postgres.md) | 使用专门测试库，缺少配置的跳过项不计为通过 |
| 样本与模型 | [数据及评测](research/README.md) | 区分固定样本、独立留出集和人工复核 |
| Windows 打包 | [构建与复查](windows-portable.md) | 在 Windows 上实际启动成品，不能仅根据源码测试判断 |
| 持续集成 | [工作流](../.github/workflows/core.yml) · [运行记录](https://github.com/YeeChak/t5-resume-match/actions) | 以对应提交的执行状态为准 |

历史运行证据保留在 [final](final/) 和 [UI 记录](ui/README.md)。旧脚本、旧目录和当时的测试数量只描述对应版本。
