import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Play, Square } from 'lucide-react';
import type { TargetPlatformId, VersionSnapshot } from '../types';
import { readCases } from '../utils/prototypeCases';
import { runPrototypeChecks } from '../utils/prototypeRunner';

export function usePrototypeChecks(
  { prototypeHtml, prdMarkdown }: Pick<VersionSnapshot, 'prototypeHtml' | 'prdMarkdown'>,
  platform?: TargetPlatformId,
  previous?: string,
  autoRun = false
) {
  const plan = useMemo(() => readCases(prototypeHtml, prdMarkdown, previous), [prototypeHtml, prdMarkdown, previous]);
  const request = useRef<AbortController | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof runPrototypeChecks>>>();
  async function run() {
    if (request.current) {
      request.current.abort();
      request.current = null;
      setRunning(false);
      return;
    }
    setResult(undefined);
    setRunning(true);
    const controller = new AbortController();
    request.current = controller;
    try {
      const report = await runPrototypeChecks(prototypeHtml, platform, plan.cases, controller.signal);
      if (!controller.signal.aborted) setResult(report);
    } catch {
      if (!controller.signal.aborted) setResult({ widths: [], passed: [], issues: ['无法执行检查，请在本地工作台重试'] });
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setRunning(false);
      }
    }
  }

  useEffect(() => {
    if (autoRun) void run();
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [autoRun, prototypeHtml, platform, plan]);

  const count = plan.cases.length;
  const issues = [...plan.issues, ...(result?.issues ?? [])];
  const status = !count ? '无可运行用例，交互待人工验收' :
    result ? `${result.passed.length}/${count} 条用例通过` : `${count} 条用例未运行`;
  const summary = running ? '验收中…' : [
    status,
    result?.widths.length && `${result.widths.join(' / ')}px`,
    issues.length && `${issues.length} 处待核对`,
  ].filter(Boolean).join(' · ');
  return {
    run, running, count, passed: result?.passed, cases: plan.cases, failures: result?.issues ?? [],
    check: { title: '交互验收', summary, issues },
  };
}

export function PrototypeChecks({ audit, disabled }: { audit: ReturnType<typeof usePrototypeChecks>; disabled?: boolean }) {
  const { run, running, count, passed, check: { summary, issues } } = audit;
  const success = passed && count && !issues.length;
  return (
    <section aria-label="交互验收" className="shrink-0 rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="font-semibold text-slate-200">交互验收</h3>
        <span role="status" className={issues.length ? 'text-amber-300' : success ? 'text-emerald-300' : 'text-slate-400'}>{summary}</span>
        <button type="button" onClick={run} disabled={disabled} title="在隔离副本中检查运行错误、页面横向溢出和已声明的交互步骤，不调用模型"
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1.5 text-indigo-200 hover:bg-slate-800">
          {running ? <><Loader2 className="size-3.5 animate-spin" /><Square className="size-3" />停止验收</> :
            <><Play className="size-3.5" />{count ? '运行交互验收' : '检查加载与布局'}</>}
        </button>
      </div>
      {!!issues.length && <ul className="mt-1 max-h-24 overflow-y-auto wrap-anywhere text-xs leading-5 text-amber-200">
        {issues.map((issue, index) => <li key={index}>{issue}</li>)}
      </ul>}
      {!!count && <details className="mt-1 text-slate-400">
        <summary className="w-fit cursor-pointer hover:text-slate-200">用例与步骤 · 仅在本地副本运行</summary>
        <div className="mt-1 max-h-32 overflow-auto leading-5 wrap-anywhere">
          {audit.cases.map(c => <div key={c.id}><b className="text-slate-300">{c.id}</b>
            {passed?.includes(c.id) && <span className="text-emerald-300"> 已通过</span>} · {c.steps.map(step => step.join(' ')).join(' → ')}</div>)}
        </div>
      </details>}
    </section>
  );
}
