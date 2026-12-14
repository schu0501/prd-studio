import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Eye,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import type { AnnotationItem, DetectedDomModule, ModuleCategory, ModuleSpec } from '../types';

interface ModuleSpecPanelProps {
  modules: ModuleSpec[];
  editingDraft: ModuleSpec | null;
  draftDirty: boolean;
  setEditingDraft: (draft: ModuleSpec | null) => void;
  autoPreview: boolean;
  detectedModules: DetectedDomModule[];
  annotations?: AnnotationItem[];
  generating: boolean;
  auditing: boolean;
  onRescanDom: () => void;
  onPreviewModule: (selector: string) => void;
  onUpdateModules: (next: ModuleSpec[]) => Promise<boolean>;
  onRegenerateModule: (moduleId: string) => void;
  onAuditMissing: (missing: DetectedDomModule[]) => void;
  onJumpToAnnotations?: () => void;
}

const CATEGORY_META: { id: ModuleCategory; title: string; badge: string }[] = [
  { id: 'main', title: '常驻主模块', badge: '主模块' },
  { id: 'tab', title: '切换子页（Tab）', badge: 'Tab 子页' },
  { id: 'overlay', title: '弹窗与抽屉', badge: '弹窗/抽屉' },
];

function isDomMatchedBySpec(dom: DetectedDomModule, spec: ModuleSpec): boolean {
  if (dom.prdModuleId && spec.id === dom.prdModuleId) return true;
  if (spec.selector && dom.selector && spec.selector === dom.selector) return true;
  if (dom.prdModuleId && spec.selector === `[data-prd-module="${dom.prdModuleId}"]`) return true;
  return false;
}

