import type { AnnotationItem, LlmConfig } from '../src/types';

export interface GenerateWithLlmInput {
  mode: 'generate' | 'regenerate';
  projectName: string;
  initialPrompt: string;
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
}

const SYSTEM_PROMPT = `你是一位资深的 Web 全栈产品架构师与前端交互设计师。
你的任务是根据用户描述（以及页面标注列表），输出两部分产物：
1. 一份结构化、可直接交给 AI Coding Agent 做前后端研发的中文 Markdown PRD；
2. 一个完整、美观、可直接运行并真实交互的单文件 HTML5 原型页面。

【HTML 原型硬性要求】
- 必须是完整可独立运行的单文件 HTML（从 <!doctype html> 到 </html>）。
- 引入 Tailwind CSS CDN（<script src="https://cdn.tailwindcss.com"></script>），严格遵循用户提供的【指定 UI 视觉风格】规范（若未指定则默认采用现代极简 SaaS 浅色风格）。
- 必须包含真实可用的前端交互状态：用原生 <script> 驱动假数据列表、搜索/筛选、Tab 切换、弹窗表单、必填校验、操作 Toast 反馈等，不要只做静态假图。
- 不要在原型中伪造网络请求报错或引用本地不存在的资源。
- 若有多页面/多模块，优先在单页内用左侧边栏或顶部 Tab 实现丝滑切换，保证全部在同一个 HTML 中可点击跑通。

【PRD 文档硬性要求】
- 使用清晰中文 Markdown，至少包含：1. 产品概览与目标；2. 视觉设计规范（记录当前使用的色彩体系、圆角/密度与风格基调）；3. 角色与权限矩阵；4. 页面交互与四态规范（正常态/空态/加载态/错误态）；5. 核心数据模型与接口草案；6. 安全与防重放/幂等要求。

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

function buildUserPrompt(input: GenerateWithLlmInput): string {
  if (input.mode === 'generate') {
    return [
      `请为项目「${input.projectName}」生成初版可交互原型与结构化 PRD。`,
      `【核心需求描述】\n${input.initialPrompt || '未填写详细描述，请按项目名称构建一个合理的中后台业务原型。'}`,
      input.uiStyleSpec?.trim() ? `【指定 UI 视觉风格】\n${input.uiStyleSpec.trim()}` : '',
      input.extraInstruction?.trim() ? `【补充指令】\n${input.extraInstruction.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  const annotationsText =
    input.openAnnotations.length > 0
      ? input.openAnnotations
          .map(
            (a) =>
              `- 标注 #${a.index} [${a.priority === 'must' ? '必须修改' : '建议优化'} / ${a.intent}] 目标元素 \`${a.selector}\`（文本：「${a.elementText || a.tagName}」，位置 ${a.xPct}%,${a.yPct}%）：${a.comment}`
          )
          .join('\n')
      : '（无新增元素标注，请根据补充指令与指定风格整体优化）';

  return [
    `请基于现有版本迭代项目「${input.projectName}」的交互原型与 PRD。`,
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
  fallbackPrd: string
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
  };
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
  const userPrompt = buildUserPrompt(input);
  const rawText = await callModelRaw(input.llmConfig, SYSTEM_PROMPT, userPrompt, 32768);
  return parseLlmOutput(rawText, input.currentPrdMarkdown);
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
