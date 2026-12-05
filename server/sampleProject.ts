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
| 管理员 | 审核与配置管理 | 全量查看、审批与风控操作 |

## 3. 页面与交互流程
- 待通过 AI 生成或手工补充各页面详细交互与四态（正常态/空态/加载态/错误态）规范。

## 4. 数据模型与接口草案
- 待补充核心实体字段、校验规则与鉴权要求。
`;
}

export function createSampleProject(): PrdProject {
  const now = new Date().toISOString();

  const prdMarkdown = `# 风控审批后台（示例）— 产品需求文档（PRD）

## 1. 产品概览与目标
- **定位**：面向运营与风控管理员的内部审批台，覆盖待审核单据筛选、详情核查、审批通过/驳回流转。
- **当前版本**：v1（预置示例）

## 2. 角色与权限矩阵
| 角色 | 权限范围 | 关键限制 |
| :--- | :--- | :--- |
| 风控专员 | 查看待审批列表、查看详情、提交复核备注 | 不可执行大额直接放行 |
| 风控主管 | 全部查看 + 审批通过 + 驳回（必填原因） | 审批动作必须记录审计日志 |

## 3. 页面地图与核心交互
1. **顶部 Tab 切换**：支持在「待审批队列」「已处理记录」「风控规则总览」间切换。
2. **实时搜索与风险等级筛选**：输入单号/申请人或选择风险等级，表格实时过滤；无结果时展示空状态。
3. **审批操作与驳回弹窗**：
   - 点击「通过」立即变更为已通过状态并弹出操作提示。
   - 点击「驳回」弹出弹窗，要求填写驳回原因（不少于 5 个字）才可确认提交。

