import { useState } from 'react';
import {
  ChevronDown,
  Eye,
  EyeOff,
  FileText,
  History,
  Monitor,
  MousePointerClick,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Send,
  Smartphone,
  Tablet,
} from 'lucide-react';
import type { PrdProject } from '../types';
import { formatTokenCount } from '../utils/prdExport';

export type MainTab = 'prototype' | 'prd' | 'export';
export type ViewportSize = 'desktop' | 'tablet' | 'mobile';

interface WorkspaceHeaderProps {
  leftOpen: boolean;
  rightOpen: boolean;
  mainTab: MainTab;
  activeProject: PrdProject | null;
  previewVersion: number | null;
  showPins: boolean;
  annotateMode: boolean;
  viewport: ViewportSize;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onChangeMainTab: (tab: MainTab) => void;
  onChangePreviewVersion: (version: number | null) => void;
  onRestoreVersion: (version: number) => void;
  onToggleShowPins: () => void;
  onToggleAnnotateMode: () => void;
  onChangeViewport: (viewport: ViewportSize) => void;
}

export function WorkspaceHeader({
  leftOpen,
  rightOpen,
  mainTab,
  activeProject,
  previewVersion,
  showPins,
  annotateMode,
  viewport,
  onToggleLeft,
  onToggleRight,
  onChangeMainTab,
  onChangePreviewVersion,
  onRestoreVersion,
  onToggleShowPins,
  onToggleAnnotateMode,
  onChangeViewport,
}: WorkspaceHeaderProps) {
  const [historyOpen, setHistoryOpen] = useState(false);

  return (
    <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-800 bg-slate-900 px-2 py-2.5 sm:px-3.5">
      <div className="flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          title={leftOpen ? '收起左侧项目栏' : '展开左侧项目栏'}
          onClick={onToggleLeft}
          className="rounded-lg border border-slate-800 bg-slate-950 p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
        >
          {leftOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
        </button>

        <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950 p-0.5">
          <button
            type="button"
            onClick={() => onChangeMainTab('prototype')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-xs font-semibold transition sm:px-3 ${
              mainTab === 'prototype'
                ? 'bg-slate-800 text-slate-100 shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <MousePointerClick className="hidden h-3.5 w-3.5 min-[380px]:block" />
            交互原型
          </button>
          <button
            type="button"
            onClick={() => onChangeMainTab('prd')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-xs font-semibold transition sm:px-3 ${
              mainTab === 'prd'
                ? 'bg-slate-800 text-slate-100 shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileText className="hidden h-3.5 w-3.5 min-[380px]:block" />
            PRD 文档
          </button>
          <button
            type="button"
            onClick={() => onChangeMainTab('export')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-xs font-semibold transition sm:px-3 ${
              mainTab === 'export'
                ? 'bg-slate-800 text-slate-100 shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Send className="hidden h-3.5 w-3.5 min-[380px]:block" />
            导出给 Agent
          </button>
        </div>

        {activeProject && (
          <div className="relative flex items-center gap-2" onKeyDown={event => { if (event.key === 'Escape') setHistoryOpen(false); }}>
            <button
              type="button"
              onClick={() => setHistoryOpen((prev) => !prev)}
              title="版本快照历史"
              aria-expanded={historyOpen}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-1.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 sm:gap-1.5 sm:px-2.5 sm:py-1"
            >
              <History className="h-3.5 w-3.5 text-slate-400" />
              <span className="hidden whitespace-nowrap min-[380px]:inline">
                v{previewVersion ?? activeProject.currentVersion}{' '}
                <span className="hidden sm:inline">{previewVersion === null ? '(当前)' : '(历史)'}</span>
              </span>
              <ChevronDown className="hidden h-3 w-3 text-slate-500 sm:block" />
            </button>

            {activeProject.totalTokenUsage && activeProject.totalTokenUsage.totalTokens > 0 && (
              <span
                title={`已保存版本及模块补齐累计输入 ${activeProject.totalTokenUsage.promptTokens} / 输出 ${activeProject.totalTokenUsage.completionTokens}${activeProject.totalTokenUsage.thoughtTokens ? ` / 思考 ${activeProject.totalTokenUsage.thoughtTokens}` : ''}`}
                className="hidden rounded-md border border-slate-800 bg-slate-950 px-2 py-1 font-mono text-[10px] text-slate-400 lg:inline-flex"
              >
                已保存 {formatTokenCount(activeProject.totalTokenUsage.totalTokens)} tok
              </span>
            )}

            {historyOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setHistoryOpen(false)} />
                <div className="fixed inset-x-3 top-12 z-40 mt-2 overflow-hidden rounded-xl border border-slate-800 bg-slate-900 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:w-80">
                  <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2 text-[11px] font-semibold text-slate-300">
                    <span>版本快照历史 ({activeProject.versions.length})</span>
                    <span className="text-slate-500">当前 v{activeProject.currentVersion}</span>
                  </div>
                  <div className="max-h-72 divide-y divide-slate-800/80 overflow-y-auto">
                    {[...activeProject.versions].reverse().map((snap) => {
                      const isCurrent = snap.version === activeProject.currentVersion;
                      const isPreviewing = previewVersion === snap.version;
                      return (
                        <div key={snap.version} className="space-y-1.5 p-3 hover:bg-slate-800/40">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-indigo-300">
                              v{snap.version}{' '}
                              {isCurrent && (
                                <span className="ml-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                                  当前
                                </span>
                              )}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              {new Date(snap.createdAt).toLocaleString('zh-CN', { hour12: false })}
                            </span>
                          </div>
                          <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-200">{snap.summary}</p>
                          {snap.promptUsed && (
                            <p className="truncate font-mono text-[10px] text-slate-500">指令：{snap.promptUsed}</p>
                          )}
                          {(snap.tokenUsage || snap.contextSliced || snap.syncPrd === false) && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5 font-mono text-[10px] text-slate-400">
                              {snap.tokenUsage && (
                                <span>
                                  入 {formatTokenCount(snap.tokenUsage.promptTokens)} / 出{' '}
                                  {formatTokenCount(snap.tokenUsage.completionTokens)}
                                  {snap.tokenUsage.thoughtTokens
                                    ? ` / 思 ${formatTokenCount(snap.tokenUsage.thoughtTokens)}`
                                    : ''}
                                </span>
                              )}
                              {snap.contextSliced && (
                                <span className="rounded bg-emerald-500/15 px-1.5 py-0.2 text-emerald-300">
                                  切片省流
                                </span>
                              )}
                              {snap.syncPrd === false && (
                                <span className="rounded bg-slate-800 px-1.5 py-0.2 text-slate-300">
                                  仅改原型
                                </span>
                              )}
                            </div>
                          )}
                          {!isCurrent && (
                            <div className="flex items-center gap-2 pt-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onChangePreviewVersion(isPreviewing ? null : snap.version);
                                  onChangeMainTab('prototype');
                                  setHistoryOpen(false);
                                }}
                                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-slate-700"
                              >
                                <Eye className="h-2.5 w-2.5" />
                                {isPreviewing ? '退出预览' : '预览'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onRestoreVersion(snap.version);
                                  setHistoryOpen(false);
                                }}
                                className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-200 hover:bg-amber-500/25"
                              >
                                <RotateCcw className="h-2.5 w-2.5" />
                                恢复到此版
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        {mainTab === 'prototype' && (
          <>
            <button
              type="button"
              title={showPins ? '隐藏画布图钉（方便无遮挡试用交互）' : '显示画布图钉'}
              hidden={previewVersion !== null}
              onClick={onToggleShowPins}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                showPins
                  ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'border-slate-800 bg-slate-950 text-slate-500 hover:text-slate-300'
              }`}
            >
              {showPins ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span className="hidden md:inline">{showPins ? '图钉' : '已隐藏'}</span>
            </button>

            <button
              type="button"
              disabled={previewVersion !== null}
              onClick={onToggleAnnotateMode}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                annotateMode
                  ? 'border-indigo-500 bg-indigo-600 text-white shadow-xs'
                  : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <MousePointerClick className="h-3.5 w-3.5" />
              {annotateMode ? '标注中（点击元素打标）' : '开启标注'}
            </button>

            <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5">
              {(
                [
                  { id: 'desktop', icon: Monitor, label: '桌面' },
                  { id: 'tablet', icon: Tablet, label: '平板' },
                  { id: 'mobile', icon: Smartphone, label: '手机' },
                ] as const
              ).map((vp) => {
                const Icon = vp.icon;
                return (
                  <button
                    key={vp.id}
                    type="button"
                    title={vp.label}
                    onClick={() => onChangeViewport(vp.id)}
                    className={`rounded-md p-1.5 transition ${
                      viewport === vp.id ? 'bg-slate-800 text-slate-100 shadow-xs' : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                );
              })}
            </div>
          </>
        )}

        <button
          type="button"
          title={rightOpen ? '收起右侧标注面板' : '展开右侧标注面板'}
          hidden={previewVersion !== null}
          onClick={onToggleRight}
          className="rounded-lg border border-slate-800 bg-slate-950 p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
        >
          {rightOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
        </button>
      </div>
    </header>
  );
}
