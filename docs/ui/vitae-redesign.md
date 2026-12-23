# Vitae 前端重构审查记录

2026-12-13 · [当前设计规范](../../frontend/DESIGN.md) · [浏览器验收入口](../../frontend/tests/product-shell-smoke.cjs)

## 设计决策

首轮评审发现，旧侧栏、环形进度和多处重复操作占用了编辑空间。求职者更需要知道这次使用的材料、下一步以及分析依据。桌面导航因此改放顶部，移动端保留固定入口。首页将进度与推荐动作合并，简历与岗位在同一栏，市场研究独立成区。开始分析后，用户可直接切换其中一份材料，无须逐页返回。

| 资源 | 对实现的影响 |
| --- | --- |
| [Awesome DESIGN.md](https://github.com/VoltAgent/awesome-design-md) | 比较 Claude、Notion、Linear、Airbnb 的排版、插画和强调色。用一幅题图建立品牌，数据区只保留必要标识。 |
| [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | 检索求职工作区方案，提取图标一致性、触控、减少动态效果和响应式检查项。 |
| [Impeccable](https://github.com/pbakaus/impeccable) | 依照 critique、audit、polish、harden 手册审查任务路径、对比度、长内容和异常。用 detect 扫描源码和运行中的路由。 |
| [Anthropic frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design) | 以求职者手头的申请材料作为设计起点，宋体标题和山路题图只用于首页。 |
| [Vercel Agent Skills](https://github.com/vercel-labs/agent-skills) | 核对异步状态、按路由拆包、语义化操作和键盘焦点。首页材料并发读取，单项失败不抹去另一项。 |
| [UX/UI Agent Skills](https://github.com/plugin87/ux-ui-agent-skills) | 对本地渲染快照运行 measure_render 和 verify_states，测量文字与交互状态的对比度。 |
| [Superdesign](https://github.com/superdesigndev/superdesign-skill) | 用本地 Init 工作流整理原有组件、布局、主题、路由、页面依赖和可抽取组件。未把项目发送到远程画布。 |

另评估了 [shadcn 设计技能](https://github.com/shadcn-ui/ui/blob/main/skills/shadcn/SKILL.md)、[React Aria](https://github.com/adobe/react-spectrum) 和 [Radix Dialog](https://github.com/radix-ui/website/blob/main/data/primitives/docs/components/dialog.mdx)。这次保留了现有 React 运行环境和原生 dialog，用 [Playwright](https://github.com/microsoft/playwright) 驱动浏览器，结合 [axe-core](https://github.com/dequelabs/axe-core) 检查实际 DOM，无需在发布包中加入第二套控件或浏览器审查依赖。

## 逐轮修改

| 发现 | 修复与复核 |
| --- | --- |
| 首页窄屏题图的太阳与辅助操作重叠 | 增加插画独立区域，在 320、390、768 和 1440px 检查裁切。 |
| 简历核对状态和市场说明文字偏淡 | 统一使用次要文字变量。复查首页、简历、岗位、匹配、市场五份静态 DOM 快照，共 271 个文字元素、663 个交互状态。 |
| 创建岗位页截图区和市场总览表格嵌套卡片 | 移除内框，以分隔线和间距划分内容。 |
| 搜索岗位编号时错误命中年份 | 纯数字词按完整数字段匹配，保留多关键词和全半角归一化。 |
| 较矮窗口中的岗位匹配按钮位置过低 | 调整列表与详情区高度，重新验证选中岗位后首屏可操作。 |
| 延迟加载时焦点停在主区域，跳转链接可能被顶栏遮住 | 在路由内容挂载后聚焦标题，提高跳过导航链接层级。验证快捷跳转、Esc、焦点恢复和退出取消。 |
| 离线模式提示用户点击禁用按钮 | 根据模块可配置状态解释限制。用测试响应打开编辑状态，检查 320、390、1440px 下的表单与焦点。 |

## 验收范围

浏览器套件使用临时数据库、合成材料、离线识别和显式模拟的 AI 输出。覆盖上传与粘贴、重试、人工编辑保护、版本管理、岗位切换、评分来源、生成与缓存、市场筛选及键盘导航。样本测量不等同于整站无障碍认证，也不评价真实模型的输出质量。

## 带数据的求职流程复审

同一个临时库预先写入 5 份简历、18 个岗位。分别在 1440 × 900 和 390 × 844 下新增一份含四段经历的简历和一个岗位，经过版本预览、岗位筛选、关键词匹配、修改清单、建议核对，最后从市场图表回到岗位样本。第二次运行保留第一次新增的数据，用于检查同名记录。

| 截图和交互中发现的问题 | 调整与复查方式 |
| --- | --- |
| 粘贴多个技能后只得到一枚标签 | 提供显式拆行操作，保留 A/B 测试等含空格的名称，操作后焦点回到技能字段。 |
| 搜索后当前岗位可能从列表消失 | 筛选保留匹配对象。详情说明该岗位不在结果中，可清除筛选并回到搜索框。 |
| 长清单挤在匹配右栏，手机首屏被材料选择占满 | 清单独占一行。手机已选齐材料时展示摘要，可展开更换。 |
| 逐条比较建议时难记住进度 | 核对勾选与原文分离。方向键在列表中切换，回到上一条可查看本页标记。离开页面后不保存核对状态。 |
| 技能频率重复展示，手机端样本表需要来回对照表头 | 保留分布图和可操作的频率列表，移除重复排行。窄屏把来源、日期、薪资放回各条记录旁。 |
| 保存状态、词云、删除悬停态对比度不足，图表数字偏小 | 用 axe 检查运行中的页面，用 Impeccable 检查含样式的 DOM 快照及悬停样式，再对照截图检查图例、字号和刻度。 |
