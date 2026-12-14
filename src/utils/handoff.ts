import type { HandoffFileCheck, ModuleSpec, PrdProject } from '../types';
import { MODULE_FALLBACK_SELECTORS } from './iframeBridge.ts';

export interface HandoffCheck {
  title: string;
  summary: string;
  issues: string[];
  target?: 'prd' | 'modules' | 'annotations' | 'prototype';
  pending?: boolean;
  stale?: boolean;
}

const specFields = [
  ['name', '名称'],
  ['summary', '职责与入口'],
  ['interactions', '交互与校验'],
  ['permissionsAndStates', '权限与四态'],
  ['dataAndApis', '数据与接口'],
] as const;

function inspectSpecs(modules: ModuleSpec[], dirtyModuleId: string | null): HandoffCheck {
  const issues: string[] = [];
  for (const spec of modules) {
    const missing = specFields.filter(([key]) => !spec[key]?.trim() || /^待补充|^TBD$/i.test(spec[key].trim()));
    if (missing.length) issues.push(`${spec.id} 待补充${missing.map(([, label]) => label).join('、')}。`);
  }
  const complete = modules.length - issues.length;
  if (dirtyModuleId) issues.push(`${dirtyModuleId} 模块说明尚未保存，交付内容不含本次修改。`);
  if (modules.length === 0) issues.push('尚未编写模块说明。可在模块面板中为原型区域建卡。');
  return { title: '模块说明', summary: `${complete}/${modules.length} 份填写完整`, issues, target: 'modules' };
}

function locate(root: ParentNode, selector: string) {
  if (!selector?.trim()) return { reason: '缺少选择器' };
  try {
    const matches = root.querySelectorAll(selector);
    if (!matches.length) return { reason: '在静态原型中未找到目标' };
    if (matches.length > 1) return { reason: `匹配了 ${matches.length} 个元素，定位不唯一` };
    return { element: matches[0] };
  } catch {
    return { reason: '选择器无效' };
  }
}

function inspectModules(root: ParentNode, specs: ModuleSpec[]): HandoffCheck {
  const issues = new Set<string>();
  const regions = Array.from(root.querySelectorAll('[data-prd-module]'));
  const ids = new Set<string>();
  for (const node of regions) {
    const id = node.getAttribute('data-prd-module')!;
    if (!id.trim()) issues.add('原型中存在空的 data-prd-module，请填写唯一 ID。');
    else if (ids.has(id)) issues.add(`原型中模块 ID ${id} 重复。`);
    ids.add(id);
  }

  const covered = new Set<Element>();
  const specIds = new Set<string>();
  for (const spec of specs) {
    if (!spec.id?.trim()) issues.add('模块说明缺少 ID。');
    else if (specIds.has(spec.id)) issues.add(`模块说明中 ID ${spec.id} 重复。`);
    specIds.add(spec.id);
    const { element, reason } = locate(root, spec.selector);
    if (!element) {
      issues.add(`${spec.id}「${spec.name}」${reason}（${spec.selector}）。`);
      continue;
    }
    const id = element.getAttribute('data-prd-module');
    if ((id && id !== spec.id) || (!id && ids.has(spec.id))) {
      issues.add(`${spec.id} 的选择器 ${spec.selector} 未指向同名模块。`);
      continue;
    }
    if (covered.has(element)) issues.add(`多份说明指向同一区域（${spec.selector}）。`);
    if (!id && !regions.includes(element)) regions.push(element);
    covered.add(element);
  }

  // 与画布扫描使用相同的候选区域，跳过已覆盖的父、子容器。
  for (const node of root.querySelectorAll(MODULE_FALLBACK_SELECTORS)) {
    if (!regions.some((region) => region.contains(node) || node.contains(region))) regions.push(node);
  }
  for (const node of regions) {
    if (covered.has(node)) continue;
    const id = node.getAttribute('data-prd-module');
    if (id && specIds.has(id)) continue;
    const label = id || node.id || node.querySelector('h1,h2,h3,h4')?.textContent?.trim().slice(0, 36) || node.localName;
    issues.add(`原型区域「${label}」未关联模块说明。`);
  }
  if (!regions.length) issues.add('未识别出可核对的原型区域。请添加 data-prd-module 或模块选择器。');
  const unmatched = specs.length - covered.size;
  const summary = `${covered.size}/${regions.length} 个区域已关联` + (unmatched ? ` · ${unmatched} 份说明待定位` : '');
  return { title: '原型覆盖', summary, issues: [...issues], target: 'modules' };
}

