import {themeTarget} from './theme';
import { strToU8, zipSync } from 'fflate';
import { buildParts } from './export';
import { readArchive, type ImportResult } from './import';
import { patchStyleXml } from './stylePatch';
import type { Project, Style } from './model';
import type { Locale } from './i18n';
import { W, WS, R, PKG, CT, XMLNS, MC, attr, elements, descendants, parseXml, serializeXml, wordBody, wordChild, wordChildren } from './xml';

export interface ApplyOptions {
  format?: 'docx' | 'dotx'; locale?: Locale; sectionScope?: 'all' | 'last';
  sourceProject?: Pick<ImportResult, 'project' | 'nativeStyleIds'>;
  removedStyles?: readonly Style[];
}
export interface ApplyResult { bytes: Uint8Array; warnings: string[]; preservedStyles: string[] }

const docPath = 'word/document.xml', stylePath = 'word/styles.xml', numPath = 'word/numbering.xml';
const settingsPath = 'word/settings.xml', ctPath = '[Content_Types].xml';
const docRels = 'word/_rels/document.xml.rels', numRels = 'word/_rels/numbering.xml.rels';
const projectPath = 'word/style-studio.json';
const strictR = 'http://purl.oclc.org/ooxml/officeDocument/relationships';

const sectionOrder = 'headerReference footerReference footnotePr endnotePr type pgSz pgMar paperSrc pgBorders lnNumType pgNumType cols formProt vAlign noEndnote titlePg textDirection bidi rtlGutter docGrid printerSettings sectPrChange'.split(' ');
const settingsOrder = `writeProtection view zoom removePersonalInformation removeDateAndTime doNotDisplayPageBoundaries displayBackgroundShape
  printPostScriptOverText printFractionalCharacterWidth printFormsData embedTrueTypeFonts embedSystemFonts saveSubsetFonts saveFormsData mirrorMargins
  alignBordersAndEdges bordersDoNotSurroundHeader bordersDoNotSurroundFooter gutterAtTop hideSpellingErrors hideGrammaticalErrors activeWritingStyle
  proofState formsDesign attachedTemplate linkStyles stylePaneFormatFilter stylePaneSortMethod documentType mailMerge revisionView trackRevisions
  doNotTrackMoves doNotTrackFormatting documentProtection autoFormatOverride styleLockTheme styleLockQFSet defaultTabStop autoHyphenation
  consecutiveHyphenLimit hyphenationZone doNotHyphenateCaps showEnvelope summaryLength clickAndTypeStyle defaultTableStyle evenAndOddHeaders
  bookFoldRevPrinting bookFoldPrinting bookFoldPrintingSheets drawingGridHorizontalSpacing drawingGridVerticalSpacing displayHorizontalDrawingGridEvery
  displayVerticalDrawingGridEvery doNotUseMarginsForDrawingGridOrigin drawingGridHorizontalOrigin drawingGridVerticalOrigin doNotShadeFormData
  noPunctuationKerning characterSpacingControl printTwoOnOne strictFirstAndLastChars noLineBreaksAfter noLineBreaksBefore savePreviewPicture
  doNotValidateAgainstSchema saveInvalidXml ignoreMixedContent alwaysShowPlaceholderText doNotDemarcateInvalidXml saveXmlDataOnly useXSLTWhenSaving
  saveThroughXslt showXMLTags alwaysMergeEmptyNamespace updateFields hdrShapeDefaults footnotePr endnotePr compat docVars rsids mathPr attachedSchema
  themeFontLang clrSchemeMapping doNotIncludeSubdocsInStats doNotAutoCompressPictures forceUpgrade captions readModeInkLockDown smartTagType
  schemaLibrary shapeDefaults doNotEmbedSmartTags decimalSymbol listSeparator`.split(/\s+/);

