import assert from 'node:assert/strict';
import test from 'node:test';
import { applySearchReplacePatches, generateWithLlm } from '../server/llmClient.ts';
import { acceptCandidate, repairCandidate, RevisionConflict } from '../server/review.ts';
import { createSampleProject } from '../server/sampleProject.ts';
import type { GenerationCandidate } from '../src/types.ts';

const project = createSampleProject();
const candidate: GenerationCandidate = {
  projectId: project.id,
  baseUpdatedAt: project.updatedAt,
  snapshot: { ...project.versions[0], version: 2, prototypeHtml: '<html>修改后</html>' },
  targetIds: project.annotations.map((a) => a.id),
  patchWarning: '部分补丁未命中',
  targetPlatform: 'web',
  uiStylePresetId: 'default',
  uiStyleCustom: '',
};

test('只确认手动勾选且在本次范围内的标注，原版本不变', () => {
  const [first, second] = candidate.targetIds;
  const saved = acceptCandidate(project, candidate, [first]);
  assert.deepEqual(saved.annotations.map((a) => a.status), ['applied', 'open']);
  assert.equal(saved.annotations[0].appliedInVersion, 2);
  assert.equal(saved.versions.length, 2);
  assert.equal(project.versions.length, 1);
  assert.deepEqual(acceptCandidate(project, candidate, []).annotations, project.annotations);
  assert.deepEqual(acceptCandidate(project, { ...candidate, targetIds: [first] }, [second]).annotations, project.annotations);
});

test('拒绝跨项目、过期和重复接受的候选版本', () => {
  for (const changed of [{ id: 'other' }, { updatedAt: 'changed' }, { currentVersion: 2 }]) {
    assert.throws(() => acceptCandidate({ ...project, ...changed }, candidate, []), RevisionConflict);
  }
});

const block = '<<<<<<< SEARCH\nold\n=======\nnew\n>>>>>>> REPLACE';
test('重复匹配与截断补丁计为失败', () => {
  for (const source of ['old\nold', '  old\n    old']) {
    const result = applySearchReplacePatches(source, block);
    assert.equal(result.failedBlocks, 1);
    assert.equal(result.result, source);
  }
  assert.equal(applySearchReplacePatches('old', block + '\n<<<<<<< SEARCH\nbad').failedBlocks, 1);
});

const input = {
  mode: 'patch' as const,
  projectName: '测试',
  initialPrompt: '修改',
  currentPrototypeHtml: '<html>old</html>',
  currentPrdMarkdown: 'old',
  openAnnotations: [],
  llmConfig: { provider: 'openai-compatible' as const, presetId: 'ollama', model: 'test', baseUrl: 'http://localhost', apiKey: '' },
};

test('未命中或返回整页时不自动重试，关闭同步时忽略 PRD 补丁', async (t) => {
  let content = '<PROTOTYPE_HTML><html>new</html></PROTOTYPE_HTML>';
  const request = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ choices: [{ message: { content } }] }));
  await assert.rejects(generateWithLlm(input), /局部补丁未命中/);
  assert.equal(request.mock.callCount(), 1);
  content = '<HTML_PATCH>' + block.replace('old', 'missing') + '</HTML_PATCH>';
  await assert.rejects(generateWithLlm(input), /局部补丁未命中/);
  assert.equal(request.mock.callCount(), 2);
  content = '<HTML_PATCH>' + block + '</HTML_PATCH><PRD_PATCH>' + block + '</PRD_PATCH>';
  const result = await generateWithLlm({ ...input, syncPrd: false });
  assert.equal(result.prototypeHtml, '<html>new</html>');
  assert.equal(result.prdMarkdown, 'old');
});

test('定向修复只修改候选原型，保留需求与标注范围，不放宽用例或自动保存', async t => {
  const start = { ...candidate, snapshot: { ...candidate.snapshot, prototypeHtml: project.prototypeHtml } };
  const issues = ['AC-M5-01 · 第 4 步 · 未显示错误'];
  const fix = (from: string, to: string) => '<HTML_PATCH>\n<<<<<<< SEARCH\n' + from + '\n=======\n' + to + '\n>>>>>>> REPLACE\n</HTML_PATCH>';
  let content = fix('>保存策略</button>', '>保存变更</button>');
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ choices: [{ message: { content } }], usage: { total_tokens: 50 } }));
  await assert.rejects(repairCandidate(project, { ...start, baseUpdatedAt: 'old' }, issues, input.llmConfig), RevisionConflict);
  assert.equal(fetch.mock.callCount(), 0);
  const repaired = await repairCandidate(project, start, issues, input.llmConfig);
  assert.ok(repaired.snapshot.prototypeHtml.includes('保存变更'));
  assert.ok(!start.snapshot.prototypeHtml.includes('保存变更'));
  assert.equal(repaired.snapshot.prdMarkdown, start.snapshot.prdMarkdown);
  assert.deepEqual(repaired.targetIds, start.targetIds);
  assert.equal(repaired.snapshot.version, start.snapshot.version);
  assert.equal(project.currentVersion, 1);
  assert.equal(repaired.snapshot.tokenUsage?.totalTokens, (start.snapshot.tokenUsage?.totalTokens ?? 0) + 50);
  await assert.rejects(repairCandidate(project, repaired, issues, input.llmConfig), /修复/);
  assert.equal(fetch.mock.callCount(), 1);
  content = fix('AC-M5-01', 'AC-M5-09');
  await assert.rejects(repairCandidate(project, start, issues, input.llmConfig), /验收用例/);
});
