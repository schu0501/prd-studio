import { useState } from 'react';
import { MapPin, X } from 'lucide-react';
import type { AnnotationIntent, AnnotationPriority } from '../types';
import type { PickedElementPayload } from '../utils/iframeBridge';

interface AnnotationPopoverModalProps {
  picked: PickedElementPayload;
  nextIndex: number;
  onConfirm: (payload: { comment: string; intent: AnnotationIntent; priority: AnnotationPriority }) => void;
  onCancel: () => void;
}

const INTENTS: { value: AnnotationIntent; label: string }[] = [
  { value: 'interaction', label: '修改交互' },
  { value: 'business-rule', label: '补充业务规则' },
  { value: 'style', label: '调整样式布局' },
  { value: 'bug', label: '问题/Bug' },
];

export function AnnotationPopoverModal({
  picked,
  nextIndex,
  onConfirm,
  onCancel,
}: AnnotationPopoverModalProps) {
  const [comment, setComment] = useState('');
  const [intent, setIntent] = useState<AnnotationIntent>('interaction');
  const [priority, setPriority] = useState<AnnotationPriority>('must');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim()) {
      setError('请填写具体的修改说明或业务规则。');
      return;
    }
    onConfirm({
      comment: comment.trim(),
      intent,
      priority,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-indigo-600 px-2 text-xs font-bold text-white">
              #{nextIndex}
            </span>
            <h3 className="text-sm font-bold text-slate-900">添加元素标注</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
          <div className="flex items-center gap-1.5 font-medium text-slate-700">
            <MapPin className="h-3.5 w-3.5 text-indigo-600" />
            <span className="truncate">{picked.elementText || `<${picked.tagName}> 元素`}</span>
          </div>
          <div className="mt-1 truncate font-mono text-[11px] text-slate-400">{picked.selector}</div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">批注类型</label>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {INTENTS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setIntent(item.value)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    intent === item.value
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">优先级</label>
            <div className="mt-1.5 flex gap-2">
              <button
                type="button"
                onClick={() => setPriority('must')}
                className={`flex-1 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  priority === 'must'
                    ? 'border-rose-500 bg-rose-50 text-rose-700'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                必须修改
              </button>
              <button
                type="button"
                onClick={() => setPriority('nice')}
                className={`flex-1 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  priority === 'nice'
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                建议优化
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">修改说明 / 业务规则 *</label>
            <textarea
              rows={3}
              autoFocus
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="例如：点击此按钮弹出二次确认弹窗，且金额大于 10,000 时需填写审批备注..."
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              取消
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              落钉保存
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
