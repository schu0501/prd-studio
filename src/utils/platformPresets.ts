import type { TargetPlatformId } from '../types';

export interface PlatformPreset {
  id: TargetPlatformId;
  name: string;
  shortName: string;
  tagline: string;
  defaultViewport: 'desktop' | 'mobile';
  promptGuideline: string;
}

export const DEFAULT_TARGET_PLATFORM_ID: TargetPlatformId = 'web';

export const TARGET_PLATFORM_PRESETS: PlatformPreset[] = [
  {
    id: 'web',
    name: 'Web 网页端',
    shortName: 'Web',
    tagline: '浏览器响应式页面 · 侧栏/顶栏 + 表格弹窗',
    defaultViewport: 'desktop',
    promptGuideline:
      '目标端为【Web 网页端】：采用浏览器响应式布局，支持顶部导航或左侧边栏、数据表格/卡片网格、标准居中模态框及悬浮提示，兼顾桌面大屏与常见平板宽度。',
  },
  {
    id: 'mobile-app',
    name: '移动端 App（iOS / Android）',
    shortName: 'App',
    tagline: '390px 竖屏 · 底部 TabBar + 底部抽屉',
    defaultViewport: 'mobile',
    promptGuideline:
      '目标端为【移动端 App（iOS / Android）】且按 390px 竖屏手机视口设计：顶部预留手机状态栏安全区与页面标题/返回按钮；底部固定 TabBar（3-5 项）；正文采用单列卡片或信息流布局；表单/筛选/详情确认优先使用底部滑出抽屉（BottomSheet / ActionSheet）；主要按钮触控热区高度 ≥44px；严禁出现桌面宽表格或左侧边栏。',
  },
  {
    id: 'miniprogram',
    name: '微信小程序 / 轻应用',
    shortName: '小程序',
    tagline: '390px 竖屏 · 右上胶囊占位 + 轻交互',
    defaultViewport: 'mobile',
    promptGuideline:
      '目标端为【微信小程序 / 轻应用】且按 390px 竖屏设计：顶部导航栏居中标题并在右上角预留微信胶囊按钮安全区域；支持底部 TabBar 切换；采用单列清晰表单、宫格入口与轻量半屏弹窗，避免复杂桌面端表格与多级悬停菜单。',
  },
  {
    id: 'desktop-win',
    name: 'Windows 桌面端',
    shortName: 'Win 桌面',
    tagline: 'Win11 Fluent · 标题栏 + 最小/大/关闭',
    defaultViewport: 'desktop',
    promptGuideline:
      '目标端为【Windows 桌面端（参考 Windows 11 Fluent Design）】：页面最顶部必须模拟 Windows 桌面应用窗口标题栏（左侧应用图标与窗口标题，右侧标准最小化/最大化/关闭控制按钮）；内部采用左侧 NavigationView 导航栏 + 顶部命令栏（CommandBar）+ 紧凑表格或左右分栏详情；关键操作注明桌面快捷键（如 Ctrl+K 搜索、Ctrl+N 新建）。',
  },
  {
    id: 'desktop-mac',
    name: 'macOS 桌面端',
    shortName: 'Mac 桌面',
    tagline: 'macOS HIG · 红黄绿交通灯 + 侧栏工具栏',
    defaultViewport: 'desktop',
    promptGuideline:
      '目标端为【macOS 桌面端（参考 Apple macOS HIG）】：页面最顶部模拟 macOS 统一窗口标题工具栏（左上角经典红/黄/绿三色交通灯窗口按钮，居中窗口标题或集成搜索框）；采用半透明质感左侧边栏（Sidebar）+ 主内容区 + 可折叠右侧检查器分栏；控件圆角精致，并在合适位置标出 Mac 快捷键提示（如 ⌘K 搜索、⌘N 新建）。',
  },
];

export function getPlatformPreset(id?: TargetPlatformId): PlatformPreset {
  return TARGET_PLATFORM_PRESETS.find((item) => item.id === id) ?? TARGET_PLATFORM_PRESETS[0];
}

export function formatPlatformSpec(id?: TargetPlatformId): string {
  const preset = getPlatformPreset(id);
  return `目标平台「${preset.name}」：${preset.promptGuideline}`;
}