function remove(node: Node) { node.parentNode?.removeChild(node); }
function insertOrdered(root: Element, value: Element, order: string[]) {
  const index = order.indexOf(value.localName);
  const before = elements(root).find(e => order.indexOf(e.localName) > index || !order.includes(e.localName) && e.namespaceURI !== root.namespaceURI);
  root.insertBefore(value, before ?? null);
}
function copy(root: Element, element: Element) { return root.ownerDocument.importNode(element, true); }

function includeNamespaces(target: Element, generated: Element, wordOnly = false) {
  if (wordOnly) {
    // 页面及设置只插入标准 w 元素，原根节点的兼容性声明应逐字保留。
    const ns = generated.namespaceURI!;
    if (!target.hasAttributeNS(XMLNS, 'w')) target.setAttributeNS(XMLNS, 'xmlns:w', ns);
    for (const prefix of (target.getAttributeNS(MC, 'Ignorable') ?? '').split(/\s+/).filter(Boolean)) {
      if (!target.lookupNamespaceURI(prefix)) throw new Error('Undeclared mc:Ignorable prefix: ' + prefix);
    }
    return;
  }
  for (const a of Array.from(generated.attributes)) {
    if (a.namespaceURI !== XMLNS || a.name === 'xmlns') continue;
    const existing = target.getAttributeNS(XMLNS, a.localName);
    if (existing && existing !== a.value) throw new Error('Conflicting namespace prefix: ' + a.name);
    if (!existing) target.setAttributeNS(XMLNS, a.name, a.value);
  }
  const ignorable = new Set([target, generated].flatMap(root => (root.getAttributeNS(MC, 'Ignorable') ?? '').split(/\s+/).filter(Boolean)));
  for (const prefix of ignorable) if (!target.lookupNamespaceURI(prefix)) throw new Error('Undeclared mc:Ignorable prefix: ' + prefix);
  if (ignorable.size) target.setAttributeNS(MC, 'mc:Ignorable', [...ignorable].join(' '));
}

function mergePage(document: Document, template: Element, scope: ApplyOptions['sectionScope']) {
  const body = wordBody(document);
  let last = wordChild(body, 'sectPr');
  if (!last) {
    last = document.createElementNS(body.namespaceURI, 'w:sectPr');
    body.appendChild(last);
  }
  const sections = scope === 'last' ? [last] : [last, ...descendants(body, 'sectPr').filter(n => (n.parentNode as Element)?.localName === 'pPr' && (n.parentNode?.parentNode as Element)?.localName === 'p')];
  for (const section of sections) {
    for (const key of ['pgSz', 'pgMar']) {
      const old = wordChild(section, key);
      const fresh = copy(section, wordChild(template, key)!);
      // 保留纸张代码、厂商扩展等方案没有管理的属性。
      if (old) {
        for (const a of Array.from(old.attributes)) if (!fresh.hasAttributeNS(a.namespaceURI, a.localName)) fresh.setAttributeNS(a.namespaceURI, a.name, a.value);
        remove(old);
      }
      insertOrdered(section, fresh, sectionOrder);
    }
  }
}

function mergeSettings(root: Element, fresh: Element, keys: string[]) {
  for (const key of keys) {
    if (key === 'compat' && wordChild(root, key)) continue;
    for (const old of wordChildren(root, key)) remove(old);
    const next = wordChild(fresh, key);
    if (next) insertOrdered(root, copy(root, next), settingsOrder);
  }
}
function maxId(root: Element | undefined, name: string, key: string, floor: number) {
  return wordChildren(root, name).reduce((max, n) => {
    const value = Number(attr(n, key));
    if (!Number.isSafeInteger(value) || value < 0 || value > 2147483000) throw new Error('Invalid Word numbering ID: ' + value);
    return Math.max(value, max);
  }, floor);
}

