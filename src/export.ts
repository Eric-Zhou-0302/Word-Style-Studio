import { colorRole, colorSlots, defaultTheme, fontGroups, fontRole, palette, wordColor, type Theme } from './theme';
import { strToU8, zipSync } from 'fflate';
import { baseParagraph, baseRun, listKind, listKindLabels, mergeParagraph, paragraphStyle, regionNames, resolveStyle, resolveTableStyle, styleChain, stableHex, tableRegionFormat, validateProject } from './model';
import type { Border, Borders, Level, Paragraph, Project, Run, Style, Table } from './model';
import type { Locale } from './i18n';
import { defaultTableLook, tablePreviewSize } from './tablePreview';

export interface ExportOptions { format?: 'docx' | 'dotx'; sample?: boolean; locale?: Locale }
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const NS = `xmlns:w="${W}" xmlns:r="${R}" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" mc:Ignorable="w14"`;
const escape = (value: string | number) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;').replaceAll('\n', '&#10;').replaceAll('\r', '&#13;').replaceAll('\t', '&#9;');
const attrs = (values: Record<string, string | number | undefined>) => Object.entries(values).filter(([, value]) => value !== undefined).map(([key, value]) => ` ${key}="${escape(value!)}"`).join('');
const leaf = (tag: string, values: Record<string, string | number | undefined> = {}) => `<${tag}${attrs(values)}/>`;
const val = (tag: string, value: string | number | undefined) => value === undefined ? '' : leaf(`w:${tag}`, { 'w:val': value });
const bool = (tag: string, value: boolean | undefined) => value === undefined ? '' : val(tag, value ? 1 : 0);
const cm = (value: number) => Math.round(value * 1440 / 2.54);
const pt = (value: number) => Math.round(value * 20);
function colorAttributes(key:string,value?:string) {
  if (!value) return {};
  const role=colorRole(value);
  return role ? { [key]:'auto', [key==='w:fill'?'w:themeFill':'w:themeColor']:wordColor[role] } : { [key]:value.slice(1).toUpperCase() };
}
const wrap = (tag: string, body: string) => body ? `<w:${tag}>${body}</w:${tag}>` : '';
const shade = (value: string | undefined) => value === undefined ? '' : leaf('w:shd', { 'w:val': 'clear', 'w:color': 'auto', ...colorAttributes('w:fill',value) });

// 同类型 basedOn 链内保留显式开关；字符样式叠加到段落文字时，由 Word 应用 toggle 语义。
function runProperties(run: Run, inherited: Run = baseRun, style = false): string {
  const toggle = (tag: string, value: boolean | undefined) => style && value === true ? leaf(`w:${tag}`) : bool(tag, value);
  let xml = '';
  if (run.font !== undefined || run.latinFont !== undefined) xml += leaf('w:rFonts', {
    ...(fontRole(run.latinFont) ? {'w:asciiTheme':fontRole(run.latinFont),'w:hAnsiTheme':fontRole(run.latinFont)} : {'w:ascii':run.latinFont,'w:hAnsi':run.latinFont}),
    ...(fontRole(run.font) ? {'w:eastAsiaTheme':fontRole(run.font)} : {'w:eastAsia':run.font}),
    ...(fontRole(run.latinFont)?{'w:cstheme':fontRole(run.latinFont)}:{'w:cs':run.latinFont}),
  });
  xml += toggle('b', run.bold) + toggle('bCs', run.bold);
  xml += toggle('i', run.italic) + toggle('iCs', run.italic);
  xml += toggle('caps', run.caps) + toggle('smallCaps', run.smallCaps);
  if (run.strike !== undefined) {
    xml += toggle('strike', run.strike === 'single');
    xml += bool('dstrike', run.strike === 'double');
  }
  for (const key of ['outline', 'shadow', 'emboss', 'imprint'] as const) xml += toggle(key, run[key]);
  xml += bool('noProof', run.noProof) + toggle('vanish', run.hidden);
  xml += run.color ? leaf('w:color',colorAttributes('w:val',run.color)) : '';
  xml += val('spacing', run.spacing === undefined ? undefined : pt(run.spacing));
  xml += val('w', run.scale === undefined ? undefined : Math.round(run.scale));
  xml += val('kern', run.kerning === undefined ? undefined : Math.round(run.kerning * 2));
  xml += val('position', run.position === undefined ? undefined : Math.round(run.position * 2));
  xml += val('sz', run.size === undefined ? undefined : Math.round(run.size * 2));
  xml += val('szCs', run.size === undefined ? undefined : Math.round(run.size * 2));
  if (run.underline !== undefined || run.underlineColor !== undefined) xml += leaf('w:u', { 'w:val': run.underline ?? inherited.underline ?? 'none', ...colorAttributes('w:color',run.underlineColor) });
  xml += shade(run.shading) + val('vertAlign', run.script);
  if (run.language !== undefined) {
    // Mac Word 会把标为中文/日文的西文按东亚字体排版，甚至忽略手动换西文字体。
    // val 管西文校对，eastAsia 管中日文；不能把东亚语言同时写进两个槽。
    const western = run.language === 'en-US' || run.language === 'en-GB';
    xml += leaf('w:lang', { 'w:val': western ? run.language : 'en-US', 'w:eastAsia': western ? undefined : run.language });
  }
  for (const key of ['ligatures', 'numForm', 'numSpacing'] as const) if (run[key] !== undefined) xml += leaf(`w14:${key}`, { 'w14:val': run[key] });
  if (run.contextualAlternates !== undefined) xml += leaf('w14:cntxtAlts', { 'w14:val': run.contextualAlternates ? 1 : 0 });
  return wrap('rPr', xml);
}

