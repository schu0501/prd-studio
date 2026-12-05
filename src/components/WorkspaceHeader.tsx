import {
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
  Send,
  Smartphone,
  Tablet,
} from 'lucide-react';
import type { PrdProject } from '../types';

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
  onToggleShowPins,
  onToggleAnnotateMode,
  onChangeViewport,
}: WorkspaceHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-800 bg-slate-900 px-3.5 py-2.5">
      <div className="flex items-center gap-2">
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
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              mainTab === 'prototype'
                ? 'bg-slate-800 text-slate-100 shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <MousePointerClick className="h-3.5 w-3.5" />
            交互原型
          </button>
          <button
            type="button"
            onClick={() => onChangeMainTab('prd')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              mainTab === 'prd'
                ? 'bg-slate-800 text-slate-100 shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            PRD 文档
          </button>
          <button
            type="button"
            onClick={() => onChangeMainTab('export')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              mainTab === 'export'
                ? 'bg-slate-800 text-slate-100 shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Send className="h-3.5 w-3.5" />
            导出给 Agent
          </button>
        </div>

        {activeProject && (
          <div className="hidden items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 text-xs text-slate-300 sm:inline-flex">
            <History className="h-3.5 w-3.5 text-slate-500" />
            <select
              value={previewVersion ?? activeProject.currentVersion}
              onChange={(e) => {
                const v = Number(e.target.value);
                onChangePreviewVersion(v === activeProject.currentVersion ? null : v);
              }}
              className="bg-transparent text-xs font-medium text-slate-200 outline-none"
            >
              {[...activeProject.versions].reverse().map((snap) => (
                <option key={snap.version} value={snap.version} className="bg-slate-900 text-slate-100">
                  v{snap.version} {snap.version === activeProject.currentVersion ? '(当前)' : '(历史)'}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        {mainTab === 'prototype' && (
          <>
            <button
              type="button"
              title={showPins ? '隐藏画布图钉（方便无遮挡试用交互）' : '显示画布图钉'}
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
          onClick={onToggleRight}
          className="rounded-lg border border-slate-800 bg-slate-950 p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
        >
          {rightOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
        </button>
      </div>
    </header>
  );
}