function mergeRels(root: Element, fresh: Element, adjust?: (rel: Element, id: string) => void) {
  const existing = elements(root);
  const ids = new Set(existing.map(r => r.getAttribute('Id')));
  let sequence = 0;
  for (const entry of elements(fresh)) {
    const rel = copy(root, entry);
    const type = rel.getAttribute('Type');
    if (!adjust) {
      const previous = existing.find(r => r.getAttribute('Type') === type);
      if (previous) {
        const target = previous.getAttribute('Target');
        if (previous.getAttribute('TargetMode') === 'External' || ![rel.getAttribute('Target'), '/word/' + rel.getAttribute('Target'), './' + rel.getAttribute('Target')].includes(target)) {
          throw new Error('Unsupported relationship target for ' + type + ': ' + target);
        }
        continue;
      }
    }
    let id = rel.getAttribute('Id')!;
    while (ids.has(id)) id = 'rId' + ++sequence;
    ids.add(id);
    adjust?.(rel, id);
    rel.setAttribute('Id', id);
    root.appendChild(rel);
  }
}

function mergeTypes(root: Element, fresh: Element, format?: ApplyOptions['format']) {
  for (const entry of elements(fresh)) {
    const isDefault = entry.localName === 'Default';
    const key = isDefault ? 'Extension' : 'PartName';
    const name = entry.getAttribute(key)!;
    if (!isDefault && !name.startsWith('/word/')) continue;
    const existing = elements(root).find(e => e.localName === entry.localName && e.getAttribute(key)?.toLowerCase() === name.toLowerCase());
    if (!existing) root.appendChild(copy(root, entry));
    else if (!isDefault && (name !== '/' + docPath || format)) existing.setAttribute('ContentType', entry.getAttribute('ContentType')!);
  }
}

function idOf(style: Element) { return attr(style, 'styleId')!; }
function nameOf(style: Element) { return attr(wordChild(style, 'name'))?.trim().toLowerCase(); }
function normalized(value: string) { return value.toLowerCase(); }

// 样式同名但 ID 不同时，正文和辅助部件中的引用也须指回新 ID。
function remapStyleRefs(root: Element, renamed: ReadonlyMap<string, string>, removed?: Set<string>, exactIds = false) {
  let changed = false;
  if (renamed.size || removed?.size) for (const name of ['pStyle', 'rStyle', 'tblStyle', 'basedOn', 'next', 'link', 'styleLink', 'numStyleLink', 'defaultTableStyle', 'clickAndTypeStyle']) {
    for (const node of descendants(root, name)) {
      const before = attr(node);
      if (before && removed?.has(before)) { remove(node); changed = true; continue; }
      const after = before && renamed.get(exactIds ? before : normalized(before));
      if (after && after !== before) { node.setAttributeNS(node.namespaceURI, 'w:val', after); changed = true; }
    }
  }
  return changed;
}

function useNativeStyleIds(styles: Element, ids: ReadonlyMap<string, string>) {
  for (const s of wordChildren(styles, 'style')) {
    const native = ids.get(idOf(s));
    if (native) s.setAttributeNS(s.namespaceURI, 'w:styleId', native);
  }
  remapStyleRefs(styles, ids, undefined, true);
}

function embeddedStyleIds(root: Element, previous: Element) {
  const actual = wordChildren(root, 'style');
  const ids = new Map<string, string>();
  for (const s of wordChildren(previous, 'style')) {
    const id = idOf(s), type = attr(s, 'type');
    if (type === 'numbering') continue;
    const candidates = actual.filter(n => attr(n, 'type') === type && nameOf(n) === nameOf(s));
    const original = actual.find(n => idOf(n) === id) ?? (candidates.length === 1 ? candidates[0] : undefined);
    if (!original) continue;
    ids.set(id, idOf(original));
    const link = attr(wordChild(s, 'link')), nativeLink = attr(wordChild(original, 'link'));
    if (type === 'paragraph' && link && nativeLink) ids.set(link, nativeLink);
  }
  return ids;
}

