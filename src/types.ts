export type ProviderType = 'openai-compatible' | 'gemini';

export interface LlmConfig {
  presetId: string;
  provider: ProviderType;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export type AnnotationIntent = 'interaction' | 'style' | 'business-rule' | 'bug';

export type AnnotationPriority = 'must' | 'nice';

export interface AnnotationItem {
  id: string;
  index: number;
  selector: string;
  tagName: string;
  elementText: string;
  htmlSnippet?: string;
  xPct: number;
  yPct: number;
  comment: string;
  intent: AnnotationIntent;
  priority: AnnotationPriority;
  moduleId?: string;
  moduleName?: string;
  status: 'open' | 'applied';
  appliedInVersion?: number;
  createdAt: string;
}

export type TargetPlatformId = 'web' | 'mobile-app' | 'miniprogram' | 'desktop-win' | 'desktop-mac';

export type ModuleCategory = 'main' | 'tab' | 'overlay';

export interface ModuleSpec {
  id: string;
  name: string;
  category: ModuleCategory;
  selector: string;
  summary: string;
  interactions: string;
  permissionsAndStates: string;
  dataAndApis: string;
}

export interface DetectedDomModule {
  key: string;
  prdModuleId?: string;
  selector: string;
  tagName: string;
  label: string;
  category: ModuleCategory;
  isHidden: boolean;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  thoughtTokens?: number;
  totalTokens: number;
}

export interface VersionSnapshot {
  version: number;
  createdAt: string;
  summary: string;
  promptUsed: string;
  prdMarkdown: string;
  prototypeHtml: string;
  modules?: ModuleSpec[];
  tokenUsage?: TokenUsage;
  contextSliced?: boolean;
  syncPrd?: boolean;
}

export interface PrdProject {
  id: string;
  name: string;
  initialPrompt: string;
  targetPlatform?: TargetPlatformId;
  uiStylePresetId?: string;
  uiStyleCustom?: string;
  currentVersion: number;
  updatedAt: string;
  workspacePath?: string;
  prdMarkdown: string;
  prototypeHtml: string;
  annotations: AnnotationItem[];
  modules?: ModuleSpec[];
  totalTokenUsage?: TokenUsage;
  versions: VersionSnapshot[];
}

export interface PrdProjectSummary {
  id: string;
  name: string;
  initialPrompt: string;
  currentVersion: number;
  updatedAt: string;
  openAnnotationCount: number;
  totalAnnotationCount: number;
  workspacePath: string;
}

export interface HandoffFileCheck {
  name: 'PRD.md' | 'prototype.html' | 'modules.json' | 'annotations.json';
  status: 'ok' | 'missing' | 'changed' | 'unreadable';
}

export interface HandoffFinding {
  prd: string;
  html: string;
  question: string;
  quotesMatched: boolean;
}

export interface GenerationCandidate {
  plan?: string;
  repaired?: boolean;
  projectId: string;
  baseUpdatedAt: string;
  snapshot: VersionSnapshot;
  targetIds: string[];
  patchWarning?: string;
  targetPlatform: TargetPlatformId;
  uiStylePresetId: string;
  uiStyleCustom: string;
}