function border(tag: string, item: Border): string {
  return leaf(`w:${tag}`, { 'w:val': item.style, 'w:sz': Math.round(item.width * 8), 'w:space': Math.round(item.space), ...colorAttributes('w:color',item.color) });
}
function borders(items: Borders | undefined, type: 'pBdr' | 'tblBorders' | 'tcBorders'): string {
  if (!items) return '';
  const keys: (keyof Borders)[] = type === 'pBdr' ? ['top', 'left', 'bottom', 'right', 'between'] : ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'];
  return wrap(type, keys.map(key => items[key] ? border(key, items[key]!) : '').join(''));
}

interface ParagraphOptions { numbering?: string; styleId?: string; listIndent?: boolean }
function paragraphProperties(p: Paragraph, inherited: Paragraph = baseParagraph, { numbering = '', styleId, listIndent }: ParagraphOptions = {}): string {
  const effective = mergeParagraph(inherited, p);
  let xml = val('pStyle', styleId);
  for (const key of ['keepNext', 'keepLines', 'pageBreakBefore', 'widowControl'] as const) xml += bool(key, p[key]);
  xml += numbering + bool('suppressLineNumbers', p.suppressLineNumbers) + borders(p.borders, 'pBdr') + shade(p.shading);
  if (p.tabs?.length) xml += wrap('tabs', [...p.tabs].sort((a, b) => a.position - b.position).map(tab => leaf('w:tab', { 'w:val': tab.alignment, 'w:leader': tab.leader, 'w:pos': cm(tab.position) })).join(''));
  for (const key of ['suppressAutoHyphens', 'kinsoku', 'wordWrap', 'overflowPunct', 'autoSpaceDE', 'autoSpaceDN', 'bidi', 'snapToGrid'] as const) xml += bool(key, p[key]);
  const spacing: Record<string, string | number | undefined> = {};
  for (const key of ['before', 'after'] as const) {
    const amount = p[key] ?? (effective.spacingUnit !== inherited.spacingUnit ? effective[key] : undefined);
    if (amount !== undefined) {
      // Word 优先使用非零行数；切回磅时清除继承行数，零行则清除可能继承的磅值。
      if (effective.spacingUnit === 'pt' && inherited.spacingUnit === 'line') spacing[`w:${key}Lines`] = 0;
      if (effective.spacingUnit === 'line' && Math.round(amount * 100) === 0) spacing[`w:${key}`] = 0;
      spacing[`w:${key}${effective.spacingUnit === 'line' ? 'Lines' : ''}`] = effective.spacingUnit === 'line' ? Math.round(amount * 100) : pt(amount);
    }
    if (p[`${key}Auto`] !== undefined) spacing[`w:${key}Autospacing`] = p[`${key}Auto`] ? 1 : 0;
  }
  if (p.line !== undefined || p.lineRule !== undefined) {
    spacing['w:line'] = Math.round((effective.line ?? 1.5) * (effective.lineRule === 'auto' ? 240 : 20));
    spacing['w:lineRule'] = effective.lineRule ?? 'auto';
  }
  if (Object.keys(spacing).length) xml += leaf('w:spacing', spacing);
  const indent: Record<string, number> = {};
  for (const key of ['left', 'right', 'firstLine'] as const) {
    if (listIndent && key !== 'right') continue;
    const amount = p[key] ?? (effective.indentUnit !== inherited.indentUnit ? effective[key] : undefined);
    if (amount === undefined) continue;
    // 在原 basedOn 链内清除字符缩进，再写入对应的物理距离。首行和悬挂共用一个有符号的值。
    if (effective.indentUnit === 'cm' && inherited.indentUnit === 'char') indent[`w:${key}Chars`] = 0;
    if (key === 'firstLine') {
      const direction = amount < 0 ? 'hanging' : 'firstLine';
      // 首行与悬挂的互斥规则也适用于字符单位；即使 hangingChars 为 0，也不能与 firstLineChars 一起输出。
      indent[`w:${direction}${effective.indentUnit === 'char' ? 'Chars' : ''}`] = effective.indentUnit === 'char' ? Math.round(Math.abs(amount) * 100) : cm(Math.abs(amount));
    } else {
      indent[`w:${key}${effective.indentUnit === 'char' ? 'Chars' : ''}`] = effective.indentUnit === 'char' ? Math.round(amount * 100) : cm(amount);
    }
  }
  if (Object.keys(indent).length) xml += leaf('w:ind', indent);
  xml += bool('contextualSpacing', p.contextualSpacing) + bool('mirrorIndents', p.mirrorIndents);
  xml += val('jc', p.alignment) + val('textAlignment', p.textAlignment) + val('outlineLvl', p.outlineLevel);
  return wrap('pPr', xml);
}

