import { defaultTheme, themeSchema } from '../theme';
import { z } from 'zod';
import {
  bindStyle, borderSchema, bordersSchema, createBlankProject, createList, createProject, createStyle, levelSchema,
  listKind, listSchema, marginPresets, paragraphSchema, projectSchema, regionNames, removeStyle, runSchema,
  styleSchema, tableRegionSchema, tableSchema, tabSchema, validateProject,
  type Project, type TabStop,
} from '../model';
import { translateDiagnostic } from '../diagnostics';
import type { Locale } from '../i18n';

function nullableFields<T extends z.ZodRawShape>(shape: T) {
  return Object.fromEntries(Object.entries(shape).map(([key, value]) => [key, z.optional(z.nullable(value))])) as {
    [K in keyof T]: z.ZodOptional<z.ZodNullable<T[K]>>
  };
}
const runPatch = z.strictObject(nullableFields(runSchema.shape));
const borderPatch = borderSchema.partial();
const bordersPatch = z.strictObject(Object.fromEntries(Object.keys(bordersSchema.shape).map(k => [k, borderPatch.nullish()])) as Record<keyof typeof bordersSchema.shape, ReturnType<typeof borderPatch.nullish>>);
const tabPatch = tabSchema.partial().extend({ position: tabSchema.shape.position });
const paragraphPatch = z.strictObject(nullableFields(paragraphSchema.shape)).extend({
  borders: bordersPatch.nullish(), tabs: z.array(tabPatch).max(64).nullish(),
});
const regionPatch = tableRegionSchema.partial().extend({ run: runPatch.optional(), paragraph: paragraphPatch.optional(), borders: bordersPatch.nullish() });
const tablePatch = tableSchema.partial().extend({
  regions: z.partialRecord(z.enum(regionNames), regionPatch.nullable()).optional(), border: borderPatch.optional(),
  cellMargins: tableSchema.shape.cellMargins.unwrap().partial().nullish(),
});
const stylePatch = styleSchema.partial().extend({
  name: styleSchema.shape.name, basedOn: styleSchema.shape.basedOn.nullable(), next: styleSchema.shape.next.nullable(),
  run: runPatch.optional(), paragraph: paragraphPatch.optional(), table: tablePatch.nullish(),
});
const index = z.int().min(0).max(8);
const levelPatch = levelSchema.partial().extend({
  index, linkedStyle: levelSchema.shape.linkedStyle.nullable(), picture: levelSchema.shape.picture.nullable(), run: runPatch.optional(),
});
const listPatch = listSchema.partial().extend({ name: listSchema.shape.name, levels: z.array(levelPatch).optional() });
const id = styleSchema.shape.id;
export const operationSchema = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('setTheme'), theme: themeSchema }),
  z.strictObject({ op: z.literal('setProjectMeta'), name: projectSchema.shape.name }),
  z.strictObject({ op: z.literal('setPage'), preset: z.enum(['normal','narrow','moderate','wide','mirrored']).optional(), page: projectSchema.shape.page.partial().optional() }),
  z.strictObject({ op: z.literal('upsertStyle'), style: stylePatch }),
  z.strictObject({ op: z.literal('removeStyle'), id }),
  z.strictObject({ op: z.literal('upsertList'), list: listPatch }),
  z.strictObject({ op: z.literal('removeList'), id }),
  z.strictObject({ op: z.literal('bindListLevel'), listId: id, levelIndex: index, styleId: id.nullish() }),
]);
export type PatchOperation = z.infer<typeof operationSchema>;

export function listPresets(locale: Locale = 'zh') {
  return (['blank', 'report'] as const).map(id => {
    const project = id === 'blank' ? createBlankProject(locale) : createProject(locale);
    const uses = locale === 'en' ? ['Start with Normal only', 'Professional reports with heading and caption numbering'] : ['从正文字体与页面设置起步', '带标题层级、图表题注和正文编号的专业报告'];
    return { id, name: project.name, description: uses[Number(id === 'report')], styleCount: project.styles.length, listCount: project.lists.length,
      styles: project.styles.map(({ id, name }) => ({ id, name })), lists: project.lists.map(l => ({ id: l.id, name: l.name, kind: listKind(l) })) };
  });
}
export function summarizeProject(project: Project, extra: { warnings?: string[]; hasBodyContent?: boolean } = {}) {
  return { name: project.name, theme: project.theme ?? defaultTheme, page: project.page, styleCount: project.styles.length, listCount: project.lists.length,
    styles: project.styles.map(({ id, name, type, basedOn, next, run, paragraph, table }) => ({ id, name, type, basedOn, next, run, paragraph, table })),
    lists: project.lists.map(l => ({ id: l.id, name: l.name, kind: listKind(l), levels: l.levels.map(({ format, text, linkedStyle }, index) => ({ index, format, text, linkedStyle })) })),
    warnings: [], ...extra };
}

