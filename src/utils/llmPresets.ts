import type { LlmConfig } from '../types';

export interface LlmPreset {
  id: string;
  label: string;
  provider: LlmConfig['provider'];
  defaultBaseUrl: string;
  defaultModel: string;
  suggestedModels: string[];
  requiresKey: boolean;
  hint: string;
}

export const LLM_PRESETS: LlmPreset[] = [
  {
    id: 'gemini',
    label: 'Google Gemini（官方 API）',
    provider: 'gemini',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com',
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: [
      'gemini-2.5-flash',
      'gemini-2.5-pro',
      'gemini-2.0-flash',
      'gemini-3-flash-preview',
      'gemini-3-pro-preview',
    ],
    requiresKey: true,
    hint: '适合原型生成与中文 PRD 输出，可下拉选择或点击拉取最新模型',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    provider: 'openai-compatible',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner'],
    requiresKey: true,
    hint: '使用 DeepSeek 官方 OpenAI 兼容端点',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    provider: 'openai-compatible',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o',
    suggestedModels: ['gpt-4.1', 'gpt-4.1-mini', 'gpt-4o', 'o4-mini'],
    requiresKey: true,
    hint: '支持 GPT-4.1 / GPT-4o 等长 HTML 输出模型',
  },
  {
    id: 'ollama',
    label: '本地 Ollama（免 Key）',
    provider: 'openai-compatible',
    defaultBaseUrl: 'http://127.0.0.1:11434/v1',
    defaultModel: 'qwen2.5-coder:14b',
    suggestedModels: [
      'qwen2.5-coder:14b',
      'qwen2.5:14b',
      'qwen2.5-coder:32b',
      'deepseek-r1:14b',
      'llama3.3:latest',
    ],
    requiresKey: false,
    hint: '完全离线运行，可点击「拉取可用模型」自动读取本机已装模型',
  },
  {
    id: 'custom',
    label: '自定义 OpenAI 兼容接口（中转站 / OpenRouter）',
    provider: 'openai-compatible',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-2.5-pro',
    suggestedModels: [
      'google/gemini-2.5-pro',
      'anthropic/claude-sonnet-4',
      'openai/gpt-4.1',
      'deepseek/deepseek-chat',
    ],
    requiresKey: true,
    hint: '兼容所有 /chat/completions 与 /models 格式的服务商',
  },
];

const STORAGE_KEY = 'prd_studio_llm_config_v1';

export function getDefaultLlmConfig(): LlmConfig {
  const first = LLM_PRESETS[0];
  return {
    presetId: first.id,
    provider: first.provider,
    baseUrl: first.defaultBaseUrl,
    apiKey: '',
    model: first.defaultModel,
  };
}

export function loadLlmConfig(): LlmConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultLlmConfig();
    const parsed = JSON.parse(raw) as Partial<LlmConfig>;
    return {
      ...getDefaultLlmConfig(),
      ...parsed,
    };
  } catch {
    return getDefaultLlmConfig();
  }
}

export function saveLlmConfig(config: LlmConfig): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

export function isLlmReady(config: LlmConfig): boolean {
  const preset = LLM_PRESETS.find((p) => p.id === config.presetId);
  const needsKey = preset ? preset.requiresKey : config.provider === 'gemini';
  if (!config.model.trim()) return false;
  if (needsKey && !config.apiKey.trim()) return false;
  return true;
}
