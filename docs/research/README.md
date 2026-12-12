# 数据与评测记录

[项目说明](../../README.md) · [样本来源与限制](../../data/README.md) · [数据库与向量仓储](../postgres.md)

下表记录特定时间、数据集和模型配置下的实验。阅读数字前先确认样本是否参与过词表调整，是否存在人工标注，以及评估中使用的是模型提取值还是人工确认值。

| 问题 | 记录 | 解释限制 |
| --- | --- | --- |
| 关键词能否复现样本标注 | [关键词评测](keyword-evaluation.md) | 样本参与过词表调整，只观察样本内表现 |
| 否定和学习意向是否误判 | [对照实验](filter-evaluation.md) · [验证](filter-validation.md) | 针对已知语言现象，不能保证任意文本 |
| 语义增强改变了哪些结果 | [语义样本](semantic-evaluation.md) · [向量与岗位](vector-jd-validation.md) | 区分关键词覆盖率和向量增强得分 |
| 长文档为什么失败，如何缓存 | [早期留出集](real-holdout-2026-09-08.md) · [缓存设计](fragment-cache-design.md) · [数据库复测](pg-holdout-2026-09-08.md) · [向量复核](final-vector-validation.md) | 保留失败记录，比较片段预算、数据库和模型条件 |
| 生成建议是否保留事实 | [协议记录](diagnosis-llm.md) · [可靠性](diagnosis-reliability.md) · [盲评结果](../final/ai-evaluation-results.md) | 可解析性、事实一致性和表达改善应分别评价 |

复核输入完整性可运行 `uv run --locked python -m scripts.validate_data`。部分评测脚本会重新写入同名报告，运行前先确认输出目录并保留原始记录。模型和外部服务实验可能联网或产生费用。
