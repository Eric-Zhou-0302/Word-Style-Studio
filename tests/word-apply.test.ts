import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, unzipSync, strFromU8, strToU8 } from 'fflate';
import { applyProjectToWord } from '../src/apply';
import { applyOperations } from '../src/agent/operations';
import { exportDocument } from '../src/export';
import { importWord, readArchive } from '../src/import';
import { createProject, createStyle } from '../src/model';
import { W, W14, R, MC, PKG, CT, attr, descendants, elements, parseXml, wordChild, wordChildren } from '../src/xml';

const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jM1kAAAAASUVORK5CYII=';
const picture = { width: 9, height: 10, data: 'data:image/png;base64,' + png };
const ns15 = 'http://schemas.microsoft.com/office/word/2012/wordml';
function fixture() {
  const project = createProject('en');
  project.lists[0].levels[0].picture = picture;
  const files = unzipSync(exportDocument(project));
  const edit = (path: string, from: string, to: string) => {
    const s = strFromU8(files[path]); assert.ok(s.includes(from)); files[path] = strToU8(s.replace(from, to));
  };
  const ns = 'xmlns:w15="' + ns15 + '" mc:Ignorable="w14 w15"';
  for (const path of ['word/styles.xml', 'word/settings.xml', 'word/document.xml']) edit(path, 'mc:Ignorable="w14"', ns);
  edit('word/styles.xml', '</w:styles>', '<w:style w:type="paragraph" w:styleId="Header"><w:name w:val="Header"/><w:basedOn w:val="Normal"/><w:pPr><w:numPr><w:numId w:val="999"/></w:numPr></w:pPr><w15:collapsed/></w:style></w:styles>');
  edit('word/styles.xml', 'w:defUIPriority="99"', 'w:defUIPriority="89"');
  edit('word/settings.xml', '<w:updateFields w:val="false"/>', '<w:updateFields w:val="true"/><w:footnotePr/>');
  edit('word/settings.xml', '</w:compat>', '<w:compatSetting w:name="testFlag" w:uri="urn:test" w:val="1"/></w:compat>');
  const p = '<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:bookmarkStart w:id="0" w:name="Test"/><w:r><w:rPr><w:i/></w:rPr><w:t>Original text</w:t></w:r><w:bookmarkEnd w:id="0"/></w:p>';
  const table = '<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="1000"/></w:tblGrid><w:tr><w:tc><w:p><w:hyperlink r:id="rIdWeb"><w:r><w:t>link</w:t></w:r></w:hyperlink></w:p></w:tc></w:tr></w:tbl>';
  edit('word/document.xml', '<w:body>', '<w:body>' + p + table + '<w:p><w:pPr><w:sectPr><w:pgSz w:w="1000" w:h="2000"/><w:cols w:num="2"/></w:sectPr></w:pPr></w:p>');
  edit('word/document.xml', '<w:sectPr><w:pgSz w:w="11906"', '<w:sectPr><w:headerReference w:type="default" r:id="rIdHeader"/><w:footerReference w:type="default" r:id="rIdFooter"/><w:type w:val="continuous"/><w:pgSz w:w="11906"');
  files['word/header1.xml'] = strToU8(`<w:hdr xmlns:w="${W}"><w:p><w:pPr><w:pStyle w:val="Header"/></w:pPr><w:r><w:t>Running header</w:t></w:r></w:p></w:hdr>`);
  files['word/footer1.xml'] = strToU8(`<w:ftr xmlns:w="${W}"><w:p/></w:ftr>`);
  files['word/media/image1.png'] = Uint8Array.from(Buffer.from(png, 'base64'));
  files['word/media/studio-bullet-1.png'] = files['word/media/image1.png'];
  for (const [path, root, tag] of [['footnotes','footnotes','footnote'],['endnotes','endnotes','endnote'],['comments','comments','comment']]) {
    files['word/' + path + '.xml'] = strToU8(`<w:${root} xmlns:w="${W}"><w:${tag} w:id="1"><w:p><w:pPr><w:numPr><w:numId w:val="2"/></w:numPr></w:pPr><w:r><w:t>Keep ${tag}</w:t></w:r></w:p></w:${tag}></w:${root}>`);
  }
  files['customXml/item1.xml'] = strToU8('<custom>keep</custom>');
  edit('word/_rels/document.xml.rels', '</Relationships>', `<Relationship Id="rIdHeader" Target="header1.xml" Type="${R}/header"/><Relationship Id="rIdFooter" Target="footer1.xml" Type="${R}/footer"/><Relationship Id="rIdWeb" TargetMode="External" Target="https://example.org" Type="${R}/hyperlink"/><Relationship Id="rIdImg" Target="media/image1.png" Type="${R}/image"/></Relationships>`);
  edit('word/_rels/numbering.xml.rels', '</Relationships>', `<Relationship Id="rIdBullet2" Target="media/image1.png" Type="${R}/image"/></Relationships>`);
  edit('[Content_Types].xml', '</Types>', '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>');
  return files;
}
test('Node imports actual Word XML including linked, character and table styles, theme values, numbering and page geometry', () => {
  const p = createProject('en');
  for (const type of ['character','linked'] as const) {
    const style = createStyle(type, type); style.id = type; style.next = undefined;
    style.run = { latinFont: 'Fallback', color: '#777777' }; p.styles.push(style);
  }
  p.lists[2].levels[0].picture = picture;
  const files = unzipSync(exportDocument(p));
  files['word/theme/theme1.xml'] = strToU8('<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:themeElements><a:clrScheme><a:accent1><a:srgbClr val="123456"/></a:accent1></a:clrScheme><a:fontScheme><a:majorFont><a:latin typeface="Theme Font"/></a:majorFont></a:fontScheme></a:themeElements></a:theme>');
  files['word/styles.xml'] = strToU8(strFromU8(files['word/styles.xml']).replaceAll('w:ascii="Fallback"', 'w:ascii="Fallback" w:asciiTheme="majorAscii"').replaceAll('w:val="777777"', 'w:val="777777" w:themeColor="accent1"'));
  for (const embedded of [true, false]) {
    if (!embedded) delete files['word/style-studio.json'];
    const b = zipSync(files);
    const out = importWord(b, 'source.docx', 'en', { preferWordXml: embedded });
    assert.equal(out.project.theme?.typefaces?.majorAscii, 'Theme Font');
    assert.equal(out.project.theme?.palette?.accent1, '#123456');
    assert.equal(out.project.styles.find(s => s.id === 'linked')!.type, 'linked');
    assert.equal(out.project.styles.find(s => s.id === 'character')!.run.latinFont, 'theme:majorAscii');
    assert.equal(out.project.styles.find(s => s.id === 'character')!.run.color, 'theme:accent1');
    assert.equal(out.project.styles.find(s => s.id === 'StandardTable')!.type, 'table');
    assert.ok(Math.abs(out.project.page.left - p.page.left) < .002);
    assert.ok(out.project.lists.some(l => l.levels[0].linkedStyle === 'Heading1'));
    assert.deepEqual(out.project.lists.flatMap(l => l.levels).find(l => l.picture)!.picture, picture);
    assert.equal(out.hasBodyContent, false);
  }
});

