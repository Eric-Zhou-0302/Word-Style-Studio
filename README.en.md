<div align="center">

[简体中文](README.md) &nbsp; / &nbsp; **English**

<img src="public/favicon.svg" width="72" height="72" alt="Word Style Studio logo" />

# 字序

**Word Style Studio · `docxstyle`**

### Set your styles. Focus on your writing.

Design native Word styles and numbering rules visually in your browser — or connect local Agents via our official Skill and MCP server.

**Local processing** &nbsp; · &nbsp; **Web + Agent Integration** &nbsp; · &nbsp; **Native Word styles** &nbsp; · &nbsp; **MIT License**

[Use online](https://docxstyle.com/) &nbsp; / &nbsp; [Agent Integration](#agent-integration) &nbsp; / &nbsp; [Download SKILL.md](https://docxstyle.com/skills/docxstyle/SKILL.md) &nbsp; / &nbsp; [Web workspace](#use-in-your-browser) &nbsp; / &nbsp; [Share feedback](https://github.com/Eric-Zhou-0302/Word-Style-Studio/issues)

<br />

<img src="public/images/workspace-preview-en.png" width="960" alt="Word Style Studio workspace with a style library, formatting controls, and live document preview" />

<sub>Styles, lists, and live preview in one browser workspace — backed by the same local OOXML engine exposed to Agents via Skill and MCP.</sub>

</div>

<br />

## Define once, reuse across documents

Report titles, paragraph indents, figure captions, multilevel numbering — stop configuring them manually for every file. Word Style Studio builds genuine OOXML styles and dynamic numbering definitions ready for Microsoft Word.

| Create styles | Organize numbering |
| :--- | :--- |
| Configure paragraph, character, linked, and table styles, including fonts, paragraph formatting, inheritance, and the Quick Styles gallery. | Create bulleted lists, single-level numbering, and multilevel lists with up to nine levels linked reciprocally to paragraph styles. |
| **Keep tables consistent** | **Export templates or update in place** |
| Set borders, shading, cell text, and conditional formatting for header rows, total rows, and alternating bands. | Export clean DOCX / DOTX templates, or **update styles and margins in place on existing Word documents** without losing body content. |

### Document themes (v1.1.0)

Select or customize color and font schemes in **Page settings → Document theme**. The default color and font schemes are both Office. Run `docxstyle presets` or MCP `list_presets` for scheme names. Apply a patch such as `[{"op":"setTheme","theme":{"colors":"Office","fonts":"Office","palette":{"accent1":"#327860"}}}]`. Use `theme:accent1` for a style color or `theme:minorAscii` for its body font.

---

## Agent Integration

**`docxstyle` runs on Node.js 24.x.** Run `npx -y docxstyle --version` to check the CLI version.

The official Agent Skill and local stdio MCP server use the same Word styling engine. Document processing runs on your machine.

### Option 1: Install the Agent Skill (Claude Code, Codex, OpenClaw, Antigravity, etc.)

**Send this to your Agent** to install the skill automatically:

```text
Read https://docxstyle.com/skills/docxstyle/SKILL.md and follow the instructions to install the docxstyle skill.
```

Or install from your terminal, or **[download `SKILL.md`](https://docxstyle.com/skills/docxstyle/SKILL.md)** directly (source: [`skills/docxstyle/SKILL.md`](skills/docxstyle/SKILL.md)):

- **Universal (Windows / macOS / Linux)**
  ```sh
  npx skills add Eric-Zhou-0302/Word-Style-Studio
  ```
- **macOS / Linux (direct download, e.g. Claude Code)**
  ```sh
  curl -fsSL https://docxstyle.com/skills/docxstyle/SKILL.md -o ~/.claude/skills/docxstyle/SKILL.md --create-dirs
  ```
- **Windows PowerShell (direct download, e.g. Claude Code)**
  ```powershell
  curl.exe -fsSL https://docxstyle.com/skills/docxstyle/SKILL.md -o "$HOME\.claude\skills\docxstyle\SKILL.md" --create-dirs
  ```

Once installed, your Agent can handle both core workflows out of the box:
1. **Create styled `.docx` / `.dotx` templates from scratch** (protects existing documents with body content from accidental overwrite).
2. **Update styles in place on existing `.docx` / `.dotx` files** (retains all body paragraphs, tables, headers, footers, footnotes, comments, and images while updating styles, lists, and page margins).

### Option 2: Configure Local `stdio` MCP (Claude Desktop, Cursor, Windsurf, etc.)

Add `docxstyle` to your client’s MCP configuration:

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

Exposes 7 structured local tools: `list_presets`, `inspect_word_or_project`, `init_project`, `patch_project`, `validate_project`, `export_template_document`, and `apply_styles_to_document`.

---

## Use in your browser

Open **[docxstyle.com](https://docxstyle.com/)** — no installation or account required. Both the workspace and the 14-chapter user guide support **English** and **Simplified Chinese**.

### 01 / Choose a starting point

- **Start from an example** — Loads **31 independent styles and 5 list definitions** covering titles, TOC entries, six heading levels, body text, numbered captions, and tables.
- **Start blank** — Begins with only `Normal` and standard A4 margins.
- **Continue editing** — Resumes your browser-saved project, or imports JSON, DOCX, or DOTX files (including JSON configs generated by an Agent).

### 02 / Adjust and preview

Select a style or list on the left to configure fonts, paragraphs, numbering, and page geometry. Inspect live previews and nine-level numbering simulations on the right. Enable **Include style samples** on your first export to verify rendering in desktop Word.

### 03 / Export and start writing

| What you want to do | Choose |
| :--- | :--- |
| Open a clean file and start writing | **DOCX document** |
| Create new documents from a reusable template | **DOTX template** |
| Back up settings, switch devices, or feed `docxstyle apply` | **JSON configuration** |

> Read the full guide online at [`docxstyle.com/#guide`](https://docxstyle.com/#guide) (or jump straight to [`docxstyle.com/#guide-agent`](https://docxstyle.com/#guide-agent)).

---

## Run the web app locally

Install **Node.js 24**, then run:

```sh
npm ci
npm run dev          # Start the web workspace at http://127.0.0.1:5173
```

## Keep your files local — and your settings backed up

Browser parsing and exports happen inside your browser; Agent CLI and MCP operations run in your local Node.js process. Document contents are never uploaded. Back up browser-saved configurations as JSON before clearing site data or switching devices.

## Frequently asked questions

<details>
<summary><strong>Can I update styles on an existing Word document without losing its body text?</strong></summary>

Yes. Connect an Agent via `SKILL.md` (`docxstyle apply`) or the MCP tool `apply_styles_to_document` to update styles, multilevel numbering, and page margins in place while keeping all body text, tables, images, headers, footers, and comments intact. By contrast, importing and exporting in the browser workspace extracts styles to build clean blank templates or sample sheets.

</details>

<details>
<summary><strong>Will the browser preview look exactly like Word?</strong></summary>

The preview helps you inspect style relationships, but it is not Word’s layout engine. Pagination, fonts, tab stops, and some table effects may differ. Verify important documents in desktop Word and ensure the required fonts are installed on your device.

</details>

<details>
<summary><strong>What if I edited styles in Word on a file previously exported by this app?</strong></summary>

Exported Word files contain an embedded `word/style-studio.json` backup that browser imports prioritize by default. Pass `--prefer-word-xml` in the CLI or `preferWordXml: true` in MCP (enabled automatically by `apply_styles_to_document` when no external project is supplied) to parse the live `word/styles.xml` directly.

</details>

<details>
<summary><strong>Why is the text centered but the table is not?</strong></summary>

“Cell paragraphs” controls text inside cells. To center the table itself on the page, open “Table regions” → “Whole table” and set “Table alignment” to “Center.”

</details>

<br />

---

**Help make Word Style Studio better** &nbsp; · &nbsp; [Issues and suggestions](https://github.com/Eric-Zhou-0302/Word-Style-Studio/issues) &nbsp; · &nbsp; [Changelog](CHANGELOG.md) &nbsp; · &nbsp; [Security](SECURITY.md)

Released under the [MIT License](LICENSE). [Licensing details](docs/licensing.md) · [Third-party notices](public/THIRD_PARTY_NOTICES.txt)

<div align="center">

<br />

[Eric Zhou](https://ericzhou.net/)

</div>
