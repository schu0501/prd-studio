import type { PrdProject } from '../src/types';

export function createStarterPrototypeHtml(title: string, initialPrompt: string): string {
  const safeTitle = title.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const safePrompt = (initialPrompt || '尚未填写一句话描述，请在右侧输入描述并点击「生成 / 更新原型」。')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen flex items-center justify-center p-6">
  <div class="max-w-xl w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl">
    <div class="inline-flex items-center gap-2 rounded-full bg-indigo-500/15 border border-indigo-500/30 px-3 py-1 text-xs font-semibold text-indigo-300">
      起步空白原型
    </div>
    <h1 class="mt-4 text-2xl font-bold text-slate-100">${safeTitle}</h1>
    <p class="mt-2 text-sm text-slate-400 leading-relaxed">${safePrompt}</p>
    <div class="mt-6 rounded-xl border border-dashed border-slate-700 bg-slate-950/70 p-5 text-xs text-slate-400 space-y-2">
      <p>1. 若已配置模型 API Key，可在右侧面板直接点击「生成 / 更新原型」生成完整多页可交互界面。</p>
      <p>2. 也可开启顶部「标注模式」，直接点击任意界面元素添加 PRD 批注。</p>
    </div>
  </div>
</body>
</html>`;
}

export function createStarterPrdMarkdown(title: string, initialPrompt: string): string {
  return `# ${title} — 产品需求文档（PRD）

## 1. 产品概览
- **项目名称**：${title}
- **一句话描述**：${initialPrompt || '待补充'}
- **当前版本**：v1（初始化）

## 2. 核心角色与权限
| 角色 | 职责 | 关键权限 |
| :--- | :--- | :--- |
| 普通用户 | 日常操作与发起申请 | 查看与提交本人数据 |
| 管理员 | 审核与配置管理 | 全量查看、审批与配置管理 |

## 3. 页面与交互流程
- 待通过 AI 生成或手工补充各页面详细交互与四态（正常态/空态/加载态/错误态）规范。

## 4. 数据模型与接口草案
- 待补充核心实体字段、校验规则与鉴权要求。
`;
}

export function createSampleProject(): PrdProject {
  const now = new Date().toISOString();

  const prdMarkdown = `# AI 模型路由与成本控制台（AgentOps Gateway）— 产品需求文档（PRD）

## 1. 产品概览与目标
- **定位**：面向 AI 研发团队的多模型网关与预算观测台，统一管理 Gemini / Claude / OpenAI / DeepSeek 路由权重、日预算限额与 429 自动降级策略。
- **核心价值**：实时掌控 Token 账单与首字延迟（TTFT），在单模型限流或超预算时自动切至备选模型，保障线上 Agent 稳定运行。
- **当前版本**：v1（预置可交互示例）

## 2. 角色与权限矩阵
| 角色 | 权限范围 | 关键限制 |
| :--- | :--- | :--- |
| 研发成员 | 查看用量指标、路由状态与近期异常日志 | 不可启停生产路由或修改预算上限 |
| 平台管理员 | 全部查看 + 启停模型路由 + 调整预算与 Fallback 规则 | 生产环境变更必须落盘审计日志 |

## 3. 页面地图与核心交互
1. **顶部环境切换（M1）**：支持在「生产环境 / 灰度环境」之间实时切换，状态灯展示当前网关 SLA。
2. **核心观测 KPI（M2）**：展示今日 Token 消耗、今日已用金额（含预算进度条）、首字延迟与活跃路由数。生产环境按全部路由汇总已用金额和已配置预算，灰度环境按 32% 模拟展示。
3. **模型路由控制台（M3 / M4）**：
   - 支持「模型路由与配额」「熔断与降级策略」「近期异常日志」三个 Tab 切换；
   - 支持按模型名称关键词与状态实时过滤；
   - 点击行内开关切换路由状态，更新活跃模型数。停用不抹去已发生的消耗或已配置的预算。
4. **预算与降级弹窗（M5）**：点击任意模型的「调整限额」弹出模态框，校验日预算必须 ≥ \$10，保存后即时更新表格并触发 Toast 提示。

## 4. 数据模型草案（\`ModelRoute\`）
| 字段 | 类型 | 必填 | 说明 |
| :--- | :--- | :---: | :--- |
| \`id\` | string | ✅ | 路由唯一标识，如 \`rt-gemini-pro\` |
| \`model\` | string | ✅ | 模型名称，如 \`gemini-2.5-pro\` |
| \`provider\` | enum | ✅ | \`Google\` / \`Anthropic\` / \`OpenAI\` / \`DeepSeek\` |
| \`weight\` | number | ✅ | 流量分配权重（0–100） |
| \`dailySpend\` | number | ✅ | 今日已消耗金额（USD） |
| \`dailyCap\` | number | ✅ | 日预算上限（USD，≥ 10） |
| \`fallbackModel\` | string | ✅ | 触发限流或超预算时自动切换的备选模型 |
| \`enabled\` | boolean | ✅ | 路由是否启用 |

原型中的 spend、cap、fallback 分别映射到 dailySpend、dailyCap、fallbackModel。

## 5. 核心验收用例
默认以平台管理员身份在生产环境操作。以下用例相互独立，均从初始数据开始。
- AC-M3-01 搜索不存在的模型，出现空状态。清空关键词后恢复列表。
- AC-M5-01 首行原限额为 100。输入 9 并保存，显示最低限额提示，弹窗保持打开，总预算仍为 250。
- AC-M5-02 首行限额改为 10 并保存，弹窗关闭，总预算更新为 160。再次打开时显示 10。
- AC-M5-03 首行输入 20 后取消，再次打开时仍为 100。
`;

  const prototypeHtml = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AgentOps Gateway — AI 模型路由与成本控制台</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-[#F8FAFC] text-slate-900 min-h-screen antialiased selection:bg-indigo-100 selection:text-indigo-900">
  <div class="max-w-6xl mx-auto p-3 space-y-3 sm:p-6 sm:space-y-5">
    <!-- M1: 顶部品牌栏与环境切换 -->
    <header data-prd-module="M1" data-prd-module-name="顶部网关状态与环境切换" data-prd-module-category="main" class="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200/90 rounded-2xl px-6 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div class="flex min-w-0 items-start gap-3 sm:items-center">
        <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white font-bold text-sm shadow-sm shadow-indigo-500/25">
          AO
        </div>
        <div>
          <div class="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
            <h1 class="text-base font-bold tracking-tight text-slate-900">AgentOps Gateway</h1>
            <span class="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <span class="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
              SLA 99.98%
            </span>
            <span class="hidden sm:inline rounded-full bg-indigo-50 border border-indigo-200/80 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700">
              AI 路由与成本示例
            </span>
          </div>
          <p class="mt-1 text-xs text-slate-500">本地模拟数据 · 路由启停与预算调整仅在预览中生效</p>
        </div>
      </div>

      <div id="env-switcher" class="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-1">
        <button data-env="prod" class="env-btn rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-xs transition">生产环境</button>
        <button data-env="staging" class="env-btn rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 transition">灰度环境</button>
      </div>
    </header>

    <!-- M2: 核心 AI 观测 KPI 指标 -->
    <section data-prd-module="M2" data-prd-module-name="核心 AI 用量与预算 KPI" data-prd-module-category="main" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-slate-500">今日 Token 吞吐</span>
          <span class="text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">+14.2%</span>
        </div>
        <div id="kpi-tokens" class="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">48.2M</div>
        <div class="mt-3 flex items-end gap-1 h-5" aria-hidden="true">
          <span class="flex-1 rounded-t bg-indigo-100 h-2"></span>
          <span class="flex-1 rounded-t bg-indigo-100 h-3"></span>
          <span class="flex-1 rounded-t bg-indigo-200 h-2.5"></span>
          <span class="flex-1 rounded-t bg-indigo-200 h-4"></span>
          <span class="flex-1 rounded-t bg-indigo-300 h-3.5"></span>
          <span class="flex-1 rounded-t bg-indigo-400 h-4.5"></span>
          <span class="flex-1 rounded-t bg-indigo-600 h-5"></span>
        </div>
      </div>

      <div class="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-slate-500">今日已用 / 总预算</span>
          <span id="kpi-budget-pct" class="text-[11px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">71%</span>
        </div>
        <div class="mt-2 flex items-baseline gap-1.5">
          <span id="kpi-spend" class="text-2xl font-bold font-mono tabular-nums text-slate-900">$178.4</span>
          <span id="kpi-cap-total" class="text-xs font-mono text-slate-400">/ $250</span>
        </div>
        <div class="mt-3 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
          <div id="kpi-budget-bar" class="h-full rounded-full bg-indigo-600 transition-all duration-300" style="width: 71%"></div>
        </div>
      </div>

      <div class="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-slate-500">P95 首字延迟 (TTFT)</span>
          <span class="text-[11px] font-semibold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">-68ms</span>
        </div>
        <div id="kpi-ttft" class="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">410<span class="text-sm font-normal text-slate-400 ml-0.5">ms</span></div>
        <div class="mt-3 text-[11px] text-slate-500">已开启流式缓存 · 命中率 <span class="font-mono font-semibold text-slate-700">34.8%</span></div>
      </div>

      <div class="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-slate-500">活跃路由 / 自动降级</span>
          <span class="text-[11px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">24h</span>
        </div>
        <div class="mt-2 flex items-baseline gap-2">
          <span id="kpi-active-routes" class="text-2xl font-bold font-mono tabular-nums text-slate-900">3 / 4</span>
          <span class="text-xs text-emerald-600 font-medium">挽回 312 次 429</span>
        </div>
        <div class="mt-3 text-[11px] text-slate-500">平均切换耗时 <span class="font-mono font-semibold text-slate-700">12ms</span> · 零请求丢失</div>
      </div>
    </section>

    <!-- M3: 模型路由列表与工具条 -->
    <section data-prd-module="M3" data-prd-module-name="模型路由配额与筛选列表" data-prd-module-category="main" class="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-3.5">
        <div class="flex items-center gap-1 bg-slate-100/90 border border-slate-200/80 p-1 rounded-xl" id="tab-group">
          <button data-tab="routes" class="tab-btn px-3 py-1.5 text-xs font-semibold rounded-lg bg-white text-slate-900 shadow-xs">模型路由与配额</button>
          <button data-tab="policies" class="tab-btn px-3 py-1.5 text-xs font-medium rounded-lg text-slate-500 hover:text-slate-800">熔断与降级策略</button>
          <button data-tab="logs" class="tab-btn px-3 py-1.5 text-xs font-medium rounded-lg text-slate-500 hover:text-slate-800">近期异常日志</button>
        </div>

        <div id="filter-bar" class="flex flex-wrap items-center gap-2.5">
          <input id="search-input" type="text" placeholder="搜索模型名 / 场景..." class="w-48 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-indigo-500 focus:bg-white transition" />
          <select id="provider-filter" class="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 focus:bg-white transition">
            <option value="all">全部状态</option>
            <option value="enabled">仅运行中</option>
            <option value="disabled">已熔断停用</option>
          </select>
        </div>
      </div>

      <!-- Tab 1: 路由表 -->
      <div id="view-routes" class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th class="px-4 py-3 whitespace-nowrap">模型与业务场景</th>
              <th class="px-3 py-3 whitespace-nowrap">权重 / TTFT</th>
              <th class="px-3 py-3 whitespace-nowrap">今日消费 / 上限</th>
              <th class="px-3 py-3 whitespace-nowrap">自动 Fallback</th>
              <th class="px-4 py-3 text-right whitespace-nowrap">状态与操作</th>
            </tr>
          </thead>
          <tbody id="routes-tbody" class="divide-y divide-slate-100 text-xs"></tbody>
        </table>
        <div id="empty-state" class="hidden py-12 text-center text-xs text-slate-400">
          没有匹配当前筛选条件的模型路由，请尝试清空搜索词或切换状态过滤。
        </div>
      </div>

      <!-- M4: 熔断与降级策略（隐藏 Tab） -->
      <div id="view-policies" data-prd-module="M4" data-prd-module-name="熔断与自动降级策略（Tab）" data-prd-module-category="tab" class="hidden p-5 grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50/40">
        <div class="rounded-xl border border-slate-200 bg-white p-4">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-slate-900">P01 · 429 限流无感切流</span>
            <span class="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">生效中</span>
          </div>
          <p class="mt-2 text-xs text-slate-500 leading-relaxed">上游返回 HTTP 429 或 503 且重试 1 次失败时，15ms 内自动切换至同档位 Fallback 模型，保持 SSE 流不断连。</p>
          <div class="mt-3 pt-2.5 border-t border-slate-100 text-[11px] font-mono text-slate-500">触发阈值：连续 2 次限流 / 30s</div>
        </div>
        <div class="rounded-xl border border-slate-200 bg-white p-4">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-slate-900">P02 · 预算红线分级降配</span>
            <span class="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">生效中</span>
          </div>
          <p class="mt-2 text-xs text-slate-500 leading-relaxed">单模型日消耗达预算 85% 时推送告警；达 100% 时非关键任务自动降级至低成本 Flash / V3 路由，禁止静默超支。</p>
          <div class="mt-3 pt-2.5 border-t border-slate-100 text-[11px] font-mono text-slate-500">软告警：85% · 硬切流：100%</div>
        </div>
        <div class="rounded-xl border border-slate-200 bg-white p-4">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-slate-900">P03 · 上下文膨胀保护</span>
            <span class="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">观察模式</span>
          </div>
          <p class="mt-2 text-xs text-slate-500 leading-relaxed">检测到单次请求 Input Token 超过 120K 时自动打标记录，提示调用方开启按模块切片或摘要压缩。</p>
          <div class="mt-3 pt-2.5 border-t border-slate-100 text-[11px] font-mono text-slate-500">软阈值：120,000 tokens</div>
        </div>
      </div>

      <!-- Tab 3: 异常日志 -->
      <div id="view-logs" class="hidden p-5 space-y-2.5 bg-slate-50/40">
        <div class="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
          <div class="flex items-center gap-3">
            <span class="rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-700">FALLBACK</span>
            <span class="font-medium text-slate-800">claude-sonnet-4 触发 429 限流 → 自动切至 gemini-2.5-pro 成功返回</span>
          </div>
          <span class="font-mono text-[11px] text-slate-400">14:21:08 · +11ms</span>
        </div>
        <div class="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
          <div class="flex items-center gap-3">
            <span class="rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-700">CACHE HIT</span>
            <span class="font-medium text-slate-800">gemini-2.5-pro 系统提示词缓存命中，节省 38,400 input tokens</span>
          </div>
          <span class="font-mono text-[11px] text-slate-400">14:18:42 · -$0.048</span>
        </div>
        <div class="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
          <div class="flex items-center gap-3">
            <span class="rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-700">BUDGET CAP</span>
            <span class="font-medium text-slate-800">gpt-4.1 测试队列达日预算上限，已自动切换为手动审批放行</span>
          </div>
          <span class="font-mono text-[11px] text-slate-400">13:55:19 · 已拦截</span>
        </div>
      </div>
    </section>
  </div>

  <!-- M5: 调整预算与降级规则弹窗 -->
  <div id="edit-modal" data-prd-module="M5" data-prd-module-name="调整模型预算与降级弹窗" data-prd-module-category="overlay" class="hidden fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4">
    <div class="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
      <div class="flex items-center justify-between">
        <h2 class="text-sm font-bold text-slate-900">调整路由预算与降级策略</h2>
        <button id="modal-close" class="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-slate-100 hover:text-slate-700">✕</button>
      </div>
      <p id="modal-subtitle" class="mt-1 text-xs text-slate-500">当前模型：gemini-2.5-pro</p>

      <div class="mt-4 space-y-3.5">
        <div>
          <label class="block text-xs font-medium text-slate-700">日预算上限（USD，最低 \$10）</label>
          <input id="modal-cap-input" type="number" min="10" step="10" class="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-900 outline-none focus:border-indigo-500 focus:bg-white" />
          <p id="modal-error" class="hidden mt-1 text-[11px] text-rose-600">日预算上限不能低于 \$10。</p>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">触发限流/超支时的自动 Fallback 模型</label>
          <select id="modal-fallback-select" class="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-900 outline-none focus:border-indigo-500 focus:bg-white">
            <option value="gemini-2.5-flash">gemini-2.5-flash</option>
            <option value="deepseek-chat">deepseek-chat</option>
            <option value="gpt-4.1-mini">gpt-4.1-mini</option>
            <option value="claude-sonnet-4">claude-sonnet-4</option>
          </select>
        </div>
      </div>

      <div class="mt-5 flex justify-end gap-2">
        <button id="modal-cancel" class="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50">取消</button>
        <button id="modal-save" class="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500">保存策略</button>
      </div>
    </div>
  </div>

  <!-- Toast -->
  <div id="toast" class="hidden fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg"></div>

  <script>
    const routes = [
      { id: 'rt-gemini', model: 'gemini-2.5-pro', provider: 'Google', scene: '长上下文 PRD 生成与多文件推理', weight: 40, ttft: 380, spend: 68.4, cap: 100, fallback: 'gemini-2.5-flash', enabled: true },
      { id: 'rt-claude', model: 'claude-sonnet-4', provider: 'Anthropic', scene: '前端交互代码与精准 Patch 局改', weight: 35, ttft: 440, spend: 74.2, cap: 90, fallback: 'gemini-2.5-pro', enabled: true },
      { id: 'rt-deepseek', model: 'deepseek-chat', provider: 'DeepSeek', scene: '批量摘要清洗与低成本评审', weight: 25, ttft: 310, spend: 19.8, cap: 40, fallback: 'gemini-2.5-flash', enabled: true },
      { id: 'rt-openai', model: 'gpt-4.1', provider: 'OpenAI', scene: '跨厂商独立盲审备用池', weight: 0, ttft: 520, spend: 16.0, cap: 20, fallback: 'deepseek-chat', enabled: false },
    ];

    let activeTab = 'routes';
    let currentEnv = 'prod';
    let editingRouteId = null;

    const tbody = document.getElementById('routes-tbody');
    const emptyState = document.getElementById('empty-state');
    const searchInput = document.getElementById('search-input');
    const statusFilter = document.getElementById('provider-filter');
    const modal = document.getElementById('edit-modal');
    const modalCapInput = document.getElementById('modal-cap-input');
    const modalFallback = document.getElementById('modal-fallback-select');
    const modalError = document.getElementById('modal-error');

    function showToast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.remove('hidden');
      clearTimeout(window.__toastTimer);
      window.__toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
    }

    function updateKpis() {
      const envScale = currentEnv === 'prod' ? 1 : 0.32;
      const totalSpend = routes.reduce((s, r) => s + r.spend, 0) * envScale;
      const totalCap = routes.reduce((s, r) => s + r.cap, 0) * envScale;
      const activeCount = routes.filter((r) => r.enabled).length;
      const pct = Math.min(100, Math.round((totalSpend / Math.max(1, totalCap)) * 100));

      document.getElementById('kpi-tokens').textContent = currentEnv === 'prod' ? '48.2M' : '15.4M';
      document.getElementById('kpi-spend').textContent = '$' + totalSpend.toFixed(1);
      document.getElementById('kpi-cap-total').textContent = '/ $' + Math.round(totalCap);
      document.getElementById('kpi-budget-pct').textContent = pct + '%';
      document.getElementById('kpi-budget-bar').style.width = pct + '%';
      document.getElementById('kpi-active-routes').textContent = activeCount + ' / ' + routes.length;
    }

    function renderRoutes() {
      const q = (searchInput.value || '').trim().toLowerCase();
      const st = statusFilter.value;
      const filtered = routes.filter((r) => {
        if (st === 'enabled' && !r.enabled) return false;
        if (st === 'disabled' && r.enabled) return false;
        if (q && !(r.model.toLowerCase().includes(q) || r.provider.toLowerCase().includes(q) || r.scene.toLowerCase().includes(q))) {
          return false;
        }
        return true;
      });

      if (filtered.length === 0) {
        tbody.innerHTML = '';
        emptyState.classList.remove('hidden');
        return;
      }
      emptyState.classList.add('hidden');

      tbody.innerHTML = filtered.map((r) => {
        const pct = Math.min(100, Math.round((r.spend / Math.max(1, r.cap)) * 100));
        const barColor = pct >= 85 ? 'bg-amber-500' : 'bg-indigo-600';
        const statusBadge = r.enabled
          ? '<span class="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700"><span class="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>运行中</span>'
          : '<span class="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-500">已停用</span>';

        return '<tr class="hover:bg-slate-50/80 transition">' +
          '<td class="px-4 py-3.5"><div class="flex items-center gap-2 whitespace-nowrap"><span class="font-mono font-semibold text-slate-900">' + r.model + '</span><span class="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">' + r.provider + '</span></div><div class="text-[11px] text-slate-500 mt-0.5 truncate max-w-[210px]">' + r.scene + '</div></td>' +
          '<td class="px-3 py-3.5 whitespace-nowrap"><div class="flex items-center gap-2"><div class="w-12 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div class="h-full bg-indigo-500" style="width:' + r.weight + '%"></div></div><span class="font-mono font-medium text-slate-800">' + r.weight + '%</span></div><div class="mt-1 font-mono text-[11px] text-slate-400">TTFT ' + r.ttft + 'ms</div></td>' +
          '<td class="px-3 py-3.5 whitespace-nowrap"><div class="flex items-center justify-between gap-2 text-[11px] font-mono mb-1"><span class="font-semibold text-slate-800">$' + r.spend.toFixed(1) + '</span><span class="text-slate-400">/ $' + r.cap + '</span></div><div class="w-24 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div class="h-full ' + barColor + '" style="width:' + pct + '%"></div></div></td>' +
          '<td class="px-3 py-3.5 whitespace-nowrap"><span class="inline-block rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">' + r.fallback + '</span></td>' +
          '<td class="px-4 py-3.5 text-right whitespace-nowrap"><div class="inline-flex items-center justify-end gap-1.5">' +
            statusBadge +
            '<button onclick="toggleRoute(\\'' + r.id + '\\')" class="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50">' + (r.enabled ? '停用' : '启用') + '</button>' +
            '<button onclick="openEditModal(\\'' + r.id + '\\')" class="whitespace-nowrap rounded-lg bg-indigo-50 border border-indigo-200/80 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100">限额</button>' +
          '</div></td>' +
        '</tr>';
      }).join('');
    }

    window.toggleRoute = function(id) {
      const target = routes.find((r) => r.id === id);
      if (!target) return;
      target.enabled = !target.enabled;
      target.weight = target.enabled ? Math.max(15, target.weight) : 0;
      renderRoutes();
      updateKpis();
      showToast((target.enabled ? '已启用路由：' : '已熔断停用路由：') + target.model);
    };

    window.openEditModal = function(id) {
      const target = routes.find((r) => r.id === id);
      if (!target) return;
      editingRouteId = id;
      document.getElementById('modal-subtitle').textContent = '当前模型：' + target.model + '（' + target.provider + '）';
      modalCapInput.value = String(target.cap);
      modalFallback.value = target.fallback;
      modalError.classList.add('hidden');
      modal.classList.remove('hidden');
    };

    function closeModal() {
      modal.classList.add('hidden');
      editingRouteId = null;
    }

    document.getElementById('modal-close').onclick = closeModal;
    document.getElementById('modal-cancel').onclick = closeModal;
    document.getElementById('modal-save').onclick = function() {
      const val = Number(modalCapInput.value);
      if (!Number.isFinite(val) || val < 10) {
        modalError.classList.remove('hidden');
        return;
      }
      const target = routes.find((r) => r.id === editingRouteId);
      if (target) {
        target.cap = Math.round(val);
        target.fallback = modalFallback.value;
        renderRoutes();
        updateKpis();
        showToast('已更新 ' + target.model + ' 日预算上限至 $' + target.cap);
      }
      closeModal();
    };

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach((b) => {
          const active = b.dataset.tab === activeTab;
          b.className = active
            ? 'tab-btn px-3 py-1.5 text-xs font-semibold rounded-lg bg-white text-slate-900 shadow-xs'
            : 'tab-btn px-3 py-1.5 text-xs font-medium rounded-lg text-slate-500 hover:text-slate-800';
        });
        document.getElementById('view-routes').classList.toggle('hidden', activeTab !== 'routes');
        document.getElementById('view-policies').classList.toggle('hidden', activeTab !== 'policies');
        document.getElementById('view-logs').classList.toggle('hidden', activeTab !== 'logs');
        document.getElementById('filter-bar').classList.toggle('hidden', activeTab !== 'routes');
      });
    });

    document.querySelectorAll('.env-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentEnv = btn.dataset.env;
        document.querySelectorAll('.env-btn').forEach((b) => {
          const active = b.dataset.env === currentEnv;
          b.className = active
            ? 'env-btn rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-xs transition'
            : 'env-btn rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 transition';
        });
        updateKpis();
        showToast('已切换至：' + (currentEnv === 'prod' ? '生产环境' : '灰度环境'));
      });
    });

    searchInput.addEventListener('input', renderRoutes);
    statusFilter.addEventListener('change', renderRoutes);
    renderRoutes();
    updateKpis();
  </script>
  <script type="application/json" id="prd-checks">
  [
    {"id":"AC-M3-01","steps":[["fill","#search-input","no-such-model"],["visible","#empty-state"],["fill","#search-input",""],["hidden","#empty-state"],["visible","#routes-tbody tr:first-child"]]},
    {"id":"AC-M5-01","steps":[["click","#routes-tbody tr:first-child button:last-child"],["fill","#modal-cap-input","9"],["click","#modal-save"],["visible","#modal-error"],["visible","#edit-modal"],["text","#kpi-cap-total","/ $250"]]},
    {"id":"AC-M5-02","steps":[["click","#routes-tbody tr:first-child button:last-child"],["fill","#modal-cap-input","10"],["click","#modal-save"],["hidden","#edit-modal"],["text","#kpi-cap-total","/ $160"],["click","#routes-tbody tr:first-child button:last-child"],["value","#modal-cap-input","10"]]},
    {"id":"AC-M5-03","steps":[["click","#routes-tbody tr:first-child button:last-child"],["fill","#modal-cap-input","20"],["click","#modal-cancel"],["hidden","#edit-modal"],["click","#routes-tbody tr:first-child button:last-child"],["value","#modal-cap-input","100"]]}
  ]
  </script>
