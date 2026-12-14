import { useMemo, useState } from 'react';
import { Check, Copy, Download, FolderOpen, Terminal } from 'lucide-react';
import type { LlmConfig, PrdProject } from '../types';
import { getPlatformPreset } from '../utils/platformPresets';
import { buildFullPrdMarkdown, buildStandaloneExportHtml } from '../utils/prdExport';
import { formatHandoffChecks, inspectHandoff, type HandoffCheck } from '../utils/handoff';
import { HandoffChecklist, useFileCheck, type HandoffTarget } from './HandoffChecklist';
import { HandoffReview, type HandoffReviewState } from './HandoffReview';
import { PrototypeChecks, usePrototypeChecks } from './PrototypeChecks';

interface ExportAgentViewProps {
  project: PrdProject;
  prdDirty: boolean;
  dirtyModuleId: string | null;
  llmConfig: LlmConfig;
  review: HandoffReviewState | null;
  onReview: (review: HandoffReviewState | null) => void;
  onSettings: () => void;
  onNavigate: (target: HandoffTarget) => void;
}

function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ExportAgentView({
  project, prdDirty, dirtyModuleId, llmConfig, review, onReview, onSettings, onNavigate,
}: ExportAgentViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [openingFolder, setOpeningFolder] = useState(false);
  const [folderMsg, setFolderMsg] = useState<string | null>(null);
  const [copyError, setCopyError] = useState(false);
  const localChecks = useMemo(() => {
    const root = new DOMParser().parseFromString(project.prototypeHtml, 'text/html');
    return inspectHandoff(project, prdDirty, root, dirtyModuleId);
  }, [project, prdDirty, dirtyModuleId]);
  const { check, refresh } = useFileCheck(project);
  const audit = usePrototypeChecks(project, project.targetPlatform);
  const checks = [...localChecks, check];
  const questions = check.stale ? [] : review?.selected.map((index) => review.findings[index].question) ?? [];

  const dirPath = project.workspacePath || `workspace/${project.id}`;
  const pathSeparator = dirPath.includes('\\') ? '\\' : '/';
  const openCount = project.annotations.filter((a) => a.status === 'open').length;
  const moduleCount = project.modules?.length ?? 0;
  const platformName = getPlatformPreset(project.targetPlatform).name;

  const agentPrompt = (fileCheck: HandoffCheck) => [
    `请为 ${platformName} 设计并开发前后端，先核对项目目录 ${dirPath} 中的交付文件。`,
    `- PRD.md（已保存的 v${project.currentVersion}，含 ${moduleCount} 份模块说明与 ${openCount} 条待处理标注）`,
    '- modules.json（模块说明）',
    '- prototype.html（交互原型）',
    '- annotations.json（画布标注及状态）',
    '',
    '交付前检查',
    formatHandoffChecks(fileCheck.stale ? [fileCheck] : [...localChecks, fileCheck, audit.check]),
    ...(!fileCheck.stale && audit.passed?.length ? [`- 本地验收通过 · ${audit.passed.join('、')}`] : []),
    ...(fileCheck.stale ? [] : questions.map((question) => `- 待确认的业务问题 · ${question}`)),
    '',
    '1. 先确认待核对项和文件差异，遇到需求冲突请向我确认。',
    '2. 按模块拆解任务，核对权限及正常、空、加载和错误状态，落实尚未处理的标注。',
    '3. 输出架构、接口和数据模型设计，等我确认后再开始实现。',
  ].join('\n');

  const handleCopy = async (key: string, text: string) => {
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      setCopyError(true);
    }
  };

  const handleOpenFolder = async () => {
    setOpeningFolder(true);
    setFolderMsg(null);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}/open-folder`, {
        method: 'POST',
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || '打开目录失败');
      setFolderMsg('已在资源管理器中打开项目文件夹');
    } catch (err) {
      setFolderMsg(err instanceof Error ? err.message : '打开目录失败');
    } finally {
      setOpeningFolder(false);
    }
  };

  const handleDownloadHtml = async () => {
    let twSource: string | undefined;
    try {
      const res = await fetch('/vendor/tailwind-browser.js');
      if (res.ok) {
        twSource = await res.text();
      }
    } catch {
      // 忽略网络异常，回退保留原有样式注入
    }
    const standaloneHtml = buildStandaloneExportHtml(project.prototypeHtml, twSource);
    downloadFile('prototype.html', standaloneHtml, 'text/html;charset=utf-8');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-3 sm:p-5">
      <HandoffChecklist checks={checks} version={project.currentVersion} onNavigate={onNavigate} onRefresh={refresh} />
      {!check.stale && <PrototypeChecks audit={audit} />}
      <HandoffReview project={project} config={llmConfig} onSettings={onSettings}
        review={check.stale ? null : review} onReview={onReview} />
      {copyError && (
        <p role="alert" className="sticky top-1 z-10 rounded-lg border border-amber-600 bg-slate-900 p-2 text-xs text-amber-200">
          无法写入剪贴板，请选中所需文字手动复制。
        </p>
      )}
      <div className="rounded-2xl border border-indigo-500/30 bg-indigo-500/10 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-indigo-200">
            <Terminal className="h-4 w-4 text-indigo-400" />
            研发 Agent 交接指令
            {questions.length > 0 && <span className="text-xs font-normal">已附 {questions.length} 个问题</span>}
          </div>
          <button
            type="button"
            disabled={check.pending || audit.running}
            onClick={async () => {
              const latest = await refresh();
              if (latest) await handleCopy('agentPrompt', agentPrompt(latest));
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            {copiedKey === 'agentPrompt' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedKey === 'agentPrompt' ? '已复制指令' : '复制研发指令'}
          </button>
        </div>
        <details className="mt-2 text-xs text-slate-300">
          <summary className="cursor-pointer hover:text-white">预览完整指令</summary>
          <pre className="mt-3 whitespace-pre-wrap wrap-anywhere rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono leading-relaxed text-slate-200">
            {agentPrompt(check)}
          </pre>
        </details>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-100">本地交付文件</h2>
            <p className="mt-1 text-xs text-slate-400">
              下载使用当前已保存的项目内容。若本地文件存在差异，请先核对文件夹中的版本。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={openingFolder}
              onClick={handleOpenFolder}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              {openingFolder ? '正在打开...' : '打开文件夹'}
            </button>
            <button
              type="button"
              onClick={() => downloadFile('PRD.md', buildFullPrdMarkdown(project), 'text/markdown;charset=utf-8')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              {prdDirty || dirtyModuleId ? '下载已保存的 PRD.md' : '下载 PRD.md'}
            </button>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              下载 prototype.html
            </button>
          </div>
        </div>
        {folderMsg && (
          <div className="mt-3 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs text-indigo-200">
            {folderMsg}
          </div>
        )}

        <div className="mt-4 space-y-2.5">
          {[
            { key: 'dir', label: '项目文件夹', value: dirPath },
            { key: 'prd', label: 'PRD 文档', value: `${dirPath}${pathSeparator}PRD.md` },
            { key: 'mod', label: '分模块说明 JSON', value: `${dirPath}${pathSeparator}modules.json` },
            { key: 'html', label: '可交互原型', value: `${dirPath}${pathSeparator}prototype.html` },
            { key: 'ann', label: '结构化标注 JSON', value: `${dirPath}${pathSeparator}annotations.json` },
          ].map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                  <FolderOpen className="h-3.5 w-3.5 text-indigo-400" />
                  {item.label}
                </div>
                <div className="mt-0.5 truncate font-mono text-xs text-slate-200">{item.value}</div>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(item.key, item.value)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                {copiedKey === item.key ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey === item.key ? '已复制' : '复制路径'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