test('editing a numbered style and its list together preserves native properties and points to the new numbering instance', () => {
  const files = fixture(), path = 'word/styles.xml';
  files[path] = strToU8(strFromU8(files[path]).replace(/(w:styleId="Heading1"[\s\S]*?<w:pPr>)/,
    '$1<w:framePr w:w="2400"/>'));
  const source = zipSync(files), baseline = importWord(source, 'source.docx', 'en', {preferWordXml:true});
  const list = baseline.project.lists.find(l => l.levels[0].linkedStyle === 'Heading1')!;
  const project = applyOperations(baseline.project, [
    {op:'upsertList',list:{id:list.id,name:list.name,levels:[{index:0,start:5}]}},
    {op:'upsertStyle',style:{id:'Heading1',name:'Heading 1',run:{size:19}}},
  ]);
  const updated = unzipSync(applyProjectToWord(source, project, {sourceProject:baseline,locale:'en'}).bytes);
  const style = wordChildren(parseXml(updated[path],path).documentElement, 'style').find(s => attr(s,'styleId') === 'Heading1')!;
  assert.equal(attr(descendants(style,'framePr')[0],'w'), '2400');
  assert.equal(attr(descendants(style,'sz')[0]), '38');
  const numId = attr(descendants(style,'numId')[0]);
  const numbering = parseXml(updated['word/numbering.xml'], 'numbering').documentElement;
  const num = wordChildren(numbering,'num').find(n => attr(n,'numId') === numId)!;
  const abstractId = attr(wordChild(num,'abstractNumId'));
  const abstract = wordChildren(numbering,'abstractNum').find(n => attr(n,'abstractNumId') === abstractId)!;
  const level = wordChild(abstract,'lvl');
  assert.equal(attr(wordChild(level,'pStyle')), 'Heading1');
  assert.equal(attr(wordChild(level,'start')), '5');
});
test('body detection protects text, objects, tables, fields, controls and multiple empty paragraphs', () => {
  const files = unzipSync(exportDocument(createProject()));
  for (const [content, expected] of [
    ['<w:p/>', false], ['<w:p/><w:p/>', true], ['<w:tbl/>', true], ['<w:sdt/>', true],
    ['<w:p><w:r><w:drawing/></w:r></w:p>', true], ['<w:p><w:r><w:pict/></w:r></w:p>', true],
    ['<w:p><w:r><w:object/></w:r></w:p>', true], ['<w:p><w:r><w:t>内容</w:t></w:r></w:p>', true],
    ['<w:p><w:fldSimple w:instr="PAGE"/></w:p>', true],
  ] as const) {
    files['word/document.xml'] = strToU8(`<w:document xmlns:w="${W}"><w:body>${content}<w:sectPr/></w:body></w:document>`);
    assert.equal(importWord(zipSync(files)).hasBodyContent, expected, content);
  }
});
test('apply preserves stories, direct numbering, pictures, latent styles, namespaces, settings and section order', () => {
  const files = fixture(), p = createProject('en'); p.lists[0].levels[0].picture = picture;
  p.page.size = 'A5'; p.page.mirrorMargins = true;
  for (const scope of ['all', 'last'] as const) {
    const out = applyProjectToWord(zipSync(files), p, { format: 'dotx', sectionScope: scope });
    const parts = unzipSync(out.bytes);
    const xml = (path: string) => parseXml(parts[path], path).documentElement;
    assert.ok(out.preservedStyles.includes('Header'));
    assert.match(out.warnings.join(' '), /999/);
    for (const k of Object.keys(files)) assert.ok(parts[k], k);
    for (const k of ['word/header1.xml', 'word/footer1.xml', 'word/footnotes.xml', 'word/endnotes.xml', 'word/comments.xml', 'word/media/image1.png', 'word/media/bullet1.png', 'word/media/studio-bullet-1.png','customXml/item1.xml','docProps/core.xml']) assert.deepEqual(parts[k], files[k], k);
    const doc = xml('word/document.xml'), settings = xml('word/settings.xml');
    for (const root of [doc, settings]) {
      assert.equal(root.lookupNamespaceURI('w15'), ns15); assert.equal(root.lookupNamespaceURI('w14'), W14);
      assert.equal(root.getAttributeNS(MC, 'Ignorable'), 'w14 w15');
    }
    for (const name of ['tbl','hyperlink','bookmarkStart','bookmarkEnd','i']) assert.equal(descendants(doc, name).length, 1, name);
    assert.equal(descendants(doc, 't')[0].textContent, 'Original text');
    const [first,last] = descendants(doc, 'sectPr');
    assert.equal(attr(wordChild(first,'pgSz'), 'w'), scope === 'all' ? '8391' : '1000');
    assert.equal(attr(wordChild(first,'cols'), 'num'), '2');
    assert.deepEqual(elements(last).map(e=>e.localName), ['headerReference','footerReference','type','pgSz','pgMar','cols','docGrid']);
    assert.equal(attr(wordChild(last,'pgSz'),'w'), '8391');
    assert.equal(wordChild(last, 'headerReference')!.getAttributeNS(R,'id'), 'rIdHeader');
    const keys = elements(settings).map(e=>e.localName);
    assert.ok(keys.indexOf('characterSpacingControl') < keys.indexOf('updateFields'));
    assert.ok(keys.indexOf('updateFields') < keys.indexOf('footnotePr'));
    assert.equal(attr(wordChild(settings, 'updateFields')), 'false');
    assert.equal(descendants(settings, 'compatSetting').length, 2);
    assert.equal(wordChildren(settings,'mirrorMargins').length, 1);
    const styles = xml('word/styles.xml'), nums = xml('word/numbering.xml');
    const header = wordChildren(styles,'style').find(s=>attr(s,'styleId')==='Header')!;
    assert.equal(descendants(header, 'numPr').length, 0);
    assert.equal(wordChild(styles,'latentStyles')!.getAttributeNS(W, 'defUIPriority'), '89');
    const id = attr(descendants(wordChildren(styles,'style').find(s=>attr(s,'styleId')==='Heading1')!, 'numId')[0])!;
    assert.ok(Number(id) > 5);
    const old = wordChildren(nums, 'abstractNum').find(a=>attr(a,'abstractNumId')==='0')!;
    assert.equal(descendants(old,'pStyle').length, 0);
    assert.equal(descendants(old,'styleLink').length, 0);
    assert.equal(attr(descendants(doc, 'numId')[0]), '1');
    assert.ok(wordChildren(nums, 'num').some(n => attr(n, 'numId') === '2'));
    const target = wordChildren(nums, 'num').find(n=>attr(n,'numId')===id)!;
    const abs = wordChildren(nums, 'abstractNum').find(n=>attr(n,'abstractNumId')===attr(wordChild(target,'abstractNumId')))!;
    assert.equal(attr(descendants(abs,'pStyle')[0]), 'Heading1');
    assert.deepEqual(wordChildren(nums, 'numPicBullet').map(n=>attr(n,'numPicBulletId')), ['1','2']);
    const rels = xml('word/_rels/numbering.xml.rels');
    const ids = elements(rels).map(e=>e.getAttribute('Id')); assert.equal(new Set(ids).size, ids.length);
    for (const img of Array.from(nums.getElementsByTagNameNS('urn:schemas-microsoft-com:vml','imagedata'))) {
      const rel = elements(rels).find(r=>r.getAttribute('Id')===img.getAttributeNS(R,'id'));
      assert.ok(rel && parts['word/' + rel.getAttribute('Target')]);
    }
    assert.ok(parts['word/media/studio-bullet-2.png']);
    assert.equal(xml('word/_rels/document.xml.rels').namespaceURI, PKG);
    assert.equal(xml('[Content_Types].xml').namespaceURI, CT);
    assert.match(strFromU8(parts['[Content_Types].xml']), /template.main\+xml/);
    assert.deepEqual(importWord(out.bytes).project, JSON.parse(JSON.stringify(p)));
  }
});
test('apply adds missing standard parts and final section and preserves source DOTX content type', () => {
  const p = createProject(), files = unzipSync(exportDocument(p, { format: 'dotx' }));
  for (const k of ['word/settings.xml','word/styles.xml','word/numbering.xml','word/_rels/document.xml.rels','word/style-studio.json']) delete files[k];
  files['word/document.xml'] = strToU8(`<q:document xmlns:q="${W}"><q:body><q:p/></q:body></q:document>`);
  const parts = unzipSync(applyProjectToWord(zipSync(files), p).bytes);
  assert.match(strFromU8(parts['word/document.xml']), /<w:sectPr>/);
  assert.match(strFromU8(parts['word/settings.xml']), /compatibilityMode/);
  assert.match(strFromU8(parts['[Content_Types].xml']), /template.main\+xml/);
  assert.equal(importWord(zipSync(parts)).hasBodyContent, false);
});
test('full archive checks include ancillary XML, relationships and binary CRCs', () => {
  for (const k of ['customXml/item1.xml','word/_rels/header1.xml.rels']) {
    const files = fixture(); files[k] = strToU8('<!DOCTYPE x><x/>');
    assert.throws(()=>readArchive(zipSync(files), { allEntries: true }), /DTD/);
  }
  const files = fixture(); files['word/document.xml'] = strToU8('<w:document><broken></w:document>');
  assert.throws(()=>importWord(zipSync(files)), /XML/);
});
