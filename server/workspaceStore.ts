import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { LlmConfig } from '../src/types';

export const PROJECT_ID_RE = /^[a-z0-9][a-z0-9-_]{0,63}$/;

export function getWorkspaceRoot(cwd = process.cwd()): string {
  return path.resolve(cwd, 'workspace');
}

export function resolveProjectDir(projectId: string, cwd = process.cwd()): string {
  if (!PROJECT_ID_RE.test(projectId)) {
    throw new Error('非法的项目 ID。');
  }
  const root = getWorkspaceRoot(cwd);
  const target = path.resolve(root, projectId);
  if (!target.startsWith(root + path.sep)) {
    throw new Error('非法的项目路径。');
  }
  return target;
}

export function slugifyProjectName(name: string): string {
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const stamp = Date.now().toString(36);
  return ascii ? `${ascii}-${stamp}` : `prd-${stamp}`;
}

export function assertSafeHttpUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('非法的 API Base URL 格式，请检查是否包含 http:// 或 https://。');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('API Base URL 仅支持 http:// 或 https:// 协议。');
  }
  return parsed.toString().replace(/\/$/, '');
}

export function isAllowedLocalHost(hostHeader?: string): boolean {
  if (!hostHeader) return true;
  const trimmed = hostHeader.trim().toLowerCase();
  if (!trimmed) return true;
  const hostWithoutPort = trimmed.startsWith('[')
    ? trimmed.replace(/:\d+$/, '')
    : trimmed.split(':')[0];
  return hostWithoutPort === '127.0.0.1' || hostWithoutPort === 'localhost' || hostWithoutPort === '[::1]';
}

export async function writeFileAtomic(filePath: string, content: string): Promise<void> {
  const tmpPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(tmpPath, content, 'utf8');
    await fs.rename(tmpPath, filePath);
  } catch (err) {
    await fs.rm(tmpPath, { force: true }).catch(() => {});
    throw err;
  }
}

const projectQueues = new Map<string, Promise<unknown>>();

export function enqueueProjectOp<T>(projectId: string, op: () => Promise<T>): Promise<T> {
  const previous = projectQueues.get(projectId) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(op);
  const settled = next.finally(() => {
    if (projectQueues.get(projectId) === settled) {
      projectQueues.delete(projectId);
    }
  });
  projectQueues.set(projectId, settled);
  return settled;
}

export function getLlmConfigPath(cwd = process.cwd()): string {
  return path.join(getWorkspaceRoot(cwd), '.llm-config.json');
}

export async function readLocalLlmConfig(cwd = process.cwd()): Promise<LlmConfig | null> {
  try {
    const raw = await fs.readFile(getLlmConfigPath(cwd), 'utf8');
    const parsed = JSON.parse(raw) as Partial<LlmConfig>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      (parsed.provider !== 'gemini' && parsed.provider !== 'openai-compatible') ||
      typeof parsed.model !== 'string'
    ) {
      return null;
    }
    return {
      presetId: typeof parsed.presetId === 'string' ? parsed.presetId : 'custom',
      provider: parsed.provider,
      baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : '',
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: parsed.model,
    };
  } catch {
    return null;
  }
}

export async function writeLocalLlmConfig(config: LlmConfig, cwd = process.cwd()): Promise<LlmConfig> {
  const normalized: LlmConfig = {
    presetId: String(config.presetId || 'custom'),
    provider: config.provider,
    baseUrl: String(config.baseUrl || ''),
    apiKey: String(config.apiKey || ''),
    model: String(config.model || ''),
  };
  return enqueueProjectOp('__llm_config__', async () => {
    const filePath = getLlmConfigPath(cwd);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await writeFileAtomic(filePath, JSON.stringify(normalized, null, 2));
    return normalized;
  });
}