## 4. 数据模型草案（\`ApprovalOrder\`）
| 字段 | 类型 | 必填 | 说明 |
| :--- | :--- | :---: | :--- |
| \`id\` | string | ✅ | 单号，如 \`RISK-2026-101\` |
| \`applicant\` | string | ✅ | 申请人 / 商户名称 |
| \`amount\` | number | ✅ | 涉及金额（元） |
| \`riskLevel\` | enum | ✅ | \`high\` / \`medium\` / \`low\` |
| \`status\` | enum | ✅ | \`pending\` / \`approved\` / \`rejected\` |
| \`reason\` | string | ❌ | 触发风控原因或驳回理由 |
`;

  const prototypeHtml = `<!doctype html>
<html lang="zh-CN" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>风控审批后台（示例）</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen antialiased">
  <div class="max-w-6xl mx-auto px-6 py-6 space-y-5">
    <!-- 顶部栏 -->
    <header class="flex flex-wrap items-center justify-between gap-4 bg-slate-900/90 border border-slate-800 rounded-2xl px-6 py-4 shadow-lg shadow-black/20">
      <div>
        <div class="flex items-center gap-2.5">
          <span class="inline-flex h-2.5 w-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]"></span>
          <h1 class="text-lg font-bold text-slate-100">风控审批工作台</h1>
          <span class="rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-xs font-medium text-amber-300">示例交互原型</span>
        </div>
        <p class="text-xs text-slate-400 mt-1">支持真实搜索筛选、Tab 切换、通过/驳回弹窗交互 · 点击工作台顶部「开启标注模式」可对任意元素打标</p>
      </div>
      <div class="flex items-center gap-2" id="role-badge">
        <span class="text-xs text-slate-400">当前视角：</span>
        <span class="rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-cyan-300">风控主管（可审批）</span>
      </div>
    </header>

    <!-- KPI 卡片 -->
    <section class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div class="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div class="text-xs font-medium text-slate-400">待审批高风险单据</div>
        <div id="kpi-pending" class="mt-2 text-2xl font-bold font-mono tabular-nums text-rose-400">2</div>
        <div class="mt-1 text-xs text-slate-500">SLA：15 分钟内处理</div>
      </div>
      <div class="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div class="text-xs font-medium text-slate-400">今日已拦截金额</div>
        <div class="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-100">¥ 128,400</div>
        <div class="mt-1 text-xs text-emerald-400">较昨日拦截率 +6.2%</div>
      </div>
      <div class="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div class="text-xs font-medium text-slate-400">已处理记录</div>
        <div id="kpi-done" class="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-100">2</div>
        <div class="mt-1 text-xs text-slate-500">含自动放行与人工审核</div>
      </div>
    </section>

    <!-- Tab 与筛选工具条 -->
    <section class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-lg shadow-black/20">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
        <div class="flex items-center gap-1 bg-slate-950 border border-slate-800 p-1 rounded-lg" id="tab-group">
          <button data-tab="pending" class="tab-btn px-3 py-1.5 text-xs font-semibold rounded-md bg-slate-800 text-slate-100 shadow-sm">待审批队列</button>
          <button data-tab="processed" class="tab-btn px-3 py-1.5 text-xs font-medium rounded-md text-slate-400 hover:text-slate-200">已处理记录</button>
          <button data-tab="rules" class="tab-btn px-3 py-1.5 text-xs font-medium rounded-md text-slate-400 hover:text-slate-200">风控规则总览</button>
        </div>

        <div class="flex flex-wrap items-center gap-2.5" id="filter-bar">
          <input id="search-input" type="text" placeholder="搜索单号或商户名..." class="w-52 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-cyan-500" />
          <select id="risk-select" class="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-cyan-500">
            <option value="all">全部风险等级</option>
            <option value="high">高风险</option>
            <option value="medium">中风险</option>
            <option value="low">低风险</option>
          </select>
        </div>
      </div>

      <!-- Toast 提示 -->
      <div id="toast-box" class="hidden mx-5 mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-300"></div>

      <!-- 列表视图 -->
      <div id="table-panel" class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead class="bg-slate-950/60 text-xs text-slate-400 border-b border-slate-800">
            <tr>
              <th class="px-5 py-3 font-medium">单号 / 商户</th>
              <th class="px-5 py-3 font-medium">触发规则</th>
              <th class="px-5 py-3 font-medium">涉及金额</th>
              <th class="px-5 py-3 font-medium">风险等级</th>
              <th class="px-5 py-3 font-medium">状态</th>
              <th class="px-5 py-3 font-medium text-right">操作</th>
            </tr>
          </thead>
          <tbody id="order-tbody" class="divide-y divide-slate-800/80"></tbody>
        </table>
      </div>

      <!-- 规则总览 Tab 内容 -->
      <div id="rules-panel" class="hidden p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <div class="text-sm font-semibold text-slate-100">RULE-01 · 单笔大额异动拦截</div>
          <p class="mt-1 text-xs text-slate-400">单笔出款超过 ¥50,000 且收款账户首次绑定时，强制进入人工复核队列。</p>
        </div>
        <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <div class="text-sm font-semibold text-slate-100">RULE-02 · 高频重试风控</div>
          <p class="mt-1 text-xs text-slate-400">10 分钟内连续失败超过 5 次触发临时冻结，需风控主管审批解锁。</p>
        </div>
      </div>
    </section>
  </div>

  <!-- 驳回原因弹窗 -->
  <div id="reject-modal" class="hidden fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-30 backdrop-blur-xs">
    <div class="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl">
      <h3 class="text-base font-bold text-slate-100">填写驳回原因</h3>
      <p id="reject-target-label" class="text-xs text-slate-400 mt-1"></p>
      <textarea id="reject-reason-input" rows="3" placeholder="请输入至少 5 个字的驳回理由..." class="mt-3 w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-cyan-500"></textarea>
      <p id="reject-error" class="hidden mt-1.5 text-xs text-rose-400">驳回原因至少需要 5 个字符。</p>
      <div class="mt-4 flex justify-end gap-2">
        <button id="reject-cancel-btn" class="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800">取消</button>
        <button id="reject-confirm-btn" class="rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-500">确认驳回</button>
      </div>
    </div>
  </div>

  <script>
    const orders = [
      { id: 'RISK-2026-101', applicant: '星辰跨境贸易', rule: '大额首次绑卡出款', amount: 86000, risk: 'high', status: 'pending', note: '' },
      { id: 'RISK-2026-102', applicant: '极光数科结算户', rule: '异地设备高频登录', amount: 24500, risk: 'high', status: 'pending', note: '' },
      { id: 'RISK-2026-103', applicant: '云海供应链', rule: '夜间非工作时段提现', amount: 12000, risk: 'medium', status: 'pending', note: '' },
      { id: 'RISK-2026-098', applicant: '蓝鲸云服务', rule: '单日累计额度预警', amount: 42400, risk: 'medium', status: 'approved', note: '已核对合同放行' },
      { id: 'RISK-2026-095', applicant: '测试商户-A09', rule: '黑名单设备关联', amount: 9800, risk: 'low', status: 'rejected', note: '设备指纹命中历史欺诈库' }
    ];

    let activeTab = 'pending';
    let rejectingId = null;

    const riskBadge = {
      high: '<span class="rounded-full bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 text-xs font-medium text-rose-300">高风险</span>',
      medium: '<span class="rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-xs font-medium text-amber-300">中风险</span>',
      low: '<span class="rounded-full bg-slate-800 border border-slate-700 px-2 py-0.5 text-xs font-medium text-slate-300">低风险</span>'
    };

    const statusBadge = {
      pending: '<span class="rounded-full bg-indigo-500/15 border border-indigo-500/30 px-2.5 py-0.5 text-xs font-medium text-indigo-300">待审批</span>',
      approved: '<span class="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-xs font-medium text-emerald-300">已通过</span>',
      rejected: '<span class="rounded-full bg-rose-500/15 border border-rose-500/30 px-2.5 py-0.5 text-xs font-medium text-rose-300">已驳回</span>'
    };

    function showToast(msg) {
      const box = document.getElementById('toast-box');
      box.textContent = msg;
      box.classList.remove('hidden');
      setTimeout(() => box.classList.add('hidden'), 2600);
    }

    function render() {
      const tablePanel = document.getElementById('table-panel');
      const rulesPanel = document.getElementById('rules-panel');
      const filterBar = document.getElementById('filter-bar');

      document.querySelectorAll('.tab-btn').forEach(btn => {
        const isOn = btn.dataset.tab === activeTab;
        btn.className = isOn
          ? 'tab-btn px-3 py-1.5 text-xs font-semibold rounded-md bg-slate-800 text-slate-100 shadow-sm'
          : 'tab-btn px-3 py-1.5 text-xs font-medium rounded-md text-slate-400 hover:text-slate-200';
      });

      document.getElementById('kpi-pending').textContent = String(orders.filter(o => o.status === 'pending' && o.risk === 'high').length);
      document.getElementById('kpi-done').textContent = String(orders.filter(o => o.status !== 'pending').length);

      if (activeTab === 'rules') {
        tablePanel.classList.add('hidden');
        filterBar.classList.add('hidden');
        rulesPanel.classList.remove('hidden');
        return;
      }

      tablePanel.classList.remove('hidden');
      filterBar.classList.remove('hidden');
      rulesPanel.classList.add('hidden');

      const q = document.getElementById('search-input').value.trim().toLowerCase();
      const risk = document.getElementById('risk-select').value;

      const list = orders.filter(o => {
        const matchTab = activeTab === 'pending' ? o.status === 'pending' : o.status !== 'pending';
        const matchRisk = risk === 'all' || o.risk === risk;
        const matchQ = !q || o.id.toLowerCase().includes(q) || o.applicant.toLowerCase().includes(q);
        return matchTab && matchRisk && matchQ;
      });

      const tbody = document.getElementById('order-tbody');
      if (list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="px-5 py-10 text-center text-xs text-slate-500">当前筛选条件下暂无记录</td></tr>';
        return;
      }

      tbody.innerHTML = list.map(o => \`
        <tr class="hover:bg-slate-800/40">
          <td class="px-5 py-3.5">
            <div class="font-medium text-slate-100">\${o.applicant}</div>
            <div class="text-xs text-slate-500 font-mono">\${o.id}</div>
          </td>
          <td class="px-5 py-3.5 text-xs text-slate-300">\${o.rule}\${o.note ? '<div class="text-slate-400 mt-0.5">备注：' + o.note + '</div>' : ''}</td>
          <td class="px-5 py-3.5 font-semibold font-mono tabular-nums text-slate-100">¥ \${o.amount.toLocaleString()}</td>
          <td class="px-5 py-3.5">\${riskBadge[o.risk]}</td>
          <td class="px-5 py-3.5">\${statusBadge[o.status]}</td>
          <td class="px-5 py-3.5 text-right">
            \${o.status === 'pending'
              ? '<div class="inline-flex gap-1.5"><button onclick="approveOrder(\\'' + o.id + '\\')" class="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-500">通过</button><button onclick="openReject(\\'' + o.id + '\\')" class="rounded-md border border-rose-500/30 bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/25">驳回</button></div>'
              : '<span class="text-xs text-slate-500">已归档</span>'}
          </td>
        </tr>
      \`).join('');
    }

    window.approveOrder = function(id) {
      const target = orders.find(o => o.id === id);
      if (target) {
        target.status = 'approved';
        target.note = '风控主管已审批放行';
        showToast('单据 ' + id + ' 已通过审批');
        render();
      }
    };

    window.openReject = function(id) {
      rejectingId = id;
      document.getElementById('reject-target-label').textContent = '目标单据：' + id;
      document.getElementById('reject-reason-input').value = '';
      document.getElementById('reject-error').classList.add('hidden');
      document.getElementById('reject-modal').classList.remove('hidden');
    };

    document.getElementById('reject-cancel-btn').addEventListener('click', () => {
      document.getElementById('reject-modal').classList.add('hidden');
    });

    document.getElementById('reject-confirm-btn').addEventListener('click', () => {
      const val = document.getElementById('reject-reason-input').value.trim();
      if (val.length < 5) {
        document.getElementById('reject-error').classList.remove('hidden');
        return;
      }
      const target = orders.find(o => o.id === rejectingId);
      if (target) {
        target.status = 'rejected';
        target.note = val;
        showToast('单据 ' + rejectingId + ' 已驳回');
      }
      document.getElementById('reject-modal').classList.add('hidden');
      render();
    });

    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        render();
      });
    });

    document.getElementById('search-input').addEventListener('input', render);
    document.getElementById('risk-select').addEventListener('change', render);
    render();
  </script>
</body>
</html>`;

  return {
    id: 'sample-risk-console',
    name: '风控审批后台（示例）',
    initialPrompt: '设计一个风控审批后台，支持待审批队列、已处理记录、风险等级筛选，以及通过与必填原因的驳回弹窗。',
    targetPlatform: 'web',
    uiStylePresetId: 'dark-terminal',
    uiStyleCustom: '',
    currentVersion: 1,
    updatedAt: now,
    prdMarkdown,
    prototypeHtml,
    annotations: [
      {
        id: 'ann-sample-1',
        index: 1,
        selector: '#risk-select',
        tagName: 'select',
        elementText: '全部风险等级',
        xPct: 84,
        yPct: 33,
        comment: '增加「待复核金额区间」筛选器，方便主管优先处理超过 5 万元的高额单据。',
        intent: 'interaction',
        priority: 'must',
        status: 'open',
        createdAt: now,
      },
      {
        id: 'ann-sample-2',
        index: 2,
        selector: '#role-badge',
        tagName: 'div',
        elementText: '当前视角：风控主管（可审批）',
        xPct: 86,
        yPct: 8,
        comment: '右上角做成可点击的视角切换器（风控专员 / 风控主管），方便评审权限隔离效果。',
        intent: 'business-rule',
        priority: 'nice',
        status: 'open',
        createdAt: now,
      },
    ],
    versions: [
      {
        version: 1,
        createdAt: now,
        summary: '预置可交互示例：风控审批队列、实时筛选与驳回理由弹窗校验。',
        promptUsed: '初始示例原型',
        prdMarkdown,
        prototypeHtml,
      },
    ],
  };
}
