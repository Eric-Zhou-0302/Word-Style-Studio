import { link, open, readFile, rename, stat, unlink } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { applyProjectToWord } from '../apply';
import { exportDocument } from '../export';
import { importWord, readArchive } from '../import';
import { createBlankProject, createProject, validateProject, type Project } from '../model';
import { hasBodyContent, parseXml } from '../xml';
import { translateDiagnostic } from '../diagnostics';
import type { Locale } from '../i18n';
import { applyOperations, operationSchema, summarizeProject } from './operations';

const pathArg = z.string().min(1);
const locale = z.enum(['zh', 'en']).optional();
const format = z.enum(['docx', 'dotx']).optional();
const source = { projectPath: pathArg.optional(), project: z.unknown().optional() };
const operations = z.array(operationSchema);
export const schemas = {
  list: z.strictObject({ locale }),
  inspect: z.strictObject({ filePath: pathArg, preferWordXml: z.boolean().optional(), locale, includeRawProject: z.boolean().optional() }),
  init: z.strictObject({ outputPath: pathArg.optional(), preset: z.enum(['blank','report']).optional(), name: z.string().optional(), operations: operations.optional(), locale }),
  patch: z.strictObject({ projectPath: pathArg, outputPath: pathArg.optional(), operations, locale }),
  validate: z.strictObject({ ...source, locale }),
  export: z.strictObject({ ...source, outputPath: pathArg, format, sample: z.boolean().optional(), overwrite: z.boolean().optional(), locale }),
  apply: z.strictObject({ ...source, sourceDocxPath: pathArg, outputPath: pathArg.optional(), format, sectionScope: z.enum(['all','last']).optional(), preferWordXml: z.boolean().optional(), operations: operations.optional(), locale }),
};
const wordExt = ['.docx', '.dotx'];
function extension(path: string, allowed: string[]) {
  const ext = extname(path).toLowerCase();
  if (!allowed.includes(ext)) throw new Error('Expected ' + allowed.join(' / ') + ': ' + path);
  return ext;
}
function outputFormat(path: string, format?: 'docx' | 'dotx') {
  const ext = extension(path, wordExt).slice(1) as 'docx' | 'dotx';
  if (format && ext !== format) throw new Error('Output extension must match --format: ' + path);
  return ext;
}
function readJson(data: Uint8Array): unknown {
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data));
}
async function readBytes(path: string) {
  const info = await stat(path);
  if (!info.isFile() || info.size > 10 * 1024 * 1024) throw new Error('Expected a local file of at most 10 MB: ' + path);
  return readFile(path);
}
function missing(error: unknown) { return (error as NodeJS.ErrnoException).code === 'ENOENT'; }
function bodyInWord(bytes: Uint8Array) {
  const files = readArchive(bytes, { allEntries: true });
  const doc = parseXml(files.get('word/document.xml'), 'word/document.xml');
  if (!doc) throw new Error('Missing word/document.xml');
  return hasBodyContent(doc);
}
type WriteGuard = { expected?: Uint8Array; export?: boolean; overwrite?: boolean; locale?: Locale };
async function atomicWrite(path: string, data: Uint8Array | string, guard: WriteGuard = {}) {
  const outputPath = resolve(path);
  const temp = join(dirname(outputPath), '.docxstyle-' + randomUUID() + '.tmp');
  // 同目录原子替换；并行 CLI / MCP 调用共用目标锁，避免检查与写入之间互相覆盖。
  const lockPath = join(dirname(outputPath), '.' + basename(outputPath) + '.docxstyle.lock');
  const lock = await open(lockPath, 'wx', 0o600).catch(error => {
    if (error.code === 'EEXIST') throw new Error('Output is locked: ' + lockPath);
    throw error;
  });
  try {
    let previous;
    try { previous = await stat(outputPath); } catch (error) { if (!missing(error)) throw error; }
    if (guard.expected && (!previous || !(await readBytes(outputPath)).equals(guard.expected))) throw new Error('Source changed during this operation: ' + outputPath);
    if (guard.export && previous) {
      if (bodyInWord(await readBytes(outputPath))) throw new Error(guard.locale === 'en'
        ? 'Target contains document content. Use docxstyle apply or apply_styles_to_document to preserve it.'
        : '目标文件包含文档正文。请改用 docxstyle apply 或 apply_styles_to_document 保留正文并更新样式。');
      if (!guard.overwrite) throw new Error('File exists. Use --overwrite / overwrite:true to replace a blank document.');
    }
    const handle = await open(temp, 'wx', previous?.mode ?? 0o600);
    try {
      await handle.writeFile(data);
      await handle.sync();
    } finally { await handle.close(); }
    const check = await readBytes(temp);
    if (typeof data === 'string') validateProject(readJson(check));
    else bodyInWord(check);
    if (previous) await rename(temp, outputPath);
    else await link(temp, outputPath);
    return outputPath;
  } finally {
    try { await unlink(temp).catch(e => { if (!missing(e)) throw e; }); }
    finally { await lock.close(); await unlink(lockPath); }
  }
}
async function saveProject(path: string, project: Project, expected?: Uint8Array) {
  extension(path, ['.json']);
  return atomicWrite(path, JSON.stringify(project, null, 2) + '\n', { expected });
}
async function load(path: string, preferWordXml?: boolean, locale: Locale = 'zh') {
  const ext = extension(path, ['.json', ...wordExt]);
  const bytes = await readBytes(path);
  if (ext === '.json') return { bytes, project: validateProject(readJson(bytes)), warnings: [] as string[], hasBodyContent: false };
  const imported = importWord(bytes, basename(path), locale, { preferWordXml });
  return { bytes, ...imported, warnings: imported.warnings.map(w => translateDiagnostic(w, locale)) };
}
async function projectFrom(input: { projectPath?: string; project?: unknown }) {
  if ((input.projectPath !== undefined) === (input.project !== undefined)) throw new Error('Provide exactly one of projectPath and project.');
  if (input.projectPath) { extension(input.projectPath, ['.json']); return validateProject(readJson(await readBytes(input.projectPath))); }
  return validateProject(input.project);
}

