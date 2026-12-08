import { themeNames } from '../theme';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { translateDiagnostic } from '../diagnostics';
import type { Locale } from '../i18n';
import { listPresets } from './operations';
import { apply, exportTemplate, init, inspect, patch, schemas, validate } from './files';
import manifest from '../../package.json';

async function result(fn: () => unknown, locale: Locale = 'zh', validation = false) {
  try {
    const value = await fn();
    return { content: [{ type: 'text' as const, text: JSON.stringify(value) }], structuredContent: value as Record<string, unknown> };
  } catch (error) {
    const message = translateDiagnostic(error instanceof Error ? error.message : String(error), locale);
    return { isError: true, structuredContent: validation ? { valid: false, error: message } : { error: message }, content: [{ type: 'text' as const, text: message }] };
  }
}
export function createMcpServer(): McpServer {
  const server = new McpServer({ name: 'docxstyle', version: manifest.version });
  server.registerTool('list_presets', { description: 'List starter projects and built-in color and font scheme names for setTheme. 列出起点方案、内置颜色及字体方案。', inputSchema: schemas.list },
    p => result(() => ({ themes: themeNames, presets: listPresets(p.locale) }), p.locale));
  server.registerTool('inspect_word_or_project', { description: 'Inspect a local DOCX, DOTX or project JSON. 检查样式、主题、列表、正文与导入警告。', inputSchema: schemas.inspect },
    p => result(() => inspect(p), p.locale));
  server.registerTool('init_project', { description: 'Initialize a project with optional edits and JSON output. 初始化方案，可选增量修改并落盘。', inputSchema: schemas.init },
    p => result(() => init(p), p.locale));
  server.registerTool('patch_project', { description: 'Apply ordered edits and save project JSON. 增量修改已保存的方案，Word 输入须指定 JSON 输出。', inputSchema: schemas.patch },
    p => result(() => patch(p), p.locale));
  server.registerTool('validate_project', { description: 'Validate a project object or local JSON path. 校验方案结构、继承与列表绑定。', inputSchema: schemas.validate },
    p => result(() => validate(p), p.locale, true));
  server.registerTool('export_template_document', { description: 'Generate a new blank or sample DOCX/DOTX. 生成空白或样例文件，保护已有正文。', inputSchema: schemas.export },
    p => result(() => exportTemplate(p), p.locale));
  server.registerTool('apply_styles_to_document', { description: 'Apply a project or patch native Word styles in place while retaining content. 保留正文，源方案缺省时从实际 Word XML 提取，输出缺省时原位写回。', inputSchema: schemas.apply },
    p => result(() => apply(p), p.locale));
  return server;
}
export async function startMcpServer() {
  const server = createMcpServer();
  await server.connect(new StdioServerTransport());
  return server;
}
