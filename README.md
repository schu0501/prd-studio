# PRD Studio

**Local-first visual PRD & interactive prototype workbench built for the AI Coding era.**

Turn a one-line idea into an interactive HTML prototype and structured `PRD.md`, click directly on UI elements to drop numbered review pins, regenerate **only the affected modules** to save tokens, and export an agent-ready handoff package for **Antigravity, Cursor, Claude Code, or Codex**.

[简体中文文档](./README_CN.md) · [Quick Start](#quick-start-30-seconds) · [Why PRD Studio](#why-prd-studio) · [Architecture](#how-it-works)

![PRD Studio — 23s End-to-End Demo: Canvas Pinning, Module-Split PRD & Auto Interactive Checks](./docs/screenshots/demo.gif)
*23-second walkthrough on the built-in **AgentOps Gateway** demo: drop a `#3` pin directly on a UI element, inspect module-linked PRD specs (`M1`–`M5`), run 4 isolated interactive test cases (`4/4 passed`), and export an agent-ready handoff package.*

---

## Why PRD Studio?

When prototyping with general chat UIs, you usually hit three walls: vague text feedback ("move that filter slightly left"), full-page rewrites that break working parts and burn tokens, and specs drifting out of sync with the actual UI.

| Workflow | General AI Chat Prototyping | PRD Studio |
| :--- | :--- | :--- |
| **Giving UI Feedback** | Describe element positions in long chat prompts | **Click directly on any button/table/form** to drop a numbered pin with priority & note |
| **Iterating on Prototypes** | Resends & rewrites the entire HTML file every turn | **Module-sliced HTML context (`data-prd-module`)** + Search/Replace patch engine + live token counter |
| **Spec & Prototype Sync** | PRD lives in one doc, prototype in another | **Side-by-side module-linked PRD & interactive preview**, versioned together |
| **Offline & Asset Stability** | Breaks when external Tailwind CDN fails | **Self-hosted `@tailwindcss/browser`** bundled locally, standalone `prototype.html` |
| **Handoff to Coding Agents** | Copy-paste scattered chat snippets | **One-click Agent Handoff** exporting `PRD.md`, `prototype.html`, and structured `annotations.json` |

---

## How It Works

```mermaid
flowchart LR
  A["One-line Idea / Prompt"] --> B["Interactive HTML Prototype<br/>+ Module-Split PRD.md"]
  B --> C["Click Canvas Elements<br/>Drop Numbered Pins"]
  C --> D["Slice Affected Modules<br/>Search/Replace Patch"]
  D --> B
  B --> E["Export to Coding Agent<br/>Cursor / Claude Code / Antigravity / Codex"]
```

### Core Engineering Highlights

![PRD Studio — Module-Split PRD Specs & Interactive Sub-Views](./docs/screenshots/workspace-module-specs.png)
*Module-linked PRD panel (`M1`–`M5`) synced side-by-side with live interactive tabs and modal overlays.*

- **Canvas Pin-to-Patch**: Toggle annotation mode to hover and pin any DOM element inside the live iframe prototype, complete with module linking, issue type, and priority.
- **Token-Saving Module Slicer (`server/htmlSlicer.ts`)**: When pending pins touch 1–3 modules (`data-prd-module`), PRD Studio extracts only those module subtrees and the inline script block instead of shipping the entire HTML document—and can skip full PRD rewrites during pure UI tweaks while displaying real-time token usage.
- **Local-First, Zero Vendor Lock-In**: Projects are atomically persisted to plain local files (`workspace/<project-id>/`) with full version snapshots and rollback. Model configs and keys stay on your machine (`.llm-config.json` is gitignored).
- **BYOK + Local Ollama**: Built-in presets for **Google Gemini**, **DeepSeek**, **OpenAI**, **OpenRouter / any OpenAI-compatible endpoint**, and **keyless local Ollama**.

---

## Quick Start (30 Seconds)

**Prerequisites**: Node.js `>= 20`

```bash
git clone https://github.com/schu0501/prd-studio.git
cd prd-studio
npm install
npm run dev
```

Open `http://127.0.0.1:5178` in your browser.

> **Try Without an API Key First**: When `workspace/` is empty on first launch, PRD Studio automatically initializes a built-in static sample (**AgentOps Gateway — AI Model Routing & Cost Console**). You can immediately explore interactive preview, canvas pin annotations, module-linked PRD editing, version history, and Agent handoff export **without configuring any API key**. Configure a cloud model key (or local Ollama) whenever you are ready to generate new prototypes or run AI pin-based patches.

### Windows One-Click Desktop Launcher (Optional)

Windows users can double-click `启动PRD工作台.bat` (or run `创建桌面快捷方式.bat` to create a borderless desktop shortcut via `PRD-Studio.vbs`). Stop the background server anytime with `停止PRD工作台.bat`.

---

## Supported Model Providers

Configure in the bottom-left **Model API Settings** panel (supports one-click connection test and fetching available models):

- **Google Gemini** (Official API)
- **DeepSeek** (`deepseek-chat` / `deepseek-reasoner`)
- **OpenAI** (`gpt-4.1` / `gpt-4o` / `o4-mini`)
- **Local Ollama** (No API key required, `http://127.0.0.1:11434/v1`)
- **Custom OpenAI-Compatible** (OpenRouter, LiteLLM, self-hosted gateways)

---

## Generating and checking a candidate

Initial generation and full redraws use one model call by default. Optional planning adds a second call and can incur additional charges. Review the plan, PRD, module changes, and prototype before accepting. Only checked pins are marked as applied.

Run interaction checks on the candidate or from the export tab. The workbench runs declared scenarios in separate sandboxed frames and checks page overflow and script errors locally. A web prototype runs at 1280 and 390 pixels. Mobile and desktop targets use their respective widths. The [scenario format and example](./README_CN.md#为原型补充验收用例) use a JSON script inside the existing HTML file. Older projects without scenarios keep working and need manual interaction checks.

After a failed candidate check, you can request a targeted repair. This sends the project name, candidate HTML and failures to the configured model for one additional call. A successful repair reruns the checks and clears previous pin selections. The project stays unchanged until acceptance. Run checks on the saved export page before copying instructions to include the latest results.

## Before handing off to an agent

Open the Agent export tab to check the saved project locally without an API key.

- **PRD and modules** — Check for unsaved PRD edits, empty or starter content, duplicate module IDs, unmapped regions, and incomplete specifications.
- **Pins** — Review required and suggested changes, missing or ambiguous selectors, and pins that moved to another module. Open pins can go to the developer. The static check includes hidden regions. Verify script-generated elements manually.
- **Files** — Compare the four handoff files with the saved project. Copying the agent instructions checks the files again and includes the findings. Checks leave external edits untouched. Downloads use the version saved in the workbench.

If a module no longer matches, open its specification, edit the CSS selector, and save. Return to the export tab to verify the fix. Unsaved PRD and module edits stay out of the handoff.

For a business rule review, manually start the optional AI check. It sends the saved PRD (including module specs and open pins) and prototype source to the configured model, which may incur charges. Usage is shown separately when reported. The review does not write to the project or its saved token total.

Verify the excerpts and select the questions to include in the handoff. The latest result stays in memory when you switch tabs on the same revision. Run the review again after saving changes.

## Local Workspace Layout

Every project is saved as clean, Git-friendly local files under `workspace/<project-id>/`:

```text
workspace/<project-id>/
├── PRD.md            # Structured PRD with module specs & pending pin appendix
├── prototype.html    # Interactive prototype source
├── modules.json      # Module specifications and selectors
├── annotations.json  # Structured element pin annotations & statuses
└── project.json      # Full metadata and version history snapshots
```

---

## Development & Verification

```bash
npm test       # Run core unit tests (HTML slicer, workspace store, patch safety)
npm run typecheck
npm run build
```

## License

[MIT](./LICENSE)
