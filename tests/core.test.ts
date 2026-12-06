import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildSlicedHtmlContext, extractModuleHtmlSlice } from '../server/htmlSlicer.ts';
import {
  applySearchReplacePatches,
  buildPatchUserPrompt,
  mergeTokenUsage,
  parseLlmOutput,
  parseModulesJson,
} from '../server/llmClient.ts';
import {
  assertSafeHttpUrl,
  isAllowedLocalHost,
  readLocalLlmConfig,
  resolveProjectDir,
  writeLocalLlmConfig,
} from '../server/workspaceStore.ts';
import type { PrdProject } from '../src/types.ts';
import { ensureLocalTailwindAndBaseCss, injectAnnotationBridge } from '../src/utils/iframeBridge.ts';
import { buildFullPrdMarkdown, buildStandaloneExportHtml } from '../src/utils/prdExport.ts';

test('applySearchReplacePatches preserves dollar signs and reports partial failure', () => {
  const source = [
    '<div class="price">¥ 100</div>',
    '<button id="ok">确认</button>',
  ].join('\n');

  const patch = [
    '<<<<<<< SEARCH',
    '<div class="price">¥ 100</div>',
    '=======',
    '<div class="price">$100 / $$fee / $& / $\'</div>',
    '>>>>>>> REPLACE',
    '<<<<<<< SEARCH',
    '<div id="non-existent">missing</div>',
    '=======',
    '<div id="non-existent">new</div>',
    '>>>>>>> REPLACE',
  ].join('\n');

  const res = applySearchReplacePatches(source, patch);
  assert.equal(res.totalBlocks, 2);
  assert.equal(res.appliedCount, 1);
  assert.equal(res.failedBlocks, 1);
  assert.ok(res.result.includes('$100 / $$fee / $& / $\''));
});

test('applySearchReplacePatches matches loosely when indentation differs', () => {
  const source = '  <section>\n    <h1>旧标题</h1>\n  </section>';
  const patch = [
    '<<<<<<< SEARCH',
    '<section>',
    '<h1>旧标题</h1>',
    '</section>',
    '=======',
    '  <section>',
    '    <h1>新标题</h1>',
    '  </section>',
    '>>>>>>> REPLACE',
  ].join('\n');

  const res = applySearchReplacePatches(source, patch);
  assert.equal(res.appliedCount, 1);
  assert.equal(res.failedBlocks, 0);
  assert.ok(res.result.includes('<h1>新标题</h1>'));
});

test('parseLlmOutput and parseModulesJson handle fenced blocks and missing html', () => {
  const raw = `<SUMMARY>
- 新增审批队列
</SUMMARY>
<PRD_MD>
\`\`\`markdown
# 测试系统
\`\`\`
</PRD_MD>
<MODULES_JSON>
\`\`\`json
[{"id":"M1","name":"主面板","category":"main","summary":"展示概览"}]
\`\`\`
</MODULES_JSON>
<PROTOTYPE_HTML>
\`\`\`html
<!doctype html><html><head></head><body><main data-prd-module="M1">OK</main></body></html>
\`\`\`
</PROTOTYPE_HTML>`;

  const parsed = parseLlmOutput(raw, 'fallback', 'generate');
  assert.equal(parsed.prdMarkdown, '# 测试系统');
  assert.equal(parsed.modules?.length, 1);
  assert.equal(parsed.modules?.[0].id, 'M1');
  assert.equal(parsed.modules?.[0].selector, '[data-prd-module="M1"]');
  assert.ok(parsed.prototypeHtml.includes('<!doctype html>'));

  assert.equal(parseModulesJson('<MODULES_JSON>{bad json</MODULES_JSON>'), undefined);
  assert.throws(() => parseLlmOutput('<SUMMARY>only summary</SUMMARY>', 'fb', 'generate'));
});

