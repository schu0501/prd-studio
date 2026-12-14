import type { PrdProject } from '../types';

const CDN_TAILWIND_RE =
  /<script[^>]*src=["']https?:\/\/(?:cdn\.tailwindcss\.com|unpkg\.com\/@tailwindcss\/browser[^"']*|cdn\.jsdelivr\.net\/npm\/@tailwindcss\/browser[^"']*)["'][^>]*>\s*<\/script>/gi;

const HIDDEN_GUARD_STYLE = '<style>.hidden{display:none!important;}</style>';

export function withProjectVersion(markdown: string, version: number): string {
  // 仅同步工作台模板的版本行，保留业务版本号和其他正文。
  return markdown.replace(/^- \*\*当前版本\*\*：v\d+(?:（初始化）|（预置可交互示例）)?(?=\r?$)/m,
    line => line.startsWith(`- **当前版本**：v${version}（`) ? line : `- **当前版本**：v${version}`);
}

export function buildFullPrdMarkdown(project: PrdProject): string {
  const sections: string[] = [withProjectVersion(project.prdMarkdown, project.currentVersion).trimEnd()];

  const modules = project.modules ?? [];
  if (modules.length > 0) {
    const categoryLabel: Record<string, string> = {
      main: '常驻主模块',
      tab: '切换子页（Tab）',
      overlay: '弹窗与抽屉',
    };
    const moduleBlocks = modules.map(
      (m) =>
        `### ${m.id} · ${m.name}（${categoryLabel[m.category] || m.category}）\n- **区域选择器**：\`${m.selector}\`\n- **职责与入口**：${m.summary || '待补充'}\n- **交互与校验**：${m.interactions || '待补充'}\n- **权限与四态**：${m.permissionsAndStates || '待补充'}\n- **数据与接口**：${m.dataAndApis || '待补充'}`
    );
    sections.push(`## 分模块详细说明（PRD Studio 自动同步）\n\n${moduleBlocks.join('\n\n')}`);
  }

  const openAnnotations = project.annotations.filter((a) => a.status === 'open');
  if (openAnnotations.length > 0) {
    const lines = openAnnotations.map(
      (a) =>
        `- **#${a.index} [${a.priority === 'must' ? '必须' : '建议'} / ${a.intent}]** 目标 \`${a.selector}\`（${a.elementText || a.tagName}）：${a.comment}`
    );
    sections.push(`## 附录：当前画布待处理标注（PRD Studio 自动同步）\n\n${lines.join('\n')}`);
  }

  return `${sections.join('\n\n---\n\n')}\n`;
}

export function buildStandaloneExportHtml(rawHtml: string, tailwindScriptSource?: string): string {
  let result = rawHtml;
  if (tailwindScriptSource && tailwindScriptSource.trim()) {
    const escapedSource = tailwindScriptSource.replace(/<\/script/gi, '<\\/script');
    const inlineScript = `<script>\n${escapedSource}\n</script>`;
    CDN_TAILWIND_RE.lastIndex = 0;
    if (CDN_TAILWIND_RE.test(result)) {
      CDN_TAILWIND_RE.lastIndex = 0;
      result = result.replace(CDN_TAILWIND_RE, () => inlineScript);
    } else if (/<\/head>/i.test(result)) {
      result = result.replace(/<\/head>/i, () => `${inlineScript}\n</head>`);
    } else {
      result = `${inlineScript}\n${result}`;
    }
  }

  if (!result.includes(HIDDEN_GUARD_STYLE)) {
    if (/<\/head>/i.test(result)) {
      result = result.replace(/<\/head>/i, () => `${HIDDEN_GUARD_STYLE}\n</head>`);
    } else {
      result = `${HIDDEN_GUARD_STYLE}\n${result}`;
    }
  }
  return result;
}

export function formatTokenCount(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return '0';
  if (count < 1000) return String(Math.round(count));
  return `${(count / 1000).toFixed(1)}k`;
}
