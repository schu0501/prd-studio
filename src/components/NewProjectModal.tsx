import { useState } from 'react';
import { Sparkles, X } from 'lucide-react';

interface NewProjectModalProps {
  llmReady: boolean;
  onCreate: (payload: { name: string; initialPrompt: string; generateNow: boolean }) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

export function NewProjectModal({ llmReady, onCreate, onOpenSettings, onClose }: NewProjectModalProps) {
  const [name, setName] = useState('');
  const [initialPrompt, setInitialPrompt] = useState('');
  const [generateNow, setGenerateNow] = useState(llmReady);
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
      generateNow: generateNow && llmReady,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">新建可视化 PRD 项目</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">项目名称 *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：智能客服工单台 / Web3 资产多签看板"
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">一句话需求描述</label>
            <textarea
              rows={4}
              value={initialPrompt}
              onChange={(e) => setInitialPrompt(e.target.value)}
              placeholder="说明核心角色、主要页面、关键操作与校验规则，例如：面向运营的售后工单系统，包含总览看板、工单筛选列表、指派与驳回弹窗..."
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            {llmReady ? (
              <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={generateNow}
                  onChange={(e) => setGenerateNow(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <Sparkles className="h-4 w-4 text-indigo-600" />
                创建后立即调用 AI 生成初版交互原型与 PRD
              </label>
            ) : (
              <div className="flex items-center justify-between gap-3 text-xs text-slate-600">
                <span>尚未配置模型 API Key，将先创建起步项目，稍后可随时生成。</span>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="shrink-0 font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  去配置 →
                </button>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              取消
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              创建项目
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
