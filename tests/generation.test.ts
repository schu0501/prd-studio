import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { auditMissingModulesWithLlm, generateWithLlm, parseLlmOutput, type GenerateWithLlmInput } from '../server/llmClient.ts';
import { createSampleProject } from '../server/sampleProject.ts';
import { buildFullPrdMarkdown } from '../src/utils/prdExport.ts';
import { parseCases } from '../src/utils/prototypeCases.ts';

const sample = createSampleProject();
const rule = '每次变更都必须填写变更理由';
const modules = sample.modules!.map(m => m.id === 'M5' ? { ...m, interactions: rule, selector: '#edit-modal' } : m);
const input: GenerateWithLlmInput = {
  projectName: sample.name, initialPrompt: '管理模型路由', mode: 'patch',
  currentPrdMarkdown: '已确认的正文', currentPrototypeHtml: sample.prototypeHtml, currentModules: modules,
  openAnnotations: [{ ...sample.annotations[0], moduleId: 'M5', comment: '调整保存按钮' }],
  llmConfig: { provider: 'openai-compatible', presetId: 'ollama', model: 'fixture', baseUrl: 'http://localhost', apiKey: '' },
};
const patch = '<HTML_PATCH>\n<<<<<<< SEARCH\n>保存策略</button>\n=======\n>确认保存</button>\n>>>>>>> REPLACE\n</HTML_PATCH>';
const page = '<PROTOTYPE_HTML><html><body><main>页面</main></body></html></PROTOTYPE_HTML>';
function mockModel(t: TestContext, ...outputs: string[]) {
  const calls: { system: string; prompt: string }[] = [];
  t.mock.method(globalThis, 'fetch', async (_url: string, opts: RequestInit) => {
    const { messages } = JSON.parse(String(opts.body));
    calls.push({ system: messages[0].content, prompt: messages[1].content });
    return Response.json({ choices: [{ message: { content: outputs.shift() } }], usage: { total_tokens: 30 } });
  });
  return calls;
}

test('初版、整页重绘和普通标注都带上已保存的规则和本次需求，模块示例是合法 JSON', async t => {
  const calls = mockModel(t, page, page, patch);
  for (const mode of ['generate', 'regenerate', 'patch'] as const) await generateWithLlm({ ...input, mode });
  for (const { prompt } of calls) {
    for (const text of [rule, '已确认的正文', '调整保存按钮']) assert.ok(prompt.includes(text), text);
  }
  const schema = calls[0].system.match(/<MODULES_JSON>\s*(\[[\s\S]*?\])\s*<\/MODULES_JSON>/)![1];
  assert.equal(JSON.parse(schema)[0].selector, '[data-prd-module="M1"]');
});

test('局部响应按 ID 合并，缺少的字段、手工选择器及其他模块不丢失', async t => {
  const updates = [{ id: 'M5', summary: '修改限额', interactions: '' }, { ...modules[0], summary: '越界改写' }];
  mockModel(t, patch + '<MODULES_JSON>' + JSON.stringify(updates) + '</MODULES_JSON>');
  const result = await generateWithLlm(input);
  assert.deepEqual(result.modules, modules.map(m => m.id === 'M5' ? { ...m, summary: '修改限额' } : m));
  assert.match(result.patchWarning!, /M1/);
});

test('遗漏、重复或无效的模块说明不覆盖原文，关闭同步时忽略所有文档改动', async t => {
  const invalid = ['[]', '[{"name":"无编号"}]', '[{"id":"M5"},{"id":"M5"}]', '{bad}'];
  const responses = invalid.map(raw => patch + '<MODULES_JSON>' + raw + '</MODULES_JSON>');
  mockModel(t, ...responses, patch + '<MODULES_JSON>[{"id":"M5","summary":"改写"}]</MODULES_JSON>');
  for (const _ of invalid) {
    const result = await generateWithLlm(input);
    assert.deepEqual(result.modules, modules);
    assert.match(result.patchWarning!, /模块/);
  }
  const htmlOnly = await generateWithLlm({ ...input, syncPrd: false });
  assert.deepEqual(htmlOnly.modules, modules);
  assert.equal(htmlOnly.prdMarkdown, input.currentPrdMarkdown);
  const incomplete = parseLlmOutput(page, input.currentPrdMarkdown, 'regenerate', modules);
  assert.deepEqual(incomplete.modules, modules);
  assert.match(incomplete.patchWarning!, /PRD/);
  assert.match(incomplete.patchWarning!, /模块/);
});

test('拒绝空页面、截断页面和语法错误的普通脚本，不执行原型代码', () => {
  for (const html of [
    '<html><body>截断', '<html></html>', '<html><body>缺少闭合标签</html>',
    '<html><head><script src="style.js"></script></head><body><!-- 空白 --></body></html>',
    '<html><body> <script>const a = ;</script> </body></html>',
  ]) {
    assert.throws(() => parseLlmOutput('<PROTOTYPE_HTML>' + html + '</PROTOTYPE_HTML>', '', 'generate'));
  }
  assert.doesNotThrow(() => parseLlmOutput(page.replace('页面', '页面<script>throw Error("不应执行")</script>'), '', 'generate'));
});

