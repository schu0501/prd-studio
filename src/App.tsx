import { GenerationReview } from './components/GenerationReview';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Layers,
  Loader2,
  Palette,
  Plus,
  Power,
  Settings,
  Sparkles,
  Square,
  Trash2,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { AnnotationPopoverModal } from './components/AnnotationPopoverModal';
import { ExportAgentView } from './components/ExportAgentView';
import type { HandoffReviewState } from './components/HandoffReview';
import { ModuleSpecPanel } from './components/ModuleSpecPanel';
import { NewProjectModal } from './components/NewProjectModal';
import { PrdEditorView } from './components/PrdEditorView';
import { SettingsModal } from './components/SettingsModal';
import { WorkspaceHeader, type MainTab, type ViewportSize } from './components/WorkspaceHeader';
import type {
  GenerationCandidate,
  AnnotationIntent,
  AnnotationItem,
  AnnotationPriority,
  DetectedDomModule,
  LlmConfig,
  ModuleSpec,
  PrdProject,
  PrdProjectSummary,
  TargetPlatformId,
  TokenUsage,
} from './types';
import {
  injectAnnotationBridge,
  serializePinsForIframe,
  type PickedElementPayload,
} from './utils/iframeBridge';
import { isLlmReady, loadLlmConfig, saveLlmConfig } from './utils/llmPresets';
import {
  DEFAULT_TARGET_PLATFORM_ID,
  TARGET_PLATFORM_PRESETS,
  getPlatformPreset,
} from './utils/platformPresets';
import { formatTokenCount } from './utils/prdExport';
import { DEFAULT_UI_STYLE_PRESET_ID, UI_STYLE_PRESETS } from './utils/uiStylePresets';

type RightPanelTab = 'annotations' | 'modules';
type CanvasFocus = { type: 'PREVIEW_MODULE'; selector: string } | { type: 'FOCUS_PIN'; pin: AnnotationItem };

const VIEWPORT_WIDTH: Record<ViewportSize, string> = {
  desktop: 'w-full',
  tablet: 'w-[820px] max-w-full',
  mobile: 'w-[390px] max-w-full',
};

const INTENT_LABEL: Record<AnnotationIntent, string> = {
  interaction: '交互',
  'business-rule': '业务规则',
  style: '样式',
  bug: '问题',
};