function inspectPins(root: ParentNode, project: PrdProject): HandoffCheck {
  const open = project.annotations.filter((item) => item.status === 'open');
  const must = open.filter((item) => item.priority === 'must').length;
  const issues: string[] = [];
  for (const pin of open) {
    const { element, reason } = locate(root, pin.selector);
    const label = `标注 #${pin.index}（${pin.selector}）`;
    if (!element) issues.push(`${label}${reason}。`);
    else if (pin.moduleId && element.closest('[data-prd-module]')?.getAttribute('data-prd-module') !== pin.moduleId) {
      issues.push(`${label}已不在原模块 ${pin.moduleId} 中。`);
    } else if (pin.tagName && element.localName.toLowerCase() !== pin.tagName.toLowerCase()) {
      issues.push(`${label}的元素类型已由 ${pin.tagName} 变为 ${element.localName}。`);
    }
  }
  const summary = open.length ? `待处理 ${open.length} 条 · 必须 ${must} · 建议 ${open.length - must}` : '没有待处理标注';
  return { title: '画布标注', summary, issues, target: 'annotations' };
}

export function inspectArtifact(
  project: Pick<PrdProject, 'prdMarkdown' | 'prototypeHtml' | 'modules'>,
  root: Document, prdDirty = false, dirtyModuleId: string | null = null
): HandoffCheck[] {
  const issues: string[] = [];
  if (prdDirty) issues.push('草稿尚未保存，本次交付只包含已保存的正文。');
  if (!project.prdMarkdown.replace(/^[ \t]*#+[ \t]+.*$/gm, '').trim()) issues.push('PRD 缺少正文，请补充需求与验收标准。');
  else if (project.prdMarkdown.includes('待通过 AI 生成或手工补充')) issues.push('PRD 仍包含初始模板中的待补充说明。');
  const prd = { title: 'PRD 正文', summary: prdDirty ? '有未保存修改' : '已保存', issues, target: 'prd' } as const;
  const modules = project.modules ?? [];
  const starter = !root.body.childElementCount || project.prototypeHtml.includes('起步空白原型');
  const coverage: HandoffCheck = starter
    ? { title: '原型覆盖', summary: '缺少原型', issues: ['请先生成可交互原型。'], target: 'prototype' }
    : inspectModules(root, modules);
  return [prd, coverage, inspectSpecs(modules, dirtyModuleId)];
}

export function inspectHandoff(project: PrdProject, prdDirty: boolean, root: Document, dirtyModuleId: string | null = null): HandoffCheck[] {
  return [...inspectArtifact(project, root, prdDirty, dirtyModuleId), inspectPins(root, project)];
}

export function inspectFiles(files: HandoffFileCheck[]): HandoffCheck {
  const reasons = { missing: '缺失', changed: '与项目内容不同', unreadable: '无法读取或解析' };
  const issues = files.flatMap(({ name, status }) => status === 'ok' ? [] : [`${name} ${reasons[status]}。`]);
  return { title: '交付文件', summary: `${files.length - issues.length}/${files.length} 份与项目一致`, issues };
}

export function formatHandoffChecks(checks: HandoffCheck[]): string {
  return checks.map((check) => [
    `- ${check.title} · ${check.summary}`,
    ...check.issues.map((issue) => `  - 待核对 · ${issue}`),
  ].join('\n')).join('\n');
}
