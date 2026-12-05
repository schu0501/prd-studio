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
  status: 'open' | 'applied';
  appliedInVersion?: number;
  createdAt: string;
}

export interface VersionSnapshot {
  version: number;
  createdAt: string;
  summary: string;
  promptUsed: string;
  prdMarkdown: string;
  prototypeHtml: string;
}

export type TargetPlatformId = 'web' | 'mobile-app' | 'miniprogram' | 'desktop-win' | 'desktop-mac';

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
