import fs from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Plugin } from 'vite';
import type { DetectedDomModule, LlmConfig, PrdProject, PrdProjectSummary, TargetPlatformId } from '../src/types';
import { DEFAULT_TARGET_PLATFORM_ID, formatPlatformSpec } from '../src/utils/platformPresets';
import { DEFAULT_UI_STYLE_PRESET_ID, formatUiStyleSpec } from '../src/utils/uiStylePresets';
import { auditMissingModulesWithLlm, fetchAvailableModels, generateWithLlm, testLlmConnection } from './llmClient';
import { createSampleProject, createStarterPrdMarkdown, createStarterPrototypeHtml } from './sampleProject';

const MAX_BODY_BYTES = 4 * 1024 * 1024;
const PROJECT_ID_RE = /^[a-z0-9][a-z0-9-_]{0,63}$/;

function getWorkspaceRoot(): string {
  return path.resolve(process.cwd(), 'workspace');
}

function resolveProjectDir(projectId: string): string {
  if (!PROJECT_ID_RE.test(projectId)) {
    throw new Error('非法的项目 ID。');
  }
  const root = getWorkspaceRoot();
  const target = path.resolve(root, projectId);
  if (!target.startsWith(root + path.sep)) {
    throw new Error('非法的项目路径。');
  }
  return target;
}

function slugifyProjectName(name: string): string {
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const stamp = Date.now().toString(36);
  return ascii ? `${ascii}-${stamp}` : `prd-${stamp}`;
}

function buildDiskPrdMarkdown(project: PrdProject): string {
  const sections: string[] = [project.prdMarkdown.trimEnd()];

  const modules = project.modules ?? [];
  if (modules.length > 0) {
    const categoryLabel: Record<string, string> = {
      main: '常驻主模块',
      tab: '切换子页（Tab）',
      overlay: '弹窗与抽屉',
    };
    const moduleBlocks = modules.map(
      (m) =>
        `### ${m.id} · ${m.name}（${categoryLabel[m.category] || m.category}）\n- **区域选择器**：\`${m.selector}\`\n- **职责与入口**：${m.summary || '待补充'}\n- **交互与校验**：${m.interactions || '待补充'}\n- **权限与四态**：${m.permissionsAndStates || '待补充'}\n- **数据与接口**：${m.dataAndApis || '待补充'}`
    );
    sections.push(`## 分模块详细说明（PRD Studio 自动同步）\n\n${moduleBlocks.join('\n\n')}`);
  }

  const openAnnotations = project.annotations.filter((a) => a.status === 'open');
  if (openAnnotations.length > 0) {
    const lines = openAnnotations.map(
      (a) =>
        `- **#${a.index} [${a.priority === 'must' ? '必须' : '建议'} / ${a.intent}]** 目标 \`${a.selector}\`（${a.elementText || a.tagName}）：${a.comment}`
    );
    sections.push(`## 附录：当前画布待处理标注（PRD Studio 自动同步）\n\n${lines.join('\n')}`);
  }

  return `${sections.join('\n\n---\n\n')}\n`;
}

async function persistProject(project: PrdProject): Promise<PrdProject> {
  const dir = resolveProjectDir(project.id);
  await fs.mkdir(dir, { recursive: true });

  const { workspacePath: _ignored, ...cleanProject } = project;
  await Promise.all([
    fs.writeFile(path.join(dir, 'project.json'), JSON.stringify(cleanProject, null, 2), 'utf8'),
    fs.writeFile(path.join(dir, 'PRD.md'), buildDiskPrdMarkdown(cleanProject), 'utf8'),
    fs.writeFile(path.join(dir, 'prototype.html'), cleanProject.prototypeHtml, 'utf8'),
    fs.writeFile(path.join(dir, 'annotations.json'), JSON.stringify(cleanProject.annotations, null, 2), 'utf8'),
    fs.writeFile(path.join(dir, 'modules.json'), JSON.stringify(cleanProject.modules ?? [], null, 2), 'utf8'),
  ]);

  return {
    ...cleanProject,
    workspacePath: dir,
  };
}

