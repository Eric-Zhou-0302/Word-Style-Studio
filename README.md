<div align="center">

**简体中文** &nbsp; / &nbsp; [English](README.en.md)

<img src="public/favicon.svg" width="72" height="72" alt="字序 Logo" />

# 字序

**Word Style Studio · `docxstyle`**

### 把格式设好，让写作更专注。

在浏览器中可视化建立样式与编号规则，或接入本地 Agent 自动生成与更新文档样式——<br />
把每一次精心排版，变成下一份文档的起点。

**本地处理** &nbsp; · &nbsp; **网页 + 接入 Agent** &nbsp; · &nbsp; **原生 Word 样式** &nbsp; · &nbsp; **MIT 开源**

[在线使用](https://docxstyle.com/) &nbsp; / &nbsp; [接入 Agent](#接入-agent) &nbsp; / &nbsp; [下载 SKILL.md](https://docxstyle.com/skills/docxstyle/SKILL.md) &nbsp; / &nbsp; [网页端上手](#在浏览器中使用) &nbsp; / &nbsp; [反馈建议](https://github.com/Eric-Zhou-0302/Word-Style-Studio/issues)

<br />

<img src="public/images/workspace-preview.png" width="960" alt="字序工作区：样式目录、格式设置与文档实时预览" />

<sub>样式、列表与预览，在一个工作区中完成；同一套本地 OOXML 引擎，支持通过 Skill 与 MCP 直接接入 Agent。</sub>

</div>

<br />

## 一套规则，多次复用

报告标题、正文缩进、图表题注、多级编号……不用每次重新调整。字序将这些格式保存为原生 Word 样式与编号定义，支持网页可视化编排与本地 Agent 自动化处理。

| 建立样式 | 整理编号 |
| :--- | :--- |
| 配置段落、字符、链接和表格样式，管理字体、段落、继承关系与快速样式。 | 创建项目符号、单级编号及九级多级列表，将列表层级与段落样式双向关联。 |
| **统一表格** | **生成模板或原位换肤** |
| 设置边框、底纹、单元格文字，以及表头、末行、条带等条件区域格式。 | 导出空白 DOCX / DOTX 模板，或在**完整保留已有文档正文**的前提下原位更新样式与页边距。 |

### 文档主题（v1.1.0）

在「页面设置 → 文档主题」选择或自定义颜色和字体。默认使用 Office 配色和字体。颜色选择器优先显示 12 个主题色，字体选择器支持标题、正文及对应中文字体。

`docxstyle presets` 和 MCP 的 `list_presets` 返回可用名称。补丁示例：

```json
[{"op":"setTheme","theme":{"colors":"Office","fonts":"Office","palette":{"accent1":"#327860"},"typefaces":{"minorAscii":"Georgia"}}}]
```

样式可用 `"color":"theme:accent1"` 和 `"latinFont":"theme:minorAscii"` 引用当前方案。

---

## 接入 Agent

**`docxstyle` 的运行环境为 Node.js 24.x。** 运行 `npx -y docxstyle --version` 可查看 CLI 版本。

官方 Agent Skill 和本地 `stdio` MCP 服务共用同一套 Word 样式引擎，文档解析、导出与原位更新均在本机完成。

### 方式一：安装 Agent Skill（Claude Code / Codex / OpenClaw / Antigravity 等）

**将下面这句话发给你的 Agent**，即可自动完成安装：

```text
请阅读 https://docxstyle.com/skills/docxstyle/SKILL.md 并按说明安装 docxstyle 技能。
```

也可以通过终端安装，或直接 **[下载 `SKILL.md`](https://docxstyle.com/skills/docxstyle/SKILL.md)**（源码见 [skills/docxstyle/SKILL.md](skills/docxstyle/SKILL.md)）放入技能目录：

- **通用（Windows / macOS / Linux）**
  ```sh
  npx skills add Eric-Zhou-0302/Word-Style-Studio
  ```
- **macOS / Linux（直接下载，以 Claude Code 为例）**
  ```sh
  curl -fsSL https://docxstyle.com/skills/docxstyle/SKILL.md -o ~/.claude/skills/docxstyle/SKILL.md --create-dirs
  ```
- **Windows PowerShell（直接下载，以 Claude Code 为例）**
  ```powershell
  curl.exe -fsSL https://docxstyle.com/skills/docxstyle/SKILL.md -o "$HOME\.claude\skills\docxstyle\SKILL.md" --create-dirs
  ```

安装后可直接向 Agent 下达两类任务：
1. **从零生成带样式的 `.docx` / `.dotx` 模板**（基于报告或空白预设构建样式树、表格与九级编号，保护已有正文不被误覆盖）。
2. **保留正文原位修改已有 `.docx` / `.dotx` 的样式**（完整保留原文档正文、表格、页眉页脚、脚注批注与内嵌图片，原位更新样式库、多级编号和页边距）。

### 方式二：配置本地 `stdio` MCP（适用于 Claude Desktop / Cursor / Windsurf 等）

在支持本地 MCP 的桌面客户端配置文件中加入：

```json
{
  "mcpServers": {
    "docxstyle": {
      "command": "npx",
      "args": ["-y", "docxstyle", "mcp"]
    }
  }
}
```

挂载后可直接调用 7 个本地结构化工具：`list_presets`、`inspect_word_or_project`、`init_project`、`patch_project`、`validate_project`、`export_template_document`、`apply_styles_to_document`。

---

## 在浏览器中使用

访问 **[docxstyle.com](https://docxstyle.com/)**，无需安装或注册账号，即可在浏览器中可视化编辑（支持简体中文与 English 切换）。

### 01 / 选择一个起点

- **从示例开始** — 内置 **31 个独立样式、5 套列表**，覆盖报告标题、目录条目、六级标题、正文、图表说明与表格。
- **从空白开始** — 仅保留基础正文样式（Normal），逐步建立自己的格式。
- **继续编辑** — 恢复当前浏览器保存的方案，或导入 JSON、DOCX、DOTX（也可导入由 Agent 生成的方案进行可视化微调）。

### 02 / 调整并预览

在左侧选择样式或列表，设置字体、段落、编号和页面。右侧查看实时预览，用编号测试检查九级递进与重启规则。第一次导出时建议开启“包含样式示例”，在桌面 Word 中核对实际效果。

### 03 / 导出，开始写作

| 你想要…… | 选择 |
| :--- | :--- |
| 打开空白文件，直接开始写作 | **DOCX 文档** |
| 每次新建都使用同一套格式 | **DOTX 模板** |
| 备份设置、换设备或配合 `docxstyle apply` 套用到已有文档 | **JSON 方案** |

> 完整图文说明与 Agent 接入指南，可在首页“使用文档”或直达 [`docxstyle.com/#guide-agent`](https://docxstyle.com/#guide-agent) 查看。

---

## 从源码运行网页版

安装 **Node.js 24** 后，在项目目录运行：

```sh
npm ci
npm run dev          # 启动网页工作区（http://127.0.0.1:5173）
```

## 文件留在本地，方案记得备份

网页端的解析与导出在浏览器内完成，Agent 调用的 CLI 与 MCP 在本机 Node.js 进程内完成，均不上传文档内容。网页端修改会自动保存在当前浏览器；更换设备或清理浏览器数据前，请导出 JSON 备份。

## 常见问题

<details>
<summary><strong>字序能修改已有 Word 文档的样式且保留正文吗？</strong></summary>

可以。接入 Agent（通过 `SKILL.md` 内的 `docxstyle apply` 命令或 MCP 工具 `apply_styles_to_document`）即可在完整保留原 `.docx` 正文、表格、图片、页眉页脚和批注的前提下，原位更新样式库、多级列表与页面设置。网页工作区的“导入 → 导出”则专注于提取样式生成干净的空白模板或验收示例。

</details>

<details>
<summary><strong>网页预览与 Word 中的效果完全一致吗？</strong></summary>

网页预览用于辅助检查样式与层级关系，不等同于 Word 排版引擎。分页、字体、制表位和部分表格效果可能不同，重要文档请在实际使用的 Word 中检查，并确保设备已安装对应字体。

</details>

<details>
<summary><strong>在 Word 里手动改过样式后，如何读取最新格式？</strong></summary>

本工具导出的 Word 文件内嵌有 `word/style-studio.json` 方案备份，网页导入默认优先恢复它。若后来在 Word 中直接修改过样式，Agent 在检查或原位更新时可通过 `--prefer-word-xml`（`apply_styles_to_document` 未指定外部方案时默认开启）直接解析最新的 `word/styles.xml`。

</details>

<details>
<summary><strong>为什么文字居中了，表格却没有居中？</strong></summary>

“单元格段落”控制单元格内的文字。要让整张表格在页面中居中，请在“表格区域” → “整个表格”中设置“整张表格对齐”。

</details>

<br />

---

**一起把字序做得更好** &nbsp; · &nbsp; [问题与建议](https://github.com/Eric-Zhou-0302/Word-Style-Studio/issues) &nbsp; · &nbsp; [更新记录](CHANGELOG.md) &nbsp; · &nbsp; [安全反馈](SECURITY.md)

本项目基于 [MIT License](LICENSE) 开源发布。[许可与依赖说明](docs/licensing.md) · [第三方声明](public/THIRD_PARTY_NOTICES.txt)

<div align="center">

<br />

[Eric Zhou](https://ericzhou.net/)

</div>
