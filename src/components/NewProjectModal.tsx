import { useState } from 'react';
import { Globe, Laptop, MessageCircle, Monitor, Palette, Smartphone, Sparkles, X } from 'lucide-react';
import type { TargetPlatformId } from '../types';
import { DEFAULT_TARGET_PLATFORM_ID, TARGET_PLATFORM_PRESETS } from '../utils/platformPresets';
import { DEFAULT_UI_STYLE_PRESET_ID, UI_STYLE_PRESETS } from '../utils/uiStylePresets';

const PLATFORM_ICON: Record<TargetPlatformId, typeof Globe> = {
  web: Globe,
  'mobile-app': Smartphone,
  miniprogram: MessageCircle,
  'desktop-win': Monitor,
  'desktop-mac': Laptop,
};

interface NewProjectModalProps {
  llmReady: boolean;
  onCreate: (payload: {
    name: string;
    initialPrompt: string;
    targetPlatform: TargetPlatformId;
    uiStylePresetId: string;
    uiStyleCustom: string;
    generateNow: boolean;
    planFirst: boolean;
  }) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

export function NewProjectModal({ llmReady, onCreate, onOpenSettings, onClose }: NewProjectModalProps) {
  const [name, setName] = useState('');
  const [initialPrompt, setInitialPrompt] = useState('');
  const [targetPlatform, setTargetPlatform] = useState<TargetPlatformId>(DEFAULT_TARGET_PLATFORM_ID);
  const [uiStylePresetId, setUiStylePresetId] = useState(DEFAULT_UI_STYLE_PRESET_ID);
  const [uiStyleCustom, setUiStyleCustom] = useState('');
  const [generateNow, setGenerateNow] = useState(llmReady);
  const [planFirst, setPlanFirst] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('请输入项目名称。');
      return;
    }
    onCreate({
      name: name.trim(),
      initialPrompt: initialPrompt.trim(),
      targetPlatform,
      uiStylePresetId,
      uiStyleCustom: uiStyleCustom.trim(),
      generateNow: generateNow && llmReady,
      planFirst,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-100">新建可视化 PRD 项目</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-300">项目名称 *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：智能客服工单台 / Web3 资产多签看板"
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300">一句话需求描述</label>
            <textarea
              rows={3}
              value={initialPrompt}
              onChange={(e) => setInitialPrompt(e.target.value)}
              placeholder="说明核心角色、主要页面、关键操作与校验规则，例如：面向运营的售后工单系统，包含总览看板、工单筛选列表、指派与驳回弹窗..."
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300">目标运行平台</label>
            <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {TARGET_PLATFORM_PRESETS.map((plat) => {
                const Icon = PLATFORM_ICON[plat.id];
                const selected = targetPlatform === plat.id;
                return (
                  <button
                    key={plat.id}
                    type="button"
                    onClick={() => setTargetPlatform(plat.id)}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      selected
                        ? 'border-indigo-500 bg-indigo-500/15 ring-1 ring-indigo-500'
                        : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                      <Icon className="h-3.5 w-3.5 text-indigo-400" />
                      {plat.name}
                    </div>
                    <div className="mt-1 line-clamp-1 text-[10px] text-slate-400">{plat.tagline}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              <Palette className="h-3.5 w-3.5 text-indigo-400" />
              UI 视觉风格
            </label>
            <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {UI_STYLE_PRESETS.map((preset) => {
                const selected = uiStylePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setUiStylePresetId(preset.id)}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      selected
                        ? 'border-indigo-500 bg-indigo-500/15 ring-1 ring-indigo-500'
                        : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      {preset.swatches.map((hex) => (
                        <span
                          key={hex}
                          className="h-3 w-3 rounded-full border border-slate-600"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    <div className="mt-1.5 text-xs font-semibold text-slate-100">{preset.name}</div>
                    <div className="mt-0.5 line-clamp-2 text-[10px] leading-tight text-slate-400">{preset.tagline}</div>
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={uiStyleCustom}
              onChange={(e) => setUiStyleCustom(e.target.value)}
              placeholder="可选：补充自定义风格，如「主色 #10B981，圆角 8px，参考 Stripe 控制台」"
              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500"
            />
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
            {llmReady ? (
              <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-200">
                <input
                  type="checkbox"
                  checked={generateNow}
                  onChange={(e) => setGenerateNow(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-indigo-500 focus:ring-indigo-500"
                />
                <Sparkles className="h-4 w-4 text-indigo-400" />
                创建后立即调用 AI 生成初版交互原型与 PRD
              </label>
            ) : (
              <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
                <span>尚未配置模型 API Key，将先创建起步项目，稍后可随时生成。</span>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="shrink-0 font-semibold text-indigo-400 hover:text-indigo-300"
                >
                  去配置 →
                </button>
              </div>
            )}
            {llmReady && generateNow && (
              <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-xs text-slate-300">
                <input type="checkbox" className="size-4" checked={planFirst} onChange={e => setPlanFirst(e.target.checked)} />
                先规划再生成（共 2 次模型调用，可能产生额外费用）
              </label>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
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
              创建项目
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
