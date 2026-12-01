import { attr, elements } from './xml';

// 比较同一导出器生成的前后两个投影，只把变化写入原生 XML。
// Word 独有的属性、子节点及导入时由默认值补出的格式都不应随一次局部编辑被覆盖。
function key(node: Element) {
  const discriminator = node.localName === 'tblStylePr' ? attr(node, 'type') : node.localName === 'tab' ? attr(node, 'pos') : '';
  return node.namespaceURI + '/' + node.localName + '/' + discriminator;
}
function children(node?: Element) {
  return new Map(elements(node).map(child => [key(child), child]));
}
// 插入时也要考虑只存在于 Word 原件里的节点，例如 keepNext 应在 framePr 之前。
const childOrder: Record<string, string[]> = {
  style: 'name aliases basedOn next link autoRedefine hidden uiPriority semiHidden unhideWhenUsed qFormat locked personal personalCompose personalReply rsid pPr rPr tblPr trPr tcPr tblStylePr'.split(' '),
  pPr: 'pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle rPr sectPr pPrChange'.split(' '),
  tblStylePr: 'pPr rPr tblPr trPr tcPr'.split(' '),
};

export function patchStyleXml(target: Element, before?: Element, after?: Element): boolean {
  let changed = false;
  for (const a of Array.from(before?.attributes ?? [])) {
    if (!after?.hasAttributeNS(a.namespaceURI, a.localName)) {
      target.removeAttributeNS(a.namespaceURI, a.localName);
      changed = true;
    }
  }
  for (const a of Array.from(after?.attributes ?? [])) {
    if (before?.getAttributeNS(a.namespaceURI, a.localName) === a.value) continue;
    target.setAttributeNS(a.namespaceURI, a.name, a.value);
    // 显式指定字体或颜色后，不能留下优先级更高的同槽主题引用。
    if (target.localName === 'rFonts') target.removeAttributeNS(a.namespaceURI, a.localName === 'cs' ? 'cstheme' : a.localName + 'Theme');
    if (a.localName === 'color' || target.localName === 'color' && a.localName === 'val' || a.localName === 'fill') {
      const prefix = a.localName === 'fill' ? 'themeFill' : 'theme';
      for (const name of [a.localName === 'fill' ? 'themeFill' : 'themeColor', prefix + 'Tint', prefix + 'Shade']) target.removeAttributeNS(a.namespaceURI, name);
    }
    changed = true;
  }
  const previous = children(before), next = children(after), actual = children(target);
  for (const [id, old] of previous) {
    const child = actual.get(id);
    if (next.has(id) || !child) continue;
    if (elements(old).length && old.localName !== 'tblStylePr') {
      patchStyleXml(child, old, undefined);
      if (elements(child).length || child.attributes.length) { changed = true; continue; }
    }
    target.removeChild(child);
    changed = true;
  }
  const order = [...next.keys()];
  for (const [id, value] of next) {
    const child = actual.get(id), old = previous.get(id);
    const result = child ?? target.ownerDocument.importNode(value, false);
    if (!patchStyleXml(result, old, value) && old) continue;
    if (!child) {
      const schema = childOrder[target.localName];
      const rank = schema?.indexOf(value.localName) ?? -1;
      const following = rank >= 0 && elements(target).find(el => schema.indexOf(el.localName) > rank);
      const sibling = following || order.slice(order.indexOf(id) + 1).map(k => actual.get(k)).find(Boolean);
      target.insertBefore(result, sibling ?? null);
    }
    changed = true;
  }
  return changed;
}
