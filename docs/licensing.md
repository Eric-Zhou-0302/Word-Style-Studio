# 许可证与第三方声明

字序（Word Style Studio）及 npm 包 `docxstyle` 采用 **MIT License** 开源发布。完整条款见根目录 [LICENSE](../LICENSE)。

[public/LICENSE.txt](../public/LICENSE.txt) 是项目许可证的相同副本，构建站点时由 Vite 复制到 `/LICENSE.txt`。[public/THIRD_PARTY_NOTICES.txt](../public/THIRD_PARTY_NOTICES.txt) 提供直接运行依赖与构建内嵌代码的完整许可和版权声明。再分发站点构建产物或软件包时，请一并保留相应许可与第三方声明。

## 许可边界说明

- 本项目源码、Web 工作区、CLI、本地 `stdio` MCP Server 与官方 `SKILL.md` 均按 MIT 许可授权使用、复制、修改、合并、发布和商业或非商业分发，前提是在副本或重要部分中保留版权声明与许可声明。
- 本项目的 MIT 许可仅覆盖本软件本身，不额外授予第三方操作系统字体、商业字体、用户导入文档、图片或其他外部素材的权利；在文档中指定字体名称时，目标设备仍须合法安装对应字体。

## 运行时依赖许可核对

以下版本以当前 `package-lock.json` 为准，已核对锁文件元数据及已安装 npm 包内的许可证原文。第三方组件各自保留原有许可。

### 1. 进入浏览器站点构建（`dist/`）的依赖

| 包名 | 锁定版本 | 许可 |
| --- | --- | --- |
| `fflate` | 0.8.3 | MIT |
| `lucide-react` | 0.468.0 | ISC（其中源于 Feather 的图标部分适用 MIT） |
| `react` | 19.3.0 | MIT |
| `react-dom` | 19.3.0 | MIT |
| `scheduler`（间接依赖） | 0.28.0 | MIT |
| `zod` | 4.6.6 | MIT |

站点构建产物还包含 Vite 7.3.6 生成的浏览器预加载辅助代码，因此在第三方声明中一并保留 Vite core 的 MIT 许可。

### 2. Node.js CLI 与 `stdio` MCP（`docxstyle` npm 包）的额外直接运行依赖

`dist-cli/` 将外部 npm 依赖保持为运行时引用（不将第三方源码混编入 `dist-cli/`），用户在执行 `npm install` 或 `npx docxstyle` 时由 npm 一并安装下列包及其各自的 `LICENSE` 文件：

| 包名 | 锁定版本 | 许可 |
| --- | --- | --- |
| `@modelcontextprotocol/sdk` | 1.32.2 | MIT |
| `@xmldom/xmldom` | 0.9.12 | MIT |

其间接运行依赖均采用 MIT、ISC、BSD-2-Clause 或 BSD-3-Clause 宽松开源许可，原始许可随各自 npm 包提供。开发与构建工具依赖（如 TypeScript、Vite、tsup、tsx、Playwright）不随生产站点或 npm 包代码一起发布。

## 升级依赖与核查流程

1. 更新 `package-lock.json` 后运行 `npm ci`，核对生产依赖及其间接依赖的许可证原文，不能只看顶层包名或 SPDX 字段。
2. 同步更新上表和 [public/THIRD_PARTY_NOTICES.txt](../public/THIRD_PARTY_NOTICES.txt) 中的版本、许可全文与版权声明；新增依赖、内嵌代码、字体或素材也要检查。
3. 若修改项目 [LICENSE](../LICENSE)，同步更新 [public/LICENSE.txt](../public/LICENSE.txt)，并确认两者完全一致。
4. 执行 `npm test`、`npm run build` 与 `npm pack --dry-run`，确认 `dist/LICENSE.txt`、`dist/THIRD_PARTY_NOTICES.txt` 与 `public/` 中的文件一致，且 npm 发布文件清单符合预期。
