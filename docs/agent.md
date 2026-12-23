# 求职助手的执行与评测

## 在本机试一次

保存一份技能为 Python、经历为「用 Python 清洗 20 万条订单记录。未使用 Redis。」的简历。为岗位确认 Python 和 Redis 两项技能。在匹配页生成修改清单。Redis 不应出现肯定证据。面试模式会优先处理 Python，询问测量口径和个人贡献。排除订单片段后重试，Python 应变为只有技能声明。两次运行都不应改变覆盖率。

## 交互契约

`POST /api/v1/agent/runs` 只接受本机同源请求。指定已保存的简历和岗位，返回 `findings`、`trace`、`notices`、`total`、`model_calls`。旧版 `/api/v1/workflow` 仍按原约定创建匹配和诊断记录。助手不写入数据库，不自动启动综合评估。

```json
{
  "resume_id": "resume_…",
  "jd_id": "jd_…",
  "goal": "revision",
  "use_model": false,
  "exclude": []
}
```

- `goal` 可选 `revision` 或 `interview`。按任务目标优先选择未命中或已命中技能，同组沿用匹配模块的规范化顺序，最多五项。该顺序不代表岗位的重要程度。
- `exclude` 接受最多十条先前返回的片段，每条最多 500 字。整次重跑排除对应片段。重新点击主按钮从头开始。
- `use_model` 默认关闭。开启后使用已配置诊断服务的协议与密钥。演示数据或演示模型不能用于真实模型规划。模型未配置或计划不合法时，界面显示原因或本地回退提示。停止等待只取消浏览器请求。
- 仅规划调用使用去文本化状态。技能、简历、岗位原文、数据库主键和排除片段都不进入规划消息。用户另行启动的简历识别、AI 综合评估和 STAR 诊断仍会发送各自所需的内容。

## 怎样选择下一步

```mermaid
flowchart TD
  A[读取确认数据并释放数据库连接] --> B[构建目标列表与可用工具]
  B --> C{模型规划已启用且有预算}
  C -->|是| D[校验工具名和目标编号]
  C -->|否| E[本地选择可执行步骤]
  D -->|失败| E
  D -->|通过| F[执行首步]
  E --> F
  F --> G{所有目标都有行动项}
  G -->|否| B
  G -->|是| H[返回证据、行动与执行记录]
```

`backend/core/agent.py` 负责调度。岗位模块建立请求级证据索引，诊断模块经现有模型客户端返回短计划。每轮只执行首步，下一轮根据工具实际结果重新规划。首次超过预算或校验失败后，剩余步骤交给本地策略。模型可以分批处理目标，也可以对直接证据选择归因核查。行动文案由本地模板生成。

| 工具 | 允许条件 | 产物 |
| --- | --- | --- |
| lookup | 该技能尚未检索 | 原词或别名片段，优先有度量线索的经历 |
| expand | 原词未找到且有可用经历 | 相关候选或空结果 |
| audit | 找到直接证据 | 归因、测量条件和可复核性问题 |
| practice | 面试目标且已完成检索 | 面试练习 |
| revise | 修改目标且已完成检索 | 修改任务 |

每项至多查找、扩检、生成行动各一次，整次至多 15 步。规划器只可从当前允许的编号集合选择非空子集，不接受重复编号、动态代码、路径或 URL。每次至多尝试 3 次模型请求，内置传输每次最多 20 秒，单进程最多并行处理两次运行。该限制不覆盖本地模型加载。默认仅监听本机，不适合直接暴露到公网。

设计参考 [Anthropic 的工作流与 Agent 区分](https://www.anthropic.com/research/building-effective-agents) 和 [OpenAI 的 Agent 安全指南](https://platform.openai.com/docs/guides/agent-builder-safety)。这里的工具集很小，沿用现有 Python 接口，避免额外部署队列、独立向量服务和编排框架。

## 检索与分数

证据索引仅使用确认的经历。先规范化、过滤否定和学习意向、去重，再取前 64 个不超过 500 字的片段。过长内容会提示。直接检索使用现有别名词表与英文边界。扩展检索使用中文双字、英文标识符的逆文档频率加权覆盖，阈值 0.45。若已有本地 MiniLM 环境且启用 `T5_JOBS_EMBEDDING=local`、语义权重大于零，同时使用余弦相似度，阈值 0.60。向量不可用时仍可返回词项结果。

两路候选通过[倒数排名融合](https://www.elastic.co/guide/en/elasticsearch/reference/current/rrf.html)合并，单路贡献为 `1 / (10 + rank)`，并列共享名次，最终同分取较早片段。阈值属于启发式参数。短词、多义词和跨句否定仍可能误判。扩展结果只用于提示用户复核，不增加已掌握技能。考虑到本机离线使用和较小的候选集，未默认引入额外的 [Cross-Encoder 重排模型](https://www.sbert.net/examples/sentence_transformer/applications/retrieve_rerank/README.html)。

## 复现与解释

```sh
uv sync --locked
uv run --locked python -m scripts.evaluate_agent
uv run --locked pytest tests/core/test_agent.py -q
npm --prefix frontend ci
npm --prefix frontend run build
node frontend/tests/product-shell-smoke.cjs --desktop assessment studio
```

浏览器脚本默认使用 Windows Edge。也可通过 `T5_BROWSER_EXECUTABLE` 指向兼容的 Chromium 可执行文件。评测沿用仓库两轮人工档位，共 40 组岗位与合成简历，未接入付费模型。参考 [Agent 评测中的执行轨迹和结果区分](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)，分别记录以下指标。

| 指标 | 离线结果 | 解释 |
| --- | ---: | --- |
| 两种任务的结构与来源检查 | 80/80 | 行动非空、技能归属和引用来源正确、未调用模型、在步数内终止 |
| 同岗位不同档位的比较 | 57 次 | 同分记 0.5，一致记 1，反序记 0 |
| 关键词排序一致率 | 64.91% | 34 次同分 |
| 用直接证据数、词项候选数依次打破同分 | 70.18% | 14 次同分，仅实验脚本使用 |

这批样本参与过词表设计，比较之间也不独立。上述数据不能推断真实用户收益、模型规划正确率、向量模型效果或录用概率。离线测试用替身验证模型异常和工具选择，真实规划质量仍需经授权的独立匿名样本、多次试验和人工复核。

