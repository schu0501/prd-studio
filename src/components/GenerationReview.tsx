import { useEffect, useMemo, useRef, useState } from 'react';
import { inspectArtifact } from '../utils/handoff';
import { withProjectVersion } from '../utils/prdExport';
import type { GenerationCandidate, PrdProject } from '../types';
import { ensureLocalTailwindAndBaseCss } from '../utils/iframeBridge';
import { PrototypeChecks, usePrototypeChecks } from './PrototypeChecks';

interface Props {
  project: PrdProject;
  candidate: GenerationCandidate;
  onRepair: (issues: string[], signal: AbortSignal) => Promise<void>;
  onAccept: (ids: string[]) => Promise<void>;
  onDiscard: () => void;
}

export function GenerationReview({ project, candidate, onRepair, onAccept, onDiscard }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState('原型');
  const [mobileSide, setMobileSide] = useState(1);
  const [checked, setChecked] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [repairing, setRepairing] = useState<AbortController | null>(null);
  const [error, setError] = useState('');
  const { snapshot, patchWarning, targetIds } = candidate;
  const audit = usePrototypeChecks(snapshot, candidate.targetPlatform, project.prototypeHtml, candidate.repaired);
  const structure = useMemo(() => {
    const root = new DOMParser().parseFromString(snapshot.prototypeHtml, 'text/html');
    const checks = inspectArtifact(snapshot, root);
    const before = new Map(project.modules?.map(m => [m.id, m]));
    const changed = snapshot.modules?.filter(m => {
      const old = before.get(m.id);
      return !old || (Object.keys(m) as (keyof typeof m)[]).some(key => old[key] !== m[key]);
    }).map(m => m.id) ?? [];
    const summary = [
      project.prdMarkdown === snapshot.prdMarkdown ? 'PRD 沿用' :
        withProjectVersion(project.prdMarkdown, snapshot.version) === snapshot.prdMarkdown ? 'PRD 仅更新版本号' : 'PRD 有改动',
      changed.length ? `变更模块 ${changed.join('、')}` : snapshot.modules?.length ? '模块说明沿用' : '暂无模块说明',
      checks.find(c => c.title === '原型覆盖')?.summary,
    ].join(' · ');
    return { summary, issues: checks.flatMap(c => c.issues) };
  }, [project, snapshot]);
  const targets = project.annotations.filter((item) => targetIds.includes(item.id));
  const usage = snapshot.tokenUsage;
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  useEffect(() => () => repairing?.abort(), [repairing]);

  async function repair() {
    const controller = new AbortController();
    setRepairing(controller);
    setError('');
    try {
      await onRepair(audit.failures, controller.signal);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : '定向修复失败');
    } finally {
      setRepairing(null);
    }
  }

  async function accept() {
    setSaving(true);
    try {
      await onAccept(checked);
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
      setSaving(false);
    }
  }

  const text = [project, snapshot].map((version) => tab === '模块说明'
    ? JSON.stringify(version.modules ?? [], null, 2)
    : version.prdMarkdown);
  const lines = text.map((value) => value.split('\n'));
  const sets = lines.map((list) => new Set(list));
  return (
    <dialog ref={dialog} aria-label="验收 AI 修改" onCancel={(event) => event.preventDefault()}
      className="m-auto h-[94dvh] max-h-none w-[96vw] max-w-none flex-col rounded-2xl border border-slate-700 bg-slate-900 text-sm text-slate-100 shadow-2xl open:flex backdrop:bg-black/70">
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto p-3 md:gap-3 md:p-4">
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          <h2 className="w-full truncate font-bold md:w-auto md:text-base">验收 AI 修改 · {project.name}</h2>
          <div className="flex gap-1 rounded-lg bg-slate-950 p-1 text-xs md:text-sm">
            {['原型', 'PRD', '模块说明'].map((name) => (
              <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}
                className="rounded-md px-2 py-1.5 text-slate-300 aria-pressed:bg-indigo-600 aria-pressed:text-white md:px-4">{name}</button>
            ))}
          </div>
          <select aria-label="对照版本" value={mobileSide} onChange={e => setMobileSide(Number(e.target.value))}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-indigo-200 md:hidden">
            <option value={1}>候选 v{snapshot.version}</option>
            <option value={0}>当前 v{project.currentVersion}</option>
          </select>
        </header>
        <p className="max-h-16 shrink-0 overflow-auto whitespace-pre-wrap text-slate-300">{snapshot.summary}</p>
        <div className="shrink-0 text-xs leading-5 text-slate-400">
          <p className="wrap-anywhere">{structure.summary}</p>
          {structure.issues.length > 0 && (
            <details className="text-amber-200">
              <summary className="cursor-pointer">候选静态检查 · {structure.issues.length} 处待核对</summary>
              <ul className="max-h-24 overflow-auto wrap-anywhere">
                {structure.issues.map((issue, i) => <li key={i}>{issue}</li>)}
              </ul>
            </details>
          )}
        </div>
        {candidate.plan && (
          <details className="shrink-0 rounded-lg bg-slate-950 px-3 py-2 text-xs text-slate-300">
            <summary className="cursor-pointer text-indigo-300">查看生成前的规划草案 · 仅供核对</summary>
            <p className="mt-2 max-h-36 overflow-auto whitespace-pre-wrap wrap-anywhere leading-5">{candidate.plan}</p>
          </details>
        )}
        {patchWarning && <p role="alert" className="max-h-24 shrink-0 overflow-auto rounded-lg bg-amber-950 p-2 text-xs leading-5 text-amber-200">{patchWarning}。请仅勾选已落实的标注。</p>}
        <PrototypeChecks audit={audit} disabled={saving || !!repairing} />
        {audit.failures.length > 0 && !candidate.repaired && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
            <button type="button" disabled={saving} onClick={() => repairing ? repairing.abort() : repair()}
              className="rounded-lg border border-indigo-400/50 px-3 py-1.5 font-medium text-indigo-200 hover:bg-indigo-950">
              {repairing ? '停止修复' : '按失败项修复'}
            </button>
            发送候选原型和失败信息给模型，调用 1 次，可能产生费用。修复后重新验收。
          </div>
        )}
        {tab !== '原型' && <p className="text-xs text-slate-400">{text[0] === text[1] ? '内容未变化' : '红色和绿色分别标出仅在当前版本和候选版本出现的文本行。'}</p>}
        <div className="grid min-h-72 flex-1 grid-cols-1 grid-rows-1 gap-3 md:grid-cols-2">
          {[project, snapshot].map((version, i) => {
            const label = i ? '候选 v' + snapshot.version : '当前 v' + project.currentVersion;
            return (
              <section key={label} className={`${mobileSide === i ? 'flex' : 'hidden md:flex'} min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-slate-700 bg-slate-950`}>
                <h3 className={'hidden px-3 py-2 text-xs font-semibold md:block ' + (i ? 'bg-indigo-950 text-indigo-200' : 'bg-slate-800')}>{label}</h3>
                {tab === '原型' ? (
                  <iframe title={label} className="min-h-0 w-full flex-1 bg-white" sandbox="allow-scripts allow-forms allow-modals"
                    srcDoc={ensureLocalTailwindAndBaseCss(version.prototypeHtml)} />
                ) : (
                  <pre className="overflow-auto whitespace-pre-wrap break-all p-3 text-xs leading-6">
                    {lines[i].map((line, index) => <span key={index} className={sets[1-i].has(line) ? '' :
                      i ? 'bg-emerald-900 text-emerald-100' : 'bg-rose-900 text-rose-100'}>{line}{'\n'}</span>)}
                  </pre>
                )}
              </section>
            );
          })}
        </div>
        {targets.length > 0 && (
          <fieldset className="max-h-32 shrink-0 overflow-auto">
            <legend className="text-xs text-slate-400">已验收 {checked.length} / {targets.length} · 保存后仍有 {project.annotations.filter(a => a.status === 'open' && !checked.includes(a.id)).length} 条待处理</legend>
            {targets.map((item) => (
              <label key={item.id} className="flex cursor-pointer items-center gap-2 py-1">
                <input type="checkbox" disabled={saving || !!repairing} checked={checked.includes(item.id)} onChange={(event) =>
                  setChecked(event.target.checked ? [...checked, item.id] : checked.filter((id) => id !== item.id))} />
                #{item.index} {item.comment}
              </label>
            ))}
          </fieldset>
        )}
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-700 p-3 md:gap-3 md:px-4">
        {error && <p role="alert" className="w-full text-rose-300">{error}</p>}
        <span className="mr-auto w-full text-xs text-slate-400 md:w-auto">
          {!!audit.failures.length && <span className="text-amber-300">交互验收发现问题 · </span>}
          {usage && <>本次消耗 {usage.totalTokens} Token · </>}{snapshot.contextSliced && '模块切片 · '}放弃不会退还模型用量
        </span>
        <button disabled={saving} className="rounded-lg border border-slate-600 px-4 py-2 hover:bg-slate-800" onClick={onDiscard}>放弃修改</button>
        <button disabled={saving || !!repairing || audit.running} className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold hover:bg-indigo-500 disabled:opacity-50" onClick={accept}>
          {saving ? '保存中…' : '接受并保存 v' + snapshot.version}
        </button>
      </footer>
    </dialog>
  );
}
