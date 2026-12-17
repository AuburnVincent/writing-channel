# 写作频道插件 (Writing Channel)

基于 `human-writing`（活人感中文写作）技能构建的写作频道插件，提供浅色纸墨风 **写作频道 Studio** 工作台、未发布/已发布双目录项目管理、`check_prose.py` 硬禁令质检、7 天平台数据记录以及 `darwin-skill` 数据驱动进化闭环。

## 包含内容
- `skills/human-writing/`：完整 `human-writing` 技能、5 份文体参考文档及 `scripts/check_prose.py` 质检脚本。
- `studio/studio-app.html` & `mcp/server.mjs`：浅色风格写作频道 Studio 面板与 MCP 服务。
- `rules/AGENTS.md`：写作项目目录（`未发布\` / `已发布\`）、五件材料边界、硬禁令质检与自动同步规范。
- `scripts/sync.ps1`：一键将插件变更提交并推送到 GitHub，支持 `-Watch` 监听文件变动自动同步。
