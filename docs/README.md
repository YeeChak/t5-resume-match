# Vitae 文档目录

[项目首页](../README.md) · [首次运行](operations.md#从源码启动) · [无密钥练习](user-guide.md#无密钥练习)

## 使用和维护

| 遇到的问题 | 对应说明 |
| --- | --- |
| 没有 API Key 能做什么 | [用虚构材料完成一次匹配](user-guide.md#无密钥练习) |
| 上传文档会不会发给模型 | [不同导入方式的请求时机](user-guide.md#选择导入方式) |
| 哪个功能需要图片模型 | [模型分配与协议](ai-settings.md) |
| 分数从哪里来，为什么优化建议需要确认 | [结果解读](user-guide.md#解读分析并修改简历) · [综合评估](matching-assessment.md) |
| 如何比较岗位薪资和技能 | [市场洞察](user-guide.md#市场洞察) · [样本分析](analytics-sample-analysis.md) |
| 如何换电脑或升级 | [备份与恢复](operations.md#备份升级和恢复) |
| 启动失败、保存失败、看不到记录 | [按现象排查](operations.md#按现象排查) |

## 开发参考

- 从[开发手册](developer-guide.md)定位代码，用[接口示例](developer-guide.md#可执行的接口示例)检查一次实际写入和读回。
- 修改服务端前读[系统架构](architecture.md)、[接口契约](api-contract.md)和[数据库迁移](postgres.md#迁移与持久化)。
- 修改交互前读[前端接入](frontend-integration.md)和[设计规范](../frontend/DESIGN.md)。
- 发布前执行[回归检查](validation.md)，参照[功能清单](acceptance.md)检查手动流程，并按[便携版说明](windows-portable.md)验证 Windows 成品。

## 样本和历史记录

[内置演示](demo-samples.md)只提供虚构材料。[评测记录](research/README.md)描述特定样本和模型条件下的结果。旧版 [UI 记录](ui/README.md)与[历史版本验证](final/README.md)用于追溯，不作为当前操作入口。