async function ensureSeedProject(): Promise<void> {
  const root = getWorkspaceRoot();
  await fs.mkdir(root, { recursive: true });
  const entries = await fs.readdir(root, { withFileTypes: true });
  const hasAnyDir = entries.some((e) => e.isDirectory() && PROJECT_ID_RE.test(e.name));
  if (!hasAnyDir) {
    await persistProject(createSampleProject());
    return;
  }

  // 若旧版示例尚未被用户迭代修改（仍为 v1 且包含旧亮色背景或缺少 modules），平滑升级为带模块说明的暗黑示例
  try {
    const sample = await readProjectFromDisk('sample-risk-console');
    if (
      sample.currentVersion === 1 &&
      (sample.prototypeHtml.includes('bg-slate-50 text-slate-900') || !sample.modules?.length)
    ) {
      await persistProject(createSampleProject());
    }
  } catch {
    // 用户已删除示例项目时忽略
  }
}

async function readProjectFromDisk(projectId: string): Promise<PrdProject> {
  const dir = resolveProjectDir(projectId);
  const raw = await fs.readFile(path.join(dir, 'project.json'), 'utf8');
  const parsed = JSON.parse(raw) as PrdProject;
  return {
    ...parsed,
    workspacePath: dir,
  };
}

async function listProjects(): Promise<{ workspaceRoot: string; projects: PrdProjectSummary[] }> {
  await ensureSeedProject();
  const root = getWorkspaceRoot();
  const entries = await fs.readdir(root, { withFileTypes: true });
  const summaries: PrdProjectSummary[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || !PROJECT_ID_RE.test(entry.name)) {
      continue;
    }
    try {
      const project = await readProjectFromDisk(entry.name);
      summaries.push({
        id: project.id,
        name: project.name,
        initialPrompt: project.initialPrompt,
        currentVersion: project.currentVersion,
        updatedAt: project.updatedAt,
        openAnnotationCount: project.annotations.filter((a) => a.status === 'open').length,
        totalAnnotationCount: project.annotations.length,
        workspacePath: resolveProjectDir(entry.name),
      });
    } catch {
      // 跳过不完整或损坏目录
    }
  }

  summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return { workspaceRoot: root, projects: summaries };
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

async function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  let total = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      throw new Error('请求体超过 4MB 限制。');
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    return {} as T;
  }
  return JSON.parse(raw) as T;
}

let cachedTailwindBrowserJs: string | null = null;