</body>
</html>`;

  const sampleModules = [
    {
      id: 'M1',
      name: '顶部网关状态与环境切换',
      category: 'main' as const,
      selector: '[data-prd-module="M1"]',
      summary: '展示网关品牌标识、实时 SLA 状态灯，并提供生产/灰度环境快速切换器。',
      interactions: '点击「生产环境 / 灰度环境」切换器，KPI 卡片的 Token 吞吐与成本统计实时联动刷新。',
      permissionsAndStates: '研发成员仅可只读浏览；平台管理员可切换环境并执行变更操作。',
      dataAndApis: '字段：env、slaPercent；接口：GET /api/gateway/health',
    },
    {
      id: 'M2',
      name: '核心 AI 用量与预算 KPI',
      category: 'main' as const,
      selector: '[data-prd-module="M2"]',
      summary: '一屏呈现今日 Token 吞吐、今日已用金额与总预算、首字延迟和活跃路由数。',
      interactions: '启停路由只调整活跃数。修改预算时更新总预算与使用百分比，已发生的消耗保留。',
      permissionsAndStates: '加载态显示 4 张卡片骨架屏；预算超过 85% 时进度条高亮预警。',
      dataAndApis: '字段：tokensToday、dailySpend、dailyCap、p95TtftMs、fallbackSavedCount；接口：GET /api/gateway/metrics',
    },
    {
      id: 'M3',
      name: '模型路由配额与筛选列表',
      category: 'main' as const,
      selector: '[data-prd-module="M3"]',
      summary: '核心路由管理面板，支持 Tab 切换、模型关键词搜索、状态过滤、一键熔断停用及预算调整入口。',
      interactions: '搜索框与状态下拉执行 AND 组合过滤；点击「停用/启用」即时切换路由权重并弹出 Toast。',
      permissionsAndStates: '无匹配路由时展示空态引导；仅平台管理员可见启停与调整限额操作按钮。',
      dataAndApis: '字段：id、model、provider、weight、ttft、spend、cap、fallback、enabled；接口：GET /api/gateway/routes、PATCH /api/gateway/routes/:id',
    },
    {
      id: 'M4',
      name: '熔断与自动降级策略（Tab）',
      category: 'tab' as const,
      selector: '[data-prd-module="M4"]',
      summary: '默认隐藏的子 Tab 页面，集中展示 429 限流切流、预算红线降配与上下文膨胀保护 3 条核心治理策略。',
      interactions: '点击顶部「熔断与降级策略」Tab 切换展示，同时自动隐藏队列筛选条。',
      permissionsAndStates: '全体成员只读可见策略阈值；管理员后续可扩展规则编辑入口。',
      dataAndApis: '字段：policyCode、title、status、threshold；接口：GET /api/gateway/policies',
    },
    {
      id: 'M5',
      name: '调整模型预算与降级弹窗',
      category: 'overlay' as const,
      selector: '[data-prd-module="M5"]',
      summary: '默认隐藏的模态弹窗，点击表格中「调整限额」拉起，配置该模型的日预算上限与自动 Fallback 目标模型。',
      interactions: '日预算校验必须为合法数字且 ≥ $10，不满足时展示红色校验提示并禁止保存。',
      permissionsAndStates: '仅平台管理员可提交；提交时需记录操作人、原值与新值审计日志。',
      dataAndApis: '入参：routeId、dailyCap、fallbackModel；接口：PATCH /api/gateway/routes/:id/budget',
    },
  ];

  return {
    id: 'sample-agentops-console',
    name: 'AI 模型路由与成本控制台（示例）',
    initialPrompt:
      '设计一个 AI Agent 多模型路由与成本控制台，支持生产/灰度环境切换、Token 与预算 KPI、模型路由启停与筛选，以及预算上限与自动 Fallback 策略弹窗。',
    targetPlatform: 'web',
    uiStylePresetId: 'modern-saas',
    uiStyleCustom: '',
    currentVersion: 1,
    updatedAt: now,
    prdMarkdown,
    prototypeHtml,
    modules: sampleModules,
    annotations: [
      {
        id: 'ann-sample-1',
        index: 1,
        selector: '#provider-filter',
        tagName: 'select',
        elementText: '全部状态',
        xPct: 86,
        yPct: 45,
        comment: '增加「按模型厂商（Google / Anthropic / OpenAI / DeepSeek）」快捷过滤胶囊，并汇总当前筛选下的预估日花费。',
        intent: 'interaction',
        priority: 'must',
        status: 'open',
        createdAt: now,
      },
      {
        id: 'ann-sample-2',
        index: 2,
        selector: '#env-switcher',
        tagName: 'div',
        elementText: '生产环境 / 灰度环境',
        xPct: 86,
        yPct: 9,
        comment: '切到「生产环境」后执行路由熔断停用时，增加二次确认弹窗，防止误关线上核心模型流量。',
        intent: 'business-rule',
        priority: 'must',
        status: 'open',
        createdAt: now,
      },
    ],
    versions: [
      {
        version: 1,
        createdAt: now,
        summary: '预置可交互示例：AgentOps 多模型路由、成本 KPI 联动与预算降级弹窗。',
        promptUsed: '初始示例原型',
        prdMarkdown,
        prototypeHtml,
        modules: sampleModules,
      },
    ],
  };
}
