import { useState } from 'react';
import { version } from '../package.json';
import { useI18n, LanguageSwitcher } from './i18n';
import {
  ArrowRight, Check, Code2, Copy, Download, Eye, FileCheck2, GitFork,
  Layers, ListTree, Lock, Sparkles, Table2, Terminal,
} from 'lucide-react';
import { STORAGE_KEY } from './useProject';
import './home.css';

type SpecimenKey = 'report' | 'thesis' | 'brief';
type InspectPart = 'title' | 'h1' | 'h2' | 'body' | 'table';
type BasePreset = 'song' | 'kai' | 'serif';
type SeqPreset = 'chapter' | 'official' | 'appendix';
type AgentTab = 'prompt' | 'cli' | 'mcp';
type SnippetBlock = { caption: string; code: string; copyLabel: string };

const PROMPT_SNIPPET_ZH = `请阅读 https://docxstyle.com/skills/docxstyle/SKILL.md 并按说明安装 docxstyle 技能。`;
const PROMPT_SNIPPET_EN = `Read https://docxstyle.com/skills/docxstyle/SKILL.md and follow the instructions to install the docxstyle skill.`;
const NPX_SKILLS_CMD = `npx skills add Eric-Zhou-0302/Word-Style-Studio`;
const CURL_MAC_CMD = `curl -fsSL https://docxstyle.com/skills/docxstyle/SKILL.md -o ~/.claude/skills/docxstyle/SKILL.md --create-dirs`;
const CURL_WIN_CMD = `curl.exe -fsSL https://docxstyle.com/skills/docxstyle/SKILL.md -o "$HOME\\.claude\\skills\\docxstyle\\SKILL.md" --create-dirs`;
const MCP_SNIPPET = `{
  "mcpServers": {
    "docxstyle": {
      "command": "npx",
      "args": ["-y", "docxstyle", "mcp"]
    }
  }
}`;