function mergeTabs(old: TabStop[] = [], updates: z.infer<typeof tabPatch>[]) {
  if (!updates.length) return [];
  const pos = (t: { position: number }) => Math.round(t.position * 1440 / 2.54);
  const tabs = new Map(old.map(t => [pos(t), t]));
  for (const update of updates) tabs.set(pos(update), { alignment: 'left', leader: 'none', ...tabs.get(pos(update)), ...update });
  return [...tabs.values()].sort((a, b) => a.position - b.position);
}
// 调用者仅传入严格 Schema 已识别的键。null 删除显式覆盖，缺省键保持继承。
function mergeFields(base: object, changes: object): void {
  const target = base as Record<string, unknown>;
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) delete target[key];
    else if (value === undefined) continue;
    else if (key === 'tabs' && Array.isArray(value)) target[key] = mergeTabs(target[key] as TabStop[], value);
    else if (typeof value === 'object' && !Array.isArray(value)) {
      const nested = target[key] ?? {};
      mergeFields(nested as object, value); target[key] = nested;
    } else target[key] = value;
  }
}
function upsertStyle(project: Project, patch: z.infer<typeof stylePatch>) {
  let style = project.styles.find(s => patch.id ? s.id === patch.id : s.name === patch.name);
  if (!style) {
    style = createStyle(patch.type ?? 'paragraph', patch.name);
    if (patch.id) style.id = patch.id;
    if (style.next === 'Normal' && !project.styles.some(s => s.id === 'Normal')) style.next = style.id;
    project.styles.push(style);
  }
  if (patch.type && patch.type !== style.type) {
    if (patch.type === 'table') style.table ??= createStyle('table', patch.name).table;
    else delete style.table;
    if (patch.type === 'table' || patch.type === 'character') delete style.next;
  }
  mergeFields(style, patch);
  if (style.table) for (const region of Object.values(style.table.regions)) {
    if (region) { region.run ??= {}; region.paragraph ??= {}; }
  }
}
function upsertList(project: Project, patch: z.infer<typeof listPatch>) {
  let list = project.lists.find(l => patch.id ? l.id === patch.id : l.name === patch.name);
  if (!list) {
    list = createList(patch.name, patch.kind);
    if (patch.id) list.id = patch.id;
    project.lists.push(list);
  } else if (patch.kind && listKind(list) !== patch.kind) {
    const defaults = createList(patch.name, patch.kind);
    list.levels = defaults.levels.map((level, i) => {
      const old = list!.levels[i];
      return old ? { ...old, ...(patch.kind === 'multilevel' ? {} : { format: level.format, text: level.text }) } : level;
    });
    if ((list.galleryLevel ?? 0) >= list.levels.length) list.galleryLevel = 0;
  }
  const { levels, ...metadata } = patch;
  mergeFields(list, metadata);
  const listId = list.id;
  for (const { index, linkedStyle, ...changes } of levels ?? []) {
    list = project.lists.find(l => l.id === listId)!;
    const level = list.levels[index];
    if (!level) throw new Error('关联的列表级别不存在');
    mergeFields(level, changes);
    if (linkedStyle !== undefined) project = bindStyle(project, list.id, index, linkedStyle ?? undefined);
  }
  return project;
}

export function applyOperations(input: Project, operations: PatchOperation[], locale: Locale = 'zh'): Project {
  try {
    let project = structuredClone(input);
    for (const op of z.array(operationSchema).parse(operations)) {
      switch (op.op) {
        case 'setTheme': project.theme = op.theme; break;
        case 'setProjectMeta': project.name = op.name; break;
        case 'setPage':
          if (op.preset) Object.assign(project.page, marginPresets[op.preset], { gutter: 0, customMargins: false, mirrorMargins: op.preset === 'mirrored' });
          Object.assign(project.page, op.page); break;
        case 'upsertStyle': upsertStyle(project, op.style); break;
        case 'removeStyle': project = removeStyle(project, op.id); break;
        case 'upsertList': project = upsertList(project, op.list); break;
        case 'removeList': project.lists = project.lists.filter(l => l.id !== op.id); break;
        case 'bindListLevel': project = bindStyle(project, op.listId, op.levelIndex, op.styleId ?? undefined); break;
      }
    }
    return validateProject(project);
  } catch (error) {
    throw new Error(translateDiagnostic(error instanceof Error ? error.message : String(error), locale));
  }
}
