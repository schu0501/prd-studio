import type { GenerationCandidate, PrdProject } from '../src/types';
import { mergeTokenUsage } from './llmClient.ts';

export class RevisionConflict extends Error {
  constructor() {
    super('项目内容已变化，请保留草稿并重新打开项目后再试。');
  }
}

export function acceptCandidate(
  project: PrdProject,
  candidate: GenerationCandidate,
  confirmedIds: string[]
): PrdProject {
  const { snapshot, targetIds, targetPlatform, uiStylePresetId, uiStyleCustom } = candidate;
  if (candidate.projectId !== project.id || candidate.baseUpdatedAt !== project.updatedAt ||
      snapshot.version !== project.currentVersion + 1) throw new RevisionConflict();
  if (!snapshot.prototypeHtml?.trim() || typeof snapshot.prdMarkdown !== 'string') {
    throw new Error('候选版本内容不完整');
  }
  const confirmed = new Set(confirmedIds.filter((id) => targetIds.includes(id)));
  return {
    ...project,
    targetPlatform,
    uiStylePresetId,
    uiStyleCustom,
    currentVersion: snapshot.version,
    prototypeHtml: snapshot.prototypeHtml,
    prdMarkdown: snapshot.prdMarkdown,
    modules: snapshot.modules ?? project.modules,
    totalTokenUsage: mergeTokenUsage(project.totalTokenUsage, snapshot.tokenUsage),
    annotations: project.annotations.map((item) =>
      item.status === 'open' && confirmed.has(item.id)
        ? { ...item, status: 'applied', appliedInVersion: snapshot.version }
        : item
    ),
    versions: [...project.versions, snapshot],
  };
}
