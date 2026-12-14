import { useEffect, useRef, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import type { HandoffFinding, LlmConfig, PrdProject, TokenUsage } from '../types';
import { isLlmReady } from '../utils/llmPresets';

interface Props {
  project: PrdProject;
  config: LlmConfig;
  onSettings: () => void;
  review: HandoffReviewState | null;
  onReview: (review: HandoffReviewState | null) => void;
}

export interface HandoffReviewState {
  projectId: string;
  updatedAt: string;
  findings: HandoffFinding[];
  selected: number[];
  tokenUsage?: TokenUsage;
  model: string;
}

export function HandoffReview({ project, config, onSettings, review, onReview }: Props) {
  const request = useRef<AbortController | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const ready = isLlmReady(config);
  useEffect(() => () => request.current?.abort(), []);

  async function run() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setRunning(true);
    setError('');
    try {
      const response = await fetch('/api/llm/review-handoff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: project.id, updatedAt: project.updatedAt, llmConfig: config }),
        signal: controller.signal,
      });
      const data = await response.json() as { findings?: HandoffFinding[]; tokenUsage?: TokenUsage; error?: string };
      if (controller.signal.aborted) return;
      if (response.status === 409) onReview(null);
      if (!response.ok || !Array.isArray(data.findings)) throw new Error(data.error || '核对失败');
      onReview({
        projectId: project.id, updatedAt: project.updatedAt, model: config.model,
        findings: data.findings, tokenUsage: data.tokenUsage, selected: [],
      });
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : '核对失败');
    } finally {
      request.current = null;
      setRunning(false);
    }
  }

  return (
    <section aria-label="AI 业务规则核对" className="rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <Sparkles className="size-4 text-indigo-400" />AI 业务规则核对
          <span className="text-xs font-normal text-slate-400">可选</span>
        </h2>
        <button type="button" onClick={running ? () => request.current?.abort() : ready ? run : onSettings}
          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-3 py-1.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/20">
          {running && <Loader2 className="size-3.5 animate-spin" />}
          {running ? '取消核对' : !ready ? '配置模型' : review ? '重新核对' : '开始核对'}
        </button>
      </div>
      <p className="mt-2 text-xs leading-5 wrap-anywhere text-slate-400">
        点击核对后，工作台会将已保存的 PRD（含模块和待处理标注）与原型源码发给{ready ? `模型 ${config.model}` : '所选模型'}，检查权限、交互和状态差异。会消耗 Token，不改动项目。
      </p>
      {error && <p role="alert" className="mt-2 text-xs text-amber-200">{error}</p>}
      {review && (
        <div className="mt-3 border-t border-slate-800 pt-3 text-xs leading-5 wrap-anywhere">
          <p role="status" className="text-slate-300">
            {error || running ? '上次结果 · ' : ''}{review.model}{review.tokenUsage && ` · ${review.tokenUsage.totalTokens} Token`} ·
            {review.findings.length ? ' 勾选已核实的问题，附到研发指令中。' : ' 未发现明确冲突，仍需人工验收。'}
          </p>
          {review.findings.map((item, index) => (
            <div key={index} className="mt-3 rounded-lg bg-slate-950 p-3">
              <label className="flex items-start gap-2 text-slate-100">
                <input type="checkbox" className="mt-1" disabled={running} checked={review.selected.includes(index)}
                  onChange={(event) => onReview({
                    ...review,
                    selected: event.target.checked ? [...review.selected, index] : review.selected.filter((n) => n !== index),
                  })} />
                {item.question}
              </label>
              <div className="mt-1 grid gap-x-3 pl-5 text-slate-400 lg:grid-cols-2">
                <p>PRD · {item.prd || '模型未提供对应原文'}</p>
                <p>原型 · {item.html || '模型未提供对应源码'}</p>
                {!item.quotesMatched && <p className="col-span-full text-amber-300">部分引文未匹配到原文，请人工核实。</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