export default function Home() {
  const { ui, t, locale } = useI18n();
  const [specimen, setSpecimen] = useState<SpecimenKey>('report');
  const [showOoxml, setShowOoxml] = useState(false);
  const [activePart, setActivePart] = useState<InspectPart>('h1');

  // Bento interactive states
  const [basePreset, setBasePreset] = useState<BasePreset>('kai');
  const [seqPreset, setSeqPreset] = useState<SeqPreset>('chapter');
  const [tblRegions, setTblRegions] = useState({ header: true, band: true, total: false, firstCol: true });

  // Agent terminal states
  const [agentTab, setAgentTab] = useState<AgentTab>('prompt');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  let saved = false;
  try { saved = !!localStorage.getItem(STORAGE_KEY); } catch { /* 存储不可用时仍可进入工作区。 */ }
  const entry = saved ? ui('继续编辑') : ui('进入工作区');

  const specimens: Record<SpecimenKey, {
    label: string;
    pageMeta: string;
    docTitle: string;
    subtitle: string;
    h1Num: string;
    h1Text: string;
    h2Num: string;
    h2Text: string;
    bodyText: string;
    captionText: string;
    specs: Record<InspectPart, { id: string; summary: string; xml: string }>;
  }> = {
    report: {
      label: t('研究报告', 'Research Report'),
      pageMeta: 'A4 · 2.75 / 2.50 cm',
      docTitle: t('城市低碳交通体系年度评估报告', 'Annual Urban Mobility & Transit Assessment'),
      subtitle: t('课题组 · 2026 年度排版规范样张', 'Policy Research Group · Style Specification'),
      h1Num: t('一、', '1. '),
      h1Text: t('核心指标与结构演变', 'Core Metrics and Structural Shifts'),
      h2Num: t('（一）', '1.1 '),
      h2Text: t('公共交通走廊客流密度分析', 'Corridor Ridership Density Analysis'),
      bodyText: t('正文采用首行缩进 2 字符与两端对齐，西文与数字自动映射 Times New Roman。修改样式定义后，全篇同类段落与目录大纲同步更新。', 'Body paragraphs apply justified alignment and consistent line spacing, pairing East Asian and Latin font slots cleanly across every section.'),
      captionText: t('表 1：骨干走廊运行效率对比', 'Table 1: Corridor Efficiency Comparison'),
      specs: {
        title: { id: 'ReportTitle', summary: t('宋体 22pt · 加粗 · 居中 · 1.5 倍行距', 'Serif 22pt · Bold · Center · 1.5× line'), xml: '<w:pStyle w:val="ReportTitle"/> · w:sz="44"' },
        h1: { id: 'Heading1', summary: t('黑体 16pt · 大纲 1 级 · 绑定「标题层级」第 1 级', 'Sans 16pt · Outline L1 · Linked → Headings[0]'), xml: '<w:pStyle w:val="Heading1"/> · <w:outlineLvl w:val="0"/>' },
        h2: { id: 'Heading2', summary: t('楷体 15pt · 加粗 · 段前段后 8pt · 与下段同页', 'Kai 15pt · Bold · Space 8pt · keepNext'), xml: '<w:pStyle w:val="Heading2"/> · <w:keepNext/>' },
        body: { id: 'ReportBody', summary: t('楷体 / Times New Roman 14pt · 首行缩进 2 字符', 'Kai / Times New Roman 14pt · First line +2 char'), xml: 'w:firstLineChars="200" · w:eastAsia="楷体"' },
        table: { id: 'StandardTable', summary: t('墨绿标题行 + 隔行条带底纹 · 单元格垂直居中', 'Header fill #155B49 + Row banding · vAlign center'), xml: '<w:tblStyle w:val="StandardTable"/> · firstRow' },
      },
    },
    thesis: {
      label: t('学位论文', 'Academic Thesis'),
      pageMeta: 'A4 · 2.54 / 3.18 cm',
      docTitle: t('面向复杂排版的开放文档样式建模方法研究', 'Structured Style Modeling in OpenXML Documents'),
      subtitle: t('博士学位论文格式规范 · 经典三线表', 'Dissertation Format · Classic Three-Line Table'),
      h1Num: t('第 1 章 ', 'Chapter 1 '),
      h1Text: t('绪论与研究背景', 'Introduction and Background'),
      h2Num: '1.1 ',
      h2Text: t('样式继承树与多级编号双向绑定机制', 'Style Inheritance Trees and Reciprocal List Links'),
      bodyText: t('学位论文正文采用小四号（12pt）与 1.5 倍行距，章标题自动开启段前分页并与多级列表绑定，图表题注使用独立计数器分别连续编号。', 'Set in 12pt with 1.5× line spacing. Chapter headings enforce page-break-before and link reciprocally to nine-level dynamic numbering.'),
      captionText: t('表 1.1：常见排版方式可维护性对比', 'Table 1.1: Maintainability Across Workflows'),
      specs: {
        title: { id: 'ThesisTitle', summary: t('黑体 18pt · 居中 · 段后 12pt', 'Sans 18pt · Center · After 12pt'), xml: '<w:pStyle w:val="ThesisTitle"/> · w:sz="36"' },
        h1: { id: 'Heading1', summary: t('黑体 16pt · 居中 · 段前分页 · 绑定「第%1章」', 'Sans 16pt · pageBreakBefore · lvlText="第%1章"'), xml: '<w:pageBreakBefore/> · <w:pStyle w:val="Heading1"/>' },
        h2: { id: 'Heading2', summary: t('黑体 14pt · 左对齐 · 1级出现后重新编号', 'Sans 14pt · Restart after Level 1 · %1.%2'), xml: 'w:lvlText="%1.%2" · w:lvlRestart="1"' },
        body: { id: 'Normal', summary: t('宋体 / Times New Roman 12pt · 首行 2 字符 · 1.5 倍行距', 'SimSun / TNR 12pt · +2 char · 1.5× line'), xml: 'w:sz="24" · w:line="360" w:lineRule="auto"' },
        table: { id: 'ThreeLineTable', summary: t('学术三线表 · 顶底 1.5pt 粗线 · 表头底 0.75pt 细线', 'Top/Bottom 1.5pt · Header rule 0.75pt · No verticals'), xml: 'w:top w:sz="12" · w:insideV w:val="none"' },
      },
    },
    brief: {
      label: t('现代简报', 'Modern Brief'),
      pageMeta: 'A4 · 2.00 / 2.00 cm',
      docTitle: t('Q4 产品架构演进与工程交付简报', 'Q4 Architecture & Delivery Executive Brief'),
      subtitle: t('无衬线现代层级 · 紧凑阅读节奏', 'Clean Sans Hierarchy · Compact Rhythm'),
      h1Num: '01  ',
      h1Text: t('核心交付里程碑', 'Key Delivery Milestones'),
      h2Num: '01.1  ',
      h2Text: t('双端同源引擎性能基线', 'Isomorphic Engine Benchmarks'),
      bodyText: t('现代简报采用无首行缩进与段后 6pt 留白区分段落，搭配补零十进制编号（01 / 01.1）与浅色边框卡片式数据表，阅读干脆利落。', 'Flush-left paragraphs separated by 6pt spacing, paired with zero-padded numbering (01 / 01.1) and crisp Subtle Grid tables.'),
      captionText: t('表 01：季度关键指标达成概览', 'Table 01: Quarterly KPI Summary'),
      specs: {
        title: { id: 'BriefTitle', summary: t('思源黑体 20pt · 左对齐 · 字距紧凑', 'Sans 20pt · Flush Left · Tight tracking'), xml: '<w:pStyle w:val="BriefTitle"/> · w:jc="left"' },
        h1: { id: 'Heading1', summary: t('思源黑体 15pt · 墨绿强调色 · 补零编号 decimalZero', 'Sans 15pt · #155B49 · numFmt="decimalZero"'), xml: 'w:numFmt="decimalZero" · w:color="155B49"' },
        h2: { id: 'Heading2', summary: t('思源黑体 13pt · 段前 6pt · 与下段同页', 'Sans 13pt · Space before 6pt · keepNext'), xml: '<w:pStyle w:val="Heading2"/> · w:before="120"' },
        body: { id: 'BriefBody', summary: t('等线 / Inter 11pt · 无首行缩进 · 段后 6pt', 'Sans 11pt · Flush left · After 6pt'), xml: 'w:firstLine="0" · w:after="120"' },
        table: { id: 'ModernGrid', summary: t('极简浅灰网格 · 首列加粗强调 · 舒适内边距', 'Subtle borders · Bold firstCol · Generous padding'), xml: '<w:tblStylePr w:type="firstCol"/> · w:b="1"' },
      },
    },
  };

  const currentSpecimen = specimens[specimen];
  const currentSpec = currentSpecimen.specs[activePart];

  const basePresets: Record<BasePreset, { label: string; fontName: string; size: string; line: string; family: string }> = {
    kai: { label: t('楷体 · 14pt', 'KaiTi · 14pt'), fontName: t('楷体 + TNR', 'KaiTi + TNR'), size: '14pt', line: '1.5×', family: '"Kaiti SC", STKaiti, KaiTi, serif' },
    song: { label: t('宋体 · 12pt', 'SimSun · 12pt'), fontName: t('宋体 + TNR', 'SimSun + TNR'), size: '12pt', line: '1.5×', family: '"Songti SC", STSong, SimSun, serif' },
    serif: { label: t('现代无衬线 · 11pt', 'Clean Sans · 11pt'), fontName: 'PingFang / Inter', size: '11pt', line: '1.35×', family: 'Inter, "PingFang SC", "Microsoft YaHei", sans-serif' },
  };

  const seqPresets: Record<SeqPreset, { label: string; rule: string; items: { level: number; marker: string; text: string; reset?: boolean }[] }> = {
    chapter: {
      label: '1 → 1.1 → 2.1',
      rule: t('章切换时下级自动归 1', 'Auto-restarts on new chapter'),
      items: [
        { level: 0, marker: t('第 1 章', 'Chapter 1'), text: t('研究背景', 'Background') },
        { level: 1, marker: '1.1', text: t('核心问题定义', 'Problem Statement') },
        { level: 2, marker: '1.1.1', text: t('边界条件假设', 'Boundary Assumptions') },
        { level: 0, marker: t('第 2 章', 'Chapter 2'), text: t('方法设计', 'Methodology') },
        { level: 1, marker: '2.1', text: t('自动从 1 重新计数', 'Automatically resets to .1'), reset: true },
      ],
    },
    official: {
      label: t('一、（一）1.', 'I. (1) 1.'),
      rule: t('中文公文与报告六级规范', 'Chinese report hierarchy'),
      items: [
        { level: 0, marker: t('一、', 'I.'), text: t('总体目标', 'Overall Objectives') },
        { level: 1, marker: t('（一）', '(A)'), text: t('阶段建设重点', 'Phase Priorities') },
        { level: 2, marker: '1.', text: t('数据标准体系', 'Data Standards') },
        { level: 0, marker: t('二、', 'II.'), text: t('保障措施', 'Safeguards') },
        { level: 1, marker: t('（一）', '(A)'), text: t('跨部门协同机制', 'Cross-team Coordination'), reset: true },
      ],
    },
    appendix: {
      label: 'A → A.1 → B.1',
      rule: t('大写字母结合法律样式编号', 'Upper-letter appendix mode'),
      items: [
        { level: 0, marker: t('附录 A', 'Appendix A'), text: t('样本采集规范', 'Sampling Protocol') },
        { level: 1, marker: 'A.1', text: t('字段校验表', 'Field Validation') },
        { level: 1, marker: 'A.2', text: t('异常值处理', 'Outlier Handling') },
        { level: 0, marker: t('附录 B', 'Appendix B'), text: t('补充实验结果', 'Extended Results') },
        { level: 1, marker: 'B.1', text: t('随附录字母自动重置', 'Resets cleanly under B'), reset: true },
      ],
    },
  };

  const copyCodeLabel = ui('复制代码');
  const blocks: Record<AgentTab, SnippetBlock[]> = {
    prompt: [{
      caption: ui('将下面这句话发给你的 Agent，即可自动完成 Skill 安装与环境配置：'),
      code: locale === 'en' ? PROMPT_SNIPPET_EN : PROMPT_SNIPPET_ZH,
      copyLabel: ui('复制提示词'),
    }],
    cli: [
      { caption: ui('通用命令（Windows / macOS / Linux）：'), code: NPX_SKILLS_CMD, copyLabel: copyCodeLabel },
      { caption: ui('macOS / Linux 直接下载（以 Claude Code 为例）：'), code: CURL_MAC_CMD, copyLabel: copyCodeLabel },
      { caption: ui('Windows PowerShell 直接下载（以 Claude Code 为例）：'), code: CURL_WIN_CMD, copyLabel: copyCodeLabel },
    ],
    mcp: [{
      caption: ui('将以下配置添加到客户端的 MCP 服务器列表。'),
      code: MCP_SNIPPET,
      copyLabel: copyCodeLabel,
    }],
  };

  const copyBlock = async (key: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(current => (current === key ? null : current)), 1800);
    } catch { /* 剪贴板受限时允许手动选择复制。 */ }
  };

  const toggleRegion = (key: keyof typeof tblRegions) => {
    setTblRegions(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const activeBase = basePresets[basePreset];
  const activeSeq = seqPresets[seqPreset];

  return (
    <div className="home">
      <div className="home-topbar-wrap">
        <header className="home-header" id="home-top">
          <a className="home-brand" href="#home-top">
            <img src="/favicon.svg?v=2" width="36" height="36" alt="" />
            <strong>{ui('字序')}</strong>
            <span>{t('Word 样式与编号实验室', 'Word Style Studio')}</span>
          </a>
          <nav aria-label={ui('首页导航')}>
            <LanguageSwitcher />
            <a href="#home-craft">{t('核心机制', 'Capabilities')}</a>
            <a href="#home-agent">{ui('接入 Agent')}</a>
            <a href="#guide">{ui('使用文档')}</a>
            <a className="button primary" href="#workspace">
              {entry}
              <ArrowRight size={15} />
            </a>
          </nav>
        </header>
      </div>

      <main>
        {/* HERO: Editorial Copy + Interactive Live Specimen Stage */}
        <section className="home-hero">
          <div className="home-hero-grid">
            <div className="home-intro">
              <div className="home-pill-row">
                <span className="home-badge"><Sparkles size={13} />{t('原生 OOXML 引擎', 'Native OOXML Engine')}</span>
                <span className="home-badge-subtle">{t('纯本地运行 · MIT 开源', '100% Local · MIT Open Source')}</span>
              </div>
              <h1>
                {ui('把格式设好，')}
                <br />
                <em>{ui('让写作更专注。')}</em>
              </h1>
              <p>
                {t(
                  '告别逐段刷格式的重复劳动。在浏览器中可视化编排颜色与字体主题、段落继承、九级动态编号和条件表格样式，或接入本地 Agent 一键生成与原位更新 Word 文档。',
                  'Stop fighting manual Word formatting. Design color and font themes, cascading styles, nine-level dynamic numbering, and conditional tables visually — or connect your local Agent to generate templates and restyle manuscripts in place.'
                )}
              </p>
              <div className="home-cta-group">
                <a className="button primary home-cta" href="#workspace">
                  {entry}
                  <ArrowRight size={17} />
                </a>
                <a className="button secondary home-cta-secondary" href="#home-agent">
                  <Terminal size={16} />
                  {ui('接入 Agent')}
                </a>
              </div>
              <div className="home-starts" aria-label={t('快速起点', 'Quick starts')}>
                <span>{t('快速新建：', 'Quick start:')}</span>
                <a href="#workspace-example">{t('31 样式报告预设', '31-style report preset')}<ArrowRight size={14} /></a>
                <a href="#workspace-blank">{ui('从空白开始')}<ArrowRight size={14} /></a>
              </div>

              <dl className="home-metrics">
                <div>
                  <dt>4 {t('类原生样式', 'Style Types')}</dt>
                  <dd>{t('段落 · 字符 · 链接 · 表格', 'Paragraph · Char · Linked · Table')}</dd>
                </div>
                <div>
                  <dt>9 {t('级动态列表', 'List Levels')}</dt>
                  <dd>{t('样式双向绑定与智能重启', 'Reciprocal style links & restarts')}</dd>
                </div>
                <div>
                  <dt>DOCX &amp; DOTX</dt>
                  <dd>{t('支持新建模板与保留正文换肤', 'Blank templates & in-place updates')}</dd>
                </div>
              </dl>
            </div>

            {/* Interactive Live Document Specimen */}
            <div className="specimen-stage" aria-label={t('交互式样式样张预览', 'Interactive Word style specimen')}>
              <div className="specimen-toolbar">
                <div className="specimen-tabs" role="tablist" aria-label={t('切换样张预设', 'Switch style preset')}>
                  {(Object.keys(specimens) as SpecimenKey[]).map(key => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={specimen === key}
                      className={specimen === key ? 'active' : ''}
                      onClick={() => setSpecimen(key)}
                    >
                      {specimens[key].label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className={`specimen-xray-toggle ${showOoxml ? 'active' : ''}`}
                  aria-pressed={showOoxml}
                  onClick={() => setShowOoxml(v => !v)}
                >
                  <Code2 size={13} />
                  {t('透视 OOXML', 'OOXML X-Ray')}
                </button>
              </div>

              {/* Paper Ruler */}
              <div className="specimen-ruler" aria-hidden="true">
                <span>0</span><span>2</span><span>4</span><span>6</span><span>8</span><span>10</span><span>12</span><span>14</span><span>16 cm</span>
                <em>{currentSpecimen.pageMeta}</em>
              </div>

              {/* Tactile A4 Sheet */}
              <div className={`specimen-sheet mode-${specimen} ${showOoxml ? 'xray-on' : ''}`}>
                <span className="crop-mark tl" aria-hidden="true" />
                <span className="crop-mark tr" aria-hidden="true" />
                <span className="crop-mark bl" aria-hidden="true" />
                <span className="crop-mark br" aria-hidden="true" />

                <div
                  role="button"
                  tabIndex={0}
                  className={`specimen-block part-title ${activePart === 'title' ? 'selected' : ''}`}
                  onClick={() => setActivePart('title')}
                  onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setActivePart('title'))}
                >
                  {showOoxml && <span className="xray-tag">ReportTitle · w:sz=&quot;44&quot;</span>}
                  <div className="sp-doc-title">{currentSpecimen.docTitle}</div>
                  <div className="sp-doc-sub">{currentSpecimen.subtitle}</div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  className={`specimen-block part-h1 ${activePart === 'h1' ? 'selected' : ''}`}
                  onClick={() => setActivePart('h1')}
                  onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setActivePart('h1'))}
                >
                  {showOoxml && <span className="xray-tag">Heading1 ↔ numId=&quot;1&quot; ilvl=&quot;0&quot;</span>}
                  <span className="sp-num">{currentSpecimen.h1Num}</span>
                  <span>{currentSpecimen.h1Text}</span>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  className={`specimen-block part-h2 ${activePart === 'h2' ? 'selected' : ''}`}
                  onClick={() => setActivePart('h2')}
                  onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setActivePart('h2'))}
                >
                  {showOoxml && <span className="xray-tag">Heading2 · w:keepNext</span>}
                  <span className="sp-num">{currentSpecimen.h2Num}</span>
                  <span>{currentSpecimen.h2Text}</span>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  className={`specimen-block part-body ${activePart === 'body' ? 'selected' : ''}`}
                  onClick={() => setActivePart('body')}
                  onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setActivePart('body'))}
                >
                  {showOoxml && <span className="xray-tag">{specimen === 'brief' ? 'w:after="120"' : 'w:firstLineChars="200"'}</span>}
                  <p>{currentSpecimen.bodyText}</p>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  className={`specimen-block part-table ${activePart === 'table' ? 'selected' : ''}`}
                  onClick={() => setActivePart('table')}
                  onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setActivePart('table'))}
                >
                  {showOoxml && <span className="xray-tag">tblStyle · conditionalRegions</span>}
                  <div className="sp-caption">{currentSpecimen.captionText}</div>
                  <table className="sp-table">
                    <thead>
                      <tr>
                        <th>{t('评估维度', 'Dimension')}</th>
                        <th>{t('手调直接格式', 'Manual Direct')}</th>
                        <th>{t('字序原生样式', 'Native Styles')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>{t('全局改字号/行距', 'Global font update')}</td>
                        <td>{t('逐段重刷易漏', 'Error-prone')}</td>
                        <td>{t('改基类自动级联', 'Instant cascade')}</td>
                      </tr>
                      <tr>
                        <td>{t('插入新章节序号', 'Insert chapter')}</td>
                        <td>{t('手动重改全文', 'Renumber manually')}</td>
                        <td>{t('Word 动态重算', 'Dynamic recount')}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Bottom Inspector Bar */}
              <div className="specimen-inspector" aria-live="polite">
                <div className="inspector-left">
                  <span className="inspector-dot" />
                  <strong>{currentSpec.id}</strong>
                  <span>{currentSpec.summary}</span>
                </div>
                <code>{currentSpec.xml}</code>
              </div>
              <p className="specimen-hint">
                {t('点击纸面任意标题、正文或表格查看底层样式绑定，或切换上方模板风格', 'Click any heading, paragraph, or table on the sheet to inspect its live style binding')}
              </p>
            </div>
          </div>
        </section>

        {/* BENTO INTERACTIVE MECHANICS SECTION */}
        <section className="home-bento-section" id="home-craft">
          <div className="home-section-header">
            <span className="home-section-kicker">{t('为什么用样式代替手调格式', 'WHY NATIVE WORD ARCHITECTURE')}</span>
            <h2>{t('把复杂的 Word 底层规则，变成直觉可控的秩序', 'Turn intricate OOXML mechanics into tactile visual controls')}</h2>
            <p>{t('每一项调整都严格编译为符合 ECMA-376 规范的 styles.xml 与 numbering.xml，而非脆弱的富文本粘贴。', 'Every control compiles cleanly to standard ECMA-376 styles.xml and numbering.xml — zero fragile rich-text hacks.')}</p>
          </div>

          <div className="bento-grid">
            {/* Card 1: Interactive Inheritance Cascade */}
            <article className="bento-card bento-cascade">
              <div className="bento-card-head">
                <div>
                  <span className="bento-tag"><GitFork size={13} />basedOn {t('级联继承', 'Inheritance')}</span>
                  <h3>{t('改一处基准样式，派生样式自动联动', 'Edit one base style, cascade everywhere')}</h3>
                  <p>{t('试着切换下方基准字体，观察子样式如何继承字体、同时保留各自字号与缩进覆盖：', 'Switch the base font below — child styles inherit the family automatically while keeping their own size and indent overrides:')}</p>
                </div>
                <div className="bento-chips" role="group" aria-label={t('切换基准字体', 'Switch base font')}>
                  {(Object.keys(basePresets) as BasePreset[]).map(key => (
                    <button
                      key={key}
                      type="button"
                      className={basePreset === key ? 'active' : ''}
                      onClick={() => setBasePreset(key)}
                    >
                      {basePresets[key].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="cascade-diagram" style={{ fontFamily: activeBase.family }}>
                <div className="cascade-root">
                  <span className="cascade-badge">{t('基准 · Normal', 'Base · Normal')}</span>
                  <strong>{activeBase.fontName} · {activeBase.size} · {activeBase.line}</strong>
                </div>
                <div className="cascade-branches">
                  <div className="cascade-node">
                    <small>{t('继承字体 · 覆盖首行 +2 字符', 'Inherits font · Overrides +2 char')}</small>
                    <p style={{ textIndent: '2em' }}>{t('报告正文自动沿用当前基准字体族，无需重复设置。', 'Body text follows the base font family automatically.')}</p>
                  </div>
                  <div className="cascade-node">
                    <small>{t('继承字体 · 覆盖左缩进与底纹', 'Inherits font · Overrides quote box')}</small>
                    <p className="cascade-quote">{t('引文块保持自己的边框与内缩进，字体同步更新。', 'Blockquote keeps its left border while updating its font.')}</p>
                  </div>
                </div>
              </div>
            </article>

            {/* Card 2: Interactive 9-Level Numbering Simulator */}
            <article className="bento-card bento-numbering">
              <div className="bento-card-head">
                <span className="bento-tag"><ListTree size={13} />{t('九级多级列表', '9-Level Dynamic Lists')}</span>
                <h3>{t('真正的动态重算与跨章重启', 'Dynamic numbering & smart restarts')}</h3>
                <p>{t('列表层级与标题样式双向关联（pStyle ↔ numPr），拒绝把死序号敲进正文：', 'Levels link reciprocally to paragraph styles (pStyle ↔ numPr) with automatic chapter resets:')}</p>
                <div className="bento-chips" role="group" aria-label={t('切换编号制式', 'Switch numbering scheme')}>
                  {(Object.keys(seqPresets) as SeqPreset[]).map(key => (
                    <button
                      key={key}
                      type="button"
                      className={seqPreset === key ? 'active' : ''}
                      onClick={() => setSeqPreset(key)}
                    >
                      {seqPresets[key].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="seq-box">
                <div className="seq-box-meta">{activeSeq.rule}</div>
                <ul className="seq-list">
                  {activeSeq.items.map((item, idx) => (
                    <li key={idx} style={{ paddingLeft: `${item.level * 18}px` }} className={item.reset ? 'is-reset' : ''}>
                      <span className="seq-marker">{item.marker}</span>
                      <span className="seq-text">{item.text}</span>
                      {item.reset && <em className="seq-pill">{t('自动归 1', 'Auto reset')}</em>}
                    </li>
                  ))}
                </ul>
              </div>
            </article>

            {/* Card 3: Interactive Conditional Table Regions */}
            <article className="bento-card bento-table">
              <div className="bento-card-head">
                <span className="bento-tag"><Table2 size={13} />tblStylePr {t('条件区域', 'Table Regions')}</span>
                <h3>{t('按区域开关表头、条带与汇总行', 'Toggle conditional table regions')}</h3>
                <p>{t('点选下方区域开关，体验 Word 原生表格条件区域的叠加逻辑：', 'Click region switches below to preview how native Word conditional table regions layer:')}</p>
                <div className="bento-chips" role="group" aria-label={t('表格区域开关', 'Table region switches')}>
                  {([
                    ['header', t('标题行', 'Header row')],
                    ['band', t('隔行条带', 'Row bands')],
                    ['firstCol', t('首列加粗', 'First col')],
                    ['total', t('汇总末行', 'Total row')],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={tblRegions[key]}
                      className={tblRegions[key] ? 'active' : ''}
                      onClick={() => toggleRegion(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mini-table-wrap">
                <table className={`mini-table ${tblRegions.header ? 'has-header' : ''} ${tblRegions.band ? 'has-band' : ''} ${tblRegions.firstCol ? 'has-firstcol' : ''} ${tblRegions.total ? 'has-total' : ''}`}>
                  <thead>
                    <tr>
                      <th>{t('部门', 'Team')}</th>
                      <th>Q3</th>
                      <th>Q4</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr><td>{t('核心引擎', 'Core XML')}</td><td>98.4%</td><td>99.6%</td></tr>
                    <tr><td>{t('版式预设', 'Presets')}</td><td>24</td><td>31</td></tr>
                    <tr><td>{t('合计 / 均值', 'Total / Avg')}</td><td>99.0%</td><td>99.8%</td></tr>
                  </tbody>
                </table>
              </div>
            </article>

            {/* Card 4: Full Studio Window Showcase */}
            <article className="bento-card bento-studio">
              <div className="bento-studio-copy">
                <span className="bento-tag"><Eye size={13} />{t('三栏一体化工作区', 'All-in-One Visual Workspace')}</span>
                <h3>{t('目录、精细参数与纸面预览同屏联动', 'Library, precision inspector, and live sheet side by side')}</h3>
                <p>
                  {t(
                    '支持中文字号对应磅值、字符（char）与行（line）相对单位、制表位前导符、OpenType 连字及编号序列压力测试；修改自动保存在本地浏览器，随时通过 JSON 备份迁移。',
                    'Configure East Asian & Latin font slots, character/line relative units, tab leaders, OpenType features, and 9-level numbering stress tests — saved automatically in your browser.'
                  )}
                </p>
                <div className="studio-highlights">
                  <span><Layers size={14} />{t('最多 200 个样式 · 30 套列表', 'Up to 200 styles · 30 lists')}</span>
                  <span><FileCheck2 size={14} />{t('可附带样式验收样张导出', 'Optional style review sample export')}</span>
                  <span><Lock size={14} />{t('无需注册 · 零云端上传', 'No account · Zero uploads')}</span>
                </div>
                <a className="home-studio-enter" href="#workspace">
                  {t('打开完整可视化工作区', 'Open the full visual workspace')}
                  <ArrowRight size={16} />
                </a>
              </div>

              <a className="bento-studio-frame" href="#workspace" aria-label={ui('查看工作区')}>
                <div className="studio-window-bar" aria-hidden="true">
                  <span /><span /><span />
                  <small>docxstyle.com/#workspace</small>
                </div>
                <img
                  src={locale === 'en' ? '/images/workspace-preview-en.png' : '/images/workspace-preview.png'}
                  width="1440"
                  height="960"
                  alt={ui('字序真实工作区：左侧样式目录、中间格式设置、右侧文档预览')}
                />
              </a>
            </article>
          </div>
        </section>

        {/* AGENT INTEGRATION SECTION */}
        <section className="home-ai" id="home-agent">
          <div className="home-ai-inner">
            <div className="home-ai-copy">
              <span className="home-ai-eyebrow"><Terminal size={14} />SKILL · MCP</span>
              <h2>{ui('接入 Agent，自动建立与修改 Word 样式')}</h2>
              <p>{ui('提供官方 Agent Skill 与本地 MCP 服务，文档始终在本机处理，无需上传云端。')}</p>
              <div className="home-ai-scenarios">
                <article>
                  <strong>01 · {ui('从零生成规范模板')}</strong>
                  <p>{ui('由 Agent 基于报告或空白预设配置标题、正文、表格与九级编号，直接导出 DOCX 或 DOTX 模板。')}</p>
                </article>
                <article>
                  <strong>02 · {ui('保留正文原位更新')}</strong>
                  <p>{ui('由 Agent 读取本地已有 Word 文档，在完整保留正文、表格、页眉页脚与图片的前提下更新样式和页面边距。')}</p>
                </article>
              </div>
              <div className="home-ai-actions">
                <a className="button secondary home-skill-download" href="/skills/docxstyle/SKILL.md" download="SKILL.md">
                  <Download size={15} />
                  {ui('下载 SKILL.md')}
                </a>
                <a className="home-ai-more" href="#guide-agent">
                  {ui('查看 Agent 接入说明')}
                  <ArrowRight size={16} />
                </a>
              </div>
            </div>

            <div className="home-ai-card">
              <div className="home-ai-card-bar">
                <div className="home-ai-tabs" role="tablist" aria-label={ui('Agent 接入方式')}>
                  {([
                    ['prompt', ui('发给 Agent')],
                    ['cli', ui('命令行安装')],
                    ['mcp', ui('本地 MCP')],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={agentTab === key}
                      className={agentTab === key ? 'active' : ''}
                      onClick={() => { setAgentTab(key); setCopiedKey(null); }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="home-ai-blocks">
                {blocks[agentTab].map((block, index) => {
                  const key = `${agentTab}-${index}`;
                  const isCopied = copiedKey === key;
                  return (
                    <div className="home-ai-block" key={key}>
                      <div className="home-ai-block-head">
                        <p className="home-ai-caption">{block.caption}</p>
                        <button type="button" className="home-ai-copy-btn" onClick={() => copyBlock(key, block.code)}>
                          {isCopied ? <Check size={13} /> : <Copy size={13} />}
                          {isCopied ? ui('已复制') : block.copyLabel}
                        </button>
                      </div>
                      <pre className="home-ai-code"><code>{block.code}</code></pre>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="home-footer">
        <div className="footer-closing">
          <div>
            <span className="footer-eyebrow">WORD STYLE STUDIO · DOCXSTYLE</span>
            <h2>
              {ui('让格式有序，')}
              <br />
              {ui('让表达自由。')}
            </h2>
          </div>
          <div className="footer-cta-stack">
            <a className="footer-enter" href="#workspace">
              {entry}
              <ArrowRight size={20} />
            </a>
            <a className="footer-guide-link" href="#guide-start">
              {t('第一次使用？阅读 14 章完整指南 →', 'New to Word styles? Read the 14-chapter guide →')}
            </a>
          </div>
        </div>
        <div className="footer-directory">
          <div className="footer-identity">
            <a href="#home-top" className="footer-logo">
              <img src="/favicon.svg?v=2" alt="" width="38" height="38" />
              <strong>{ui('字序')}</strong>
            </a>
            <p>
              {ui('从一套格式规则，')}
              <br />
              {ui('到下一份 Word 文档。')}
            </p>
          </div>
          <nav aria-label={ui('工作区入口')}>
            <h3>{ui('开始使用')}</h3>
            <a href="#workspace">{ui('工作区')}</a>
            <a href="#workspace-example">{ui('从示例开始')}</a>
            <a href="#workspace-blank">{ui('从空白开始')}</a>
          </nav>
          <nav aria-label={ui('帮助文档')}>
            <h3>{ui('了解字序')}</h3>
            <a href="#guide">{ui('使用文档')}</a>
            <a href="#guide-agent">{ui('接入 Agent')}</a>
            <a href="#guide-concepts">{ui('样式基础')}</a>
            <a href="#guide-faq">{ui('常见问题')}</a>
          </nav>
          <nav aria-label={ui('作者与项目链接')}>
            <h3>{ui('保持联系')}</h3>
            <a href="https://github.com/Eric-Zhou-0302/Word-Style-Studio" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
            <a href="https://www.npmjs.com/package/docxstyle" target="_blank" rel="noopener noreferrer">npm · docxstyle ↗</a>
            <a href="https://ericzhou.net/" target="_blank" rel="noopener noreferrer">{ui('个人主页 ↗')}</a>
          </nav>
        </div>
        <div className="footer-bottom">
          <span><a href="https://ericzhou.net/" target="_blank" rel="noopener noreferrer">Eric Zhou</a></span>
          <span>{ui('字序 · Word Style Studio')} · v{version} · MIT License</span>
        </div>
      </footer>
    </div>
  );
}