function deletedNativeIds(root: Element, removedStyles: readonly Style[] = []) {
  const ids = new Set<string>(), native = wordChildren(root, 'style');
  for (const style of removedStyles) {
    const type = style.type === 'linked' ? 'paragraph' : style.type;
    const original = native.find(s => idOf(s) === style.id) ??
      native.find(s => attr(s, 'type') === type && nameOf(s) === normalized(style.name.trim()));
    const id = original ? idOf(original) : style.id;
    ids.add(id);
    if (style.type === 'linked') {
      const linked = attr(wordChild(original, 'link')) ?? style.id + 'Char';
      const companion = native.find(s => idOf(s) === linked && attr(s, 'type') === 'character');
      if (companion && attr(wordChild(companion, 'link')) === id) ids.add(linked);
    }
  }
  return ids;
}

function prepareStyleEdits(root: Element, previous: Element, fresh: Element, removed: Set<string>, rebuildNumbering: boolean) {
  const originals = new Map(wordChildren(root, 'style').map(s => [idOf(s), s]));
  const before = new Map(wordChildren(previous, 'style').map(s => [idOf(s), s]));
  const next = new Set(wordChildren(fresh, 'style').map(idOf));
  for (const [id, s] of before) {
    if (!next.has(id) && attr(s, 'type') !== 'numbering') removed.add(id);
  }
  for (const s of wordChildren(fresh, 'style')) {
    if (attr(s, 'type') === 'numbering') { if (!rebuildNumbering) remove(s); continue; }
    const original = originals.get(idOf(s)), prior = before.get(idOf(s));
    if (!original) continue;
    if (!prior) throw new Error('Word style ID already exists: ' + idOf(s));
    if (attr(prior, 'type') !== attr(s, 'type')) continue;
    if (rebuildNumbering) {
      // 列表重建后，即使绑定关系不变，也必须将原 numId 更新到新编号空间。
      for (const n of descendants(prior, 'numId')) if (attr(n) !== '0') n.setAttributeNS(n.namespaceURI, 'w:val', '-1');
    }
    const patched = copy(fresh, original);
    const changed = patchStyleXml(patched, prior, s);
    if (changed || rebuildNumbering) fresh.replaceChild(patched, s);
    else remove(s);
  }
}

