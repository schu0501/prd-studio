import type { AnnotationItem, LlmConfig } from '../src/types';

export type GenerateMode = 'generate' | 'regenerate' | 'patch';

export interface GenerateWithLlmInput {
  mode: GenerateMode;
  projectName: string;
  initialPrompt: string;
  platformSpec?: string;
  uiStyleSpec?: string;
  extraInstruction?: string;
  currentPrdMarkdown: string;
  currentPrototypeHtml: string;
  openAnnotations: AnnotationItem[];
  llmConfig: LlmConfig;
}

export interface GenerateWithLlmResult {
  summary: string;
  prdMarkdown: string;
  prototypeHtml: string;
  appliedMode: GenerateMode;
}

const SYSTEM_PROMPT = `你是一位资深的跨端产品架构师与全端交互设计师（覆盖 Web、移动端 App、微信小程序及 Windows/macOS 桌面端）。
你的任务是根据用户描述（以及目标平台规范、UI 视觉风格与页面标注列表），输出两部分产物：
1. 一份结构化、可直接交给 AI Coding Agent 做前后端研发的中文 Markdown PRD；
2. 一个完整、美观、可直接运行并真实交互的单文件 HTML5 原型页面。

【HTML 原型硬性要求】
- 必须是完整可独立运行的单文件 HTML（从 <!doctype html> 到 </html>）。
- 引入 Tailwind CSS CDN（<script src="https://cdn.tailwindcss.com"></script>），严格遵循用户提供的【目标运行平台与交互规范】和【指定 UI 视觉风格】规范（例如移动端使用 390px 单列 + 底部 TabBar + 底部抽屉，Windows/macOS 桌面端模拟对应窗口标题栏与桌面分栏布局）。
- 必须包含真实可用的前端交互状态：用原生 <script> 驱动假数据列表、搜索/筛选、Tab 切换、弹窗表单、必填校验、操作 Toast 反馈等，不要只做静态假图。
- 不要在原型中伪造网络请求报错或引用本地不存在的资源。
- 若有多页面/多模块，优先在单页内用对应平台的导航（桌面左侧栏/顶部 Tab、移动端底部 TabBar）实现丝滑切换，保证全部在同一个 HTML 中可点击跑通。

【PRD 文档硬性要求】
- 使用清晰中文 Markdown，至少包含：1. 产品概览、目标运行平台与端侧适配要点；2. 视觉设计规范（记录当前使用的色彩体系、圆角/密度与风格基调）；3. 角色与权限矩阵；4. 页面交互与四态规范（正常态/空态/加载态/错误态）；5. 核心数据模型与接口草案；6. 安全与防重放/幂等要求。

【输出格式硬性要求（必须严格遵守）】
严禁使用 JSON 包裹 HTML，必须按如下三个 XML 标签块原样输出，不要输出任何标签外的解释文字：
<SUMMARY>
用 2-4 条简洁中文概括本次生成或修改的核心内容
</SUMMARY>
<PRD_MD>
这里放完整 Markdown 格式的 PRD 正文（不要用 \`\`\`markdown 包裹）
</PRD_MD>
<PROTOTYPE_HTML>
<!doctype html>
这里放完整的单文件 HTML 代码（不要用 \`\`\`html 包裹）
</html>
</PROTOTYPE_HTML>`;

