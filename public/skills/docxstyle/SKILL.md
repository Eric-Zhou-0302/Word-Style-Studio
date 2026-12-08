---
name: docxstyle
license: MIT
metadata:
  version: "1.1.0"
description: Create, inspect, validate, and update native Microsoft Word (.docx / .dotx) style libraries, nine-level multilevel lists, table styles, color and font schemes, and page geometry using the local `docxstyle` CLI or `stdio` MCP server. Use when building reusable Word templates/documents from scratch or modifying styles in-place on existing `.docx`/`.dotx` files while preserving body text, tables, headers/footers, and media. 当需要从零生成带规范样式的 Word 文档/模板，或在保留正文内容的前提下修改既有 Word 文档的样式、颜色与字体主题、多级编号和页面设置时使用。
---

# 字序 Word Style Studio (`docxstyle`)

Use `docxstyle` to author and update **genuine native OOXML Word styles and dynamic numbering** (`word/styles.xml`, `word/numbering.xml`, `word/settings.xml`, `word/theme/theme1.xml`, and `<w:sectPr>`). All document parsing and writing happen locally on the user's machine.

Never hand-roll fragile `python-docx` XML patches for style inheritance, linked character companions, or nine-level `pStyle` <-> `numPr` bindings when `docxstyle` is available.

---

## 1. Skill & Local CLI Installation (Run First)