function mergeStyles(root: Element, freshStyles: Element, numberRoot: Element | undefined, warnings: string[], preservedStyles: string[], options: ApplyOptions, rebuildNumbering: boolean) {
  const { locale, sourceProject } = options;
  const renamed = new Map<string, string>();
  const managed = wordChildren(freshStyles, 'style');
  const managedIds = new Set(managed.map(s => normalized(idOf(s))));
  const occupiedNames = new Set([...managed, ...wordChildren(root, 'style')].map(nameOf));
  // 先清空生成的占位节点，源文档中的扩展、潜在样式与未接管格式继续沿用。
  const oldNumberStyles = new Map<string, Element>();
  for (const s of wordChildren(root, 'style')) {
    const id = idOf(s);
    if (!rebuildNumbering && attr(s, 'type') === 'numbering') { preservedStyles.push(id); continue; }
    if (attr(s, 'type') === 'numbering') oldNumberStyles.set(id, s);
    const match = sourceProject ? managed.find(m => idOf(m) === id)
      : managed.find(m => normalized(idOf(m)) === normalized(id)) ?? managed.find(m => nameOf(m) && nameOf(m) === nameOf(s) && attr(m, 'type') === attr(s, 'type'));
    if (match && id !== idOf(match)) renamed.set(normalized(id), idOf(match));
    if (match || attr(s, 'type') === 'numbering') remove(s);
    else {
      // 异类型同名样式仍可被正文引用。保留其 ID 和格式，给显示名消歧。
      if (!sourceProject && managed.some(m => nameOf(m) === nameOf(s))) {
        const name = wordChild(s, 'name')!;
        const base = attr(name) + ' (' + id + ')';
        let unique = base, suffix = 1;
        while (occupiedNames.has(normalized(unique))) unique = base + ' ' + ++suffix;
        name.setAttributeNS(s.namespaceURI, 'w:val', unique);
        occupiedNames.add(normalized(unique));
        warnings.push(locale === 'en' ? `Renamed preserved style ${id} to ${unique}.` : `保留样式 ${id} 的显示名调整为 ${unique}。`);
      }
      if (!sourceProject && managed.some(m => attr(m, 'default') === '1' && attr(m, 'type') === attr(s, 'type'))) s.removeAttributeNS(s.namespaceURI, 'default');
      preservedStyles.push(id);
    }
  }
  if (!sourceProject) {
    for (const d of wordChildren(root, 'docDefaults')) remove(d);
    root.insertBefore(copy(root, wordChild(freshStyles, 'docDefaults')!), root.firstChild);
    if (!wordChild(root, 'latentStyles')) insertOrdered(root, copy(root, wordChild(freshStyles, 'latentStyles')!), ['docDefaults', 'latentStyles', 'style']);
  }
  const requiredNums = new Set<string>();
  const nums = wordChildren(numberRoot, 'num');
  const existingNums = new Set(nums.map(n => attr(n, 'numId')));
  const preservedIds = new Set(preservedStyles.map(normalized));
  const styleBound = new Set(wordChildren(numberRoot, 'abstractNum')
    .filter(a => descendants(a, 'pStyle').some(n => preservedIds.has(normalized(attr(n) ?? ''))))
    .map(a => attr(a, 'abstractNumId')));
  for (const n of nums) if (styleBound.has(attr(wordChild(n, 'abstractNumId')))) requiredNums.add(attr(n, 'numId')!);
  for (const s of wordChildren(root, 'style')) {
    remapStyleRefs(s, renamed);
    if (rebuildNumbering) for (const pr of descendants(s, 'numPr')) {
      const id = attr(wordChild(pr, 'numId'));
      if (!id || id === '0') continue;
      if (existingNums.has(id)) requiredNums.add(id);
      else { remove(pr); warnings.push(locale === 'en' ? `Removed missing list ${id} from style ${idOf(s)}.` : `样式 ${idOf(s)} 的编号 ${id} 不存在，已移除无效引用。`); }
    }
  }
  for (const s of managed) root.appendChild(copy(root, s));

  return { renamed, requiredNums, managedIds, oldNumberStyles };
}

function retainNumbering(numberRoot: Element | undefined, requiredNums: Set<string>, root: Element, managedIds: Set<string>, renamed: Map<string, string>, oldNumberStyles: Map<string, Element>) {
  const keepAbstract = new Set<string>();
  const keepPictures = new Set<string>();
  const nums = wordChildren(numberRoot, 'num'), abstracts = wordChildren(numberRoot, 'abstractNum');
  const dependencies = new Map<string, string>();
  // 旧抽象列表可通过 numStyleLink 间接引用另一组编号，保留整个引用链。
  for (const id of requiredNums) {
    const instance = nums.find(n => attr(n, 'numId') === id);
    const aid = attr(wordChild(instance, 'abstractNumId'));
    if (!aid) continue;
    keepAbstract.add(aid);
    const abs = abstracts.find(n => attr(n, 'abstractNumId') === aid);
    const link = wordChild(abs, 'numStyleLink'), styleId = attr(link);
    const dep = styleId && oldNumberStyles.get(styleId);
    if (!styleId || !dep || !link) continue;
    if (!dependencies.has(styleId)) {
      let newId = styleId;
      while (managedIds.has(normalized(newId))) newId += '_old';
      managedIds.add(normalized(newId));
      dependencies.set(styleId, newId);
      dep.setAttributeNS(dep.namespaceURI, 'w:styleId', newId);
      if (newId !== styleId) wordChild(dep, 'name')?.setAttributeNS(dep.namespaceURI, 'w:val', newId);
      root.appendChild(dep);
      for (const n of descendants(dep, 'numId')) requiredNums.add(attr(n) ?? '');
    }
    link.setAttributeNS(link.namespaceURI, 'w:val', dependencies.get(styleId)!);
  }
  const stripBindings = (element: Element) => {
    for (const tag of ['pStyle', 'styleLink']) for (const n of descendants(element, tag)) {
      const ref = normalized(attr(n) ?? '');
      if (managedIds.has(ref) || renamed.has(ref) || tag === 'styleLink' && !dependencies.has(attr(n)!)) remove(n);
    }
    for (const p of descendants(element, 'lvlPicBulletId')) keepPictures.add(attr(p)!);
  };
  for (const n of nums) { if (requiredNums.has(attr(n, 'numId')!)) stripBindings(n); else remove(n); }
  for (const n of abstracts) { if (keepAbstract.has(attr(n, 'abstractNumId')!)) stripBindings(n); else remove(n); }
  // 后续图片可复用第一幅图中的 VML shapetype，引用任一旧图片时须保留整组。
  if (!keepPictures.size) for (const n of wordChildren(numberRoot, 'numPicBullet')) remove(n);
}