const PATCH_SYSTEM_PROMPT = `你是一位资深的 Web 全栈产品架构师与前端精准重构工程师。
当前任务是对已有单文件 HTML 原型与 Markdown PRD 进行【最小化局部补丁修改】，**严禁重写整个文件**，只修改本次指定标注或局部指令涉及的片段，未提及的样式、布局、脚本和假数据必须原封不动保留。

【局部补丁输出格式硬性要求（必须严格遵守）】
必须按如下三个 XML 标签块输出，不要输出任何标签外的多余说明：
<SUMMARY>
用 1-3 条简洁中文说明本次局部改动内容
</SUMMARY>
<HTML_PATCH>
<<<<<<< SEARCH
从当前 prototype.html 中原样连续复制的片段（含 1-3 行前后上下文确保在全文唯一匹配）
=======
修改后的新代码片段（如需同步更新 JS 事件或假数据，可额外再写一个 SEARCH/REPLACE 块）
>>>>>>> REPLACE
</HTML_PATCH>
<PRD_PATCH>
<<<<<<< SEARCH
需要同步调整的当前 PRD 文档片段（若本次改动无需更新 PRD，此标签内可留空）
=======
更新后的 PRD 片段
>>>>>>> REPLACE
</PRD_PATCH>`;

function formatAnnotationsForPrompt(annotations: AnnotationItem[]): string {
  if (annotations.length === 0) {
    return '（无新增元素标注，请根据补充指令进行调整）';
  }
  return annotations
    .map((a) => {
      const snippet = a.htmlSnippet ? `\n  元素 HTML 片段参考：\`${a.htmlSnippet}\`` : '';
      return `- 标注 #${a.index} [${a.priority === 'must' ? '必须修改' : '建议优化'} / ${a.intent}] 目标 \`${a.selector}\`（文本：「${a.elementText || a.tagName}」，位置 ${a.xPct}%,${a.yPct}%）：${a.comment}${snippet}`;
    })
    .join('\n');
}

