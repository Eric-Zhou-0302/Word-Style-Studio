import test from 'node:test';
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {createBlankProject} from '../src/model';
import {applyOperations} from '../src/agent/operations';
import {exportDocument} from '../src/export';
import {applyProjectToWord} from '../src/apply';
import {importWord} from '../src/import';
import {themeNames, defaultTheme, fontGroups} from '../src/theme';

test('Word menu schemes and local blank-document defaults',()=>{
  assert.equal(themeNames.colors.length,24);
  assert.equal(themeNames.fonts.length,26);
  for(const entries of Object.values(themeNames)) assert.deepEqual(entries.slice(0,3),['Office','Office 2013 - 2022','Office 2007 - 2010']);
  assert.equal(fontGroups(defaultTheme).major.latin,'等线 Light');
  assert.equal(fontGroups(defaultTheme).minor.latin,'等线');
});

test('theme patch updates the native theme while retaining linked style properties',()=>{
  const project=createBlankProject();
  project.styles[0].run={color:'theme:accent1',latinFont:'theme:minorAscii',font:'theme:majorEastAsia'};
  const source=exportDocument(project);
  const update=applyOperations(project,[{op:'setTheme',theme:{colors:'Blue',fonts:'Arial',palette:{accent1:'#237755'},typefaces:{minorAscii:'Georgia'}}}]);
  const bytes=applyProjectToWord(source,update,{sourceProject:{project}}).bytes;
  const parts=unzipSync(bytes);
  const styles=strFromU8(parts['word/styles.xml']);
  assert.match(styles,/w:themeColor="accent1"/);
  assert.match(styles,/w:asciiTheme="minorAscii"/);
  assert.match(styles,/w:eastAsiaTheme="majorEastAsia"/);
  const native=importWord(bytes,'updated.docx','en',{preferWordXml:true}).project;
  assert.equal(native.theme?.palette?.accent1,'#237755');
  assert.equal(native.theme?.typefaces?.minorAscii,'Georgia');
  assert.equal(native.styles[0].run.color,'theme:accent1');
});
