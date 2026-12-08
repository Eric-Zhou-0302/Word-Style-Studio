# 项目约定

- 双形态同源本地应用：浏览器端为 React + TypeScript + Vite 纯客户端工作区，Node.js 端通过 npm 包 `docxstyle` 提供同源核心库、本地 CLI 与本地 `stdio` MCP Server（`src/agent/`）。使用 npm 和已提交到工作区的 `package-lock.json`；不需要云端后端、数据库和外部服务。
- 数据和校验集中于 `src/model.ts`。新增字段需同步 Web 编辑器、`src/export.ts`、`src/import.ts`、`src/apply.ts`、`src/agent/operations.ts`、预览或明确预览限制。
- 主题字段与内置目录见 `src/theme.ts`、`src/themePresets.json`。内置清单以 Word 的颜色、字体下拉菜单为准；默认方案从本机 Word 新建空白文档核对。
- 导出与原位更新均为原生 OOXML。保持 `styles.xml` 与 `numbering.xml` 的双向关联，默认空白文件不得含示例文字；DOTX 必须使用模板主文档 Content Type；`word/settings.xml` 默认写入 `<w:updateFields w:val="false"/>` 并保留 `<w:compat>`（新建时含 `compatibilityMode=15`）。
- 原位样式更新（`src/apply.ts`）必须完整保留源文档正文、页眉页脚、脚注批注、媒体与根节点命名空间/`mc:Ignorable` 声明，严格遵守 `CT_SectPr` 与 `CT_Settings` 节点顺序，避开既有 `numId`/`abstractNumId`/图片项目符号媒体路径冲突；`export` 遇到含正文的目标文件时必须拦截覆盖，引导使用 `apply`。
- 模型 booleans 表示用户意图；OOXML 段落/字符样式的 toggle 语义与表格样式的绝对值不同，不能共用未经区分的序列化。
- 默认第九级重启规则省略 `lvlRestart`，避免 Word 的显式值 8 兼容问题。
- 开源许可为 MIT（`LICENSE` 与 `public/LICENSE.txt` 须保持完全一致；依赖升级需同步核对 `docs/licensing.md` 与 `public/THIRD_PARTY_NOTICES.txt`）。
- 本地验证执行 `npm test`、`npm run build`（含 `build:cli` 与前端构建）、`npm run test:browser` 及 `npm pack --dry-run`；界面变更需浏览器操作验证，导出与原位更新变更需 OOXML 检查和 Word 实测。LibreOffice 渲染不替代 Word 验收。
- 开发服务固定 `127.0.0.1:5173`。CI、Vercel 与 CLI/MCP 运行环境使用 Node.js 24；Vercel 构建配置见 `vercel.json`。提交、推送、npm 发布与部署需用户明确授权。
