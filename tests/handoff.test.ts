import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { checkHandoffFiles, handoffFiles } from '../server/handoffFiles.ts';
import { reviewHandoffWithLlm } from '../server/llmClient.ts';
import { createSampleProject } from '../server/sampleProject.ts';
import { formatHandoffChecks, inspectFiles, inspectHandoff } from '../src/utils/handoff.ts';

const sample = createSampleProject();

test('四份交付文件与保存使用相同内容，忽略换行和 JSON 排版差异', async (t) => {
  const files = handoffFiles(sample);
  assert.deepEqual(files.map((file) => file.name), ['PRD.md', 'prototype.html', 'modules.json', 'annotations.json']);
  assert.ok(files[0].content.includes(sample.annotations[0].comment));
  t.mock.method(fs, 'lstat', async () => ({ isFile: () => true }));
  t.mock.method(fs, 'readFile', async (file: string) => {
    const { name, content } = files.find((item) => item.name === path.basename(file))!;
    return name.endsWith('.json') ? JSON.stringify(JSON.parse(content)) : '\uFEFF' + content.replace(/\n/g, '\r\n');
  });
  const checks = await checkHandoffFiles('fixture', sample);
  assert.equal(inspectFiles(checks).summary, '4/4 份与项目一致');
});

test('缺失、外部改动及损坏文件分别提示，不返回实际内容', async (t) => {
  t.mock.method(fs, 'lstat', async (file: string) => {
    if (file.endsWith('PRD.md')) throw Object.assign(new Error(), { code: 'ENOENT' });
    return { isFile: () => !file.endsWith('annotations.json') };
  });
  const reads = t.mock.method(fs, 'readFile', async () => '外部修改的内容');
  const checks = await checkHandoffFiles('fixture', sample);
  assert.deepEqual(checks.map((item) => item.status), ['missing', 'changed', 'unreadable', 'unreadable']);
  assert.equal(reads.mock.callCount(), 2);
  const text = formatHandoffChecks([inspectFiles(checks)]);
  assert.match(text, /PRD.md 缺失/);
  assert.match(text, /prototype.html 与项目内容不同/);
  assert.doesNotMatch(text, /外部修改的内容/);
});

// Node 测试只提供选择器匹配结果，真实 HTML 解析由浏览器负责。
function region(id: string, localName = 'div') {
  return {
    localName,
    getAttribute: () => id,
    closest: () => ({ getAttribute: () => id }),
  };
}

function documentWith(matches: Record<string, ReturnType<typeof region>[]>) {
  return {
    body: { childElementCount: 1 },
    querySelectorAll(selector: string) {
      if (selector === '[') throw new SyntaxError();
      return matches[selector] ?? [];
    },
  } as unknown as Document;
}

test('双向检查原型与说明，识别重复 ID、未关联区域、失效选择器与缺项', () => {
  const [spec] = sample.modules!;
  const items = [region('M1'), region('M1'), region('M9')];
  const root = documentWith({ '[data-prd-module]': items, [spec.selector]: items.slice(0, 2) });
  const checks = inspectHandoff({
    ...sample,
    modules: [spec, { ...spec, selector: '[', interactions: '待补充交互' }, { ...spec, id: 'M3', selector: '#gone' }],
  }, true, root);
  const text = formatHandoffChecks(checks);
  for (const message of ['草稿尚未保存', 'ID M1 重复', '定位不唯一', '选择器无效', 'M9', 'M3', '待补充交互']) {
    assert.ok(text.includes(message), message);
  }
});

test('选择器可独立关联无模块 ID 的区域，待处理标注按优先级交接，忽略已应用标注', () => {
  const node = region('');
  const root = documentWith({ '#custom': [node] });
  const [pin] = sample.annotations;
  const checks = inspectHandoff({
    ...sample,
    modules: [{ ...sample.modules![0], selector: '#custom' }],
    annotations: [
      { ...pin, selector: '#custom', tagName: 'div', priority: 'nice' },
      { ...pin, selector: '#gone', status: 'applied' },
    ],
  }, false, root);
  assert.deepEqual(checks.flatMap((item) => item.issues), []);
  assert.match(formatHandoffChecks(checks), /必须 0 · 建议 1/);
});

test('标注定位变化与缺失正文不会被误判为通过', () => {
  const root = documentWith({ '#region': [region('M4')] });
  const [pin] = sample.annotations;
  const text = formatHandoffChecks(inspectHandoff({
    ...sample, prdMarkdown: '# 标题\n\n## 空章节',
    annotations: [
      { ...pin, selector: '#region', moduleId: 'M2' },
      { ...pin, selector: '#region', tagName: 'button' },
    ],
  }, false, root));
  assert.match(text, /缺少正文/);
  assert.match(text, /不在原模块 M2/);
  assert.match(text, /元素类型已由 button 变为 div/);
});

test('交付提示未保存的模块说明，保留已保存版本的完整度统计', () => {
  const root = documentWith({});
  const check = inspectHandoff(sample, false, root, 'M3').find((item) => item.title === '模块说明')!;
  assert.equal(check.summary, '5/5 份填写完整');
  assert.match(formatHandoffChecks([check]), /M3 模块说明尚未保存/);
  assert.deepEqual(inspectHandoff(sample, false, root).find((item) => item.title === '模块说明')!.issues, []);
});

const config = {
  presetId: 'ollama', provider: 'openai-compatible' as const,
  baseUrl: 'http://localhost', apiKey: '', model: 'fixture',
};

test('语义核对仅提交 PRD 与 HTML，核对引文并返回本次用量', async (t) => {
  const prd = '仅管理员可停用';
  const html = '<button>暂停</button>';
  const items = [
    { prd: '管理员', html: '暂停', question: '是否需要显式权限校验？' },
    { prd: '', html: '不存在的引文', question: '是否遗漏提示？' },
  ];
  const request = t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    assert.deepEqual(JSON.parse(body.messages[1].content), { prd, html });
    return Response.json({
      choices: [{ message: { content: '```json\n' + JSON.stringify(items) + '\n```' } }],
      usage: { prompt_tokens: 100, completion_tokens: 50 },
    });
  });
  const result = await reviewHandoffWithLlm(config, prd, html);
  assert.deepEqual(result.findings.map((item) => item.quotesMatched), [true, false]);
  assert.equal(result.tokenUsage?.totalTokens, 150);
  assert.equal(request.mock.callCount(), 1);
});

test('无证据或损坏的 AI 输出不能作为检查通过，空数组允许表示未发现问题', async (t) => {
  const responses = ['无冲突', '{}', '[null]', '[{"prd":"","html":"","question":"无依据"}]', '[]'];
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({
    choices: [{ message: { content: responses.shift() } }],
  }));
  const run = () => reviewHandoffWithLlm(config, '需求', '<div></div>');
  for (let i = 0; i < 4; i++) await assert.rejects(run, /核对清单/);
  assert.deepEqual((await run()).findings, []);
  assert.equal(request.mock.callCount(), 5);
});
