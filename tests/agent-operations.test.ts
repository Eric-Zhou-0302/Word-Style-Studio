import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBlankProject, createProject } from '../src/model';
import { applyOperations, listPresets, summarizeProject, type PatchOperation } from '../src/agent/operations';

test('ordered operations merge borders, tabs and regions, remove overrides, and do not mutate the input', () => {
  const original = createBlankProject();
  const p = applyOperations(original, [
    { op: 'setProjectMeta', name: 'Draft' },
    { op: 'setPage', preset: 'mirrored', page: { left: 2.75 } },
    { op: 'upsertStyle', style: { id: 'HeadingX', name: 'Custom', basedOn: 'Normal', run: { bold: true, size: 12 }, paragraph: { tabs: [{ position: 7, alignment: 'right', leader: 'dot' }], borders: { bottom: { color: '#112233', width: 1, space: 0, style: 'single' } } } } },
    { op: 'upsertStyle', style: { name: 'Custom', basedOn: null, run: { size: null, italic: true }, paragraph: { tabs: [{ position: 7, leader: 'hyphen' }, { position: 9 }], borders: { bottom: { width: 2 } } } } },
    { op: 'upsertStyle', style: { id: 'NewTable', name: 'Table', type: 'table', table: { regions: { firstRow: { run: { size: 18 } }, lastRow: { shading: '#abc123' } } } } },
  ]);
  assert.equal(p.name, 'Draft'); assert.equal(p.page.mirrorMargins, true); assert.equal(p.page.left, 2.75); assert.equal(p.page.right, 2.54);
  const s = p.styles[1];
  assert.equal(s.id, 'HeadingX'); assert.equal(s.basedOn, undefined); assert.deepEqual(s.run, { bold: true, italic: true });
  assert.deepEqual(s.paragraph.borders?.bottom, { color: '#112233', width: 2, space: 0, style: 'single' });
  assert.deepEqual(s.paragraph.tabs, [{ position: 7, alignment: 'right', leader: 'hyphen' }, { position: 9, alignment: 'left', leader: 'none' }]);
  assert.equal(p.styles[2].table!.regions.firstRow!.run.bold, true);
  assert.equal(p.styles[2].table!.regions.firstRow!.run.size, 18);
  assert.equal(p.styles[2].table!.regions.lastRow!.shading, '#abc123');
  assert.equal(original.styles.length, 1);
  assert.throws(()=>applyOperations(p, [{ op: 'upsertStyle', style: { id: 'HeadingX', name: 'Custom', basedOn: 'HeadingX' } }], 'en'), /inheritance|cycle/i);
  assert.throws(()=>applyOperations(p, [{ op: 'setPage', page: { width: 2 } }] as unknown as PatchOperation[]), /width/);
});
test('list creation, level edits, moving bindings, unbinding and removal preserve reciprocal intent', () => {
  const source = createProject();
  const result = applyOperations(source, [
    { op: 'upsertList', list: { id: 'New', name: 'New', levels: [{ index: 2, linkedStyle: 'Heading1', text: '%1.%2.%3', format: 'decimal' }] } },
    { op: 'upsertList', list: { name: 'New', levels: [{ index: 3, linkedStyle: 'Heading1' }] } },
    { op: 'bindListLevel', listId: 'New', levelIndex: 3, styleId: null },
    { op: 'bindListLevel', listId: 'New', levelIndex: 0, styleId: 'ReportTitle' },
    { op: 'upsertList', list: { id: 'One', name: 'One', kind: 'bullet' } },
    { op: 'removeStyle', id: 'ReportTitle' }, { op: 'removeList', id: 'BodyNumbering' },
  ]);
  assert.equal(result.lists.find(l=>l.id==='New')!.levels.length, 9);
  assert.equal(result.lists.find(l=>l.id==='One')!.levels.length, 1);
  assert.ok(!result.lists.flatMap(l=>l.levels).some(l=>l.linkedStyle==='Heading1' || l.linkedStyle==='ReportTitle'));
  assert.ok(!result.lists.some(l=>l.id==='BodyNumbering'));
  assert.throws(()=>applyOperations(source, [{ op: 'bindListLevel', listId: 'Headings', levelIndex: 0, styleId: 'Normal' }]));
  assert.throws(()=>applyOperations(result, [{ op: 'upsertList', list: { name: 'One', levels: [{ index: 2 }] } }]));
  assert.deepEqual(listPresets('en').map(p=>p.id), ['blank','report']);
  assert.equal(summarizeProject(source).lists[0].levels[0].linkedStyle, 'Heading1');
});