function mergePictures(files: Map<string, Uint8Array>, parts: ReturnType<typeof buildParts>, freshRels: Document, freshNum: Element, oldNumbering: Element, strict: boolean) {
  const rels = parseXml(files.get(numRels), numRels) ?? parseXml(`<Relationships xmlns="${PKG}"/>`, numRels);
  const occupied = new Set([...files.keys()].map(normalized));
  let serial = 0;
  mergeRels(rels.documentElement, freshRels.documentElement, (rel, id) => {
    const original = rel.getAttribute('Target')!;
    let path: string;
    do { path = 'media/studio-bullet-' + ++serial + original.slice(original.lastIndexOf('.')); } while (occupied.has(normalized('word/' + path)));
    occupied.add(normalized('word/' + path));
    files.set('word/' + path, parts['word/' + original] as Uint8Array);
    const ns = strict ? strictR : R;
    for (const img of Array.from(freshNum.getElementsByTagNameNS('urn:schemas-microsoft-com:vml', 'imagedata'))) {
      if (img.getAttributeNS(ns, 'id') === rel.getAttribute('Id')) img.setAttributeNS(ns, 'r:id', id);
    }
    rel.setAttribute('Target', path);
  });
  files.set(numRels, serializeXml(rels));
  // VML 图形名也在 numbering.xml 中共享作用域。
  const used = new Set(Array.from(oldNumbering.getElementsByTagNameNS('*', '*')).map(n => n.getAttribute('id')).filter(Boolean));
  const vmlIds = new Map<string, string>();
  for (const el of Array.from(freshNum.getElementsByTagNameNS('urn:schemas-microsoft-com:vml', '*'))) {
    const oldId = el.getAttribute('id');
    if (oldId) {
      let next = oldId;
      while (used.has(next)) next += '_s';
      used.add(next); vmlIds.set(oldId, next); el.setAttribute('id', next);
    }
    const type = el.getAttribute('type');
    if (type?.startsWith('#') && vmlIds.has(type.slice(1))) el.setAttribute('type', '#' + vmlIds.get(type.slice(1)));
  }
}

