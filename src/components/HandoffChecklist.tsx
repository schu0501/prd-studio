import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronRight, Loader2, RefreshCw } from 'lucide-react';
import type { HandoffFileCheck, PrdProject } from '../types';
import { inspectFiles, type HandoffCheck } from '../utils/handoff';

const pendingCheck: HandoffCheck = { title: '交付文件', summary: '正在核对本地文件', issues: [], pending: true };

export function useFileCheck({ id, updatedAt }: PrdProject) {
  const [check, setCheck] = useState(pendingCheck);
  const request = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setCheck(pendingCheck);
    let result: HandoffCheck;
    try {
      const response = await fetch('/api/projects/' + encodeURIComponent(id) + '/handoff', {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error();
      const data: { updatedAt: string; files: HandoffFileCheck[] } = await response.json();
      result = data.updatedAt === updatedAt
        ? inspectFiles(data.files)
        : { title: '交付文件', summary: '项目已更新', stale: true, issues: ['请保留草稿，并从项目列表重新打开最新版本。'] };
    } catch {
      result = { title: '交付文件', summary: '未能核对', issues: ['请检查本地服务和项目目录后重试。'] };
    }
    if (controller.signal.aborted) return;
    setCheck(result);
    return result;
  }, [id, updatedAt]);

  useEffect(() => {
    void refresh();
    return () => request.current?.abort();
  }, [refresh]);

  return { check, refresh };
}

export type HandoffTarget = NonNullable<HandoffCheck['target']>;
const actions = { prd: '编辑正文', prototype: '查看原型', modules: '查看模块', annotations: '查看标注' };

interface Props {
  checks: HandoffCheck[];
  version: number;
  onNavigate: (target: HandoffTarget) => void;
  onRefresh: () => void;
}

export function HandoffChecklist({ checks, version, onNavigate, onRefresh }: Props) {
  const pending = checks.some((check) => check.pending);
  const issues = checks.reduce((sum, check) => sum + check.issues.length, 0);
  return (
    <section aria-label="交付前检查" className="rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-bold text-slate-100">交付前检查</h2>
        <span role="status" className={`text-xs font-medium ${issues ? 'text-amber-300' : pending ? 'text-slate-400' : 'text-emerald-300'}`}>
          {pending ? '检查中…' : issues ? `${issues} 处待核对` : '本地检查通过'}
        </span>
        <button type="button" disabled={pending} onClick={onRefresh}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50">
          <RefreshCw className={`h-3.5 w-3.5 ${pending ? 'animate-spin' : ''}`} />重新核对文件
        </button>
      </div>
      <p className="mt-1.5 text-xs leading-5 text-slate-400">检查已保存的 v{version}。仅分析静态 HTML，脚本动态生成的区域需人工核对。</p>
      <ul className="mt-3 divide-y divide-slate-800 border-y border-slate-800">
        {checks.map(({ title, summary, issues, target, pending }) => (
          <li key={title} className="py-2.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <div className="flex min-w-21 items-center gap-2 font-medium text-slate-200">
                {pending ? <Loader2 className="h-4 w-4 animate-spin text-slate-400" /> :
                  issues.length ? <AlertTriangle aria-label="待核对" className="h-4 w-4 text-amber-400" /> :
                  <CheckCircle2 aria-label="通过" className="h-4 w-4 text-emerald-400" />}
                {title}
              </div>
              <span className="text-slate-300">{summary}</span>
              {target && (issues.length > 0 || target === 'annotations') && (
                <button type="button" onClick={() => onNavigate(target)}
                  className="ml-auto inline-flex items-center text-indigo-300 hover:text-indigo-200">
                  {actions[target]}<ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {issues.length > 0 && (
              <ul className="mt-1 max-h-36 overflow-y-auto pl-6 text-xs leading-5 wrap-anywhere text-amber-200">
                {issues.map((issue, index) => <li key={index}>{issue}</li>)}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-5 text-slate-400">待处理标注会随 PRD 一起交付。研发指令会列出本次检查结果。</p>
    </section>
  );
}