function buildUserPrompt(input: GenerateWithLlmInput): string {
  if (input.mode === 'generate') {
    return [
      `请为项目「${input.projectName}」生成初版可交互原型与结构化 PRD。`,
      `【核心需求描述】\n${input.initialPrompt || '未填写详细描述，请按项目名称构建一个合理的业务原型。'}`,
      input.platformSpec?.trim() ? `【目标运行平台与交互规范】\n${input.platformSpec.trim()}` : '',
      input.uiStyleSpec?.trim() ? `【指定 UI 视觉风格】\n${input.uiStyleSpec.trim()}` : '',
      input.extraInstruction?.trim() ? `【补充指令】\n${input.extraInstruction.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  const annotationsText = formatAnnotationsForPrompt(input.openAnnotations);

  return [
    `请基于现有版本迭代项目「${input.projectName}」的交互原型与 PRD。`,
    input.platformSpec?.trim()
      ? `【目标运行平台与交互规范（若平台与当前原型不同，请按目标端布局重构并更新 PRD）】\n${input.platformSpec.trim()}`
      : '',
    input.uiStyleSpec?.trim()
      ? `【指定 UI 视觉风格（若与当前原型风格不同，请同步完成整页视觉换肤并更新 PRD 视觉规范）】\n${input.uiStyleSpec.trim()}`
      : '',
    `【本次必须落实的画布标注】\n${annotationsText}`,
    input.extraInstruction?.trim() ? `【额外补充指令】\n${input.extraInstruction.trim()}` : '',
    `【当前 PRD 文档】\n${input.currentPrdMarkdown}`,
    `【当前原型 HTML（请在保留未提及部分结构与交互的基础上精准修改）】\n${input.currentPrototypeHtml}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

function buildPatchUserPrompt(input: GenerateWithLlmInput): string {
  const annotationsText = formatAnnotationsForPrompt(input.openAnnotations);
  return [
    `请对项目「${input.projectName}」执行【精准局部补丁修改】，只改需要变动的局部代码，保留其余所有代码不变。`,
    input.platformSpec?.trim() ? `【当前目标运行平台规范（局部新增元素请保持端侧一致）】\n${input.platformSpec.trim()}` : '',
    input.uiStyleSpec?.trim() ? `【当前 UI 视觉风格参考（局部新增元素请保持风格一致）】\n${input.uiStyleSpec.trim()}` : '',
    `【本次需要落实的局部标注】\n${annotationsText}`,
    input.extraInstruction?.trim() ? `【局部修改指令】\n${input.extraInstruction.trim()}` : '',
    `【当前 PRD 文档】\n${input.currentPrdMarkdown}`,
    `【当前 prototype.html 原文】\n${input.currentPrototypeHtml}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

function stripCodeFence(content: string): string {
  const trimmed = content.trim();
  const fenceMatch = trimmed.match(/^```[a-zA-Z0-9_-]*\s*\n([\s\S]*?)\n```\s*$/);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

function extractTag(text: string, tagName: string): string | null {
  const regex = new RegExp(`<${tagName}>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = text.match(regex);
  return match ? stripCodeFence(match[1]) : null;
}

export function parseLlmOutput(
  rawText: string,
  fallbackPrd: string,
  appliedMode: GenerateMode
): GenerateWithLlmResult {
  const summary = extractTag(rawText, 'SUMMARY') || '已完成原型与 PRD 更新。';
  const prdMarkdown = extractTag(rawText, 'PRD_MD') || fallbackPrd;
  let prototypeHtml = extractTag(rawText, 'PROTOTYPE_HTML');

  if (!prototypeHtml) {
    const htmlMatch = rawText.match(/(<!doctype html[\s\S]*<\/html>)/i) || rawText.match(/(<html[\s\S]*<\/html>)/i);
    if (htmlMatch) {
      prototypeHtml = stripCodeFence(htmlMatch[1]);
    }
  }

  if (!prototypeHtml || !prototypeHtml.toLowerCase().includes('<html')) {
    throw new Error('模型返回内容缺少完整 <PROTOTYPE_HTML> 页面结构，请重试或更换推理能力更强的模型。');
  }

  return {
    summary,
    prdMarkdown,
    prototypeHtml,
    appliedMode,
  };
}

export function applySearchReplacePatches(
  source: string,
  patchText: string
): { result: string; appliedCount: number; totalBlocks: number } {
  let current = source.replace(/\r\n/g, '\n');
  const normalizedPatch = patchText.replace(/\r\n/g, '\n');
  const blockRegex = /<<<<<<< SEARCH\s*\n([\s\S]*?)\n=======\s*\n([\s\S]*?)\n>>>>>>> REPLACE/g;

  let appliedCount = 0;
  let totalBlocks = 0;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(normalizedPatch)) !== null) {
    totalBlocks += 1;
    const search = match[1];
    const replace = match[2];

    if (!search) continue;

    if (current.includes(search)) {
      current = current.replace(search, replace);
      appliedCount += 1;
      continue;
    }

    const srcLines = current.split('\n');
    const searchLines = search.split('\n').map((l) => l.trim());
    while (searchLines.length > 0 && !searchLines[0]) searchLines.shift();
    while (searchLines.length > 0 && !searchLines[searchLines.length - 1]) searchLines.pop();

    if (searchLines.length === 0) continue;

    let foundStart = -1;
    for (let i = 0; i <= srcLines.length - searchLines.length; i += 1) {
      let ok = true;
      for (let j = 0; j < searchLines.length; j += 1) {
        if (srcLines[i + j].trim() !== searchLines[j]) {
          ok = false;
          break;
        }
      }
      if (ok) {
        foundStart = i;
        break;
      }
    }

    if (foundStart !== -1) {
      srcLines.splice(foundStart, searchLines.length, replace);
      current = srcLines.join('\n');
      appliedCount += 1;
    }
  }

  return { result: current, appliedCount, totalBlocks };
}

async function callModelRaw(
  config: LlmConfig,
  systemPrompt: string,
  userPrompt: string,
  maxTokens = 16000
): Promise<string> {
  const timeoutSignal = AbortSignal.timeout(180_000);

  if (config.provider === 'gemini') {
    const base = (config.baseUrl || 'https://generativelanguage.googleapis.com').replace(/\/$/, '');
    const model = config.model.trim() || 'gemini-2.5-flash';
    const url = `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    if (!config.apiKey.trim()) {
      throw new Error('Gemini 模式需要填写 API Key。');
    }

    const res = await fetch(url, {
      method: 'POST',
      signal: timeoutSignal,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.apiKey.trim(),
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: maxTokens,
        },
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      promptFeedback?: { blockReason?: string };
      candidates?: Array<{
        finishReason?: string;
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      }>;
      usageMetadata?: { thoughtsTokenCount?: number; candidatesTokenCount?: number };
    };

    if (!res.ok) {
      throw new Error(data.error?.message || `Gemini API 请求失败（HTTP ${res.status}）`);
    }

    const candidate = data.candidates?.[0];
    const parts = candidate?.content?.parts || [];
    const answerText = parts
      .filter((p) => !p.thought)
      .map((p) => p.text || '')
      .join('');
    const text = answerText.trim() ? answerText : parts.map((p) => p.text || '').join('');

    if (!text.trim()) {
      const finishReason = candidate?.finishReason;
      const blockReason = data.promptFeedback?.blockReason;
      console.error('[PRD Studio LLM Empty]', {
        provider: 'gemini',
        model,
        finishReason,
        blockReason,
        usageMetadata: data.usageMetadata,
      });
      const details = [
        finishReason ? `finishReason=${finishReason}` : '',
        blockReason ? `blockReason=${blockReason}` : '',
        data.usageMetadata?.thoughtsTokenCount ? `thoughtsTokens=${data.usageMetadata.thoughtsTokenCount}` : '',
      ]
        .filter(Boolean)
        .join(', ');
      throw new Error(
        `Gemini API 返回空内容${details ? `（${details}）` : ''}，请检查模型名称、配额或调高输出上限。`
      );
    }
    return text;
  }

  const base = (config.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
  const url = `${base}/chat/completions`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.apiKey.trim()) {
    headers.Authorization = `Bearer ${config.apiKey.trim()}`;
  }

  const res = await fetch(url, {
    method: 'POST',
    signal: timeoutSignal,
    headers,
    body: JSON.stringify({
      model: config.model.trim(),
      temperature: 0.4,
      max_tokens: maxTokens,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    choices?: Array<{ finish_reason?: string; message?: { content?: string } }>;
  };

  if (!res.ok) {
    throw new Error(data.error?.message || `模型接口请求失败（HTTP ${res.status}）`);
  }

  const choice = data.choices?.[0];
  const text = choice?.message?.content || '';
  if (!text.trim()) {
    const finishReason = choice?.finish_reason;
    console.error('[PRD Studio LLM Empty]', {
      provider: config.provider,
      model: config.model.trim(),
      finishReason,
    });
    throw new Error(
      `模型返回内容为空${finishReason ? `（finish_reason=${finishReason}）` : ''}，请检查 Base URL 与模型名称是否正确。`
    );
  }
  return text;
}

export async function generateWithLlm(input: GenerateWithLlmInput): Promise<GenerateWithLlmResult> {
  if (!input.llmConfig.model.trim()) {
    throw new Error('请先在模型设置中填写模型名称（Model）。');
  }

  if (input.mode === 'patch') {
    const patchPrompt = buildPatchUserPrompt(input);
    const rawPatchText = await callModelRaw(input.llmConfig, PATCH_SYSTEM_PROMPT, patchPrompt, 8192);
    const summary = extractTag(rawPatchText, 'SUMMARY') || '已完成局部原型与 PRD 更新。';
    const htmlPatchRaw = extractTag(rawPatchText, 'HTML_PATCH') || rawPatchText;
    const prdPatchRaw = extractTag(rawPatchText, 'PRD_PATCH') || '';

    const htmlPatched = applySearchReplacePatches(input.currentPrototypeHtml, htmlPatchRaw);
    if (htmlPatched.appliedCount > 0) {
      const prdPatched = prdPatchRaw.trim()
        ? applySearchReplacePatches(input.currentPrdMarkdown, prdPatchRaw).result
        : input.currentPrdMarkdown;
      return {
        summary,
        prdMarkdown: prdPatched,
        prototypeHtml: htmlPatched.result,
        appliedMode: 'patch',
      };
    }

    const directHtml = extractTag(rawPatchText, 'PROTOTYPE_HTML');
    if (directHtml && directHtml.toLowerCase().includes('<html')) {
      const prdDirect = extractTag(rawPatchText, 'PRD_MD');
      const prdPatched = prdDirect
        ? prdDirect
        : prdPatchRaw.trim()
          ? applySearchReplacePatches(input.currentPrdMarkdown, prdPatchRaw).result
          : input.currentPrdMarkdown;
      return {
        summary,
        prdMarkdown: prdPatched,
        prototypeHtml: directHtml,
        appliedMode: 'patch',
      };
    }

    console.warn('[PRD Studio Patch Fallback]', {
      projectName: input.projectName,
      totalBlocks: htmlPatched.totalBlocks,
      reason: 'HTML patch did not match current source, falling back to full regenerate',
    });
    const fallbackInput: GenerateWithLlmInput = { ...input, mode: 'regenerate' };
    const rawFullText = await callModelRaw(input.llmConfig, SYSTEM_PROMPT, buildUserPrompt(fallbackInput), 32768);
    return parseLlmOutput(rawFullText, input.currentPrdMarkdown, 'regenerate');
  }

  const userPrompt = buildUserPrompt(input);
  const rawText = await callModelRaw(input.llmConfig, SYSTEM_PROMPT, userPrompt, 32768);
  return parseLlmOutput(rawText, input.currentPrdMarkdown, input.mode);
}

export async function testLlmConnection(config: LlmConfig): Promise<{ ok: boolean; reply: string }> {
  if (!config.model.trim()) {
    throw new Error('请填写模型名称。');
  }
  const reply = await callModelRaw(config, '你是一个连通性测试助手。', '请只回复 OK 两个字母。', 2048);
  return { ok: true, reply: reply.trim().slice(0, 80) };
}

export async function fetchAvailableModels(config: LlmConfig): Promise<string[]> {
  const timeoutSignal = AbortSignal.timeout(20_000);

  if (config.provider === 'gemini') {
    const base = (config.baseUrl || 'https://generativelanguage.googleapis.com').replace(/\/$/, '');
    if (!config.apiKey.trim()) {
      throw new Error('拉取 Gemini 模型列表需要先填写 API Key。');
    }
    const res = await fetch(`${base}/v1beta/models?pageSize=100`, {
      method: 'GET',
      signal: timeoutSignal,
      headers: {
        'x-goog-api-key': config.apiKey.trim(),
      },
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    if (!res.ok) {
      throw new Error(data.error?.message || `拉取模型列表失败（HTTP ${res.status}）`);
    }
    const names = (data.models || [])
      .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => (m.name || '').replace(/^models\//, '').trim())
      .filter(Boolean);
    return Array.from(new Set(names)).sort();
  }

  const base = (config.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
  const headers: Record<string, string> = {};
  if (config.apiKey.trim()) {
    headers.Authorization = `Bearer ${config.apiKey.trim()}`;
  }
  const res = await fetch(`${base}/models`, {
    method: 'GET',
    signal: timeoutSignal,
    headers,
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    data?: Array<{ id?: string }>;
    models?: Array<{ name?: string; id?: string }>;
  };
  if (!res.ok) {
    throw new Error(data.error?.message || `拉取模型列表失败（HTTP ${res.status}）`);
  }

  const ids = [
    ...(data.data || []).map((item) => item.id || ''),
    ...(data.models || []).map((item) => item.id || item.name || ''),
  ]
    .map((s) => s.trim())
    .filter(Boolean);

  if (ids.length === 0) {
    throw new Error('接口未返回可用模型列表，可继续使用推荐列表或手动输入。');
  }
  return Array.from(new Set(ids)).sort();
}
