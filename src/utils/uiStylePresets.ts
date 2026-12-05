export interface UiStylePreset {
  id: string;
  name: string;
  tagline: string;
  swatches: [string, string, string];
  promptGuideline: string;
}

export const DEFAULT_UI_STYLE_PRESET_ID = 'modern-saas';

export const UI_STYLE_PRESETS: UiStylePreset[] = [
  {
    id: 'modern-saas',
    name: '极简现代 SaaS',
    tagline: 'Linear / Vercel 风，浅灰底白卡 + 靛蓝主色',
    swatches: ['#F8FAFC', '#FFFFFF', '#4F46E5'],
    promptGuideline:
      '采用 Linear / Vercel 现代极简 SaaS 风格：整体浅灰背景（#F8FAFC）搭配纯白卡片（#FFFFFF）和极细浅边框（1px solid #E2E8F0），主色调使用靛蓝（#4F46E5），层级克制清爽、留白适中、字体锐利清晰。',
  },
  {
    id: 'dark-terminal',
    name: '暗黑专业终端',
    tagline: 'Web3 / 金融 / DevTools 风，深邃暗底 + 霓虹点缀',
    swatches: ['#090D16', '#111827', '#22D3EE'],
    promptGuideline:
      '采用 Web3 / 量化交易 / 开发者终端暗黑专业风格：深邃炭黑背景（#090D16 / #111827）搭配微弱半透明边框，使用霓虹青（#22D3EE）与琥珀色（#F59E0B）做关键状态和主操作点缀，数字、地址、金额统一使用等宽字体（tabular-nums / monospace）。',
  },
  {
    id: 'apple-glass',
    name: '通透极简轻拟态',
    tagline: 'Apple / macOS 风，大留白 + 毛玻璃 + 大圆角',
    swatches: ['#F5F5F7', '#FFFFFF', '#0071E3'],
    promptGuideline:
      '采用 Apple / macOS 通透极简风格：柔和浅灰画布（#F5F5F7）、大圆角卡片（16px-20px）、细腻漫反射阴影与轻量半透明毛玻璃导航栏（backdrop-blur），克制的系统蓝（#0071E3）主按钮，强调呼吸感与大留白。',
  },
  {
    id: 'enterprise-admin',
    name: '企业级紧凑中后台',
    tagline: 'Ant Design / 飞书风，高密度表格 + 左侧导航',
    swatches: ['#F0F2F5', '#001529', '#1677FF'],
    promptGuideline:
      '采用企业级中后台高信息密度风格（参考 Ant Design / 飞书管理台）：深色或浅色固定左侧菜单栏、紧凑工具栏、高信息密度数据表格与规范化彩色状态徽标（Badge），主色调使用科技蓝（#1677FF），优先保证批量处理与筛选效率。',
  },
  {
    id: 'warm-editorial',
    name: '温暖内容编辑风',
    tagline: 'Notion / 杂志风，暖米白底 + 大地色舒适排版',
    swatches: ['#FAF7F2', '#FFFFFF', '#D97706'],
    promptGuideline:
      '采用 Notion / 高级杂志编辑风格：温暖米白背景（#FAF7F2）搭配柔和暖灰分隔线，主强调色选用陶土橙/琥珀棕（#D97706 / #B45309），注重长文与信息阅读舒适度、温和圆角和低对比度柔和视觉节奏。',
  },
  {
    id: 'bold-creative',
    name: '高饱和创意营销风',
    tagline: '渐变主按钮 + 大标题强对比，适合官网/C 端活动',
    swatches: ['#0F172A', '#EC4899', '#8B5CF6'],
    promptGuideline:
      '采用高视觉冲击力的创意落地页 / C 端产品风格：醒目超大展示型标题、高对比区块分割、紫粉渐变主按钮（#8B5CF6 到 #EC4899）与立体阴影卡片，突出品牌张力与转化号召按钮（CTA）。',
  },
];

export function formatUiStyleSpec(presetId?: string, customStyle?: string): string {
  const preset = UI_STYLE_PRESETS.find((item) => item.id === presetId) ?? UI_STYLE_PRESETS[0];
  const parts = [`预设风格「${preset.name}」：${preset.promptGuideline}`];
  if (customStyle && customStyle.trim()) {
    parts.push(`用户额外视觉要求：${customStyle.trim()}`);
  }
  return parts.join('\n');
}
