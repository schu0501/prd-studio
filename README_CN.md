# PRD Studio — 面向 AI 编程时代的本地可视化 PRD 工作台

**一句话生成可交互原型与分模块 PRD → 直接在画布元素上点选打图钉标注 → 按模块切片局部改写省 Token → 一键交付给 Antigravity / Cursor / Claude Code / Codex 进入研发。**

[English README](./README.md) · [30 秒快速体验](#30-秒快速启动) · [核心痛点对比](#为什么做-prd-studio) · [工程亮点](#核心工程亮点)

![PRD Studio — 交互原型画布与元素打图钉标注](./docs/screenshots/workspace-pin-annotations.png)
*内置 **AgentOps Gateway** 示例：在清爽可交互画布上直接点击元素落编号图钉，右侧管理待处理批注并按模块切片局部重绘。*

---

## 为什么做 PRD Studio？

用传统聊天窗口让 AI 画原型、改需求时，通常很快就会遇到三个真实痛点：
1. **文字指代累**：想改“顶部筛选栏第二个下拉框”，打半天字描述，AI 还是改错地方；
2. **整页重写费钱又改坏**：每次只改一个小按钮，却把整份 HTML 发给模型重头生成，Token 账单飙升、原本好用的模块还被改崩；
3. **文档与原型割裂**：原型改了五版，PRD 文档还停留在第一版，交给 Coding Agent 研发时上下文全是冲突。

| 环节 | 传统对话框改原型 | PRD Studio |
| :--- | :--- | :--- |
| **提修改意见** | 靠长段文字描述“左上角那个按钮” | **画布直接点选元素打编号图钉**，附修改类型、优先级与模块归属 |
| **局部迭代成本** | 每次发送并重写整页 HTML | **按 `data-prd-module` 切片抽取局部 DOM** + Search/Replace 局部补丁 + 实时 Token 账单 |
| **PRD 与原型同步** | 原型和需求文档分离、极易漂移 | **分模块 PRD 面板与画布实时联动**，版本快照同步管理与回滚 |
| **离线可用性** | 外网 Tailwind CDN 抽风即失样式 | **本地托管 `@tailwindcss/browser`**，导出的 `prototype.html` 断网也能看 |
| **交接研发 Agent** | 手动复制零散对话记录 | **一键生成标准研发交接指令**，附带落盘的 `PRD.md` + `prototype.html` + `annotations.json` |

---

## 工作流一览

```mermaid
flowchart LR
  A["一句话需求"] --> B["生成可交互 HTML 原型<br/>+ 分模块 PRD.md"]
  B --> C["画布点选元素<br/>落下编号图钉标注"]
  C --> D["按模块切片抽取<br/>Search/Replace 局改"]
  D --> B
  B --> E["导出给 Coding Agent<br/>Cursor / Claude Code / Antigravity / Codex"]
```

### 核心工程亮点

![PRD Studio — 分模块 PRD 联动与子 Tab 交互](./docs/screenshots/workspace-module-specs.png)
*右侧「模块说明（M1–M5）」与画布中的常驻模块、隐藏 Tab、模态弹窗实时联动，保持需求文档与原型一致。*

- **画布直觉打标（Pin-to-Patch）**：开启标注模式后，鼠标悬停并点击 iframe 原型中的任意按钮、表格或表单即可落下编号图钉，支持筛选、定位与标记「已应用」。
- **模块切片省流与局部补丁（`server/htmlSlicer.ts`）**：当待处理标注集中在 1–3 个业务模块时，自动只截取受影响模块的 HTML 子树与内联脚本发给模型；纯样式/交互局改可跳过整份 PRD 重写，并直观展示每次调用的 Token 消耗。
- **本地优先、数据完全自主**：所有项目均以原子写入方式保存在本机 `workspace/<项目ID>/`；模型配置与密钥仅存本地（`.llm-config.json` 已默认 gitignore），不经过任何第三方中转服务器。
- **多模型预设 + 本地 Ollama**：原生内置 **Google Gemini / DeepSeek / OpenAI / 本地 Ollama（免 Key）/ OpenRouter 及任意 OpenAI 兼容端点**，支持一键测试连接与拉取最新模型列表。

---

## 30 秒快速启动

**环境要求**：Node.js `>= 20`

### 通用方式（macOS / Linux / Windows）

```bash
git clone https://github.com/schu0501/prd-studio.git
cd prd-studio
npm install
npm run dev
```

启动后在浏览器访问 `http://127.0.0.1:5178`。

### Windows 免命令行启动（可选）

- 双击根目录下的 **`启动PRD工作台.bat`**，首次运行会自动安装依赖并打开工作台；
- 需要桌面图标可双击 **`创建桌面快捷方式.bat`**（通过 `PRD-Studio.vbs` 免黑框独立启动），关闭服务双击 **`停止PRD工作台.bat`**。

> **关于免 API Key 体验的边界说明**：
> - **无需配置 API Key 即可直接体验**：首次启动 `workspace/` 为空时，系统会自动初始化内置离线示例 **「AI 模型路由与成本控制台（AgentOps Gateway）」**，可直接上手体验交互原型预览、画布点选打图钉、分模块 PRD 联动编辑、版本切换以及 Agent 交接指令导出。
> - **需要配置模型后解锁**：使用一句话「新建生成原型」或点击「按待处理标注让 AI 重新生成」时，需在左下角填入任意云端模型 API Key，或切换为免 Key 的本地 **Ollama**。

---

## 交付前检查

进入「导出给 Agent」即可查看已保存版本的本地检查结果，无需 API Key。

- **正文和模块**　检查未保存的 PRD 草稿、空正文、模板占位、重复模块 ID、未关联区域和缺少的模块说明字段。
- **画布标注**　按必须和建议统计待处理标注，提示定位失效、匹配多个元素或模块归属变化。标注可以留给研发处理。静态检查包含隐藏区域，脚本动态生成的元素需人工核对。
- **交付文件**　对照项目记录检查下方四份交付文件，提示缺失、格式损坏或内容差异。复制研发指令时会重新核对文件并附上检查结果。检查不会覆盖外部修改，下载使用工作台已保存的内容。

需要比对权限、交互和校验规则时，可手动点击「AI 业务规则核对」中的「开始核对」。此操作将已保存的 PRD（含模块说明和待处理标注）及原型源码发给所选模型，可能产生费用。页面单独显示模型返回的本次用量，核对不会写入项目或累计账单。

先核实引文，再勾选要加入研发指令的问题。页面只在内存中保留最近一次结果，同一项目未改动时可切换标签页查证。保存项目后需要重新核对。

## 本地落盘目录结构

每个项目都会自动保存为清晰、可直接纳入 Git 管理的本地文件：

```text
workspace/<项目ID>/
├── PRD.md            # 结构化分模块需求文档（含未处理画布标注附录）
├── prototype.html    # 交互原型源码
├── modules.json      # 分模块说明和页面选择器
├── annotations.json  # 结构化元素图钉标注记录
└── project.json      # 完整版本历史快照与元信息
```

---

## 开发与验证

```bash
npm test       # 运行核心单元测试（HTML 切片、工作区存储、补丁容错等）
npm run typecheck
npm run build
```

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
