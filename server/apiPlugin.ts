import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Connect, Plugin } from 'vite';
import { acceptCandidate, repairCandidate, RevisionConflict } from './review.ts';
import type { GenerationCandidate, DetectedDomModule, LlmConfig, PrdProject, PrdProjectSummary, TargetPlatformId } from '../src/types.ts';
import { DEFAULT_TARGET_PLATFORM_ID, formatPlatformSpec } from '../src/utils/platformPresets.ts';
import { checkHandoffFiles, handoffFiles } from './handoffFiles.ts';
import { buildFullPrdMarkdown, withProjectVersion } from '../src/utils/prdExport.ts';
import { DEFAULT_UI_STYLE_PRESET_ID, formatUiStyleSpec } from '../src/utils/uiStylePresets.ts';
import {
  auditMissingModulesWithLlm,
  fetchAvailableModels,
  generateWithLlm,
  mergeTokenUsage,
  reviewHandoffWithLlm,
  testLlmConnection,
} from './llmClient.ts';
import { createSampleProject, createStarterPrdMarkdown, createStarterPrototypeHtml } from './sampleProject.ts';
import {
  PROJECT_ID_RE,
  enqueueProjectOp,
  getWorkspaceRoot,
  isAllowedLocalHost,
  readLocalLlmConfig,
  resolveProjectDir,
  slugifyProjectName,
  writeFileAtomic,
  writeLocalLlmConfig,
} from './workspaceStore.ts';

const MAX_BODY_BYTES = 4 * 1024 * 1024;

