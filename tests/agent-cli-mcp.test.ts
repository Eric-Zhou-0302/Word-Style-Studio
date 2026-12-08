import manifest from '../package.json';
import {themeNames} from '../src/theme';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { importWord } from '../src/import';
import { strFromU8, unzipSync, strToU8, zipSync } from 'fflate';
import { W, attr, descendants, parseXml, wordChild, wordChildren } from '../src/xml';

const exec = promisify(execFile);
const cliArgs = ['--import', 'tsx', 'src/agent/cli.ts'];
test('release metadata agrees across the package, lockfile, distributed Skills and changelog', async () => {
  const load=(path:string)=>readFile(new URL('../'+path,import.meta.url),'utf8');
  const [lockText,skill,download,changes]=await Promise.all(['package-lock.json','skills/docxstyle/SKILL.md','public/skills/docxstyle/SKILL.md','CHANGELOG.md'].map(load));
  const lock=JSON.parse(lockText);
  for(const entry of [lock,lock.packages['']]) assert.equal(entry.version,manifest.version);
  assert.equal(download,skill);
  assert.equal(skill.match(/^  version: "([^"]+)"$/m)?.[1],manifest.version);
  const latestHeading=changes.split('\n').find(line=>line.startsWith('## '));
  const release=latestHeading?.match(/^## v(\S+) — (\d{4}-\d{2}-\d{2})$/);
  assert.ok(release,'Latest changelog heading must include a release date (YYYY-MM-DD)');
  assert.equal(release[1],manifest.version);
});
test('all CLI commands support JSON, in-place patch/apply and non-destructive export failures', async t => {
  const dir = await mkdtemp(join(tmpdir(),'docxstyle-cli-')); t.after(()=>rm(dir,{recursive:true,force:true}));
  const cli = async (...args: string[]) => JSON.parse((await exec(process.execPath,[...cliArgs, ...args, '--json'])).stdout);
  const project = join(dir,'plan.json'), word = join(dir,'source.docx'), extracted = join(dir,'extracted.json'), ops = join(dir, 'ops.json');
  assert.ok((await cli('--help')).help.includes('apply')); assert.equal((await cli('-v')).version,manifest.version);
  const catalog=await cli('presets','--locale','en');
  assert.equal(catalog.presets.length,2);
  assert.deepEqual(catalog.themes,themeNames);
  await cli('init',project,'--name','Draft','--preset','report');
  assert.equal((await cli('validate',project)).valid, true);
  await writeFile(ops, JSON.stringify([{ op:'setProjectMeta', name:'Final' }]));
  await cli('patch',project,'--ops',ops);
  await cli('patch',project,'--ops','[{"op":"setPage","preset":"wide"}]','-o',extracted);
  assert.equal((await cli('inspect',project)).name, 'Final');
  await cli('export',project,'-o',word);
  await cli('export',project,'-o',word,'--sample','--overwrite');
  const before = await readFile(word);
  assert.equal((await cli('inspect',word,'--prefer-word-xml')).hasBodyContent, true);
  await assert.rejects(cli('export',project,'-o',word,'--overwrite'), e => {
    const err = e as Error & {stderr:string;stdout:string}; assert.equal(err.stdout, ''); return /docxstyle apply/.test(JSON.parse(err.stderr).error);
  });
  assert.deepEqual(await readFile(word), before);
  await cli('extract',word,'-o',extracted,'--prefer-word-xml');
  await cli('apply',project,'--in',word,'-o',word,'--section-scope','last');
  assert.ok(importWord(await readFile(word)).hasBodyContent);
  await writeFile(ops, JSON.stringify([{ op:'removeStyle',id:'invalid id' }]));
  const unchanged = await readFile(project); await assert.rejects(cli('patch',project,'--ops',ops));
  assert.deepEqual(await readFile(project), unchanged);
  assert.ok((await readdir(dir)).every(name=>!name.startsWith('.')));
});

test('real stdio MCP client creates a DOTX and edits current native Word styles without losing text', async t => {
  const dir = await mkdtemp(join(tmpdir(),'docxstyle-mcp-')); t.after(()=>rm(dir,{recursive:true,force:true}));
  const transport = new StdioClientTransport({ command:process.execPath, args:[...cliArgs,'mcp'] });
  const client = new Client({ name:'docxstyle-test', version:'1' });
  try {
    await client.connect(transport);
    const names = (await client.listTools()).tools.map(t=>t.name);
    assert.deepEqual(names.sort(), ['apply_styles_to_document','export_template_document','init_project','inspect_word_or_project','list_presets','patch_project','validate_project']);
    const invoke = async (name:string,args:Record<string,unknown>) => {
      const result = await client.callTool({name,arguments:args});
      assert.ok(!result.isError, JSON.stringify(result.content));
      return result.structuredContent as Record<string, unknown>;
    };
    assert.equal(client.getServerVersion()?.version,manifest.version);
    assert.deepEqual((await invoke('list_presets',{locale:'en'})).themes,themeNames);
    const projectPath=join(dir,'initial.json'), outputPath=join(dir,'template.dotx'), doc=join(dir,'working.docx');
    const initialized = await invoke('init_project',{preset:'report',outputPath:projectPath,locale:'en',operations:[{op:'setPage',preset:'narrow'}]});
    assert.equal(initialized.listCount, 5);
    assert.equal((await invoke('validate_project',{projectPath})).valid,true);
    await invoke('export_template_document',{projectPath,outputPath,format:'dotx'});
    assert.match(strFromU8(unzipSync(await readFile(outputPath))['[Content_Types].xml']), /template.main\+xml/);
    await invoke('export_template_document',{projectPath,outputPath:doc,sample:true});
    const files = unzipSync(await readFile(doc)), before = strFromU8(files['word/document.xml']);
    const frame = '<w:framePr w:w="2400" w:wrap="around"/>';
    const custom = '<w:style w:type="paragraph" w:styleId="17"><w:name w:val="Word Frame"/><w:link w:val="FrameRun"/><w:pPr>' + frame + '</w:pPr></w:style>'
      + '<w:style w:type="character" w:styleId="FrameRun"><w:name w:val="Frame Emphasis"/><w:link w:val="17"/></w:style>'
      + '<w:style w:type="paragraph" w:styleId="18"><w:name w:val="Another native style"/></w:style>';
    const sourceStyles = strFromU8(files['word/styles.xml']).replace('w:val="Report Subtitle"', 'w:val="Changed in Word"')
      .replace('</w:styles>', custom + '</w:styles>');
    files['word/styles.xml'] = strToU8(sourceStyles);
    files['word/stylesWithEffects.xml'] = strToU8(sourceStyles.replace(frame, frame + '<w:wordWrap/>'));
    files['word/header1.xml'] = strToU8(`<w:hdr xmlns:w="${W}"><w:p><w:pPr><w:pStyle w:val="17"/></w:pPr><w:r><w:rPr><w:rStyle w:val="FrameRun"/></w:rPr><w:t>Header text</w:t></w:r></w:p></w:hdr>`);
    await writeFile(doc,zipSync(files));
    assert.equal((await client.callTool({name:'export_template_document',arguments:{projectPath,outputPath:doc,overwrite:true}})).isError,true);
    const res = await invoke('inspect_word_or_project',{filePath:doc,includeRawProject:true,preferWordXml:true});
    assert.ok(res.hasBodyContent && res.project);
    await invoke('apply_styles_to_document',{sourceDocxPath:doc, operations:[{op:'upsertStyle',style:{id:'Heading1',name:'Heading 1',run:{font:'黑体',size:16},paragraph:{lineRule:'auto',line:1.5}}}]});
    const changed = await readFile(doc), actual = importWord(changed,doc,'en',{preferWordXml:true}).project;
    assert.equal(actual.styles.find(s=>s.id==='ReportSubtitle')!.name,'Changed in Word');
    assert.equal(actual.styles.find(s=>s.id==='Heading1')!.paragraph.line,1.5);
    const text = (xml:string) => [...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map(m=>m[1]);
    assert.deepEqual(text(strFromU8(unzipSync(changed)['word/document.xml'])),text(before));
    const frameId = actual.styles.find(s => s.name === 'Word Frame')!.id;
    assert.notEqual(frameId, '17');
    for (const path of ['word/styles.xml', 'word/stylesWithEffects.xml']) assert.ok(strFromU8(unzipSync(changed)[path]).includes(frame));
    assert.deepEqual(unzipSync(changed)['word/numbering.xml'], files['word/numbering.xml']);
    // 从内嵌方案读取时，也应能定位 Word 使用的非模型 ID 和链接字符样式。
    await invoke('apply_styles_to_document', {sourceDocxPath:doc, preferWordXml:false,
      operations:[{op:'upsertStyle',style:{id:frameId,name:'Renamed Frame',run:{size:18}}}]});
    const renamed = unzipSync(await readFile(doc));
    for (const path of ['word/styles.xml', 'word/stylesWithEffects.xml']) {
      const library = parseXml(renamed[path], path).documentElement;
      const style = wordChildren(library, 'style').find(s => attr(s, 'styleId') === '17')!;
      assert.equal(attr(wordChild(style, 'name')), 'Renamed Frame');
      assert.equal(attr(wordChild(wordChild(style, 'rPr'), 'sz')), '36');
      assert.equal(descendants(style, 'framePr').length, 1);
      assert.equal(attr(wordChild(style, 'link')), 'FrameRun');
    }
    assert.ok(strFromU8(renamed['word/stylesWithEffects.xml']).includes('<w:wordWrap/>'));
    const explicitCopy = join(dir, 'explicit.docx');
    await invoke('apply_styles_to_document', {sourceDocxPath:doc, outputPath:explicitCopy,
      project:importWord(await readFile(doc),doc,'en').project, operations:[{op:'removeStyle',id:frameId}]});
    const explicitStyles = parseXml(unzipSync(await readFile(explicitCopy))['word/styles.xml'], 'styles');
    const explicitIds = descendants(explicitStyles,'style').map(s => attr(s,'styleId'));
    assert.ok(!explicitIds.includes('17') && !explicitIds.includes('FrameRun'));
    await invoke('apply_styles_to_document', {sourceDocxPath:doc, operations:[{op:'removeStyle',id:frameId}]});
    await invoke('apply_styles_to_document', {sourceDocxPath:doc, operations:[{op:'removeStyle',id:frameId}]});
    const deleted = await readFile(doc), parts = unzipSync(deleted);
    for (const preferWordXml of [true, false]) {
      const styles = importWord(deleted,doc,'en',{preferWordXml}).project.styles;
      assert.ok(!styles.some(s => s.name === 'Renamed Frame'));
      assert.ok(styles.some(s => s.name === 'Another native style'));
    }
    for (const path of ['word/styles.xml', 'word/stylesWithEffects.xml', 'word/header1.xml']) {
      const xml = parseXml(parts[path], path);
      const ids = descendants(xml, 'style').map(s => attr(s, 'styleId'));
      for (const tag of ['link', 'pStyle', 'rStyle']) ids.push(...descendants(xml, tag).map(s => attr(s)));
      assert.ok(!ids.includes('17') && !ids.includes('FrameRun'), path);
    }
    assert.ok(strFromU8(parts['word/header1.xml']).includes('Header text'));
    await invoke('patch_project',{projectPath:doc,outputPath:projectPath,operations:[{op:'setProjectMeta',name:'Extracted'}]});
    await invoke('apply_styles_to_document',{projectPath,sourceDocxPath:doc,outputPath:join(dir,'copy.docx')});
    assert.equal((await client.callTool({name:'validate_project',arguments:{project:{}}})).isError,true);
    assert.equal((await client.callTool({name:'init_project',arguments:{typo:true}})).isError,true);
    assert.equal((await invoke('validate_project',{projectPath})).valid,true);
  } finally { await client.close(); }
});