test('ensureLocalTailwindAndBaseCss and buildStandaloneExportHtml rewrite CDN and add hidden guard', () => {
  const cdnHtml = '<!doctype html><html><head><script src="https://cdn.tailwindcss.com"></script></head><body><div class="hidden">x</div></body></html>';
  const bridged = injectAnnotationBridge(cdnHtml);
  assert.ok(!bridged.includes('https://cdn.tailwindcss.com'));
  assert.ok(bridged.includes('/vendor/tailwind-browser.js'));
  assert.ok(bridged.includes('.hidden{display:none!important;}'));
  assert.ok(bridged.includes('__prdStudioBridgeInstalled'));

  const noHead = ensureLocalTailwindAndBaseCss('<div>hello</div>');
  assert.ok(noHead.includes('/vendor/tailwind-browser.js'));
  assert.ok(noHead.includes('.hidden{display:none!important;}'));

  const standalone = buildStandaloneExportHtml(cdnHtml, 'console.log("</script>");');
  assert.ok(!standalone.includes('https://cdn.tailwindcss.com'));
  assert.ok(standalone.includes('<\\/script'));
});

test('workspaceStore validates project ids, host headers and upstream URLs', () => {
  const okDir = resolveProjectDir('sample-risk-console', 'C:\\workspace-root');
  assert.equal(okDir, path.resolve('C:\\workspace-root', 'workspace', 'sample-risk-console'));
  assert.throws(() => resolveProjectDir('../etc/passwd', 'C:\\workspace-root'));
  assert.throws(() => resolveProjectDir('bad/id', 'C:\\workspace-root'));

  assert.equal(assertSafeHttpUrl('https://api.openai.com/v1/'), 'https://api.openai.com/v1');
  assert.equal(assertSafeHttpUrl('http://127.0.0.1:11434/v1'), 'http://127.0.0.1:11434/v1');
  assert.throws(() => assertSafeHttpUrl('file:///etc/passwd'));
  assert.throws(() => assertSafeHttpUrl('javascript:alert(1)'));

  assert.equal(isAllowedLocalHost('127.0.0.1:5178'), true);
  assert.equal(isAllowedLocalHost('localhost:5178'), true);
  assert.equal(isAllowedLocalHost('evil.example.com:5178'), false);
});

test('buildFullPrdMarkdown includes modules and only open annotations', () => {
  const project: PrdProject = {
    id: 'p1',
    name: '测试项目',
    initialPrompt: '测试',
    currentVersion: 1,
    updatedAt: '2026-12-05T00:00:00.000Z',
    prdMarkdown: '# 主文档',
    prototypeHtml: '<html></html>',
    modules: [
      {
        id: 'M1',
        name: '核心表格',
        category: 'main',
        selector: '[data-prd-module="M1"]',
        summary: '展示列表',
        interactions: '支持筛选',
        permissionsAndStates: '空态兜底',
        dataAndApis: 'GET /api/list',
      },
    ],
    annotations: [
      {
        id: 'a1',
        index: 1,
        selector: '#btn',
        tagName: 'button',
        elementText: '提交',
        xPct: 10,
        yPct: 20,
        comment: '需要二次确认',
        intent: 'interaction',
        priority: 'must',
        status: 'open',
        createdAt: '2026-12-05T00:00:00.000Z',
      },
      {
        id: 'a2',
        index: 2,
        selector: '#done',
        tagName: 'button',
        elementText: '已完成项',
        xPct: 30,
        yPct: 40,
        comment: '已经修改完成',
        intent: 'style',
        priority: 'nice',
        status: 'applied',
        createdAt: '2026-12-05T00:00:00.000Z',
      },
    ],
    versions: [],
  };

  const full = buildFullPrdMarkdown(project);
  assert.ok(full.includes('# 主文档'));
  assert.ok(full.includes('### M1 · 核心表格（常驻主模块）'));
  assert.ok(full.includes('需要二次确认'));
  assert.ok(!full.includes('已经修改完成'));
});

test('writeLocalLlmConfig and readLocalLlmConfig persist config atomically on disk', async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'prd-studio-test-'));
  try {
    assert.equal(await readLocalLlmConfig(tempRoot), null);
    await writeLocalLlmConfig(
      {
        presetId: 'gemini',
        provider: 'gemini',
        baseUrl: 'https://generativelanguage.googleapis.com',
        apiKey: 'dummy-test-key',
        model: 'gemini-2.5-flash',
      },
      tempRoot
    );
    const loaded = await readLocalLlmConfig(tempRoot);
    assert.ok(loaded);
    assert.equal(loaded.provider, 'gemini');
    assert.equal(loaded.model, 'gemini-2.5-flash');
    assert.equal(loaded.apiKey, 'dummy-test-key');
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
});