test('长脚本和分段脚本中保留相关处理逻辑', async t => {
  const calls = mockModel(t, patch, patch);
  for (const beforeEnd of [' '.repeat(11000) + '</script>', '</script><script>let other = 1</script>']) {
    const currentPrototypeHtml = sample.prototypeHtml.replace('updateKpis();\n  </script>', 'updateKpis();\n  ' + beforeEnd);
    assert.notEqual(currentPrototypeHtml, sample.prototypeHtml);
    await generateWithLlm({ ...input, currentPrototypeHtml });
  }
  for (const { prompt } of calls) assert.ok(prompt.includes('target.cap = Math.round(val)'));
});

test('交付文件只同步工作台的版本字段，保留业务版本和历史快照原文', () => {
  const prd = buildFullPrdMarkdown({ ...sample, currentVersion: 2, prdMarkdown: sample.prdMarkdown + '\n协议版本 v1' });
  assert.match(prd, /当前版本\*\*：v2/);
  assert.match(prd, /协议版本 v1/);
  assert.match(sample.prdMarkdown, /当前版本\*\*：v1/);
});

test('按需规划整页，默认及局部只请求一次，规划遵守项目规则并合并用量', async t => {
  const plan = 'R1 → M5 → AC-M5-01 测试变更理由';
  const calls = mockModel(t, page, plan, page, patch);
  await generateWithLlm({ ...input, mode: 'generate' });
  assert.equal(calls.length, 1);
  const planned = await generateWithLlm({ ...input, mode: 'regenerate', planFirst: true });
  assert.ok(calls[1].prompt.includes(rule));
  assert.ok(!calls[1].prompt.includes('target.cap = Math.round(val)'));
  assert.ok(calls[2].prompt.includes(plan));
  assert.ok(calls[2].prompt.includes(rule));
  assert.ok(calls[2].prompt.includes('target.cap = Math.round(val)'));
  assert.equal(planned.plan, plan);
  assert.equal(planned.tokenUsage?.totalTokens, 60);
  await generateWithLlm({ ...input, planFirst: true });
  assert.equal(calls.length, 4);
  assert.match(calls[0].system, /待确认/);
  assert.match(calls[0].system, /AC-M1-01/);
});

test('规划中止后不再调用第二次生成', async t => {
  const controller = new AbortController();
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    controller.abort();
    return Response.json({ choices: [{ message: { content: '任务路径' } }] });
  });
  await assert.rejects(generateWithLlm({ ...input, mode: 'generate', planFirst: true, signal: controller.signal }), { name: 'AbortError' });
  assert.equal(fetch.mock.callCount(), 1);
});

test('示例原型内置的可执行用例与 PRD 一一对应', () => {
  const cases = parseCases(sample.prototypeHtml.match(/id="prd-checks">([\s\S]*?)<\/script>/)![1]);
  assert.deepEqual(cases.map(item => item.id), sample.prdMarkdown.match(/AC-M\d+-\d+/g));
  assert.equal(cases.length, 4);
  assert.doesNotThrow(() => parseLlmOutput('<PROTOTYPE_HTML>' + sample.prototypeHtml + '</PROTOTYPE_HTML>', '', 'generate'));
});

test('交互验收只接受有限的声明式操作，拒绝空步骤、重复编号和没有断言的用例', () => {
  const item = { id: 'AC-M1-01', steps: [['click', '#save'], ['text', '#notice', '保存成功']] };
  for (const cases of [[], [item, item], Array(7).fill(item), [{ ...item, steps: [] }]]) {
    assert.throws(() => parseCases(JSON.stringify(cases)));
  }
  for (const invalid of [
    [['click', '#save']], [['visible', '#notice']], [['eval', 'code'], ['hidden', '#panel']],
    [['fill', '#field'], ['visible', '#error']], [['click', ''], ['text', '#notice', '成功']],
    [...Array(12).fill(['click', 'button']), ['visible', '#notice']],
  ]) assert.throws(() => parseCases(JSON.stringify([{ ...item, steps: invalid }])));
  assert.deepEqual(parseCases(JSON.stringify([item])), [item]);
});

test('补齐模块沿用原型编号和选择器，拒绝部分结果及新旧编号冲突', async t => {
  const region = { key: 'M8', selector: '#edit-modal', prdModuleId: 'M8', tagName: 'div', label: '限额', category: 'overlay' as const, isHidden: true };
  const request = {
    projectName: sample.name, currentPrototypeHtml: sample.prototypeHtml, currentPrdMarkdown: '校验每次调整的理由',
    existingModules: [modules[0]], llmConfig: input.llmConfig,
    missingDomModules: [region, { ...region, key: '#panel', selector: '#panel', prdModuleId: undefined }],
  };
  const generated = [{ ...modules[1], id: 'M2' }, { ...modules[1], id: 'M8' }];
  const calls = mockModel(t, JSON.stringify(generated), JSON.stringify(generated.slice(1)), JSON.stringify(modules.slice(0, 2)));
  const result = await auditMissingModulesWithLlm(request);
  assert.ok(calls[0].prompt.includes(request.currentPrdMarkdown));
  assert.ok(calls[0].prompt.includes('M8'));
  assert.deepEqual(result.modules.map(m => [m.id, m.selector, m.category]), [['M8', '#edit-modal', 'overlay'], ['M2', '#panel', 'overlay']]);
  await assert.rejects(auditMissingModulesWithLlm(request), /编号|不完整/);
  await assert.rejects(auditMissingModulesWithLlm(request), /编号|不完整/);
  await assert.rejects(auditMissingModulesWithLlm({ ...request, missingDomModules: [region, region] }), /重复/);
  assert.equal(calls.length, 3);
});