export function applyProjectToWord(sourceBytes: Uint8Array, input: Project, options: ApplyOptions = {}): ApplyResult {
  const files = readArchive(sourceBytes, { allEntries: true });
  const xml = (path: string) => parseXml(files.get(path), path);
  const main = xml(docPath), types = xml(ctPath);
  if (!main || !types || types.documentElement.namespaceURI !== CT) throw new Error('Missing Word main document or content types');
  wordBody(main);
  const strict = main.documentElement.namespaceURI === WS;
  const oldNum = xml(numPath), oldStyles = xml(stylePath);
  const numberRoot = oldNum?.documentElement;
  const offsets = {
    num: maxId(numberRoot, 'num', 'numId', 0), abstract: maxId(numberRoot, 'abstractNum', 'abstractNumId', -1) + 1,
    picture: maxId(numberRoot, 'numPicBullet', 'numPicBulletId', 0),
  };
  const parts = buildParts(input, { format: options.format, locale: options.locale }, offsets);
  const generated = (path: string, source = parts) => {
    let value = source[path] as string;
    if (strict) value = value.replaceAll('xmlns:w="' + W + '"', 'xmlns:w="' + WS + '"').replaceAll('xmlns:r="' + R + '"', 'xmlns:r="' + strictR + '"').replaceAll('Type="' + R + '/', 'Type="' + strictR + '/');
    return parseXml(value, path);
  };
  const styles = oldStyles ?? generated(stylePath), freshStyles = generated(stylePath).documentElement;
  const numbering = oldNum ?? generated(numPath), freshNum = generated(numPath).documentElement;
  const warnings: string[] = [], preservedStyles: string[] = [];
  const root = styles.documentElement;
  includeNamespaces(root, freshStyles);
  const baseline = options.sourceProject;
  const rebuildNumbering = !baseline || (!oldNum && input.lists.length > 0) || JSON.stringify(input.lists) !== JSON.stringify(baseline.project.lists);
  if (rebuildNumbering) includeNamespaces(numbering.documentElement, freshNum);
  const removed = deletedNativeIds(root, options.removedStyles);
  const previous = baseline && generated(stylePath, buildParts(baseline.project, { locale: options.locale }, offsets)).documentElement;
  const nativeIds = baseline?.nativeStyleIds ?? (previous && embeddedStyleIds(root, previous));
  if (nativeIds && previous) {
    useNativeStyleIds(previous, nativeIds);
    useNativeStyleIds(freshStyles, nativeIds);
    remapStyleRefs(freshNum, nativeIds, undefined, true);
  }
  function updateLibrary(target: Element, fresh: Element, preserved: string[]) {
    if (previous) prepareStyleEdits(target, previous, fresh, removed, rebuildNumbering);
    for (const s of wordChildren(target, 'style')) if (removed.has(idOf(s))) remove(s);
    const merged = mergeStyles(target, fresh, numberRoot, warnings, preserved, options, rebuildNumbering);
    remapStyleRefs(target, new Map(), removed);
    return merged;
  }
  // Word 2010+ 文件可含带视觉效果的并行样式库，两份都从自己的原生节点增量修改。
  const effectsPath = 'word/stylesWithEffects.xml', effects = xml(effectsPath);
  if (effects) {
    includeNamespaces(effects.documentElement, freshStyles);
    updateLibrary(effects.documentElement, freshStyles.cloneNode(true) as Element, []);
  }
  const { renamed, requiredNums, managedIds, oldNumberStyles } = updateLibrary(root, freshStyles, preservedStyles);

  const stories = [...files.keys()].filter(path => /^word\/(?:header[^/]*|footer[^/]*|footnotes|endnotes|comments|glossary\/document)\.xml$/i.test(path));
  for (const path of [docPath, ...stories]) {
    const part = path === docPath ? main : xml(path)!;
    for (const n of descendants(part, 'numId')) requiredNums.add(attr(n) ?? '');
    if (remapStyleRefs(part.documentElement, renamed, removed) && path !== docPath) files.set(path, serializeXml(part));
  }

  if (rebuildNumbering) {
    retainNumbering(numberRoot, requiredNums, root, managedIds, renamed, oldNumberStyles);
    if (!oldNum) for (const n of elements(numbering.documentElement)) remove(n);
    if (parts[numRels]) mergePictures(files, parts, generated(numRels), freshNum, numbering.documentElement, strict);
    for (const n of wordChildren(freshNum)) insertOrdered(numbering.documentElement, copy(numbering.documentElement, n), ['numPicBullet', 'abstractNum', 'num', 'numIdMacAtCleanup']);
  }
  const numberingRefsChanged = remapStyleRefs(numbering.documentElement, new Map(), removed);
  if (rebuildNumbering || !oldNum || numberingRefsChanged) files.set(numPath, serializeXml(numbering));
  if (effects) {
    // 正文直接使用的旧列表可能依赖刚恢复的编号样式，两份样式库须包含同一个 ID。
    if (rebuildNumbering) {
      const ids = new Set(wordChildren(effects.documentElement, 'style').map(idOf));
      for (const s of wordChildren(root, 'style')) if (attr(s, 'type') === 'numbering' && !ids.has(idOf(s))) {
        effects.documentElement.appendChild(copy(effects.documentElement, s));
      }
    }
    files.set(effectsPath, serializeXml(effects));
  }

  const settings = xml(settingsPath) ?? generated(settingsPath);
  const template = generated(docPath);
  includeNamespaces(main.documentElement, template.documentElement, true);
  if (!baseline || JSON.stringify(input.page) !== JSON.stringify(baseline.project.page)) mergePage(main, wordChild(wordBody(template), 'sectPr')!, options.sectionScope);
  const freshSettings = generated(settingsPath).documentElement;
  includeNamespaces(settings.documentElement, freshSettings, true);
  remapStyleRefs(settings.documentElement, renamed, removed);
  const settingKeys = ['updateFields', 'compat'];
  if (!baseline) settingKeys.push('stylePaneFormatFilter', 'stylePaneSortMethod');
  if (!baseline || input.page.defaultTab !== baseline.project.page.defaultTab) settingKeys.push('defaultTabStop');
  if (!baseline || input.page.mirrorMargins !== baseline.project.page.mirrorMargins) settingKeys.push('mirrorMargins');
  mergeSettings(settings.documentElement, freshSettings, settingKeys);
  const rels = xml(docRels) ?? parseXml(`<Relationships xmlns="${PKG}"/>`, docRels);
  const freshRels=generated(docRels), freshTypes=generated(ctPath);
  const target=themeTarget(rels);
  const standard='word/theme/theme1.xml';
  const themeRel=elements(freshRels.documentElement).find(e=>e.getAttribute('Type')?.endsWith('/theme'))!;
  const override=elements(freshTypes.documentElement).find(e=>e.getAttribute('PartName')==='/'+standard)!;
  let path=target??standard;
  if (!target) {
    for(let n=2;files.has(path);n++) path='word/theme/theme'+n+'.xml';
  }
  if(target) remove(themeRel);
  else themeRel.setAttribute('Target','/'+path);
  override.setAttribute('PartName','/'+path);
  const prior=target?xml(target):undefined;
  if(!prior) files.set(path,strToU8(parts[standard] as string));
  else if(input.theme && JSON.stringify(input.theme)!==JSON.stringify(baseline?.project.theme)) {
    const fresh=generated(standard);
    for(const [tag,key,overrides] of [['clrScheme','colors','palette'],['fontScheme','fonts','typefaces']] as const) {
      if(baseline && input.theme[key]===baseline.project.theme?.[key] && JSON.stringify(input.theme[overrides])===JSON.stringify(baseline.project.theme?.[overrides])) continue;
      const old=prior.getElementsByTagNameNS('*',tag)[0];
      if(!old) throw new Error('Missing theme element: '+tag);
      const next=fresh.getElementsByTagNameNS('*',tag)[0];
      old.parentNode!.replaceChild(copy(prior.documentElement,next),old);
    }
    files.set(path,serializeXml(prior));
  }
  mergeRels(rels.documentElement, freshRels.documentElement);
  mergeTypes(types.documentElement, freshTypes.documentElement, options.format);
  for (const [path, document] of [[docPath, main], [stylePath, styles], [settingsPath, settings], [ctPath, types], [docRels, rels]] as const) {
    files.set(path, serializeXml(document));
  }
  files.set(projectPath, strToU8(parts[projectPath] as string));
  return { bytes: zipSync(Object.fromEntries(files), { level: 6 }), warnings, preservedStyles };
}
