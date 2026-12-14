import fs from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { HandoffFileCheck, PrdProject } from '../src/types.ts';
import { buildFullPrdMarkdown } from '../src/utils/prdExport.ts';

// 保存和核对共用同一份文件清单，避免两处的导出格式漂移。
export function handoffFiles(project: PrdProject): { name: HandoffFileCheck['name']; content: string }[] {
  return [
    { name: 'PRD.md', content: buildFullPrdMarkdown(project) },
    { name: 'prototype.html', content: project.prototypeHtml },
    { name: 'modules.json', content: JSON.stringify(project.modules ?? [], null, 2) },
    { name: 'annotations.json', content: JSON.stringify(project.annotations, null, 2) },
  ];
}

export async function checkHandoffFiles(dir: string, project: PrdProject): Promise<HandoffFileCheck[]> {
  return Promise.all(handoffFiles(project).map(async ({ name, content }): Promise<HandoffFileCheck> => {
    const file = path.join(dir, name);
    try {
      if (!(await fs.lstat(file)).isFile()) return { name, status: 'unreadable' };
      const actual = (await fs.readFile(file, 'utf8')).replace(/^\uFEFF/, '');
      if (actual === content) return { name, status: 'ok' };
      if (name.endsWith('.json')) {
        try {
          if (isDeepStrictEqual(JSON.parse(actual), JSON.parse(content))) return { name, status: 'ok' };
        } catch {
          return { name, status: 'unreadable' };
        }
      }
      return { name, status: actual.replace(/\r\n/g, '\n') === content.replace(/\r\n/g, '\n') ? 'ok' : 'changed' };
    } catch (error) {
      return { name, status: (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'missing' : 'unreadable' };
    }
  }));
}
