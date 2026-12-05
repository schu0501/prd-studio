import { useState } from 'react';
import { Check, Copy, Download, FolderOpen, Terminal } from 'lucide-react';
import type { PrdProject } from '../types';
import { getPlatformPreset } from '../utils/platformPresets';
import { buildFullPrdMarkdown, buildStandaloneExportHtml } from '../utils/prdExport';

interface ExportAgentViewProps {
  project: PrdProject;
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

export function ExportAgentView({ project }: ExportAgentViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [openingFolder, setOpeningFolder] = useState(false);
  const [folderMsg, setFolderMsg] = useState<string | null>(null);

  const dirPath = project.workspacePath || `workspace/${project.id}`;
  const openCount = project.annotations.filter((a) => a.status === 'open').length;
  const moduleCount = project.modules?.length ?? 0;
  const platformName = getPlatformPreset(project.targetPlatform).name;

  const agentPrompt = [
    `请根据以下本地可视化 PRD 与交互原型进行系统设计并开发前后端代码：`,
    `- 目标平台：${platformName}`,
    `- 项目目录：${dirPath}`,
    `- PRD 文档：${dirPath}\\PRD.md（当前版本 v${project.currentVersion}，含 ${moduleCount} 个分模块说明与 ${openCount} 条未处理画布标注）`,
    `- 分模块说明 JSON：${dirPath}\\modules.json`,
    `- 可交互原型：${dirPath}\\prototype.html`,
    `- 结构化标注：${dirPath}\\annotations.json`,
    ``,
    `研发要求：`,
    `1. 优先读取 PRD.md、modules.json 与 prototype.html，按模块拆解前后端任务并还原界面结构、权限差异与交互四态；`,
    `2. 落实 annotations.json 中尚未处理的所有标注规则；`,
    `3. 先输出架构与接口/数据模型设计方案确认后，再开始前后端代码实现。`,
  ].join('\n');

  const handleCopy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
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
    <div className="mx-auto max-w-4xl space-y-5 p-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-100">本地落盘文件（已自动实时同步）</h2>
            <p className="mt-1 text-xs text-slate-400">
              你在工作台里的每次生成、保存 PRD 或标注落钉，都会自动写入以下本地路径，研发 Agent 可直接读取。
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
              下载 PRD.md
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
            { key: 'prd', label: 'PRD 文档', value: `${dirPath}\\PRD.md` },
            { key: 'mod', label: '分模块说明 JSON', value: `${dirPath}\\modules.json` },
            { key: 'html', label: '可交互原型', value: `${dirPath}\\prototype.html` },
            { key: 'ann', label: '结构化标注 JSON', value: `${dirPath}\\annotations.json` },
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

      <div className="rounded-2xl border border-indigo-500/30 bg-indigo-500/10 p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-indigo-200">
            <Terminal className="h-4 w-4 text-indigo-400" />
            一键复制给研发 Agent 的指令（可直接发给 Antigravity / Cursor / Claude Code）
          </div>
          <button
            type="button"
            onClick={() => handleCopy('agentPrompt', agentPrompt)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            {copiedKey === 'agentPrompt' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedKey === 'agentPrompt' ? '已复制指令' : '复制研发指令'}
          </button>
        </div>
        <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-200">
          {agentPrompt}
        </pre>
      </div>
    </div>
  );
}
