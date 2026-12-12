# Vitae 前端设计约定

Vitae 是中文求职工作台。用户每次打开首页，都应该能判断选了哪份简历、针对哪个岗位、下一步要做什么。

## 布局与信息

- 首页沿用确认简历、选择岗位、查看匹配、AI 优化四步。完成状态来自工作区，草稿不能计作已确认。主操作随进度变化，四步入口始终可访问。
- 桌面使用深海军蓝侧栏、浅灰画布与白色工作区。首页的四段圆环对应四个真实步骤。编辑、匹配和市场页优先显示原文、关键词和统计依据。演示结果明确标注，缺失值不能伪装成零。
- 同一组记录共用容器，以 1px 分隔线区分各行。常规面板圆角 8px，不叠加阴影。表格和指标使用等宽数字。字体沿用本机中文字体栈。
- 颜色从 src/studio.css 引用。正文用 --ink，次要文字用 --muted，主操作用 --accent，背景用 --canvas。状态还需文字、图标或下划线辅助识别。

## 操作与验证

- 1000px 及以下使用底部导航和单列编辑区。为固定栏和安全区留出滚动空间。文案说“从列表打开”，避免依赖左右方位。
- 主要触控入口至少 44px 高。输入框关联标签，键盘焦点不能被滚动容器裁切。弹窗关闭后焦点返回原入口。
- 页面切换约 200ms，进度环进入首页时淡入一次。尊重系统减少动态效果设置。动画不可承担唯一的信息传递功能。
- 运行 `npm --prefix frontend run build` 和 `node frontend/tests/product-shell-smoke.cjs routes`。检查八条路由、390px 导航、减少动态效果和弹窗焦点。长文本与图表另在 360、820、1024 和 1280px 检查。

## 设计参考

主参考是 [VoltAgent 收录的 SAP 设计分析](https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/sap/DESIGN.md)。白色任务区与浅蓝进度带上下相连，宽分区使用直角。画布 #f5f6f7，正文 #223548，辅助文字 #475e75，操作蓝 #0057d2，悬停 #0040b0。页签用蓝字和底线标识当前项。保留深色侧栏和系统中文字体，不加载品牌字体或标志。

用 [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) 检索企业 SaaS 工作台、focus not obscured、touch target size、form labels 及 React focus management。这些资料只用于设计评审，无运行时依赖。