export default function App() {
  const [summaries, setSummaries] = useState<PrdProjectSummary[]>([]);
  const [activeProject, setActiveProject] = useState<PrdProject | null>(null);
  const [loadingProject, setLoadingProject] = useState(true);
  const [mainTab, setMainTab] = useState<MainTab>('prototype');
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [annotateMode, setAnnotateMode] = useState(false);
  const [showPins, setShowPins] = useState(true);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [compact, setCompact] = useState(() => window.matchMedia('(width < 64rem)').matches);
  const [drawer, setDrawer] = useState<'left' | 'right' | null>(null);
  const showLeft = compact ? drawer === 'left' : leftOpen;
  const [rightTab, setRightTab] = useState<RightPanelTab>('annotations');
  const [showStyleConfig, setShowStyleConfig] = useState(false);
  const [previewVersion, setPreviewVersion] = useState<number | null>(null);
  const showRight = previewVersion === null && (compact ? drawer === 'right' : rightOpen);
  const [handoffReview, setHandoffReview] = useState<HandoffReviewState | null>(null);
  const [detectedModules, setDetectedModules] = useState<DetectedDomModule[]>([]);
  const [auditingModules, setAuditingModules] = useState(false);

  const [prdDraft, setPrdDraft] = useState('');
  const [prdDirty, setPrdDirty] = useState(false);
  const [moduleDraft, setModuleDraft] = useState<ModuleSpec | null>(null);
  const savedModule = moduleDraft && activeProject?.modules?.find((item) => item.id === moduleDraft.id);
  const dirtyModuleId = moduleDraft && (Object.keys(moduleDraft) as (keyof ModuleSpec)[])
    .some((field) => moduleDraft[field] !== savedModule?.[field]) ? moduleDraft.id : null;
  const hasDraft = prdDirty || dirtyModuleId !== null;
  const [savingPrd, setSavingPrd] = useState(false);

  const [instructions, setInstructions] = useState<Record<string, string>>({});
  const extraPrompt = activeProject ? instructions[activeProject.id] ?? '' : '';
  const [planFirst, setPlanFirst] = useState(false);
  const [targetPlatform, setTargetPlatform] = useState<TargetPlatformId>(DEFAULT_TARGET_PLATFORM_ID);
  const [uiStylePresetId, setUiStylePresetId] = useState(DEFAULT_UI_STYLE_PRESET_ID);
  const [uiStyleCustom, setUiStyleCustom] = useState('');
  const [syncPrdOnPatch, setSyncPrdOnPatch] = useState(true);
  const [candidate, setCandidate] = useState<GenerationCandidate | null>(null);
  const [generating, setGenerating] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [banner, setBanner] = useState<{ type: 'info' | 'success' | 'error'; text: string } | null>(null);

  const [llmConfig, setLlmConfig] = useState<LlmConfig>(() => loadLlmConfig());
  const [showSettings, setShowSettings] = useState(false);
  const [showNewProject, setShowNewProject] = useState(false);
  const [pickedElement, setPickedElement] = useState<PickedElementPayload | null>(null);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const pendingFocus = useRef<CanvasFocus | null>(null);
  const selectedCard = useRef<HTMLDivElement>(null);
  const generateAbortRef = useRef<AbortController | null>(null);
  const llmReady = isLlmReady(llmConfig);

  useEffect(() => {
    const media = window.matchMedia('(width < 64rem)');
    function onResize() {
      setCompact(media.matches);
      setDrawer(null);
    }
    media.addEventListener('change', onResize);
    return () => media.removeEventListener('change', onResize);
  }, []);

  const showToast = useCallback((type: 'info' | 'success' | 'error', text: string) => {
    setBanner({ type, text });
  }, []);

  const syncSummaryInList = useCallback((project: PrdProject) => {
    const nextSummary: PrdProjectSummary = {
      id: project.id,
      name: project.name,
      initialPrompt: project.initialPrompt,
      currentVersion: project.currentVersion,
      updatedAt: project.updatedAt,
      openAnnotationCount: project.annotations.filter((a) => a.status === 'open').length,
      totalAnnotationCount: project.annotations.length,
      workspacePath: project.workspacePath || `workspace/${project.id}`,
    };
    setSummaries((prev) => {
      const filtered = prev.filter((item) => item.id !== project.id);
      return [nextSummary, ...filtered].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    });
  }, []);

  const fetchProjectList = useCallback(async (selectId?: string) => {
    const res = await fetch('/api/projects');
    if (!res.ok) throw new Error('无法读取本地项目列表');
    const data = (await res.json()) as { projects: PrdProjectSummary[] };
    setSummaries(data.projects);

    const targetId = selectId || data.projects[0]?.id;
    if (targetId) {
      const detailRes = await fetch(`/api/projects/${encodeURIComponent(targetId)}`);
      if (detailRes.ok) {
        const detail = (await detailRes.json()) as { project: PrdProject };
        setActiveProject(detail.project);
        setPrdDraft(detail.project.prdMarkdown);
        setPrdDirty(false);
        setPreviewVersion(null);
      }
    } else {
      setActiveProject(null);
    }
  }, []);

  useEffect(() => {
    setLoadingProject(true);
    fetchProjectList()
      .catch((err) => {
        showToast('error', err instanceof Error ? err.message : '初始化工作台失败');
      })
      .finally(() => setLoadingProject(false));
  }, [fetchProjectList, showToast]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/llm/config');
        if (!res.ok) return;
        const data = (await res.json()) as { config?: LlmConfig | null };
        if (cancelled) return;
        if (data.config) {
          setLlmConfig(data.config);
          saveLlmConfig(data.config);
        } else {
          const local = loadLlmConfig();
          if (isLlmReady(local)) {
            await fetch('/api/llm/config', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ config: local }),
            }).catch(() => {});
          }
        }
      } catch {
        // 离线或初始化失败时回退使用浏览器本地缓存
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!activeProject) return;
    const plat = activeProject.targetPlatform || DEFAULT_TARGET_PLATFORM_ID;
    setTargetPlatform(plat);
    setViewport(getPlatformPreset(plat).defaultViewport);
    setUiStylePresetId(activeProject.uiStylePresetId || DEFAULT_UI_STYLE_PRESET_ID);
    setUiStyleCustom(activeProject.uiStyleCustom || '');
  }, [
    activeProject?.id,
    activeProject?.targetPlatform,
    activeProject?.uiStylePresetId,
    activeProject?.uiStyleCustom,
  ]);

  useEffect(() => {
    pendingFocus.current = null;
    setPlanFirst(false);
    setSyncPrdOnPatch(true);
    setAnnotateMode(false);
  }, [activeProject?.id]);

  useEffect(() => {
    if (!generating) {
      setElapsedSec(0);
      return;
    }
    const timer = window.setInterval(() => setElapsedSec((prev) => prev + 1), 1000);
    return () => window.clearInterval(timer);
  }, [generating]);

  const displayedHtml = useMemo(() => {
    if (!activeProject) return '';
    if (previewVersion !== null) {
      const snap = activeProject.versions.find((v) => v.version === previewVersion);
      if (snap) return snap.prototypeHtml;
    }
    return activeProject.prototypeHtml;
  }, [activeProject, previewVersion]);

  const bridgedHtml = useMemo(() => injectAnnotationBridge(displayedHtml), [displayedHtml]);

  const syncIframeState = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win || !activeProject) return;
    win.postMessage({ type: 'SET_ANNOTATE_MODE', enabled: annotateMode && previewVersion === null }, '*');
    win.postMessage(
      {
        type: 'RENDER_PINS',
        pins: showPins && previewVersion === null ? serializePinsForIframe(activeProject.annotations) : [],
        subtle: !annotateMode,
      },
      '*'
    );
  }, [activeProject, annotateMode, previewVersion, showPins]);

  useEffect(() => {
    syncIframeState();
  }, [syncIframeState]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const msg = event.data as { type?: string; payload?: unknown } | null;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'IFRAME_READY') {
        syncIframeState();
        iframeRef.current?.contentWindow?.postMessage({ type: 'SCAN_MODULES' }, '*');
        if (pendingFocus.current) {
          iframeRef.current?.contentWindow?.postMessage(pendingFocus.current, '*');
          pendingFocus.current = null;
        }
      } else if (previewVersion !== null) {
        return;
      } else if (msg.type === 'ELEMENT_PICKED' && msg.payload) {
        setPickedElement(msg.payload as PickedElementPayload);
      } else if (msg.type === 'PIN_CLICKED' && msg.payload) {
        const { id } = msg.payload as { id: string };
        if (!activeProject?.annotations.some(item => item.id === id)) return;
        if (compact) setDrawer('right');
        else setRightOpen(true);
        setRightTab('annotations');
        setSelectedAnnotationId(id);
        requestAnimationFrame(() => selectedCard.current?.scrollIntoView({ block: 'nearest' }));
      } else if (msg.type === 'MODULES_SCANNED' && Array.isArray(msg.payload)) {
        setDetectedModules(msg.payload as DetectedDomModule[]);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [syncIframeState, activeProject, compact, previewVersion]);

  const persistProjectPatch = async (
    changes: Pick<Partial<PrdProject>, 'annotations' | 'modules' | 'prototypeHtml' | 'prdMarkdown'>,
    review?: { candidate: GenerationCandidate; confirmedIds: string[] }
  ): Promise<PrdProject> => {
    if (!activeProject) throw new Error('请先选择项目');
    const res = await fetch(`/api/projects/${encodeURIComponent(activeProject.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ updatedAt: activeProject.updatedAt, ...(review ?? { changes }) }),
    });
    const data = (await res.json()) as { project?: PrdProject; error?: string };
    if (!res.ok || !data.project) {
      throw new Error(data.error || '保存项目失败');
    }
    setActiveProject((current) => current?.id === activeProject.id ? data.project! : current);
    syncSummaryInList(data.project);
    return data.project;
  };

  const handleSelectProject = async (id: string) => {
    setDrawer(null);
    if (loadingProject || savingPrd || (activeProject?.id === id && hasDraft)) return;
    if (hasDraft) {
      if (!window.confirm('PRD 或模块说明有未保存的修改，切换项目将丢弃草稿，确定继续吗？')) {
        return;
      }
    }
    generateAbortRef.current?.abort();
    setLoadingProject(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(id)}`);
      const data = (await res.json()) as { project?: PrdProject; error?: string };
      if (!res.ok || !data.project) throw new Error(data.error || '读取项目失败');
      setActiveProject(data.project);
      setPrdDraft(data.project.prdMarkdown);
      setPrdDirty(false);
      setModuleDraft(null);
      setPreviewVersion(null);
      setDetectedModules([]);
      setSelectedAnnotationId(null);
      setBanner(null);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '切换项目失败');
    } finally {
      setLoadingProject(false);
    }
  };

  const handleDeleteProject = async (id: string, name: string) => {
    if (hasDraft || generating) return showToast('info', '请先保存草稿或结束生成。');
    if (!window.confirm(`确定删除项目「${name}」及其本地文件吗？`)) return;
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('删除项目失败');
      await fetchProjectList();
      setModuleDraft(null);
      showToast('info', `已删除项目「${name}」`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '删除失败');
    }
  };

  const handleRunGenerate = async (
    base: PrdProject,
    mode: 'generate' | 'regenerate' | 'patch',
    instruction?: string,
    styleOverride?: { presetId: string; custom: string; platform?: TargetPlatformId; planFirst: boolean },
    targetAnnotationIds?: string[],
    targetModuleId?: string
  ) => {
    if (!llmReady) {
      setShowSettings(true);
      showToast('info', '请先配置模型 API Key 或选择本地 Ollama 后再生成原型。');
      return;
    }

    if (hasDraft || savingPrd || loadingProject || (previewVersion !== null && activeProject?.id === base.id)) {
      showToast('info', '请先保存 PRD 和模块说明并返回当前版本，再开始生成。');
      return;
    }
    const controller = new AbortController();
    generateAbortRef.current?.abort();
    generateAbortRef.current = controller;
    setGenerating(true);
    setBanner(null);
    try {
      const res = await fetch('/api/llm/generate', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: base.id,
          baseUpdatedAt: base.updatedAt,
          mode,
          planFirst: mode !== 'patch' && (styleOverride?.planFirst ?? planFirst),
          extraInstruction: instruction ?? extraPrompt,
          targetAnnotationIds,
          targetModuleId,
          targetPlatform: styleOverride?.platform ?? targetPlatform,
          uiStylePresetId: styleOverride?.presetId ?? uiStylePresetId,
          uiStyleCustom: styleOverride?.custom ?? uiStyleCustom,
          syncPrd: mode === 'patch' ? syncPrdOnPatch : true,
          llmConfig,
        }),
      });
      const data = (await res.json()) as { candidate?: GenerationCandidate; error?: string };
      if (controller.signal.aborted) return;
      if (!res.ok || !data.candidate) throw new Error(data.error || '生成失败');
      setCandidate(data.candidate);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        showToast('info', '已取消本次 AI 生成');
      } else {
        showToast('error', err instanceof Error ? err.message : 'AI 生成失败');
      }
    } finally {
      if (generateAbortRef.current === controller) {
        generateAbortRef.current = null;
        setGenerating(false);
      }
    }
  };

  const canReview = candidate && candidate.projectId === activeProject?.id &&
    candidate.baseUpdatedAt === activeProject.updatedAt && !hasDraft && !loadingProject;
  useEffect(() => {
    if (candidate && !canReview) {
      setCandidate(null);
      showToast('info', '项目或草稿已变化，已放弃过期的生成结果。');
    }
  }, [candidate, canReview, showToast]);

  const handleAccept = async (confirmedIds: string[]) => {
    if (!activeProject || !candidate || !canReview) return;
    const saved = await persistProjectPatch({}, { candidate, confirmedIds });
    setCandidate(null);
    setPrdDraft(saved.prdMarkdown);
    setModuleDraft(null);
    setPreviewVersion(null);
    if (extraPrompt && candidate.snapshot.promptUsed === extraPrompt) {
      setInstructions(prev => ({ ...prev, [saved.id]: '' }));
    }
    setAnnotateMode(false);
    showToast('success', `已保存 v${saved.currentVersion}，确认 ${confirmedIds.length} 条标注`);
  };

  const handleCancelGenerate = () => {
    generateAbortRef.current?.abort();
  };

  const handleShutdownServer = async () => {
    if (!window.confirm('确定停止 PRD Studio 本地后台服务吗？停止后直接关闭此窗口即可。')) {
      return;
    }
    try {
      await fetch('/api/system/shutdown', { method: 'POST' });
      showToast('info', '本地后台服务已停止，你现在可以安全关闭此窗口。');
      window.setTimeout(() => {
        window.close();
      }, 300);
    } catch {
      showToast('info', '后台服务已停止或未响应。');
    }
  };

  const handleCreateProject = async (payload: {
    name: string;
    initialPrompt: string;
    targetPlatform: TargetPlatformId;
    uiStylePresetId: string;
    uiStyleCustom: string;
    generateNow: boolean;
    planFirst: boolean;
  }) => {
    setShowNewProject(false);
    setDrawer(null);
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: payload.name,
          initialPrompt: payload.initialPrompt,
          targetPlatform: payload.targetPlatform,
          uiStylePresetId: payload.uiStylePresetId,
          uiStyleCustom: payload.uiStyleCustom,
        }),
      });
      const data = (await res.json()) as { project?: PrdProject; error?: string };
      if (!res.ok || !data.project) throw new Error(data.error || '创建失败');

      setActiveProject(data.project);
      setPrdDraft(data.project.prdMarkdown);
      setPrdDirty(false);
      setModuleDraft(null);
      setPreviewVersion(null);
      setMainTab('prototype');
      await fetchProjectList(data.project.id);

      if (payload.generateNow) {
        await handleRunGenerate(data.project, 'generate', '', {
          planFirst: payload.planFirst,
          platform: payload.targetPlatform,
          presetId: payload.uiStylePresetId,
          custom: payload.uiStyleCustom,
        });
      } else {
        showToast('success', `已创建项目「${data.project.name}」`);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '创建项目失败');
    }
  };

  const handleAddAnnotation = async (form: {
    comment: string;
    intent: AnnotationIntent;
    priority: AnnotationPriority;
  }) => {
    if (!activeProject || !pickedElement) return;
    const nextIndex =
      activeProject.annotations.reduce((max, item) => Math.max(max, item.index), 0) + 1;

    const newItem: AnnotationItem = {
      id: `ann-${Date.now().toString(36)}`,
      index: nextIndex,
      selector: pickedElement.selector,
      tagName: pickedElement.tagName,
      elementText: pickedElement.elementText,
      htmlSnippet: pickedElement.htmlSnippet,
      moduleId: pickedElement.moduleId,
      moduleName: pickedElement.moduleName,
      xPct: pickedElement.xPct,
      yPct: pickedElement.yPct,
      comment: form.comment,
      intent: form.intent,
      priority: form.priority,
      status: 'open',
      createdAt: new Date().toISOString(),
    };

    setPickedElement(null);
    try {
      await persistProjectPatch({
        annotations: [...activeProject.annotations, newItem],
      });
      setSelectedAnnotationId(newItem.id);
      showToast('success', `已添加标注 #${nextIndex} 并同步落盘`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '保存标注失败');
    }
  };

  const handleToggleAnnotationStatus = async (annId: string) => {
    if (!activeProject) return;
    try {
      const nextAnnotations = activeProject.annotations.map((a) =>
        a.id === annId
          ? {
              ...a,
              status: a.status === 'open' ? ('applied' as const) : ('open' as const),
              appliedInVersion: a.status === 'open' ? activeProject.currentVersion : undefined,
            }
          : a
      );
      await persistProjectPatch({ annotations: nextAnnotations });
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '更新标注状态失败');
    }
  };

  const handleDeleteAnnotation = async (annId: string) => {
    if (!activeProject) return;
    try {
      const nextAnnotations = activeProject.annotations.filter((a) => a.id !== annId);
      await persistProjectPatch({ annotations: nextAnnotations });
      if (selectedAnnotationId === annId) setSelectedAnnotationId(null);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '删除标注失败');
    }
  };

  const handleSavePrd = async () => {
    if (!activeProject) return;
    setSavingPrd(true);
    try {
      await persistProjectPatch({
        prdMarkdown: prdDraft,
      });
      setPrdDirty(false);
      showToast('success', 'PRD 文档已保存至本地 workspace');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '保存 PRD 失败');
    } finally {
      setSavingPrd(false);
    }
  };

  const handleRestoreVersion = async (version: number) => {
    if (!activeProject) return;
    if (hasDraft || generating) return showToast('info', '请先保存草稿或结束生成。');
    const snap = activeProject.versions.find((v) => v.version === version);
    if (!snap) return;
    if (!window.confirm(`用 v${version} 的快照覆盖当前工作区的原型、PRD 和模块说明？当前版本号和标注状态将保留。`)) return;
    try {
      await persistProjectPatch({
        prdMarkdown: snap.prdMarkdown,
        prototypeHtml: snap.prototypeHtml,
        modules: snap.modules ?? activeProject.modules,
      });
      setPrdDraft(snap.prdMarkdown);
      setModuleDraft(null);
      setPrdDirty(false);
      setPreviewVersion(null);
      window.setTimeout(() => {
        iframeRef.current?.contentWindow?.postMessage({ type: 'SCAN_MODULES' }, '*');
      }, 80);
      showToast('info', `已恢复 v${version} 的原型、PRD 与模块说明到当前工作版本`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '恢复历史版本失败');
    }
  };

  const handleUpdateModules = async (nextModules: ModuleSpec[]) => {
    if (!activeProject) return false;
    try {
      await persistProjectPatch({ modules: nextModules });
      showToast('success', '模块 PRD 说明已同步保存至 modules.json 与 PRD.md');
      return true;
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '保存模块说明失败');
      return false;
    }
  };

  const focusCanvas = (action: CanvasFocus) => {
    setDrawer(null);
    if (mainTab === 'prototype' && iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage(action, '*');
      return;
    }
    pendingFocus.current = action;
    setMainTab('prototype');
  };

  const handleAuditMissingModules = async (missing: DetectedDomModule[]) => {
    if (!activeProject || missing.length === 0) return;
    if (!llmReady) {
      setShowSettings(true);
      showToast('info', '请先配置模型 API Key 再使用 AI 一键补齐模块说明。');
      return;
    }
    setAuditingModules(true);
    try {
      const res = await fetch('/api/llm/audit-modules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: activeProject.id,
          missingDomModules: missing,
          llmConfig,
        }),
      });
      const data = (await res.json()) as {
        project?: PrdProject;
        addedCount?: number;
        tokenUsage?: TokenUsage;
        error?: string;
      };
      if (!res.ok || !data.project) throw new Error(data.error || '补齐模块说明失败');
      setActiveProject((current) => current?.id === activeProject.id ? data.project! : current);
      syncSummaryInList(data.project);
      const usageNote = data.tokenUsage
        ? ` · 消耗：入 ${formatTokenCount(data.tokenUsage.promptTokens)} / 出 ${formatTokenCount(data.tokenUsage.completionTokens)}`
        : '';
      showToast('success', `已补齐 ${data.addedCount || missing.length} 个漏检模块说明${usageNote}`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '补齐模块说明失败');
    } finally {
      setAuditingModules(false);
    }
  };

  const openAnnotations = activeProject?.annotations.filter((a) => a.status === 'open') ?? [];
  const appliedAnnotations = activeProject?.annotations.filter((a) => a.status === 'applied') ?? [];
  const projectModules = activeProject?.modules ?? [];
  const missingModuleCount = detectedModules.filter(
    (dom) =>
      !projectModules.some(
        (m) =>
          (dom.prdModuleId && m.id === dom.prdModuleId) ||
          m.selector === dom.selector ||
          (dom.prdModuleId && m.selector === `[data-prd-module="${dom.prdModuleId}"]`)
      )
  ).length;
  const hasInteractivePrototype =
    !!activeProject &&
    (activeProject.versions.length > 1 || !activeProject.prototypeHtml.includes('起步空白原型'));
  const currentPlatformPreset = getPlatformPreset(targetPlatform);
  const currentStylePreset =
    UI_STYLE_PRESETS.find((p) => p.id === uiStylePresetId) ?? UI_STYLE_PRESETS[0];
  const canRunPatch = openAnnotations.length > 0 || extraPrompt.trim().length > 0;
  const effectiveScopeText = !hasInteractivePrototype
    ? '尚未生成初版原型，将按需求描述与平台/风格生成'
    : openAnnotations.length > 0 && extraPrompt.trim()
      ? `将应用：${openAnnotations.length} 条待处理标注 + 补充指令`
      : openAnnotations.length > 0
        ? `将应用：${openAnnotations.length} 条待处理标注`
        : extraPrompt.trim()
          ? '将按上方补充指令局部修改原型'
          : '点「整页重绘」可按平台/风格重构，或先添加标注/指令';

  return (
    <div className="flex h-dvh overflow-hidden bg-slate-950 text-slate-100"
      onKeyDown={(event) => { if (event.key === 'Escape') setDrawer(null); }}>
      {drawer && <button type="button" aria-label="关闭侧栏" onClick={() => setDrawer(null)}
        className="fixed inset-0 z-30 bg-black/60" />}
      {/* 左栏：项目管理与模型配置 */}
      {showLeft && (
        <aside className="flex w-56 shrink-0 flex-col border-r border-slate-800 bg-slate-900 max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:z-40">
          <div className="border-b border-slate-800 px-3.5 py-3.5">
            <div className="flex items-center gap-2 text-indigo-400">
              <Layers className="h-4 w-4" />
              <span className="text-sm font-bold tracking-tight text-slate-100">PRD Studio</span>
              {compact && <button type="button" autoFocus aria-label="收起项目栏" className="ml-auto p-1" onClick={() => setDrawer(null)}><X className="size-4" /></button>}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">可视化 PRD 原型与标注工作台</p>
            <button
              type="button"
              onClick={() => hasDraft || generating ? showToast('info', '请先保存草稿或结束生成。') : setShowNewProject(true)}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" />
              新建 PRD 项目
            </button>
          </div>

          <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              本地项目 ({summaries.length})
            </div>
            {summaries.map((item) => {
              const isActive = activeProject?.id === item.id;
              return (
                <div
                  key={item.id}
                  className={`group flex items-start justify-between gap-1.5 rounded-xl px-2.5 py-2 transition ${
                    isActive
                      ? 'bg-indigo-500/15 text-indigo-200 ring-1 ring-indigo-500/30'
                      : 'text-slate-300 hover:bg-slate-800/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectProject(item.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-xs font-semibold">{item.name}</div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                      <span>v{item.currentVersion}</span>
                      {item.openAnnotationCount > 0 && (
                        <span className="rounded-full bg-rose-500/15 px-1.5 py-0.2 font-medium text-rose-300">
                          {item.openAnnotationCount} 待改
                        </span>
                      )}
                    </div>
                  </button>
                  <button
                    type="button"
                    title="删除项目"
                    onClick={() => handleDeleteProject(item.id, item.name)}
                    className="rounded p-1 text-slate-500 opacity-0 transition hover:bg-rose-500/15 hover:text-rose-400 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="border-t border-slate-800 p-2.5">
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-left transition hover:bg-slate-800/80"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Cpu className="h-3.5 w-3.5 text-indigo-400" />
                  模型 API 设置
                </div>
                <div className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                  {llmReady ? llmConfig.model : '未配置密钥（点击设置）'}
                </div>
              </div>
              <Settings className="h-4 w-4 shrink-0 text-slate-500" />
            </button>
            <button
              type="button"
              onClick={handleShutdownServer}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-800/80 px-3 py-1.5 text-[11px] font-medium text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
            >
              <Power className="h-3 w-3" />
              停止后台服务
            </button>
          </div>
        </aside>
      )}

      {/* 中栏：交互画布 / PRD 编辑器 / 导出给 Agent */}
      <main inert={drawer !== null} className="flex min-w-0 flex-1 flex-col bg-slate-950">
        <WorkspaceHeader
          leftOpen={showLeft}
          rightOpen={showRight}
          mainTab={mainTab}
          activeProject={activeProject}
          previewVersion={previewVersion}
          showPins={showPins}
          annotateMode={annotateMode}
          viewport={viewport}
          onToggleLeft={() => compact ? setDrawer('left') : setLeftOpen((prev) => !prev)}
          onToggleRight={() => compact ? setDrawer('right') : setRightOpen((prev) => !prev)}
          onChangeMainTab={tab => {
            if (tab !== 'prototype') setPreviewVersion(null);
            setMainTab(tab);
          }}
          onChangePreviewVersion={version => {
            setPreviewVersion(version);
            setAnnotateMode(false);
            setBanner(null);
          }}
          onRestoreVersion={handleRestoreVersion}
          onToggleShowPins={() => setShowPins((prev) => !prev)}
          onToggleAnnotateMode={() => {
            setAnnotateMode((prev) => {
              const next = !prev;
              if (next) setShowPins(true);
              return next;
            });
          }}
          onChangeViewport={setViewport}
        />

        {/* 状态通知条 */}
        {banner && (
          <div
            className={`flex items-center justify-between border-b px-5 py-2 text-xs font-medium ${
              banner.type === 'error'
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                : banner.type === 'success'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                  : 'border-indigo-500/30 bg-indigo-500/10 text-indigo-200'
            }`}
          >
            <span>{banner.text}</span>
            <button type="button" onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100">
              关闭
            </button>
          </div>
        )}

        {/* 历史版本预览提示 */}
        {previewVersion !== null && activeProject && (
          <div className="flex items-center justify-between border-b border-amber-500/30 bg-amber-500/10 px-5 py-2 text-xs text-amber-200">
            <span>只读预览 v{previewVersion} · 文档与导出使用当前 v{activeProject.currentVersion}</span>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => handleRestoreVersion(previewVersion)}
                className="rounded-md bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-500"
              >
                恢复此版本
              </button>
              <button
                type="button"
                onClick={() => setPreviewVersion(null)}
                className="rounded-md border border-amber-500/40 bg-slate-900 px-2.5 py-1 font-medium text-amber-200 hover:bg-slate-800"
              >
                返回当前版本
              </button>
            </div>
          </div>
        )}

        {/* 主视图内容区 */}
        <div className="min-h-0 flex-1 overflow-auto">
          {loadingProject || !activeProject ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-500">
              {loadingProject ? '正在加载工作区...' : '请先在左侧新建一个 PRD 项目'}
            </div>
          ) : mainTab === 'prototype' ? (
            <div className="flex h-full flex-col items-center bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:20px_20px] p-4">
              {annotateMode && (
                <div className="mb-2.5 flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-4 py-1 text-xs font-medium text-indigo-200">
                  <span className="h-2 w-2 rounded-full bg-indigo-400 animate-pulse" />
                  标注模式已激活：移动鼠标悬停并点击任意组件即可打标；切回关闭可继续真实试用页面交互
                </div>
              )}
              <div
                className={`${VIEWPORT_WIDTH[viewport]} flex flex-1 flex-col overflow-hidden transition-all ${
                  viewport === 'mobile'
                    ? 'rounded-[36px] border-[8px] border-slate-800 bg-slate-950 shadow-2xl shadow-black/60'
                    : 'rounded-2xl border border-slate-800 bg-slate-950 shadow-2xl shadow-black/40'
                }`}
              >
                {viewport === 'mobile' && (
                  <div className="flex h-6 shrink-0 items-center justify-center bg-slate-900/95">
                    <div className="h-2.5 w-20 rounded-full bg-slate-800" />
                  </div>
                )}
                <iframe
                  key={activeProject.id}
                  ref={iframeRef}
                  title={activeProject.name}
                  sandbox="allow-scripts allow-forms allow-modals"
                  srcDoc={bridgedHtml}
                  onLoad={syncIframeState}
                  className="min-h-0 w-full flex-1 border-0"
                />
                {viewport === 'mobile' && (
                  <div className="flex h-4 shrink-0 items-center justify-center bg-slate-900/95">
                    <div className="h-1 w-24 rounded-full bg-slate-700" />
                  </div>
                )}
              </div>
            </div>
          ) : mainTab === 'prd' ? (
            <PrdEditorView
              project={activeProject}
              prdDraft={prdDraft}
              prdDirty={prdDirty}
              savingPrd={savingPrd}
              onChangeDraft={(next) => {
                setPrdDraft(next);
                setPrdDirty(next !== activeProject.prdMarkdown);
              }}
              onSavePrd={handleSavePrd}
            />
          ) : (
            <ExportAgentView
              key={`${activeProject.id}:${activeProject.updatedAt}`}
              project={activeProject}
              prdDirty={prdDirty}
              dirtyModuleId={dirtyModuleId}
              llmConfig={llmConfig}
              review={handoffReview?.projectId === activeProject.id && handoffReview.updatedAt === activeProject.updatedAt
                ? handoffReview : null}
              onReview={setHandoffReview}
              onSettings={() => setShowSettings(true)}
              onNavigate={(target) => {
                setPreviewVersion(null);
                if (target === 'modules' || target === 'annotations') {
                  if (compact) setDrawer('right');
                  else setRightOpen(true);
                  setRightTab(target);
                  setMainTab('prototype');
                } else {
                  setMainTab(target);
                }
              }}
            />
          )}
        </div>
      </main>

      {/* 右栏：AI 生成控制 + 画布标注清单 */}
      {showRight && (
        <aside className="flex w-84 max-w-full shrink-0 flex-col border-l border-slate-800 bg-slate-900 max-lg:fixed max-lg:inset-y-0 max-lg:right-0 max-lg:z-40">
          <div className="border-b border-slate-800 p-3.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                <Sparkles className="h-4 w-4 text-indigo-400" />
                需求与生成控制
              </span>
              {activeProject && (
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                  v{activeProject.currentVersion}
                </span>
              )}
              {compact && <button type="button" autoFocus aria-label="收起标注面板" className="p-1" onClick={() => setDrawer(null)}><X className="size-4" /></button>}
            </div>

            {/* 紧凑胶囊条：平台 + UI 风格（折叠避免长文案与下拉溢出） */}
            <div className="mt-2.5 rounded-xl border border-slate-800 bg-slate-950/70">
              <button
                type="button"
                onClick={() => setShowStyleConfig((prev) => !prev)}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition hover:bg-slate-800/40"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Palette className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                  <span className="truncate text-xs font-medium text-slate-200">
                    {currentPlatformPreset.shortName} · {currentStylePreset.name}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <div className="flex items-center gap-1">
                    {currentStylePreset.swatches.map((hex) => (
                      <span
                        key={hex}
                        className="h-2.5 w-2.5 rounded-full border border-slate-600"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  {showStyleConfig ? (
                    <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                  )}
                </div>
              </button>

              {showStyleConfig && (
                <div className="space-y-2.5 border-t border-slate-800 p-2.5">
                  <div>
                    <span className="text-[11px] font-semibold text-slate-300">目标运行平台</span>
                    <select
                      value={targetPlatform}
                      onChange={(e) => {
                        const nextPlat = e.target.value as TargetPlatformId;
                        setTargetPlatform(nextPlat);
                        setViewport(getPlatformPreset(nextPlat).defaultViewport);
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-100 outline-none focus:border-indigo-500"
                    >
                      {TARGET_PLATFORM_PRESETS.map((plat) => (
                        <option key={plat.id} value={plat.id} className="bg-slate-900 text-slate-100">
                          {plat.name}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[10px] text-slate-500">{currentPlatformPreset.tagline}</p>
                  </div>

                  <div className="border-t border-slate-800/80 pt-2">
                    <span className="text-[11px] font-semibold text-slate-300">UI 视觉风格</span>
                    <select
                      value={uiStylePresetId}
                      onChange={(e) => setUiStylePresetId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-100 outline-none focus:border-indigo-500"
                    >
                      {UI_STYLE_PRESETS.map((preset) => (
                        <option key={preset.id} value={preset.id} className="bg-slate-900 text-slate-100">
                          {preset.name}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[10px] text-slate-500">{currentStylePreset.tagline}</p>
                    <input
                      type="text"
                      value={uiStyleCustom}
                      onChange={(e) => setUiStyleCustom(e.target.value)}
                      placeholder="可选：补充配色/字体/参考产品..."
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              )}
            </div>

            <textarea
              rows={2}
              value={extraPrompt}
              disabled={!activeProject || generating}
              onChange={e => {
                const value = e.target.value;
                if (activeProject) setInstructions(prev => ({ ...prev, [activeProject.id]: value }));
              }}
              placeholder={
                activeProject?.initialPrompt
                  ? `补充修改指令（例如：增加导出按钮 / 调整表单校验...）`
                  : '输入你想生成或调整的功能描述...'
              }
              className="mt-2.5 w-full rounded-xl border border-slate-800 bg-slate-950 p-2.5 text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500"
            />
          </div>

          {/* 画布标注 / 分模块说明 双标签页 */}
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex border-b border-slate-800 bg-slate-950/40 px-3 pt-2">
              <button
                type="button"
                onClick={() => setRightTab('annotations')}
                className={`flex-1 border-b-2 pb-2 text-xs font-semibold transition ${
                  rightTab === 'annotations'
                    ? 'border-indigo-500 text-slate-100'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                画布标注 ({openAnnotations.length})
              </button>
              <button
                type="button"
                onClick={() => setRightTab('modules')}
                className={`relative flex flex-1 items-center justify-center gap-1 border-b-2 pb-2 text-xs font-semibold transition ${
                  rightTab === 'modules'
                    ? 'border-indigo-500 text-slate-100'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>模块说明 ({projectModules.length})</span>
                {missingModuleCount > 0 && (
                  <span
                    title={`发现 ${missingModuleCount} 个未写说明的模块`}
                    className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-slate-950"
                  >
                    {missingModuleCount}
                  </span>
                )}
              </button>
            </div>

            {rightTab === 'modules' ? (
              <ModuleSpecPanel
                key={activeProject?.id}
                modules={projectModules}
                editingDraft={moduleDraft}
                draftDirty={dirtyModuleId !== null}
                setEditingDraft={setModuleDraft}
                autoPreview={!compact}
                detectedModules={detectedModules}
                annotations={activeProject?.annotations}
                generating={generating}
                auditing={auditingModules}
                onRescanDom={() => iframeRef.current?.contentWindow?.postMessage({ type: 'SCAN_MODULES' }, '*')}
                onPreviewModule={selector => focusCanvas({ type: 'PREVIEW_MODULE', selector })}
                onUpdateModules={handleUpdateModules}
                onRegenerateModule={(moduleId) =>
                  activeProject && handleRunGenerate(activeProject, 'patch', '', undefined, undefined, moduleId)
                }
                onAuditMissing={handleAuditMissingModules}
                onJumpToAnnotations={() => setRightTab('annotations')}
              />
            ) : (
              <>
                <div className="flex items-center justify-between border-b border-slate-800/70 px-4 py-2 text-[11px] text-slate-400">
                  <span>待处理 {openAnnotations.length} 条</span>
                  <span>已应用 {appliedAnnotations.length} 条</span>
                </div>

                <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
              {!activeProject || activeProject.annotations.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 p-5 text-center text-xs text-slate-500">
                  点击顶部「开启标注」，再点原型任意元素，即可在此留下修改批注。
                </div>
              ) : (
                activeProject.annotations.map((ann) => {
                  const isSelected = selectedAnnotationId === ann.id;
                  const isApplied = ann.status === 'applied';
                  return (
                    <div
                      key={ann.id}
                      ref={isSelected ? selectedCard : null}
                      aria-current={isSelected ? 'true' : undefined}
                      onClick={() => {
                        setSelectedAnnotationId(ann.id);
                        focusCanvas({ type: 'FOCUS_PIN', pin: ann });
                      }}
                      className={`cursor-pointer rounded-xl border p-3 transition ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-500/10 ring-1 ring-indigo-500'
                          : isApplied
                            ? 'border-slate-800/70 bg-slate-950/30 opacity-70'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold text-white ${
                              isApplied ? 'bg-emerald-600' : ann.priority === 'must' ? 'bg-rose-600' : 'bg-indigo-600'
                            }`}
                          >
                            #{ann.index}
                          </span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                            {INTENT_LABEL[ann.intent]}
                          </span>
                          {ann.moduleId && (
                            <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] text-indigo-300">
                              {ann.moduleId}
                            </span>
                          )}
                          {isApplied && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" />
                              v{ann.appliedInVersion || activeProject.currentVersion} 已应用
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          {!isApplied && (
                            <button
                              type="button"
                              disabled={generating}
                              title="仅根据这一条标注局部重绘"
                              onClick={() =>
                                activeProject &&
                                handleRunGenerate(activeProject, 'patch', '', undefined, [ann.id])
                              }
                              className="inline-flex items-center gap-0.5 rounded-md border border-indigo-500/30 bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300 hover:bg-indigo-500/25 disabled:opacity-50"
                            >
                              <Zap className="h-2.5 w-2.5" />
                              局部重绘
                            </button>
                          )}
                          <button
                            type="button"
                            title={isApplied ? '重新标为待处理' : '标为已应用'}
                            onClick={() => handleToggleAnnotationStatus(ann.id)}
                            className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-emerald-400"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="删除标注"
                            onClick={() => handleDeleteAnnotation(ann.id)}
                            className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-1.5 truncate font-mono text-[10px] text-slate-500">
                        {ann.elementText || ann.selector}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-200">{ann.comment}</p>
                    </div>
                  );
                })
              )}
            </div>

            {/* 底部唯一主执行区 */}
            <div className="border-t border-slate-800 bg-slate-950/70 p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-[11px] text-slate-400">{effectiveScopeText}</span>
              </div>
              {hasInteractivePrototype && (
                <label className="mb-2.5 flex cursor-pointer items-center justify-between rounded-lg border border-slate-800/80 bg-slate-900/70 px-2.5 py-1.5 text-[11px] text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={syncPrdOnPatch}
                      onChange={(e) => setSyncPrdOnPatch(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950 text-indigo-500"
                    />
                    局部修改同步更新 PRD
                  </span>
                  {!syncPrdOnPatch && <span className="text-[10px] text-emerald-400">省 PRD Token</span>}
                </label>
              )}

              <label className="mb-2.5 flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-300">
                <input type="checkbox" checked={planFirst} disabled={generating} onChange={e => setPlanFirst(e.target.checked)} />
                {hasInteractivePrototype ? '整页重绘前先规划' : '先规划再生成'}
                <span className="text-slate-400">共 2 次调用，可能额外计费</span>
              </label>
              {generating ? (
                <div className="flex items-center gap-2">
                  <div className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600/85 px-3 py-2.5 text-xs font-semibold text-white">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    AI 正在生成（{elapsedSec}s）...
                  </div>
                  <button
                    type="button"
                    onClick={handleCancelGenerate}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3 py-2.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    停止
                  </button>
                </div>
              ) : hasInteractivePrototype ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!activeProject || !canRunPatch}
                    onClick={() => activeProject && handleRunGenerate(activeProject, 'patch')}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    局部修改（快）
                  </button>
                  <button
                    type="button"
                    disabled={!activeProject}
                    onClick={() => activeProject && handleRunGenerate(activeProject, 'regenerate')}
                    title="切换目标平台、UI 视觉风格或大幅重构时使用"
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    整页重绘
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!activeProject}
                  onClick={() => activeProject && handleRunGenerate(activeProject, 'generate')}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:opacity-50"
                >
                  <Wand2 className="h-4 w-4" />
                  生成初版原型与 PRD
                </button>
              )}
            </div>
              </>
            )}
          </div>
        </aside>
      )}

      {canReview && candidate && activeProject && (
        <GenerationReview key={candidate.repaired ? 'repaired' : 'initial'} project={activeProject} candidate={candidate}
          onRepair={async (issues, signal) => {
            const res = await fetch('/api/llm/generate', {
              method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                projectId: activeProject.id, baseUpdatedAt: candidate.baseUpdatedAt, llmConfig,
                repair: { candidate, issues },
              }),
            });
            const data = await res.json() as { candidate?: GenerationCandidate; error?: string };
            if (!res.ok || !data.candidate) throw new Error(data.error || '修复失败，已保留原候选。');
            if (!signal.aborted) setCandidate(data.candidate);
          }}
          onAccept={handleAccept} onDiscard={() => setCandidate(null)} />
      )}
      {/* 弹窗 */}
      {showSettings && (
        <SettingsModal
          initialConfig={llmConfig}
          onSave={async (next) => {
            saveLlmConfig(next);
            setLlmConfig(next);
            try {
              const res = await fetch('/api/llm/config', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ config: next }),
              });
              if (!res.ok) throw new Error('写入本地磁盘失败');
              showToast('success', `模型设置已持久化到本地磁盘（${next.model}）`);
            } catch (err) {
              showToast(
                'info',
                `已暂存当前浏览器，但磁盘持久化失败：${err instanceof Error ? err.message : '未知错误'}`
              );
            }
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showNewProject && (
        <NewProjectModal
          llmReady={llmReady}
          onCreate={handleCreateProject}
          onOpenSettings={() => {
            setShowNewProject(false);
            setShowSettings(true);
          }}
          onClose={() => setShowNewProject(false)}
        />
      )}

      {pickedElement && activeProject && (
        <AnnotationPopoverModal
          picked={pickedElement}
          nextIndex={activeProject.annotations.reduce((max, a) => Math.max(max, a.index), 0) + 1}
          onConfirm={handleAddAnnotation}
          onCancel={() => setPickedElement(null)}
        />
      )}
    </div>
  );
}