function tableProperties(table: Table): string {
  const allBorders = Object.fromEntries(['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(key => [key, table.border]));
  return wrap('tblPr', val('tblStyleRowBandSize', table.rowBandSize) + val('tblStyleColBandSize', table.colBandSize) + val('jc', table.alignment)
    + leaf('w:tblCellSpacing', { 'w:w': cm(table.cellSpacing), 'w:type': 'dxa' })
    + borders(allBorders, 'tblBorders') + shade(table.shading)
    + wrap('tblCellMar', (['top', 'left', 'bottom', 'right'] as const).map(key => leaf(`w:${key}`, { 'w:w': cm(table.cellMargins?.[key]??table.cellMargin), 'w:type': 'dxa' })).join('')))
    + wrap('tcPr', shade(table.shading) + val('vAlign', table.verticalAlign));
}

function numPr(numId: number, level?: number): string {
  return wrap('numPr', val('ilvl', level) + val('numId', numId));
}
function styleMetadata(style: Style, companion = false): string {
  if (companion) return '<w:hidden/><w:semiHidden/><w:unhideWhenUsed w:val="off"/>';
  return (style.autoUpdate ? '<w:autoRedefine/>' : '')
    + (style.hidden && !style.unhideWhenUsed ? '<w:hidden/>' : '')
    + val('uiPriority', style.priority)
    + (style.hidden && style.unhideWhenUsed ? '<w:semiHidden/>' : !style.hidden ? '<w:semiHidden w:val="off"/>' : '')
    + (style.unhideWhenUsed ? '<w:unhideWhenUsed/>' : '')
    + (style.quickFormat ? '<w:qFormat/>' : '');
}

function sampleTableStyleId(project: Project): string {
  const ids = new Set([...project.styles.flatMap(s => [s.id, s.id + 'Char']), ...project.lists.map(l => l.id)]);
  let id = 'StudioTableSample'; while (ids.has(id)) id += '_'; return id;
}
function stylesPart(project: Project, sample = false, locale: Locale = 'zh', numOffset = 0): string {
  const visibleLists = (['multilevel','bullet','numbered'] as const).flatMap(kind => project.lists.filter(list => listKind(list) === kind));
  const lastStylePriority = Math.max(...project.styles.map(style => style.priority));
  const listPriority = new Map(visibleLists.map((list, index) => [list.id, lastStylePriority + index + 1]));
  const numberingByStyle = new Map<string, string>();
  project.lists.forEach((list, index) => {
    list.levels.forEach((level, levelIndex) => {
      if (level.linkedStyle) numberingByStyle.set(level.linkedStyle, numPr(numOffset + index + 1, levelIndex));
    });
  });
  let xml = wrap('docDefaults', wrap('rPrDefault', runProperties({ ...baseRun, shading: undefined })) + wrap('pPrDefault', paragraphProperties({ ...baseParagraph, shading: undefined })));
  xml += '<w:latentStyles w:defLockedState="0" w:defUIPriority="99" w:defSemiHidden="1" w:defUnhideWhenUsed="0" w:defQFormat="0"/>';
  if (!project.styles.some(s=>s.id==='Normal')) xml += '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:hidden/><w:semiHidden/><w:unhideWhenUsed w:val="off"/></w:style>';
  if (sample) xml += `<w:style w:type="paragraph" w:customStyle="1" w:styleId="${sampleTableStyleId(project)}">${val('name', locale === 'en' ? 'Table Sample Text' : '表格示例正文')}<w:hidden/><w:semiHidden/><w:unhideWhenUsed w:val="off"/></w:style>`;
  for (const style of project.styles) {
    const base = project.styles.find(s => s.id === style.basedOn);
    const inherited = base ? resolveStyle(project, base) : { run: baseRun, paragraph: baseParagraph };
    const resolved = resolveStyle(project, style);
    let body = val('name', style.name) + (style.aliases ? val('aliases', style.aliases) : '') + val('basedOn', style.basedOn);
    if (paragraphStyle(style)) body += val('next', style.next);
    if (style.type === 'linked') body += val('link', `${style.id}Char`);
    body += styleMetadata(style);
    if (style.type !== 'character') {
      const numbering = numberingByStyle.get(style.id);
      const cancelNumbering = numbering === undefined && base !== undefined && numberingByStyle.has(base.id);
      // Word 的 numId=0 也会清除继承的左缩进和首行/悬挂缩进。仅在脱离父样式编号时写入，并补回这两项。
      const paragraph = cancelNumbering
        ? { ...style.paragraph, left: resolved.paragraph.left, firstLine: resolved.paragraph.firstLine }
        : style.paragraph;
      body += paragraphProperties(paragraph, inherited.paragraph, { numbering: cancelNumbering ? numPr(0) : numbering, listIndent: !!numbering });
    }
    body += runProperties(style.run, inherited.run, style.type !== 'table');
    if (style.type === 'table' && style.table) {
      const parentTable = base && resolveTableStyle(project, base);
      body += tableProperties(style.table);
      for (const name of regionNames) {
        const region = style.table.regions[name];
        if (!region) continue;
        const format = tableRegionFormat(resolved, parentTable?.regions[name]);
        const cell = borders(region.borders, 'tcBorders') + shade(region.shading) + val('vAlign', region.verticalAlign);
        body += `<w:tblStylePr w:type="${name}">${paragraphProperties(region.paragraph, format.paragraph)}${runProperties(region.run, format.run)}${wrap('tcPr', cell)}</w:tblStylePr>`;
      }
    }
    xml += `<w:style${attrs({ 'w:type': style.type === 'linked' ? 'paragraph' : style.type, 'w:customStyle': (style.id === 'Normal'||style.id==='TableNormal'&&style.type==='table') ? 0 : 1, 'w:default': (style.id === 'Normal'||style.id==='TableNormal'&&style.type==='table') ? 1 : undefined, 'w:styleId': style.id })}>${body}</w:style>`;
    if (style.type === 'linked') {
      // 字符副本可继承最近的链接祖先，其余段落祖先只贡献显式字体属性。
      const chain = styleChain(project, style);
      const ancestor = chain.slice(0, -1).reverse().find(entry => entry.type === 'linked');
      const linkedBase = ancestor && `${ancestor.id}Char`;
      const run: Run = {};
      for (const entry of chain.slice(ancestor ? chain.indexOf(ancestor) + 1 : 0)) {
        Object.assign(run, Object.fromEntries(Object.entries(entry.run).filter(([, value]) => value !== undefined)));
      }
      xml += `<w:style w:type="character" w:customStyle="1" w:styleId="${escape(style.id)}Char">${val('name', `${style.name}${locale === 'en' ? ' (Character)' : '（字符）'}`)}${val('basedOn', linkedBase)}${val('link', style.id)}${styleMetadata(style, true)}${runProperties(run, inherited.run, true)}</w:style>`;
    }
  }
  project.lists.forEach((list, index) => {
    // ilvl 只表示命名样式的应用层级，不保证所有 Word 版本画廊的缩略图选层。
    xml += `<w:style w:type="numbering" w:customStyle="1" w:styleId="${escape(list.id)}">${val('name', list.name)}${val('uiPriority', listPriority.get(list.id))}<w:semiHidden w:val="off"/><w:unhideWhenUsed w:val="off"/><w:qFormat/>${wrap('pPr', numPr(numOffset + index + 1, list.galleryLevel ?? 0))}</w:style>`;
  });
  return `${XML}<w:styles ${NS}>${xml}</w:styles>`;
}

function levelProperties(project: Project, level: Level, index: number, pictureId?: number): string {
  // 默认“上一层及更高层重启”用省略表达；Word 不接受显式 lvlRestart=8。
  const restart = index > 0 && level.restart === index ? undefined : level.restart;
  let body = val('start', level.start) + val('numFmt', level.picture ? 'bullet' : level.format) + val('lvlRestart', restart)
    + val('pStyle', level.linkedStyle) + bool('isLgl', level.legal) + val('suff', level.follow)
    + val('lvlText', level.picture ? '•' : level.format === 'none' ? '' : level.text) + val('lvlPicBulletId', pictureId) + val('lvlJc', level.alignment);
  // 层级拥有编号位置；清除基础段落可能留下的字符缩进，保留可在 Word 中直接编辑的层级位置。
  const indent = { 'w:leftChars': 0, 'w:firstLineChars': 0, 'w:left': cm(level.indent), [level.hanging < 0 ? 'w:firstLine' : 'w:hanging']: cm(Math.abs(level.hanging)) };
  body += wrap('pPr', (level.follow === 'tab' ? wrap('tabs', leaf('w:tab', { 'w:val': 'num', 'w:pos': cm(level.tabPosition) })) : '') + leaf('w:ind', indent));
  const linked = project.styles.find(style => style.id === level.linkedStyle);
  body += runProperties(level.run, linked && resolveStyle(project, linked).run);
  return `<w:lvl w:ilvl="${index}">${body}</w:lvl>`;
}

interface Picture { id: number; path: string; data: Uint8Array; level: Level }
function collectPictures(project: Project, offset = 0): Picture[] {
  const pictures: Picture[] = [];
  project.lists.forEach(list => list.levels.forEach(level => {
    if (!level.picture) return;
    const [, type, encoded] = /^data:image\/(png|jpeg);base64,(.+)$/.exec(level.picture.data)!;
    const decoded = atob(encoded);
    pictures.push({ id: offset + pictures.length + 1, path: `media/bullet${pictures.length + 1}.${type === 'jpeg' ? 'jpg' : 'png'}`, data: Uint8Array.from(decoded, c => c.charCodeAt(0)), level });
  }));
  return pictures;
}
function numberingPart(project: Project, pictures: Picture[], numOffset = 0, abstractOffset = 0): string {
  let xml = pictures.map(picture => {
    const p = picture.level.picture!;
    return `<w:numPicBullet w:numPicBulletId="${picture.id}"><w:pict><v:shape id="_x0000_i${1024 + picture.id}" type="#_x0000_t75" style="width:${p.width}pt;height:${p.height}pt" o:bullet="t"><v:imagedata r:id="rIdBullet${picture.id}" o:title=""/></v:shape></w:pict></w:numPicBullet>`;
  }).join('');
  // 图片采用 Word 的传统图片项目符号容器，尺寸单位为磅。
  if (pictures.length) xml = xml.replace('<w:pict>', '<w:pict><v:shapetype id="_x0000_t75" coordsize="21600,21600" o:spt="75" o:preferrelative="t" path="m@4@5l@4@11@9@11@9@5xe" filled="f" stroked="f"><v:stroke joinstyle="miter"/><v:formulas><v:f eqn="if lineDrawn pixelLineWidth 0"/><v:f eqn="sum @0 1 0"/><v:f eqn="sum 0 0 @1"/><v:f eqn="prod @2 1 2"/><v:f eqn="prod @3 21600 pixelWidth"/><v:f eqn="prod @3 21600 pixelHeight"/><v:f eqn="sum @0 0 1"/><v:f eqn="prod @6 1 2"/><v:f eqn="prod @7 21600 pixelWidth"/><v:f eqn="sum @8 21600 0"/><v:f eqn="prod @7 21600 pixelHeight"/><v:f eqn="sum @10 21600 0"/></v:formulas><v:path o:extrusionok="f" gradientshapeok="t" o:connecttype="rect"/><o:lock v:ext="edit" aspectratio="t"/></v:shapetype>');
  project.lists.forEach((list, index) => {
    xml += `<w:abstractNum w:abstractNumId="${abstractOffset + index}">${val('nsid', stableHex(list.id))}${val('multiLevelType', list.levels.length===1?'singleLevel':'multilevel')}${val('tmpl', stableHex(`template:${list.id}`))}${val('name', list.listNumName || list.name)}${val('styleLink', list.id)}${list.levels.map((level, i) => levelProperties(project, level, i, pictures.find(p => p.level === level)?.id)).join('')}</w:abstractNum>`;
  });
  project.lists.forEach((_, index) => { xml += `<w:num w:numId="${numOffset + index + 1}">${val('abstractNumId', abstractOffset + index)}</w:num>`; });
  return `${XML}<w:numbering ${NS} xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">${xml}</w:numbering>`;
}

function textRun(text: string, styleId?: string): string {
  return `<w:r>${styleId ? wrap('rPr', val('rStyle', styleId)) : ''}<w:t xml:space="preserve">${escape(text)}</w:t></w:r>`;
}
function sampleBody(project: Project, locale: Locale, numOffset: number): string {
  const en = locale === 'en';
  const tableTextStyle = sampleTableStyleId(project);
  let body = `<w:p>${textRun(`${project.name} · ${en ? 'Style Review Samples' : '样式验收样例'}`)}</w:p>`;
  for (const style of project.styles) {
    if (paragraphStyle(style)) body += `<w:p>${paragraphProperties({}, baseParagraph, { styleId: style.id })}${textRun(`${style.name} — ${en ? 'Style preview. The quick brown fox 0123456789.' : '中文样式预览，The quick brown fox 0123456789。'}`)}</w:p>`;
    if (style.type === 'character' || style.type === 'linked') body += `<w:p>${textRun(`${style.name}${en ? ': ' : '：'}`)}${textRun(en ? 'Character style sample AaBb 123' : '字符样式示例 AaBb 123 中文', style.type === 'linked' ? `${style.id}Char` : style.id)}</w:p>`;
    if (style.type === 'table') {
      const table = resolveTableStyle(project, style);
      const { rows: rowCount, cols } = table ? tablePreviewSize(table, defaultTableLook) : { rows: 4, cols: 3 };
      const width = Math.floor(7200 / cols);
      const grid = leaf('w:gridCol', { 'w:w': width }).repeat(cols);
      const rows = Array.from({ length: rowCount }, (_, row) => `<w:tr>${Array.from({ length: cols }, (_, col) => `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:pStyle w:val="${tableTextStyle}"/></w:pPr>${textRun(row === 0 ? `${style.name} · ${en ? 'Column' : '栏'} ${col + 1}` : en ? `Row ${row} · Column ${col + 1}` : `第 ${row} 行 · 第 ${col + 1} 列`)}</w:p></w:tc>`).join('')}</w:tr>`).join('');
      body += `<w:tbl><w:tblPr>${val('tblStyle', style.id)}<w:tblW w:w="0" w:type="auto"/><w:tblLook w:val="01E0" w:firstRow="1" w:lastRow="1" w:firstColumn="1" w:lastColumn="1" w:noHBand="0" w:noVBand="0"/></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${rows}</w:tbl><w:p/>`;
    }
  }
  project.lists.forEach((list, index) => {
    const kind = listKind(list);
    const label = en ? { multilevel: 'Multilevel list', bullet: 'Bulleted list', numbered: 'Numbered list' }[kind] : listKindLabels[kind];
    body += `<w:p>${textRun(`${label}${en ? ': ' : '：'}${list.name}`)}</w:p>`;
    // 先走完整九级，再回到上级；验收文档中的编号始终由 Word 动态计算。
    (list.levels.length===1?[0,0,0]:[...list.levels.map((_, i) => i), 0, 1, 2, 1]).forEach(level => {
      body += `<w:p>${paragraphProperties({}, baseParagraph, { numbering: numPr(numOffset + index + 1, level), styleId: list.levels[level].linkedStyle })}${textRun(en ? `Level ${level + 1} list content` : `第 ${level + 1} 级列表内容`)}</w:p>`;
    });
  });
  return body;
}
function documentPart(project: Project, sample: boolean, locale: Locale, numOffset = 0): string {
  const sizes = { A4: [11906, 16838], A5: [8391, 11906], Letter: [12240, 15840] };
  const dimensions = [...sizes[project.page.size]];
  if (project.page.orientation === 'landscape') dimensions.reverse();
  const page = project.page;
  const section = `<w:sectPr>${leaf('w:pgSz', { 'w:w': dimensions[0], 'w:h': dimensions[1], 'w:orient': page.orientation })}${leaf('w:pgMar', { 'w:top': cm(page.top), 'w:right': cm(page.right), 'w:bottom': cm(page.bottom), 'w:left': cm(page.left), 'w:header': cm(page.header??1.27), 'w:footer': cm(page.footer??1.27), 'w:gutter': cm(page.gutter) })}<w:cols w:space="720"/><w:docGrid w:type="lines" w:linePitch="312"/></w:sectPr>`;
  return `${XML}<w:document ${NS}><w:body>${sample ? sampleBody(project, locale, numOffset) : '<w:p><w:pPr><w:pStyle w:val="Normal"/></w:pPr></w:p>'}${section}</w:body></w:document>`;
}
const relationships = (entries: { id: string; type: string; target: string }[]) => `${XML}<Relationships xmlns="${PKG}">${entries.map(entry => leaf('Relationship', { Id: entry.id, Type: entry.type, Target: entry.target })).join('')}</Relationships>`;

function themePart(theme:Theme=defaultTheme) {
  const colors=palette(theme);
  const colorXml=colorSlots.map(slot=>`<a:${slot}><a:srgbClr val="${colors[slot].slice(1)}"/></a:${slot}>`).join('');
  const groups=fontGroups(theme);
  const fontXml=(['major','minor'] as const).map(key=>{
    const group=groups[key];
    const scripts=Object.entries(group).filter(([k])=>!['latin','ea','cs'].includes(k));
    const faces=['latin','ea','cs'].map(k=>leaf('a:'+k,{typeface:group[k]||''})).join('');
    return `<a:${key}Font>${faces}${scripts.map(([script,typeface])=>leaf('a:font',{script,typeface})).join('')}</a:${key}Font>`;
  }).join('');
  const fill='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const format=`<a:fmtScheme name="Standard"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${('<a:ln>'+fill+'</a:ln>').repeat(3)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme>`;
  return `${XML}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office"><a:themeElements><a:clrScheme name="${escape(theme.palette?'Custom':theme.colors)}">${colorXml}</a:clrScheme><a:fontScheme name="${escape(theme.typefaces?'Custom':theme.fonts)}">${fontXml}</a:fontScheme>${format}</a:themeElements></a:theme>`;
}

/** 产生独立 OOXML parts，既供 ZIP 打包，也供结构验收和自家配置往返。 */
export function buildParts(input: Project, options: ExportOptions = {}, offsets: { num?: number; abstract?: number; picture?: number } = {}): Record<string, string | Uint8Array> {
  const project = validateProject(input);
  const locale = options.locale ?? 'zh';
  const pictures = collectPictures(project, offsets.picture);
  const parts: Record<string, string | Uint8Array> = {};
  const mainType = options.format === 'dotx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
  const overrides: Record<string, string> = { '/word/document.xml': mainType, '/word/styles.xml': 'application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml', '/word/numbering.xml': 'application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml', '/word/settings.xml': 'application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml', '/docProps/core.xml': 'application/vnd.openxmlformats-package.core-properties+xml', '/docProps/app.xml': 'application/vnd.openxmlformats-officedocument.extended-properties+xml' };
  parts['word/theme/theme1.xml'] = themePart(project.theme);
  overrides['/word/theme/theme1.xml']='application/vnd.openxmlformats-officedocument.theme+xml';
  parts['[Content_Types].xml'] = `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${[['rels', 'application/vnd.openxmlformats-package.relationships+xml'], ['xml', 'application/xml'], ['json', 'application/json'], ['png', 'image/png'], ['jpg', 'image/jpeg']].map(([Extension, ContentType]) => leaf('Default', { Extension, ContentType })).join('')}${Object.entries(overrides).map(([PartName, ContentType]) => leaf('Override', { PartName, ContentType })).join('')}</Types>`;
  parts['_rels/.rels'] = relationships([{ id: 'rIdDocument', type: `${R}/officeDocument`, target: 'word/document.xml' }, { id: 'rIdCore', type: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', target: 'docProps/core.xml' }, { id: 'rIdApp', type: `${R}/extended-properties`, target: 'docProps/app.xml' }]);
  parts['word/_rels/document.xml.rels'] = relationships([{ id:'rIdTheme', type:R+'/theme', target:'theme/theme1.xml' },{ id: 'rIdStyles', type: `${R}/styles`, target: 'styles.xml' }, { id: 'rIdNumbering', type: `${R}/numbering`, target: 'numbering.xml' }, { id: 'rIdSettings', type: `${R}/settings`, target: 'settings.xml' }, { id: 'rIdStudio', type: 'https://style-studio.local/relationships/project', target: 'style-studio.json' }]);
  parts['word/styles.xml'] = stylesPart(project, options.sample ?? false, locale, offsets.num);
  parts['word/numbering.xml'] = numberingPart(project, pictures, offsets.num, offsets.abstract);
  parts['word/document.xml'] = documentPart(project, options.sample ?? false, locale, offsets.num);
  parts['word/settings.xml'] = `${XML}<w:settings ${NS}><w:zoom w:percent="100"/>${project.page.mirrorMargins?'<w:mirrorMargins/>':''}<w:stylePaneFormatFilter w:allStyles="0" w:customStyles="0" w:latentStyles="0" w:stylesInUse="0" w:headingStyles="0" w:top3HeadingStyles="0" w:visibleStyles="1" w:clearFormatting="0" w:directFormattingOnRuns="0" w:directFormattingOnParagraphs="0" w:directFormattingOnNumbering="0" w:directFormattingOnTables="0"/><w:stylePaneSortMethod w:val="priority"/>${val('defaultTabStop', cm(project.page.defaultTab))}<w:characterSpacingControl w:val="doNotCompress"/><w:updateFields w:val="false"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat><w:themeFontLang w:val="en-US" w:eastAsia="zh-CN"/></w:settings>`;
  parts['word/style-studio.json'] = JSON.stringify(project);
  const application = locale === 'en' ? 'Word Style Studio' : 'Word 样式工作室';
  const description = locale === 'en' ? `${options.sample ? 'Review samples' : 'Blank document'} with custom styles and dynamic multilevel lists` : `包含自定义样式与动态多级列表的${options.sample ? '验收样例' : '空白文档'}`;
  parts['docProps/core.xml'] = `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${escape(project.name)}</dc:title><dc:creator>${application}</dc:creator><dc:description>${description}</dc:description></cp:coreProperties>`;
  parts['docProps/app.xml'] = `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>${application}</Application></Properties>`;
  if (pictures.length) {
    parts['word/_rels/numbering.xml.rels'] = relationships(pictures.map(p => ({ id: `rIdBullet${p.id}`, type: `${R}/image`, target: p.path })));
    pictures.forEach(p => { parts[`word/${p.path}`] = p.data; });
  }
  return parts;
}

export function exportDocument(project: Project, options: ExportOptions = {}): Uint8Array {
  const parts = buildParts(project, options);
  return zipSync(Object.fromEntries(Object.entries(parts).map(([name, content]) => [name, typeof content === 'string' ? strToU8(content) : content])), { level: 6 });
}