### 1.0 Self-Installation (When the User Asks You to Install This Skill from a URL)
If the user asked you to read this `SKILL.md` URL and install the `docxstyle` skill:
1. Save the full contents of this `SKILL.md` into your active Agent skills directory under `docxstyle/SKILL.md` (for example `~/.claude/skills/docxstyle/SKILL.md`, `~/.codex/skills/docxstyle/SKILL.md`, `~/.agents/skills/docxstyle/SKILL.md`, or your environment's global/workspace skills folder).
2. Complete **1.1** and **1.2** below to verify Node.js 24.x and install or verify the `docxstyle` CLI.
3. Confirm to the user that the `docxstyle` skill and CLI are installed and ready.

If `docxstyle` MCP tools (`init_project`, `apply_styles_to_document`, etc.) are not already mounted in your toolset, execute the local CLI directly:

### 1.1 Check Node.js Runtime (Node.js 24.x)
```bash
node -v
```
Use Node.js 24.x for this package. Select it with your existing version manager if needed (for example, `nvm use 24`).

### 1.2 Install or Invoke `docxstyle` CLI
Check whether the `docxstyle` binary is already available:
```bash
command -v docxstyle && docxstyle --version
```
If the CLI is missing, choose the installation method that fits your environment.

- **Global install for repeated use:**
  ```bash
  npm install -g docxstyle
  docxstyle --version
  ```
- **Zero-install alternative (sandboxed environments or one-off runs):**
  Prefix any subcommand below with `npx -y docxstyle` instead of `docxstyle`:
  ```bash
  npx -y docxstyle --version
  ```

### 1.3 CLI Subcommands & Global Options
```text
docxstyle presets [--locale zh|en] [--json]
docxstyle init <output.json> [--preset report|blank] [--name NAME] [--locale zh|en] [--json]
docxstyle inspect <input.docx|dotx|json> [--prefer-word-xml] [--locale zh|en] [--json]
docxstyle extract <input.docx|dotx> -o <output.json> [--prefer-word-xml] [--locale zh|en] [--json]
docxstyle patch <project.json> --ops <ops.json|inline-json> [-o <output.json>] [--locale zh|en] [--json]
docxstyle validate <project.json> [--locale zh|en] [--json]
docxstyle export <project.json> -o <output.docx|dotx> [--format docx|dotx] [--sample] [--overwrite] [--locale zh|en] [--json]
docxstyle apply <project.json> --in <source.docx|dotx> -o <output.docx|dotx> [--format docx|dotx] [--section-scope all|last] [--locale zh|en] [--json]
docxstyle mcp
```
- Pass `--json` whenever parsing command output programmatically.
- Optional MCP host configuration (for desktop clients using local `stdio` MCP):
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

---

## 2. Choose the Right Workflow (Critical Safety Rule)

Always distinguish between **creating a new template/blank file** and **updating an existing document that contains body content**:

| User Goal | CLI Workflow | MCP Tool | Body Content Behavior |
| :--- | :--- | :--- | :--- |
| **Scenario A: Create a new `.docx` or `.dotx` with styles from scratch** | `docxstyle init` -> `docxstyle patch` -> `docxstyle export` | `init_project` -> `export_template_document` | Outputs a clean blank file (or style review sheet when `--sample` / `sample: true`). Automatically refuses to overwrite any existing `.docx` that contains body content. |
| **Scenario B: Modify styles/margins on an existing `.docx` or `.dotx` (keep text, tables, images, headers/footers)** | `docxstyle extract --prefer-word-xml` -> `docxstyle patch` -> `docxstyle apply` | `inspect_word_or_project` -> `apply_styles_to_document` | Preserves all body stories, media, headers/footers, footnotes, comments, direct list numbering, XML namespaces, and `<w:compat>`, while setting `<w:updateFields w:val="false"/>`. |

---

## 3. Standard Operating Procedures

### Workflow A — Build a Styled `.docx` / `.dotx` from Scratch

Choose a starter preset first:
- `report`: **31 independent styles + 5 lists** (`ReportTitle`, `Heading1`–`Heading6`, `ReportBody`, `Toc1`–`Toc3`, numbered figure/table captions, `StandardTable`, etc.). Best when customizing a full report or thesis stylesheet.
- `blank`: Contains only `Normal` with standard A4 margins. Best when constructing a minimal custom style set from zero.

**Via CLI:**
```bash
docxstyle init ./project.json --preset blank --name "学位论文样式" --json
docxstyle patch ./project.json --ops ./ops.json --json
docxstyle export ./project.json -o ./thesis-template.dotx --json
# Optional review sheet with sample paragraphs, tables, and 9-level numbering:
docxstyle export ./project.json -o ./thesis-sample.docx --sample --json
```

**Via MCP:**
1. Call `init_project` with `preset` (`"report"` or `"blank"`), `name`, `operations` (ordered `PatchOperation[]`), and `outputPath` (e.g. `"./project.json"`).
2. Call `export_template_document` with `projectPath: "./project.json"`, `outputPath: "./thesis-template.dotx"` (or `".docx"`).

---

### Workflow B — Update Styles on an Existing `.docx` / `.dotx` (Preserve Body)

1. **Inspect first**: Always pass `--prefer-word-xml` / `preferWordXml: true` if the user may have edited styles directly in Microsoft Word (otherwise files previously exported by Word Style Studio restore their embedded `word/style-studio.json`).
2. **Patch & Apply in place** (or write to a new `-o` / `outputPath` if the user wants a separate copy).

**Via CLI:**
```bash
docxstyle inspect ./report.docx --prefer-word-xml --json
docxstyle extract ./report.docx -o ./extracted.json --prefer-word-xml --json
docxstyle patch ./extracted.json --ops ./ops.json --json
docxstyle apply ./extracted.json --in ./report.docx -o ./report.docx --json
```

**Via MCP (1–2 calls):**
1. `inspect_word_or_project({ filePath: "./report.docx", preferWordXml: true })` — inspect existing style IDs, names, list bindings, and `hasBodyContent`.
2. `apply_styles_to_document({ sourceDocxPath: "./report.docx", outputPath: "./report.docx", preferWordXml: true, operations: [...] })` — extracts live Word styles, applies `operations`, validates invariants, and writes atomically. (Or supply `projectPath` to apply an external stylesheet onto `./report.docx`.)

---

## 4. `PatchOperation` Reference (`operations` Array)

Operations execute sequentially and run full schema + cross-reference validation at the end. Passing `null` to an optional style/level property removes that explicit override so inheritance resumes.

```json
[
  { "op": "setProjectMeta", "name": "学术报告模板" },
  {
    "op": "setPage",
    "preset": "normal",
    "page": { "size": "A4", "orientation": "portrait", "top": 2.54, "bottom": 2.54, "left": 3.18, "right": 3.18, "header": 1.5, "footer": 1.5 }
  },
  {
    "op": "upsertStyle",
    "style": {
      "id": "Normal",
      "name": "正文",
      "type": "paragraph",
      "run": { "font": "楷体_GB2312", "latinFont": "Times New Roman", "size": 12, "color": "#000000" },
      "paragraph": { "alignment": "both", "indentUnit": "char", "firstLine": 2, "lineRule": "auto", "line": 1.5, "before": 0, "after": 0 }
    }
  },
  {
    "op": "upsertStyle",
    "style": {
      "id": "Heading1",
      "name": "一级标题",
      "type": "paragraph",
      "basedOn": "Normal",
      "next": "Normal",
      "priority": 1,
      "quickFormat": true,
      "run": { "font": "黑体", "latinFont": "Times New Roman", "size": 16, "bold": true },
      "paragraph": { "alignment": "left", "firstLine": 0, "spacingUnit": "line", "before": 0.5, "after": 0.5, "outlineLevel": 0, "keepNext": true, "keepLines": true }
    }
  },
  {
    "op": "upsertList",
    "list": {
      "id": "HeadingList",
      "name": "多级标题编号",
      "kind": "multilevel",
      "levels": [
        { "index": 0, "format": "chineseCounting", "text": "第%1章", "linkedStyle": "Heading1", "follow": "space", "indent": 0, "hanging": 0, "tabPosition": 0 }
      ]
    }
  },
  { "op": "bindListLevel", "listId": "HeadingList", "levelIndex": 0, "styleId": "Heading1" }
]
```

### Supported `op` Types
- `setProjectMeta`: `{ op, name }`
- `setTheme`: `{ op, theme: { colors, fonts, palette?, typefaces? } }`. Get scheme names from `docxstyle presets` or MCP `list_presets`. Both names are required. This operation replaces the complete theme.
- `setPage`: `{ op, preset?: "normal"|"narrow"|"moderate"|"wide"|"mirrored", page?: { size?: "A4"|"A5"|"Letter", orientation?: "portrait"|"landscape", top?, bottom?, left?, right?, header?, footer?, gutter?, defaultTab?, mirrorMargins?, customMargins? } }` (distances in `cm`)
- `upsertStyle`: `{ op, style }` — matches by `id` if provided, otherwise by `name`. Supports `type`: `"paragraph" | "character" | "linked" | "table"`.
- `removeStyle`: `{ op, id }` — safely repairs `basedOn`, `next`, and `linkedStyle` references.
- `upsertList`: `{ op, list }` — `kind`: `"multilevel"` (9 levels, `index` `0..8`), `"bullet"` (1 level, `format: "bullet"`), or `"numbered"` (1 level).
- `removeList`: `{ op, id }`
- `bindListLevel`: `{ op, listId, levelIndex, styleId }` — `styleId: null` unbinds.

---

## 5. Typography & OOXML Invariants Cheat Sheet

### 5.1 Default Font Convention
- **When creating from scratch and the user specifies no fonts**: bind East Asian and Western slots explicitly — `font: "楷体_GB2312"`, `latinFont: "Times New Roman"`.
- **When modifying an existing external template/document**: preserve its existing fonts unless the user asks to change them.
- Proofing `language` values supported on `run`: `"zh-CN"`, `"zh-TW"`, `"en-US"`, `"en-GB"`, `"ja-JP"`.

For theme-linked formatting, use `theme:majorAscii` / `theme:minorAscii` for heading/body fonts or `theme:majorEastAsia` / `theme:minorEastAsia` for Chinese heading/body fonts. Example: `{"latinFont":"theme:minorAscii","font":"theme:minorEastAsia","color":"theme:accent1"}`. Override individual slots with `palette: {"accent1":"#327860"}` or `typefaces: {"minorAscii":"Georgia"}`.

### 5.2 Chinese Traditional Font Sizes to Points (`run.size`)
| 字号 | 磅值 (`pt`) | 常见用途 | 字号 | 磅值 (`pt`) | 常见用途 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 初号 | `42` | 封面特大标题 | 四号 | `14` | 二/三级标题、公文浅层正文 |
| 小初 | `36` | 封面主标题 | 小四 | `12` | 标准学术论文/通用报告正文 |
| 一号 | `26` | 报告大标题 | 五号 | `10.5` | 图表题注、表内文字、脚注 |
| 小一 | `24` | 章节主标题 | 小五 | `9` | 页眉页脚、资料来源注解 |
| 二号 | `22` | 公文标题 / 章标题 | 六号 | `7.5` | 辅助角注 |
| 小二 | `18` | 目录标题 / 一级标题 | 七号 | `5.5` | 极小注文 |
| 三号 | `16` | 一级标题 / 公文正文 | 八号 | `5` | 最小字号 |

### 5.3 Indentation, Line Spacing & Outline Levels
- **Paragraph first-line vs. hanging indent (`paragraph.firstLine`)**:
  - Signed number! `+2` with `indentUnit: "char"` means **2-character first-line indent**; `-2` means **2-character hanging indent**.
  - When a paragraph style is bound to a list level (`linkedStyle`), **the list level owns horizontal indent & hanging** (`level.indent` and `level.hanging`, always in `cm`, where positive `hanging` = hanging indent). Keep paragraph `right` independent if needed.
- **Line spacing (`paragraph.lineRule` & `paragraph.line`)**:
  - `"auto"`: `line` is a **multiplier** (`1.5` = 1.5x lines, `1` = single spacing).
  - `"exact"` or `"atLeast"`: `line` is in **points (`pt`)** (e.g. `lineRule: "exact", line: 28` for 28 pt fixed spacing in GB/T 9704 official documents).
- **Heading navigation pane (`paragraph.outlineLevel`)**:
  - `0`–`8` maps to Word Outline Levels 1–9 (shows in Navigation Pane and TOC); `9` is body text (`Normal` / body paragraphs).

### 5.4 Hard Validation Rules (`src/model.ts`)
1. `id` must match `/^[A-Za-z][A-Za-z0-9_]{0,79}$/` and be unique across styles, `${id}Char` linked companions, and list IDs.
2. Style and list `name` must be unique, non-empty, and **must not contain an ASCII comma `,`** (put aliases in `style.aliases`).
3. `Normal` (if present) must remain `type: "paragraph"`, have **no `basedOn`**, and **cannot be bound to any list level** (`linkedStyle: "Normal"` is forbidden so blank documents stay genuinely unnumbered).
4. In multilevel lists (`index` `0..8`), `restart` must satisfy `0 <= restart <= index` (`0` = never restart; `index` = restart after previous level, which automatically omits explicit `lvlRestart="8"` on level 9 for Word compatibility), and `text` placeholders `%1`..`%9` can only reference `<= index + 1`.
5. Supported `numberFormats`: `decimal`, `decimalZero`, `upperRoman`, `lowerRoman`, `upperLetter`, `lowerLetter`, `chineseCounting`, `chineseCountingThousand`, `chineseLegalSimplified`, `ideographTraditional`, `ordinal`, `cardinalText`, `ordinalText`, `bullet`, `none`.