test('extractModuleHtmlSlice and buildSlicedHtmlContext extract exact nested DOM and patch cleanly', () => {
  const fullHtml = `<!doctype html><html><body>
    <header data-prd-module="M1" data-prd-module-name="顶部栏"><div><h1>系统名称</h1></div></header>
    <section data-prd-module="M2" data-prd-module-name="核心列表">
      <div class="filters"><input placeholder="搜索" /></div>
      <div class="table-wrap"><table><tr><td>记录A</td></tr></table></div>
    </section>
    <div data-prd-module="M3" class="hidden"><div>弹窗内容</div></div>
    <script>function init() { console.log("ok"); }</script>
  </body></html>`;

  const sliceM2 = extractModuleHtmlSlice(fullHtml, 'M2');
  assert.ok(sliceM2);
  assert.ok(sliceM2.startsWith('<section data-prd-module="M2"'));
  assert.ok(sliceM2.endsWith('</section>'));
  assert.ok(sliceM2.includes('记录A'));
  assert.ok(!sliceM2.includes('弹窗内容'));
  assert.equal(extractModuleHtmlSlice(fullHtml, 'M99'), null);

  const longPadding = '<!-- pad -->'.repeat(120);
  const paddedHtml = fullHtml.replace('</header>', `</header>${longPadding}`);
  const styleOnlyCtx = buildSlicedHtmlContext(paddedHtml, ['M2'], false);
  assert.equal(styleOnlyCtx.sliced, true);
  assert.ok(styleOnlyCtx.savedChars > 0);
  assert.ok(!styleOnlyCtx.htmlContext.includes('<script>function init()'));

  const patchFromSlice = [
    '<<<<<<< SEARCH',
    '<div class="table-wrap"><table><tr><td>记录A</td></tr></table></div>',
    '=======',
    '<div class="table-wrap"><table><tr><td>记录B</td></tr></table></div>',
    '>>>>>>> REPLACE',
  ].join('\n');
  const patched = applySearchReplacePatches(paddedHtml, patchFromSlice);
  assert.equal(patched.appliedCount, 1);
  assert.ok(patched.result.includes('记录B'));
});

test('mergeTokenUsage accumulates prompt, completion and thought tokens safely', () => {
  assert.equal(mergeTokenUsage(undefined, undefined), undefined);
  const a = { promptTokens: 1000, completionTokens: 200, thoughtTokens: 300, totalTokens: 1500 };
  const b = { promptTokens: 2000, completionTokens: 500, totalTokens: 2500 };
  assert.deepEqual(mergeTokenUsage(a, undefined), {
    promptTokens: 1000,
    completionTokens: 200,
    thoughtTokens: 300,
    totalTokens: 1500,
  });
  assert.deepEqual(mergeTokenUsage(a, b), {
    promptTokens: 3000,
    completionTokens: 700,
    thoughtTokens: 300,
    totalTokens: 4000,
  });
});

test('buildPatchUserPrompt omits PRD document when syncPrd is false', () => {
  const promptNoPrd = buildPatchUserPrompt(
    {
      mode: 'patch',
      projectName: '测试项目',
      initialPrompt: '测试',
      currentPrdMarkdown: '# SECRET_PRD_CONTENT_SHOULD_NOT_APPEAR',
      currentPrototypeHtml: '<div data-prd-module="M1">hello</div>',
      openAnnotations: [],
      syncPrd: false,
      llmConfig: { presetId: 'gemini', provider: 'gemini', baseUrl: '', apiKey: '', model: 'gemini-2.5-flash' },
    },
    { htmlContext: '<div data-prd-module="M1">hello</div>', sliced: true, syncPrd: false }
  );

  assert.ok(!promptNoPrd.includes('SECRET_PRD_CONTENT_SHOULD_NOT_APPEAR'));
  assert.ok(promptNoPrd.includes('无需修改 PRD'));
  assert.ok(promptNoPrd.includes('已按模块切片'));
});