export function prdStudioApiPlugin(): Plugin {
  return {
    name: 'prd-studio-local-api',
    configureServer(server) {
      server.middlewares.use('/vendor/tailwind-browser.js', async (_req, res, next) => {
        try {
          if (!cachedTailwindBrowserJs) {
            const twPath = path.resolve(
              process.cwd(),
              'node_modules/@tailwindcss/browser/dist/index.global.js'
            );
            cachedTailwindBrowserJs = await fs.readFile(twPath, 'utf8');
          }
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Cache-Control', 'public, max-age=3600');
          res.end(cachedTailwindBrowserJs);
        } catch (err) {
          next(err);
        }
      });

      server.middlewares.use('/api', async (req, res, next) => {
        const method = req.method || 'GET';
        const urlPath = (req.url || '/').split('?')[0];

        try {
          if (method === 'GET' && urlPath === '/projects') {
            const list = await listProjects();
            sendJson(res, 200, list);
            return;
          }

          if (method === 'POST' && urlPath === '/projects') {
            const body = await readJsonBody<{
              name?: string;
              initialPrompt?: string;
              targetPlatform?: TargetPlatformId;
              uiStylePresetId?: string;
              uiStyleCustom?: string;
            }>(req);
            const name = (body.name || '').trim();
            if (!name) {
              sendJson(res, 400, { error: '项目名称不能为空。' });
              return;
            }
            const initialPrompt = (body.initialPrompt || '').trim();
            const targetPlatform = body.targetPlatform || DEFAULT_TARGET_PLATFORM_ID;
            const uiStylePresetId = body.uiStylePresetId || DEFAULT_UI_STYLE_PRESET_ID;
            const uiStyleCustom = (body.uiStyleCustom || '').trim();
            const id = slugifyProjectName(name);
            const now = new Date().toISOString();
            const prdMarkdown = createStarterPrdMarkdown(name, initialPrompt);
            const prototypeHtml = createStarterPrototypeHtml(name, initialPrompt);

            const project: PrdProject = {
              id,
              name,
              initialPrompt,
              targetPlatform,
              uiStylePresetId,
              uiStyleCustom,
              currentVersion: 1,
              updatedAt: now,
              prdMarkdown,
              prototypeHtml,
              annotations: [],
              versions: [
                {
                  version: 1,
                  createdAt: now,
                  summary: '初始化空白起步项目。',
                  promptUsed: initialPrompt || '初始化',
                  prdMarkdown,
                  prototypeHtml,
                },
              ],
            };

            const saved = await persistProject(project);
            sendJson(res, 201, { project: saved });
            return;
          }

          if (method === 'POST' && urlPath === '/llm/test') {
            const body = await readJsonBody<{ llmConfig?: LlmConfig }>(req);
            if (!body.llmConfig) {
              sendJson(res, 400, { error: '缺少 llmConfig 参数。' });
              return;
            }
            const result = await testLlmConnection(body.llmConfig);
            sendJson(res, 200, result);
            return;
          }

          if (method === 'POST' && urlPath === '/llm/models') {
            const body = await readJsonBody<{ llmConfig?: LlmConfig }>(req);
            if (!body.llmConfig) {
              sendJson(res, 400, { error: '缺少 llmConfig 参数。' });
              return;
            }
            const models = await fetchAvailableModels(body.llmConfig);
            sendJson(res, 200, { models });
            return;
          }

          if (method === 'POST' && urlPath === '/llm/audit-modules') {
            const body = await readJsonBody<{
              projectId?: string;
              missingDomModules?: DetectedDomModule[];
              llmConfig?: LlmConfig;
            }>(req);

            if (!body.projectId || !body.llmConfig || !Array.isArray(body.missingDomModules)) {
              sendJson(res, 400, { error: '缺少 projectId、missingDomModules 或 llmConfig。' });
              return;
            }

            const project = await readProjectFromDisk(body.projectId);
            const addedModules = await auditMissingModulesWithLlm({
              projectName: project.name,
              currentPrototypeHtml: project.prototypeHtml,
              existingModules: project.modules ?? [],
              missingDomModules: body.missingDomModules,
              llmConfig: body.llmConfig,
            });

            const updatedProject: PrdProject = {
              ...project,
              updatedAt: new Date().toISOString(),
              modules: [...(project.modules ?? []), ...addedModules],
            };
            const saved = await persistProject(updatedProject);
            sendJson(res, 200, { project: saved, addedCount: addedModules.length });
            return;
          }

          if (method === 'POST' && urlPath === '/llm/generate') {
            const body = await readJsonBody<{
              projectId?: string;
              mode?: 'generate' | 'regenerate' | 'patch';
              extraInstruction?: string;
              targetAnnotationIds?: string[];
              targetModuleId?: string;
              targetPlatform?: TargetPlatformId;
              uiStylePresetId?: string;
              uiStyleCustom?: string;
              llmConfig?: LlmConfig;
            }>(req);

            if (!body.projectId || !body.llmConfig) {
              sendJson(res, 400, { error: '缺少 projectId 或 llmConfig。' });
              return;
            }

            const project = await readProjectFromDisk(body.projectId);
            const allOpenAnnotations = project.annotations.filter((a) => a.status === 'open');
            const targetIdSet =
              Array.isArray(body.targetAnnotationIds) && body.targetAnnotationIds.length > 0
                ? new Set(body.targetAnnotationIds)
                : null;
            const targetAnnotations = targetIdSet
              ? allOpenAnnotations.filter((a) => targetIdSet.has(a.id))
              : body.targetModuleId
                ? []
                : allOpenAnnotations;
            const targetModule = body.targetModuleId
              ? (project.modules ?? []).find((m) => m.id === body.targetModuleId)
              : undefined;

            const mode = body.mode || (targetAnnotations.length > 0 || targetModule ? 'patch' : 'generate');
            const nextPlatform = body.targetPlatform ?? project.targetPlatform ?? DEFAULT_TARGET_PLATFORM_ID;
            const nextStylePresetId = body.uiStylePresetId ?? project.uiStylePresetId ?? DEFAULT_UI_STYLE_PRESET_ID;
            const nextStyleCustom = body.uiStyleCustom ?? project.uiStyleCustom ?? '';
            const platformSpec = formatPlatformSpec(nextPlatform);
            const uiStyleSpec = formatUiStyleSpec(nextStylePresetId, nextStyleCustom);

            const generated = await generateWithLlm({
              mode,
              projectName: project.name,
              initialPrompt: project.initialPrompt,
              platformSpec,
              uiStyleSpec,
              extraInstruction: body.extraInstruction,
              currentPrdMarkdown: project.prdMarkdown,
              currentPrototypeHtml: project.prototypeHtml,
              currentModules: project.modules,
              targetModule,
              openAnnotations: targetAnnotations,
              llmConfig: body.llmConfig,
            });

            const nextVersion = project.currentVersion + 1;
            const now = new Date().toISOString();
            const appliedIdSet = new Set(targetAnnotations.map((a) => a.id));

            const defaultPromptUsed =
              mode === 'generate'
                ? project.initialPrompt
                : targetModule
                  ? `按模块说明局部重绘（${targetModule.id} ${targetModule.name}）`
                  : targetAnnotations.length === 1
                    ? `${generated.appliedMode === 'patch' ? '局部重绘' : '重绘'}（标注 #${targetAnnotations[0].index}）`
                    : `依据 ${targetAnnotations.length} 条标注${generated.appliedMode === 'patch' ? '局部重绘' : '整页重绘'}`;

            const updatedProject: PrdProject = {
              ...project,
              targetPlatform: nextPlatform,
              uiStylePresetId: nextStylePresetId,
              uiStyleCustom: nextStyleCustom,
              currentVersion: nextVersion,
              updatedAt: now,
              prdMarkdown: generated.prdMarkdown,
              prototypeHtml: generated.prototypeHtml,
              modules: generated.modules ?? project.modules,
              annotations: project.annotations.map((a) =>
                appliedIdSet.has(a.id) && (mode === 'patch' || mode === 'regenerate')
                  ? { ...a, status: 'applied', appliedInVersion: nextVersion }
                  : a
              ),
              versions: [
                ...project.versions,
                {
                  version: nextVersion,
                  createdAt: now,
                  summary: generated.summary,
                  promptUsed: body.extraInstruction?.trim() || defaultPromptUsed,
                  prdMarkdown: generated.prdMarkdown,
                  prototypeHtml: generated.prototypeHtml,
                  modules: generated.modules ?? project.modules,
                },
              ],
            };

            const saved = await persistProject(updatedProject);
            sendJson(res, 200, {
              project: saved,
              summary: generated.summary,
              appliedMode: generated.appliedMode,
            });
            return;
          }

          const projectMatch = urlPath.match(/^\/projects\/([^/]+)$/);
          if (projectMatch) {
            const projectId = decodeURIComponent(projectMatch[1]);

            if (method === 'GET') {
              const project = await readProjectFromDisk(projectId);
              sendJson(res, 200, { project });
              return;
            }

            if (method === 'PUT') {
              const existing = await readProjectFromDisk(projectId);
              const body = await readJsonBody<Partial<PrdProject>>(req);
              const updated: PrdProject = {
                ...existing,
                ...body,
                id: existing.id,
                updatedAt: new Date().toISOString(),
              };
              const saved = await persistProject(updated);
              sendJson(res, 200, { project: saved });
              return;
            }

            if (method === 'DELETE') {
              const dir = resolveProjectDir(projectId);
              await fs.rm(dir, { recursive: true, force: true });
              sendJson(res, 200, { ok: true });
              return;
            }
          }

          next();
        } catch (err) {
          const message = err instanceof Error ? err.message : '本地接口处理异常';
          console.error('[PRD Studio API Error]', method, urlPath, message);
          sendJson(res, 500, { error: message });
        }
      });
    },
  };
}
