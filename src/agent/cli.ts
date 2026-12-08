#!/usr/bin/env node
import { themeNames } from '../theme';
import { parseArgs, type ParseArgsConfig } from 'node:util';
import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import manifest from '../../package.json';
import { translateDiagnostic } from '../diagnostics';
import { apply, exportTemplate, extract, init, inspect, patch, schemas, validate } from './files';
import { listPresets } from './operations';

const usages = {
  mcp: 'mcp',
  presets: 'presets',
  init: 'init <output.json> [--preset report|blank] [--name NAME]',
  inspect: 'inspect <input.docx|dotx|json> [--prefer-word-xml]',
  extract: 'extract <input.docx|dotx> -o <output.json> [--prefer-word-xml]',
  patch: 'patch <project.json> --ops <file|inline-json> [-o output.json]',
  validate: 'validate <project.json>',
  export: 'export <project.json> -o <output.docx|dotx> [--format docx|dotx] [--sample] [--overwrite]',
  apply: 'apply <project.json> --in <source.docx|dotx> -o <output.docx|dotx> [--format docx|dotx] [--section-scope all|last]',
};
const help = 'docxstyle ' + manifest.version + '\n' + Object.values(usages).map(u => '  docxstyle ' + u).join('\n') +
  '\nOptions: --locale zh|en (default zh), --json, --help/-h, --version/-v.\nexport protects existing document content. apply preserves content and supports in-place updates.';
const output = { type: 'string', short: 'o' } as const;
const string = { type: 'string' } as const, bool = { type: 'boolean' } as const;
const flags: Record<keyof typeof usages, ParseArgsConfig['options']> = {
  mcp: {}, presets: {}, init: { preset: string, name: string }, inspect: { 'prefer-word-xml': bool },
  extract: { output, 'prefer-word-xml': bool }, patch: { output, ops: string }, validate: {},
  export: { output, format: string, sample: bool, overwrite: bool }, apply: { output, in: string, format: string, 'section-scope': string },
};
const args = process.argv.slice(2);
const json = args.includes('--json');
let locale: 'zh' | 'en' = 'zh';
async function main() {
  const [command, ...rest] = args;
  if (!command || command === '--help' || command === '-h') return { help };
  if (command === '--version' || command === '-v') return { version: manifest.version };
  if (!Object.hasOwn(flags, command)) throw new Error('Unknown command: ' + command + '\n' + help);
  const key = command as keyof typeof usages;
  const { values: parsed, positionals } = parseArgs({ args: rest, allowPositionals: true, options: {
    ...flags[key], json: bool, locale: string, help: { ...bool, short: 'h' }, version: { ...bool, short: 'v' },
  } });
  const values: Record<string, unknown> = parsed;
  if (values.help) return { help: 'docxstyle ' + usages[key] + '\n--locale zh|en  --json' };
  if (values.version) return { version: manifest.version };
  locale = z.enum(['zh','en']).parse(values.locale ?? 'zh');
  if (positionals.length !== (key === 'presets' || key === 'mcp' ? 0 : 1)) throw new Error('Usage: docxstyle ' + usages[key]);
  const input = positionals[0], out = values.output;
  switch (key) {
    case 'mcp': await (await import('./mcp')).startMcpServer(); return;
    case 'presets': return { themes: themeNames, presets: listPresets(locale) };
    case 'init': return init(schemas.init.parse({ outputPath: input, name: values.name, preset: values.preset, locale }));
    case 'inspect': return inspect({ filePath: input, preferWordXml: !!values['prefer-word-xml'], locale });
    case 'extract': return extract(input, z.string().min(1).parse(out), !!values['prefer-word-xml'], locale);
    case 'validate': return validate({ projectPath: input, locale });
    case 'patch': {
      if (typeof values.ops !== 'string') throw new Error('patch requires --ops <file|inline-json>');
      const raw = values.ops.trimStart();
      const ops = JSON.parse(raw.startsWith('[') || raw.startsWith('{') ? raw : await readFile(values.ops, 'utf8'));
      return patch(schemas.patch.parse({ projectPath: input, outputPath: out, operations: ops, locale }));
    }
    case 'export': return exportTemplate(schemas.export.parse({ projectPath: input, outputPath: out, sample: values.sample, format: values.format, overwrite: values.overwrite, locale }));
    case 'apply':
      if (!out) throw new Error('apply requires -o <output.docx|dotx>');
      return apply(schemas.apply.parse({ sourceDocxPath: values.in, projectPath: input, outputPath: out, sectionScope: values['section-scope'], format: values.format, locale }));
  }
}
main().then(value => {
  if (value === undefined) return;
  if (!json && 'help' in value) console.log(value.help);
  else if (!json && 'version' in value) console.log(value.version);
  else console.log(JSON.stringify(value, null, json ? undefined : 2));
}).catch(error => {
  const message = translateDiagnostic(error instanceof Error ? error.message : String(error), locale);
  console.error(json ? JSON.stringify({ valid: false, error: message }) : message);
  process.exitCode = 1;
});