async function persistProject(project: PrdProject, expected?: string): Promise<PrdProject> {
  return enqueueProjectOp(project.id, async () => {
    if (expected !== undefined) {
      const latest = await readProjectFromDisk(project.id);
      if (latest.updatedAt !== expected) throw new RevisionConflict();
      project.updatedAt = new Date(Math.max(Date.now(), Date.parse(expected) + 1)).toISOString();
    }
    const dir = resolveProjectDir(project.id);
    await fs.mkdir(dir, { recursive: true });

    const { workspacePath: _ignored, ...cleanProject } = project;
    await Promise.all([
      writeFileAtomic(path.join(dir, 'project.json'), JSON.stringify(cleanProject, null, 2)),
      ...handoffFiles(cleanProject).map(({ name, content }) => writeFileAtomic(path.join(dir, name), content)),
    ]);

    return {
      ...cleanProject,
      workspacePath: dir,
    };
  });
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

  // 若旧版预置示例尚未被用户迭代修改（仍为 v1 且缺少 modules），平滑刷新示例定义
  try {
    const sample = await readProjectFromDisk('sample-agentops-console');
    if (sample.currentVersion === 1 && !sample.modules?.length) {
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

function attachPrdStudioMiddlewares(middlewares: Connect.Server): void {
  middlewares.use('/vendor/tailwind-browser.js', async (_req, res, next) => {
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

  middlewares.use('/api', async (req, res, next) => {
    if (!isAllowedLocalHost(req.headers.host)) {
      sendJson(res, 403, { error: '禁止非本机 Host 访问本地工作台接口。' });
      return;
    }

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

          if (method === 'GET' && urlPath === '/llm/config') {
            const config = await readLocalLlmConfig();
            sendJson(res, 200, { config });
            return;
          }

          if (method === 'PUT' && urlPath === '/llm/config') {
            const body = await readJsonBody<{ config?: Partial<LlmConfig> }>(req);
            const raw = body.config;
            if (
              !raw ||
              (raw.provider !== 'gemini' && raw.provider !== 'openai-compatible') ||
              typeof raw.model !== 'string'
            ) {
              sendJson(res, 400, { error: '非法的模型配置参数。' });
              return;
            }
            const saved = await writeLocalLlmConfig({
              presetId: typeof raw.presetId === 'string' ? raw.presetId : 'custom',
              provider: raw.provider,
              baseUrl: typeof raw.baseUrl === 'string' ? raw.baseUrl : '',
              apiKey: typeof raw.apiKey === 'string' ? raw.apiKey : '',
              model: raw.model,
            });
            sendJson(res, 200, { ok: true, config: saved });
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

          if (method === 'POST' && urlPath === '/llm/review-handoff') {
            if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json' ||
                (req.headers.origin && req.headers.origin !== `http://${req.headers.host}` &&
                 req.headers.origin !== `https://${req.headers.host}`)) {
              sendJson(res, 403, { error: '请从本地工作台发起核对。' });
              return;
            }
            const body = await readJsonBody<{ projectId?: string; updatedAt?: string; llmConfig?: LlmConfig }>(req);
            if (!body.projectId || !body.llmConfig || !body.updatedAt) {
              sendJson(res, 400, { error: '缺少项目、保存时间或模型配置。' });
              return;
            }
            const project = await readProjectFromDisk(body.projectId);
            if (project.updatedAt !== body.updatedAt) throw new RevisionConflict();
            if (res.destroyed) return;
            const controller = new AbortController();
            res.once('close', () => controller.abort());
            const result = await reviewHandoffWithLlm(
              body.llmConfig, buildFullPrdMarkdown(project), project.prototypeHtml, controller.signal
            );
            if ((await readProjectFromDisk(body.projectId)).updatedAt !== project.updatedAt) throw new RevisionConflict();
            sendJson(res, 200, result);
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
            const auditResult = await auditMissingModulesWithLlm({
              projectName: project.name,
              currentPrdMarkdown: project.prdMarkdown,
              currentPrototypeHtml: project.prototypeHtml,
              existingModules: project.modules ?? [],
              missingDomModules: body.missingDomModules,
              llmConfig: body.llmConfig,
            });

            const updatedProject: PrdProject = {
              ...project,
              updatedAt: new Date().toISOString(),
              modules: [...(project.modules ?? []), ...auditResult.modules],
              totalTokenUsage: mergeTokenUsage(project.totalTokenUsage, auditResult.tokenUsage),
            };
            const saved = await persistProject(updatedProject, project.updatedAt);
            sendJson(res, 200, {
              project: saved,
              addedCount: auditResult.modules.length,
              tokenUsage: auditResult.tokenUsage,
            });
            return;
          }

          if (method === 'POST' && urlPath === '/llm/generate') {
            const body = await readJsonBody<{
              projectId?: string;
              baseUpdatedAt?: string;
              mode?: 'generate' | 'regenerate' | 'patch';
              extraInstruction?: string;
              targetAnnotationIds?: string[];
              planFirst?: boolean;
              repair?: { candidate: GenerationCandidate; issues: string[] };
              targetModuleId?: string;
              targetPlatform?: TargetPlatformId;
              uiStylePresetId?: string;
              uiStyleCustom?: string;
              syncPrd?: boolean;
              llmConfig?: LlmConfig;
            }>(req);

            if (!body.projectId || !body.llmConfig) {
              sendJson(res, 400, { error: '缺少 projectId 或 llmConfig。' });
              return;
            }

            const project = await readProjectFromDisk(body.projectId);
            if (body.baseUpdatedAt !== project.updatedAt) throw new RevisionConflict();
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

            const controller = new AbortController();
            const onResClose = () => {
              if (!res.writableEnded) {
                controller.abort();
              }
            };
            res.on('close', onResClose);

            const syncPrd = mode === 'patch' ? body.syncPrd !== false : true;
            let generated;
            try {
              if (body.repair) {
                const { candidate, issues } = body.repair;
                const repaired = await repairCandidate(project, candidate, issues, body.llmConfig, controller.signal);
                sendJson(res, 200, { candidate: repaired });
                return;
              }
              generated = await generateWithLlm({
                mode,
                planFirst: body.planFirst === true,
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
                syncPrd,
                llmConfig: body.llmConfig,
                signal: controller.signal,
              });
            } finally {
              res.off('close', onResClose);
            }

            const nextVersion = project.currentVersion + 1;
            const now = new Date().toISOString();

            const defaultPromptUsed =
              mode === 'generate'
                ? project.initialPrompt
                : targetModule
                  ? `按模块说明局部重绘（${targetModule.id} ${targetModule.name}）`
                  : targetAnnotations.length === 1
                    ? `${generated.appliedMode === 'patch' ? '局部重绘' : '重绘'}（标注 #${targetAnnotations[0].index}）`
                    : `依据 ${targetAnnotations.length} 条标注${generated.appliedMode === 'patch' ? '局部重绘' : '整页重绘'}`;

            const candidate: GenerationCandidate = {
              projectId: project.id,
              baseUpdatedAt: project.updatedAt,
              targetPlatform: nextPlatform,
              uiStylePresetId: nextStylePresetId,
              uiStyleCustom: nextStyleCustom,
              targetIds: mode === 'generate' ? [] : targetAnnotations.map((a) => a.id),
              patchWarning: generated.patchWarning,
              plan: generated.plan,
              snapshot: {
                version: nextVersion,
                createdAt: now,
                summary: generated.summary,
                promptUsed: body.extraInstruction?.trim() || defaultPromptUsed,
                prdMarkdown: syncPrd ? withProjectVersion(generated.prdMarkdown, nextVersion) : generated.prdMarkdown,
                prototypeHtml: generated.prototypeHtml,
                modules: generated.modules ?? project.modules,
                tokenUsage: generated.tokenUsage,
                contextSliced: generated.contextSliced,
                syncPrd,
              },
            };
            sendJson(res, 200, { candidate });
            return;
          }

          if (method === 'POST' && urlPath === '/system/shutdown') {
            sendJson(res, 200, { ok: true });
            setTimeout(() => {
              process.exit(0);
            }, 200);
            return;
          }

          const openFolderMatch = urlPath.match(/^\/projects\/([^/]+)\/open-folder$/);
          if (method === 'POST' && openFolderMatch) {
            const projectId = decodeURIComponent(openFolderMatch[1]);
            const dir = resolveProjectDir(projectId);
            await fs.mkdir(dir, { recursive: true });
            const cmd =
              process.platform === 'win32'
                ? 'explorer.exe'
                : process.platform === 'darwin'
                  ? 'open'
                  : 'xdg-open';
            const child = spawn(cmd, [dir], { detached: true, stdio: 'ignore' });
            child.unref();
            sendJson(res, 200, { ok: true, path: dir });
            return;
          }

          const checkMatch = urlPath.match(/^\/projects\/([^/]+)\/handoff$/);
          if (method === 'GET' && checkMatch) {
            const projectId = decodeURIComponent(checkMatch[1]);
            const result = await enqueueProjectOp(projectId, async () => {
              const project = await readProjectFromDisk(projectId);
              const files = await checkHandoffFiles(resolveProjectDir(projectId), project);
              return { updatedAt: project.updatedAt, files };
            });
            res.setHeader('Cache-Control', 'no-store');
            sendJson(res, 200, result);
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
              const body = await readJsonBody<{
                updatedAt: string;
                changes?: Pick<Partial<PrdProject>, 'annotations' | 'modules' | 'prdMarkdown' | 'prototypeHtml'>;
                candidate?: GenerationCandidate;
                confirmedIds?: string[];
              }>(req);
              if (!body.updatedAt || body.updatedAt !== existing.updatedAt) throw new RevisionConflict();
              const updated = body.candidate
                ? acceptCandidate(existing, body.candidate, body.confirmedIds ?? [])
                : { ...existing };
              if (!body.candidate) {
                const changes = body.changes;
                if (!changes) throw new Error('缺少项目变更，请刷新页面后重试');
                if (changes.annotations) updated.annotations = changes.annotations;
                if (changes.modules) updated.modules = changes.modules;
                if (typeof changes.prdMarkdown === 'string') updated.prdMarkdown = changes.prdMarkdown;
                if (typeof changes.prototypeHtml === 'string') updated.prototypeHtml = changes.prototypeHtml;
              }
              const saved = await persistProject(updated, existing.updatedAt);
              sendJson(res, 200, { project: saved });
              return;
            }

            if (method === 'DELETE') {
              await enqueueProjectOp(projectId, async () => {
                const dir = resolveProjectDir(projectId);
                await fs.rm(dir, { recursive: true, force: true });
              });
              sendJson(res, 200, { ok: true });
              return;
            }
          }

          next();
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') {
            if (!res.writableEnded) {
              res.statusCode = 499;
              res.end();
            }
            return;
          }
          if (err instanceof RevisionConflict) {
            sendJson(res, 409, { error: err.message });
            return;
          }
          const message = err instanceof Error ? err.message : '本地接口处理异常';
          console.error('[PRD Studio API Error]', method, urlPath, message);
          sendJson(res, 500, { error: message });
        }
      });
}

export function prdStudioApiPlugin(): Plugin {
  return {
    name: 'prd-studio-local-api',
    configureServer(server) {
      attachPrdStudioMiddlewares(server.middlewares);
    },
    configurePreviewServer(server) {
      attachPrdStudioMiddlewares(server.middlewares);
    },
  };
}
