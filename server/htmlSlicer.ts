const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

function findTagEnd(html: string, openTagStart: number): { endIdx: number; selfClosing: boolean } | null {
  let quote: '"' | "'" | null = null;
  for (let i = openTagStart; i < html.length; i += 1) {
    const ch = html[i];
    if (quote) {
      if (ch === quote && html[i - 1] !== '\\') {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '>') {
      const selfClosing = html[i - 1] === '/';
      return { endIdx: i + 1, selfClosing };
    }
  }
  return null;
}

export function extractModuleHtmlSlice(fullHtml: string, moduleId: string): string | null {
  const escapedId = moduleId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const attrRegex = new RegExp(`data-prd-module\\s*=\\s*(?:"${escapedId}"|'${escapedId}')`, 'i');
  const attrMatch = attrRegex.exec(fullHtml);
  if (!attrMatch) return null;

  const openTagStart = fullHtml.lastIndexOf('<', attrMatch.index);
  if (openTagStart === -1) return null;

  const tagNameMatch = fullHtml.slice(openTagStart).match(/^<([a-zA-Z][a-zA-Z0-9-]*)\b/);
  if (!tagNameMatch) return null;

  const tagName = tagNameMatch[1];
  const openTagInfo = findTagEnd(fullHtml, openTagStart);
  if (!openTagInfo || openTagInfo.endIdx <= attrMatch.index) return null;

  if (openTagInfo.selfClosing || VOID_TAGS.has(tagName.toLowerCase())) {
    return fullHtml.slice(openTagStart, openTagInfo.endIdx);
  }

  const tagTokenRe = new RegExp(`<(\\/)?${tagName}(?=[\\s>/])`, 'gi');
  let pos = openTagInfo.endIdx;
  let depth = 1;

  while (pos < fullHtml.length) {
    const commentIdx = fullHtml.indexOf('<!--', pos);
    tagTokenRe.lastIndex = pos;
    const match = tagTokenRe.exec(fullHtml);
    if (!match) return null;

    if (commentIdx !== -1 && commentIdx < match.index) {
      const commentEnd = fullHtml.indexOf('-->', commentIdx + 4);
      if (commentEnd === -1) return null;
      pos = commentEnd + 3;
      continue;
    }

    const isClosing = Boolean(match[1]);
    const tagEndInfo = findTagEnd(fullHtml, match.index);
    if (!tagEndInfo) return null;

    if (isClosing) {
      depth -= 1;
      if (depth === 0) {
        return fullHtml.slice(openTagStart, tagEndInfo.endIdx);
      }
    } else if (!tagEndInfo.selfClosing) {
      depth += 1;
    }

    pos = tagEndInfo.endIdx;
  }

  return null;
}

export function extractInlineScriptBlock(fullHtml: string, maxChars = 10000): string | null {
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let lastInline: string | null = null;
  let match: RegExpExecArray | null;

  while ((match = scriptRe.exec(fullHtml)) !== null) {
    const attrs = match[1] || '';
    if (/\bsrc\s*=/i.test(attrs)) continue;
    lastInline = match[0];
  }

  if (!lastInline || lastInline.length > maxChars) return null;
  return lastInline;
}

export function buildSlicedHtmlContext(
  fullHtml: string,
  moduleIds: string[],
  includeScript: boolean
): { sliced: boolean; htmlContext: string; savedChars: number; matchedModuleIds: string[] } {
  const uniqueIds = Array.from(new Set(moduleIds.map((id) => id.trim()).filter(Boolean)));
  if (uniqueIds.length === 0 || uniqueIds.length > 3) {
    return { sliced: false, htmlContext: fullHtml, savedChars: 0, matchedModuleIds: [] };
  }

  const slices: { id: string; html: string }[] = [];
  for (const id of uniqueIds) {
    const slice = extractModuleHtmlSlice(fullHtml, id);
    if (!slice) {
      return { sliced: false, htmlContext: fullHtml, savedChars: 0, matchedModuleIds: [] };
    }
    slices.push({ id, html: slice });
  }

  const parts = slices.map(
    (item) => `<!-- 目标模块 ${item.id} 源码切片（与 prototype.html 原文逐字一致） -->\n${item.html}`
  );

  if (includeScript) {
    const scriptBlock = extractInlineScriptBlock(fullHtml);
    if (scriptBlock) {
      parts.push(`<!-- 页面交互脚本参考（与 prototype.html 原文逐字一致） -->\n${scriptBlock}`);
    }
  }

  const htmlContext = parts.join('\n\n');
  if (htmlContext.length >= fullHtml.length * 0.72) {
    return { sliced: false, htmlContext: fullHtml, savedChars: 0, matchedModuleIds: [] };
  }

  return {
    sliced: true,
    htmlContext,
    savedChars: Math.max(0, fullHtml.length - htmlContext.length),
    matchedModuleIds: uniqueIds,
  };
}