export async function inspect(input: z.infer<typeof schemas.inspect>) {
  const { project, warnings, hasBodyContent } = await load(input.filePath, input.preferWordXml, input.locale);
  return { ...summarizeProject(project, { warnings, hasBodyContent }), ...(input.includeRawProject ? { project } : {}) };
}
export async function init(input: z.infer<typeof schemas.init>) {
  const base = input.preset === 'blank' ? createBlankProject(input.locale) : createProject(input.locale);
  if (input.name !== undefined) base.name = input.name;
  const project = applyOperations(base, input.operations ?? [], input.locale);
  const outputPath = input.outputPath && await saveProject(input.outputPath, project);
  return { ...summarizeProject(project), ...(outputPath ? { outputPath } : { project }) };
}
export async function patch(input: z.infer<typeof schemas.patch>) {
  const path = input.outputPath ?? input.projectPath;
  extension(path, ['.json']);
  const source = await load(input.projectPath, false, input.locale);
  const project = applyOperations(source.project, input.operations, input.locale);
  const outputPath = await saveProject(path, project, resolve(path) === resolve(input.projectPath) ? source.bytes : undefined);
  return { outputPath, ...summarizeProject(project, { warnings: source.warnings }) };
}
export async function extract(filePath: string, path: string, preferWordXml: boolean, locale: Locale) {
  extension(filePath, wordExt);
  const source = await load(filePath, preferWordXml, locale);
  return { outputPath: await saveProject(path, source.project), ...summarizeProject(source.project, { warnings: source.warnings, hasBodyContent: source.hasBodyContent }) };
}
export async function validate(input: z.infer<typeof schemas.validate>) {
  const project = await projectFrom(input);
  return { valid: true, name: project.name, styleCount: project.styles.length, listCount: project.lists.length };
}
export async function exportTemplate(input: z.infer<typeof schemas.export>) {
  const format = outputFormat(input.outputPath, input.format);
  const bytes = exportDocument(await projectFrom(input), { ...input, format });
  const outputPath = await atomicWrite(input.outputPath, bytes, { export: true, overwrite: input.overwrite, locale: input.locale });
  return { outputPath, format, sample: !!input.sample, bytes: bytes.length };
}
export async function apply(input: z.infer<typeof schemas.apply>) {
  extension(input.sourceDocxPath, wordExt);
  const path = input.outputPath ?? input.sourceDocxPath, format = outputFormat(path, input.format);
  const bytes = await readBytes(input.sourceDocxPath);
  const imported = input.project === undefined && !input.projectPath
    ? importWord(bytes, basename(input.sourceDocxPath), input.locale, { preferWordXml: input.preferWordXml ?? true }) : undefined;
  const base = imported?.project ?? await projectFrom(input);
  const project = applyOperations(base, input.operations ?? [], input.locale);
  const removedStyles = imported ? undefined : base.styles.filter(s => !project.styles.some(next => next.id === s.id));
  const result = applyProjectToWord(bytes, project, {
    format, locale: input.locale, sectionScope: input.sectionScope, sourceProject: imported, removedStyles,
  });
  const expected = resolve(path) === resolve(input.sourceDocxPath) ? bytes : undefined;
  const outputPath = await atomicWrite(path, result.bytes, { expected });
  return { outputPath, format, bytes: result.bytes.length, preservedStyles: result.preservedStyles, warnings: result.warnings,
    ...(imported ? { importWarnings: imported.warnings.map(w => translateDiagnostic(w, input.locale ?? 'zh')) } : {}) };
}