export function ModuleSpecPanel({
  modules,
  editingDraft,
  draftDirty,
  setEditingDraft,
  autoPreview,
  detectedModules,
  annotations = [],
  generating,
  auditing,
  onRescanDom,
  onPreviewModule,
  onUpdateModules,
  onRegenerateModule,
  onAuditMissing,
  onJumpToAnnotations,
}: ModuleSpecPanelProps) {
  const [expandedId, setExpandedId] = useState<string | null>(editingDraft?.id ?? null);
  const [editError, setEditError] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<ModuleCategory>('main');
  const [newSummary, setNewSummary] = useState('');

  const uncoveredDomModules = useMemo(() => {
    return detectedModules.filter((dom) => !modules.some((spec) => isDomMatchedBySpec(dom, spec)));
  }, [detectedModules, modules]);

  const matchedSpecIds = useMemo(() => {
    const ids = new Set<string>();
    for (const spec of modules) {
      if (detectedModules.some((dom) => isDomMatchedBySpec(dom, spec))) {
        ids.add(spec.id);
      }
    }
    return ids;
  }, [detectedModules, modules]);

  const coveredCount = Math.max(0, detectedModules.length - uncoveredDomModules.length);

  const openAnnotationCountByModule = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ann of annotations) {
      if (ann.status !== 'open' || !ann.moduleId) continue;
      counts.set(ann.moduleId, (counts.get(ann.moduleId) || 0) + 1);
    }
    return counts;
  }, [annotations]);

  const handleStartEdit = (spec: ModuleSpec) => {
    if (savingId) return;
    if (draftDirty && editingDraft?.id !== spec.id &&
        !window.confirm('切换编辑对象会丢弃当前模块的未保存修改，确定继续吗？')) return;
    setExpandedId(spec.id);
    if (editingDraft?.id === spec.id) return;
    setEditError('');
    setEditingDraft({ ...spec });
  };

  const handleSaveEdit = async () => {
    if (!editingDraft) return;
    const selector = editingDraft.selector?.trim() ?? '';
    try {
      document.createDocumentFragment().querySelector(selector);
    } catch {
      setEditError('请填写有效的 CSS 选择器。');
      return;
    }
    if (modules.filter((m) => m.id === editingDraft.id).length !== 1) {
      setEditError('模块 ID 重复，请先核对模块说明，避免覆盖同名模块。');
      return;
    }
    setEditError('');
    setSavingId(editingDraft.id);
    try {
      const next = modules.map((m) => (m.id === editingDraft.id ? { ...editingDraft, selector } : m));
      if (await onUpdateModules(next)) setEditingDraft(null);
      else setEditError('保存失败，草稿已保留。请核对当前版本。');
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteModule = async (id: string) => {
    const next = modules.filter((m) => m.id !== id);
    if (!(await onUpdateModules(next))) return;
    if (expandedId === id) setExpandedId(null);
    if (editingDraft?.id === id) setEditingDraft(null);
  };

  const handleCreateFromDom = async (dom: DetectedDomModule) => {
    const maxNum = modules.reduce((acc, m) => {
      const match = m.id.match(/(\d+)$/);
      return match ? Math.max(acc, Number(match[1])) : acc;
    }, modules.length);
    const nextSpec: ModuleSpec = {
      id: dom.prdModuleId || `M${maxNum + 1}`,
      name: dom.label,
      category: dom.category,
      selector: dom.selector,
      summary: `${dom.isHidden ? '隐藏态模块（弹窗/Tab），' : ''}定位 ${dom.selector}`,
      interactions: '待补充交互与校验规则',
      permissionsAndStates: '待补充角色权限与四态要求',
      dataAndApis: '待补充核心字段与接口',
    };
    if (!(await onUpdateModules([...modules, nextSpec]))) return;
    handleStartEdit(nextSpec);
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const maxNum = modules.reduce((acc, m) => {
      const match = m.id.match(/(\d+)$/);
      return match ? Math.max(acc, Number(match[1])) : acc;
    }, modules.length);
    const id = `M${maxNum + 1}`;
    const nextSpec: ModuleSpec = {
      id,
      name: newName.trim(),
      category: newCategory,
      selector: `[data-prd-module="${id}"]`,
      summary: newSummary.trim() || '待补充模块职责与入口',
      interactions: '待补充交互与校验规则',
      permissionsAndStates: '待补充角色权限与四态要求',
      dataAndApis: '待补充核心字段与接口',
    };
    if (!(await onUpdateModules([...modules, nextSpec]))) return;
    setNewName('');
    setNewSummary('');
    setShowAddForm(false);
    handleStartEdit(nextSpec);
  };

  return (
    <div className="flex flex-1 flex-col min-h-0">
      {/* 覆盖率体检条 */}
      <div className="border-b border-slate-800 px-3.5 py-2.5">
        <div
          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
            uncoveredDomModules.length === 0
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
          }`}
        >
          <div className="flex min-w-0 items-center gap-1.5">
            {uncoveredDomModules.length === 0 ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            )}
            <span className="truncate font-medium">
              {detectedModules.length === 0
                ? `已记录 ${modules.length} 个模块说明`
                : uncoveredDomModules.length === 0
                  ? `已覆盖 ${coveredCount}/${detectedModules.length} 模块（含隐藏项）`
                  : `覆盖 ${coveredCount}/${detectedModules.length} · 漏检 ${uncoveredDomModules.length} 项`}
            </span>
          </div>
          <button
            type="button"
            title="重新全量扫描当前原型 DOM（含隐藏弹窗与 Tab）"
            onClick={onRescanDom}
            className="shrink-0 rounded p-0.5 opacity-75 hover:bg-slate-800 hover:opacity-100"
          >
            <RefreshCw className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* 列表滚动区 */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
        {/* 漏检模块告警区 */}
        {uncoveredDomModules.length > 0 && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-amber-200">
                发现 {uncoveredDomModules.length} 个未写说明的模块
              </span>
            </div>
            <div className="mt-2 space-y-1.5">
              {uncoveredDomModules.map((dom) => (
                <div
                  key={dom.key}
                  className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/20 bg-slate-950/70 px-2.5 py-1.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-medium text-slate-200">{dom.label}</div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                      <span>{dom.category === 'overlay' ? '弹窗/抽屉' : dom.category === 'tab' ? 'Tab 子页' : '主模块'}</span>
                      {dom.isHidden && <span className="text-amber-300">· 默认隐藏</span>}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onPreviewModule(dom.selector)}
                      className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-200 hover:bg-slate-700"
                    >
                      预览
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCreateFromDom(dom)}
                      className="rounded border border-amber-500/40 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-200 hover:bg-amber-500/30"
                    >
                      建卡
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              disabled={auditing || generating}
              onClick={() => onAuditMissing(uncoveredDomModules)}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {auditing ? '正在补齐漏检模块说明...' : 'AI 一键补齐全部漏检说明'}
            </button>
          </div>
        )}

        {/* 按分类分组展示模块卡片 */}
        {modules.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 p-5 text-center text-xs text-slate-500">
            暂无模块说明，可点击下方「手动新增」或重新生成原型自动拆分模块。
          </div>
        ) : (
          CATEGORY_META.map((group) => {
            const groupItems = modules.filter((m) => (m.category || 'main') === group.id);
            if (groupItems.length === 0) return null;

            return (
              <div key={group.id} className="space-y-2">
                <div className="flex items-center justify-between px-0.5 text-[11px] font-semibold text-slate-400">
                  <span>{group.title}</span>
                  <span>{groupItems.length}</span>
                </div>

                {groupItems.map((spec) => {
                  const isExpanded = expandedId === spec.id;
                  const isEditing = editingDraft?.id === spec.id;
                  const isOrphan = detectedModules.length > 0 && !matchedSpecIds.has(spec.id);
                  const openAnnCount = openAnnotationCountByModule.get(spec.id) || 0;

                  return (
                    <div
                      key={spec.id}
                      className={`rounded-xl border transition ${
                        isExpanded
                          ? 'border-indigo-500/60 bg-slate-950/90'
                          : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                      }`}
                    >
                      <div className="p-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setExpandedId(isExpanded ? null : spec.id);
                              if (autoPreview && !isExpanded && !isEditing) {
                                onPreviewModule(spec.selector);
                              }
                            }}
                            className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                          >
                            <span className="shrink-0 rounded bg-indigo-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-300">
                              {spec.id}
                            </span>
                            <span className="truncate text-xs font-semibold text-slate-100">{spec.name}</span>
                            {openAnnCount > 0 && (
                              <span
                                role="button"
                                tabIndex={0}
                                title="该模块有待处理的画布标注，点击查看"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onJumpToAnnotations?.();
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.stopPropagation();
                                    onJumpToAnnotations?.();
                                  }
                                }}
                                className="shrink-0 rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300 hover:bg-rose-500/30"
                              >
                                {openAnnCount} 待改
                              </span>
                            )}
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                            )}
                          </button>

                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              title={spec.category === 'main' ? '定位并高亮该模块' : '一键拉起预览该隐藏模块'}
                              onClick={() => onPreviewModule(spec.selector)}
                              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-cyan-300"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="编辑模块规则"
                              onClick={() => handleStartEdit(spec)}
                              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-indigo-300"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={generating}
                              title="按此模块最新说明局部重绘"
                              onClick={() => onRegenerateModule(spec.id)}
                              className="rounded p-1 text-indigo-400 hover:bg-indigo-500/15 disabled:opacity-40"
                            >
                              <Zap className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="删除模块说明"
                              onClick={() => handleDeleteModule(spec.id)}
                              className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {isOrphan && (
                          <div className="mt-1 text-[10px] text-amber-400">
                            ⚠️ 当前页面未匹配到 `{spec.selector}`（可能已重命名或删除）
                          </div>
                        )}
                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-400">{spec.summary}</p>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-slate-800/90 p-3 text-[11px] space-y-2.5">
                          {isEditing && editingDraft ? (
                            <fieldset disabled={savingId === spec.id} className="min-w-0 space-y-2.5">
                              <div>
                                <label className="block font-semibold text-slate-300">模块名称</label>
                                <input
                                  type="text"
                                  value={editingDraft.name}
                                  onChange={(e) => setEditingDraft({ ...editingDraft, name: e.target.value })}
                                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-100 outline-none focus:border-indigo-500"
                                />
                              </div>
                              <label className="block font-semibold text-slate-300">
                                区域选择器
                                <input
                                  type="text"
                                  value={editingDraft.selector ?? ''}
                                  onChange={(event) => {
                                    setEditError('');
                                    setEditingDraft({ ...editingDraft, selector: event.target.value });
                                  }}
                                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-xs font-normal text-slate-100 outline-none focus:border-indigo-500"
                                />
                              </label>
                              <div>
                                <label className="block font-semibold text-slate-300">1. 职责与入口</label>
                                <textarea
                                  rows={2}
                                  value={editingDraft.summary}
                                  onChange={(e) => setEditingDraft({ ...editingDraft, summary: e.target.value })}
                                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-100 outline-none focus:border-indigo-500"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-slate-300">2. 交互与校验规则</label>
                                <textarea
                                  rows={2}
                                  value={editingDraft.interactions}
                                  onChange={(e) => setEditingDraft({ ...editingDraft, interactions: e.target.value })}
                                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-100 outline-none focus:border-indigo-500"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-slate-300">3. 权限与四态兜底</label>
                                <textarea
                                  rows={2}
                                  value={editingDraft.permissionsAndStates}
                                  onChange={(e) =>
                                    setEditingDraft({ ...editingDraft, permissionsAndStates: e.target.value })
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-100 outline-none focus:border-indigo-500"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-slate-300">4. 数据字段与接口</label>
                                <textarea
                                  rows={2}
                                  value={editingDraft.dataAndApis}
                                  onChange={(e) => setEditingDraft({ ...editingDraft, dataAndApis: e.target.value })}
                                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-100 outline-none focus:border-indigo-500"
                                />
                              </div>
                              {editError && <p role="alert" className="text-amber-300">{editError}</p>}
                              <div className="flex justify-end gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => setEditingDraft(null)}
                                  className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
                                >
                                  取消
                                </button>
                                <button
                                  type="button"
                                  disabled={savingId === spec.id}
                                  onClick={handleSaveEdit}
                                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                                >
                                  <Save className="h-3 w-3" />
                                  保存说明
                                </button>
                              </div>
                            </fieldset>
                          ) : (
                            <div className="space-y-2 text-slate-300">
                              <div>
                                <span className="font-semibold text-slate-400">交互与校验：</span>
                                {spec.interactions || '待补充'}
                              </div>
                              <div>
                                <span className="font-semibold text-slate-400">权限与四态：</span>
                                {spec.permissionsAndStates || '待补充'}
                              </div>
                              <div>
                                <span className="font-semibold text-slate-400">数据与接口：</span>
                                {spec.dataAndApis || '待补充'}
                              </div>
                              <div className="flex items-center justify-between pt-1">
                                <span className="truncate font-mono text-[10px] text-slate-500">{spec.selector}</span>
                                <button
                                  type="button"
                                  disabled={generating}
                                  onClick={() => onRegenerateModule(spec.id)}
                                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-300 hover:bg-indigo-500/25 disabled:opacity-40"
                                >
                                  <Zap className="h-2.5 w-2.5" />
                                  按此说明重绘模块
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })
        )}

        {/* 手动新增模块表单 */}
        {showAddForm ? (
          <form onSubmit={handleAddManual} className="rounded-xl border border-slate-700 bg-slate-950 p-3 space-y-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="模块名称，例如：批量导出弹窗"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as ModuleCategory)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500"
            >
              <option value="main">常驻主模块</option>
              <option value="tab">切换子页（Tab）</option>
              <option value="overlay">弹窗与抽屉</option>
            </select>
            <input
              type="text"
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              placeholder="简述职责与触发入口..."
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300"
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white"
              >
                添加并编辑
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setShowAddForm(true)}
            className="flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-slate-700 py-2 text-xs font-medium text-slate-400 transition hover:border-slate-600 hover:text-slate-200"
          >
            <Plus className="h-3.5 w-3.5" />
            手动新增模块说明
          </button>
        )}
      </div>
    </div>
  );
}
