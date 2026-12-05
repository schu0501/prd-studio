import { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Download, Loader2, PlugZap, RefreshCw, Upload, X, AlertCircle } from 'lucide-react';
import type { LlmConfig } from '../types';
import { LLM_PRESETS } from '../utils/llmPresets';

const CUSTOM_MODEL_OPTION = '__custom__';

interface SettingsModalProps {
  initialConfig: LlmConfig;
  onSave: (config: LlmConfig) => void;
  onClose: () => void;
}

export function SettingsModal({ initialConfig, onSave, onClose }: SettingsModalProps) {
  const [config, setConfig] = useState<LlmConfig>(initialConfig);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [fetchMsg, setFetchMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [customMode, setCustomMode] = useState<boolean>(() => {
    const preset = LLM_PRESETS.find((p) => p.id === initialConfig.presetId);
    return !preset || !preset.suggestedModels.includes(initialConfig.model);
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedPreset = LLM_PRESETS.find((p) => p.id === config.presetId) ?? LLM_PRESETS[0];

  const modelOptions = useMemo(() => {
    return fetchedModels.length > 0 ? fetchedModels : selectedPreset.suggestedModels;
  }, [fetchedModels, selectedPreset]);

  const handleSelectPreset = (presetId: string) => {
    const preset = LLM_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setTestResult(null);
    setFetchedModels([]);
    setFetchMsg(null);
    setCustomMode(false);
    setConfig((prev) => ({
      ...prev,
      presetId: preset.id,
      provider: preset.provider,
      baseUrl: preset.defaultBaseUrl,
      model: preset.defaultModel,
    }));
  };

  const handleFetchModels = async () => {
    setLoadingModels(true);
    setFetchMsg(null);
    try {
      const res = await fetch('/api/llm/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ llmConfig: config }),
      });
      const data = (await res.json()) as { models?: string[]; error?: string };
      if (!res.ok || !data.models) {
        throw new Error(data.error || '拉取模型列表失败');
      }
      setFetchedModels(data.models);
      setFetchMsg({ ok: true, text: `已从接口拉取 ${data.models.length} 个可用模型` });
      if (data.models.includes(config.model)) {
        setCustomMode(false);
      } else if (!config.model.trim() && data.models[0]) {
        setConfig((prev) => ({ ...prev, model: data.models![0] }));
        setCustomMode(false);
      }
    } catch (err) {
      setFetchMsg({
        ok: false,
        text: err instanceof Error ? err.message : '拉取模型列表失败',
      });
    } finally {
      setLoadingModels(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/llm/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ llmConfig: config }),
      });
      const data = (await res.json()) as { ok?: boolean; reply?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || '连接失败');
      }
      setTestResult({ ok: true, message: `连接成功，模型响应：${data.reply || 'OK'}` });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : '连接测试失败',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(config);
    onClose();
  };

  const handleExportConfig = () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `prd-studio-llm-${config.presetId || 'config'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setTestResult({ ok: true, message: '已导出模型配置 JSON（含 API Key，请注意本地妥善保管）。' });
  };

  const handleImportConfig = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<LlmConfig>;
      if (!parsed || typeof parsed !== 'object' || typeof parsed.model !== 'string' || typeof parsed.provider !== 'string') {
        throw new Error('配置文件缺少必要的 provider 或 model 字段。');
      }
      if (parsed.provider !== 'gemini' && parsed.provider !== 'openai-compatible') {
        throw new Error('不支持的 provider 类型。');
      }
      setConfig({
        presetId: typeof parsed.presetId === 'string' ? parsed.presetId : 'custom',
        provider: parsed.provider,
        baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : '',
        apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
        model: parsed.model,
      });
      setCustomMode(true);
      setTestResult({ ok: true, message: `已导入模型配置（${parsed.model}），点击「保存设置」即可生效。` });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : '导入配置 JSON 失败。',
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-100">模型 API 设置</h2>
            <p className="mt-0.5 text-xs text-slate-400">密钥持久化在本地 workspace/.llm-config.json（已加入 .gitignore），换浏览器或清缓存不会丢失，请求仅由本地服务转发。</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300">选择模型服务商</label>
            <select
              value={config.presetId}
              onChange={(e) => handleSelectPreset(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
            >
              {LLM_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id} className="bg-slate-900 text-slate-100">
                  {preset.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-400">{selectedPreset.hint}</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300">API Base URL</label>
            <input
              type="text"
              value={config.baseUrl}
              onChange={(e) => setConfig((prev) => ({ ...prev, baseUrl: e.target.value }))}
              placeholder="https://..."
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300">
              API Key {selectedPreset.requiresKey ? '*' : '（本地模型可留空）'}
            </label>
            <input
              type="password"
              value={config.apiKey}
              onChange={(e) => setConfig((prev) => ({ ...prev, apiKey: e.target.value }))}
              placeholder={selectedPreset.requiresKey ? '输入你的 API Key...' : '留空即可'}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-300">模型名称（Model）*</label>
              <button
                type="button"
                onClick={handleFetchModels}
                disabled={loadingModels}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-indigo-400 hover:bg-indigo-500/15 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${loadingModels ? 'animate-spin' : ''}`} />
                {loadingModels ? '拉取中...' : '拉取可用模型'}
              </button>
            </div>

            <select
              value={!customMode && modelOptions.includes(config.model) ? config.model : CUSTOM_MODEL_OPTION}
              onChange={(e) => {
                const val = e.target.value;
                if (val === CUSTOM_MODEL_OPTION) {
                  setCustomMode(true);
                } else {
                  setCustomMode(false);
                  setConfig((prev) => ({ ...prev, model: val }));
                }
              }}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500"
            >
              {modelOptions.map((modelName) => (
                <option key={modelName} value={modelName} className="bg-slate-900 text-slate-100">
                  {modelName}
                </option>
              ))}
              <option value={CUSTOM_MODEL_OPTION} className="bg-slate-900 text-slate-100">
                ✏️ 手动输入其他模型名...
              </option>
            </select>

            {(customMode || !modelOptions.includes(config.model)) && (
              <input
                type="text"
                value={config.model}
                onChange={(e) => setConfig((prev) => ({ ...prev, model: e.target.value }))}
                placeholder="输入任意自定义模型名，例如：gemini-2.5-pro"
                className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500"
              />
            )}

            {fetchMsg && (
              <p className={`mt-1 text-[11px] ${fetchMsg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                {fetchMsg.text}
              </p>
            )}
          </div>

          {testResult && (
            <div
              className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${
                testResult.ok
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleTest}
                disabled={testing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-60"
              >
                {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlugZap className="h-3.5 w-3.5" />}
                测试连接
              </button>
              <button
                type="button"
                title="导出当前配置 JSON（含 API Key，请妥善保管）"
                onClick={handleExportConfig}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-300 hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                导出
              </button>
              <button
                type="button"
                title="从 JSON 文件导入模型配置"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-300 hover:bg-slate-800"
              >
                <Upload className="h-3.5 w-3.5" />
                导入
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportConfig}
                className="hidden"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                保存设置
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
