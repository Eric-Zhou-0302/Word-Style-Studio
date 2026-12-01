import { strToU8 } from 'fflate';

export const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
export const WS = 'http://purl.oclc.org/ooxml/wordprocessingml/main';
export const W14 = 'http://schemas.microsoft.com/office/word/2010/wordml';
export const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
export const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
export const CT = 'http://schemas.openxmlformats.org/package/2006/content-types';
export const XMLNS = 'http://www.w3.org/2000/xmlns/';
export const MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006';

// Node 24 可同步加载后备 DOM，浏览器构建无需解析或打包 Node 依赖。
function nodeDom(): typeof import('@xmldom/xmldom') {
  if (import.meta.env?.SSR === false) throw new Error('XML DOM is unavailable in this browser');
  return process.getBuiltinModule('node:module').createRequire(import.meta.url)('@xmldom/xmldom');
}

export function decode(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe || bytes[0] === 60 && bytes[1] === 0) return new TextDecoder('utf-16le', { fatal: true }).decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff || bytes[0] === 0 && bytes[1] === 60) return new TextDecoder('utf-16be', { fatal: true }).decode(bytes);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}
export function checkXml(xml: string, label: string) {
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)) throw new Error(label + ' 包含禁止的 DTD 或实体定义');
}
export function parseXml(bytes: Uint8Array | string, label: string): Document;
export function parseXml(bytes: undefined | Uint8Array, label: string): Document | undefined;
export function parseXml(bytes: undefined | Uint8Array | string, label: string): Document | undefined {
  if (bytes === undefined) return;
  const xml = typeof bytes === 'string' ? bytes : decode(bytes);
  checkXml(xml, label);
  try {
    const parser = typeof DOMParser === 'undefined'
      ? new (nodeDom().DOMParser)({ onError: (_level, message) => { throw new Error(message); } })
      : new DOMParser();
    const doc = parser.parseFromString(xml, 'application/xml') as Document;
    if (!doc.documentElement || doc.getElementsByTagNameNS('*', 'parsererror').length) throw new Error();
    return doc;
  } catch { throw new Error(label + ' 不是有效的 XML'); }
}
export function serializeXml(doc: Document): Uint8Array {
  const serializer = typeof XMLSerializer === 'undefined' ? new (nodeDom().XMLSerializer)() : new XMLSerializer();
  const xml = (serializer as XMLSerializer).serializeToString(doc);
  // 统一用 UTF-8 落盘，不能保留源 UTF-16 的编码声明。
  return strToU8(xml.replace(/^(<\?xml\s[^?]*?encoding\s*=\s*["'])[^"']+/i, '$1UTF-8'));
}
export function elements(parent?: Node | null): Element[] {
  return parent ? Array.from(parent.childNodes).filter((n): n is Element => n.nodeType === 1) : [];
}
export function wordChildren(parent?: Node | null, name?: string): Element[] {
  return elements(parent).filter(e => (!name || e.localName === name) && [W, WS, W14].includes(e.namespaceURI ?? ''));
}
export function wordChild(parent: Node | null | undefined, name: string) { return wordChildren(parent, name)[0]; }
export function attr(e: Element | undefined, name = 'val') {
  return e?.getAttributeNS(W, name) ?? e?.getAttributeNS(WS, name) ?? e?.getAttributeNS(W14, name) ?? undefined;
}
export function descendants(parent: Document | Element, name: string) {
  return Array.from(parent.getElementsByTagNameNS('*', name)).filter(e => e.namespaceURI === W || e.namespaceURI === WS);
}
export function wordBody(doc: Document) {
  const body = wordChild(doc.documentElement, 'body');
  if (doc.documentElement.localName !== 'document' || !body) throw new Error('无效的 Word 主文档 / Missing Word document body');
  return body;
}
export function hasBodyContent(doc: Document): boolean {
  const body = wordBody(doc);
  const contents = elements(body).filter(e => !(e.namespaceURI === body.namespaceURI && e.localName === 'sectPr'));
  if (!contents.length) return false;
  if (contents.length > 1 || contents[0].localName !== 'p' || contents[0].namespaceURI !== body.namespaceURI) return true;
  // 只将单一空段落认作空白。书签、域、控件、分页符与未来扩展都受覆盖保护。
  const meaningful = (parent: Element): boolean => elements(parent).some(e => {
    if (e.namespaceURI !== body.namespaceURI) return true;
    if (e.localName === 'pPr' || e.localName === 'rPr') return false;
    if (e.localName === 't') return !!e.textContent?.trim();
    return e.localName !== 'r' || meaningful(e);
  });
  return meaningful(contents[0]);
}
