export type CheckStep = ['click' | 'visible' | 'hidden', string] | ['fill' | 'text' | 'value', string, string];
export type PrototypeCase = { id: string; steps: CheckStep[] };

export function parseCases(raw: string): PrototypeCase[] {
  let cases: unknown;
  try {
    cases = JSON.parse(raw);
  } catch {
    throw new Error('prd-checks 不是有效的 JSON 数组');
  }
  if (!Array.isArray(cases) || !cases.length || cases.length > 6) throw new Error('请提供 1 至 6 条交互用例');
  const ids = new Set<string>();
  for (const item of cases) {
    if (typeof item?.id !== 'string' || !/^AC-[\w-]{1,48}$/.test(item.id) || ids.has(item.id)) {
      throw new Error('验收编号须以 AC- 开头且不能重复');
    }
    ids.add(item.id);
    if (!Array.isArray(item.steps) || !item.steps.length || item.steps.length > 12) throw new Error(`${item.id} 需要 1 至 12 步`);
    let acted = false;
    for (const step of item.steps) {
      if (!Array.isArray(step) || !step.every(s => typeof s === 'string' && s.length <= 256) || !step[1]?.trim() ||
          !(step.length === 2 && ['click', 'visible', 'hidden'].includes(step[0]) ||
            step.length === 3 && ['fill', 'text', 'value'].includes(step[0]))) {
        throw new Error(`${item.id} 含无效操作或选择器`);
      }
      if (step[0] === 'click' || step[0] === 'fill') acted = true;
    }
    if (!acted || ['click', 'fill'].includes(item.steps.at(-1)[0])) throw new Error(`${item.id} 应包含操作并以结果验证结束`);
  }
  return cases.map(({ id, steps }) => ({ id, steps }));
}

export function readCases(html: string, prd: string, previous?: string) {
  const issues: string[] = [];
  const read = (source: string) => {
    const nodes = new DOMParser().parseFromString(source, 'text/html').querySelectorAll('script#prd-checks');
    if (!nodes.length) return [];
    if (nodes.length > 1 || nodes[0].getAttribute('type') !== 'application/json') {
      throw new Error('请只保留一段类型为 application/json 的 prd-checks');
    }
    return parseCases(nodes[0].textContent || '');
  };
  let cases: PrototypeCase[] = [];
  try {
    cases = read(html);
    const ids = new Set(prd.match(/\bAC-[\w-]+/g));
    for (const item of cases) {
      if (!ids.has(item.id)) issues.push(`${item.id} 未关联 PRD 验收标准`);
    }
    const manual = [...ids].filter(id => !cases.some(item => item.id === id));
    if (manual.length) issues.push(`PRD 另有 ${manual.length} 项待人工验收 · ${manual.slice(0, 6).join('、')}${manual.length > 6 ? '…' : ''}`);
    if (previous) {
      for (const prior of read(previous)) {
        const next = cases.find(c => c.id === prior.id);
        if (!next) issues.push(`原用例 ${prior.id} 缺失，请核对是否遗漏原有交互`);
        else if (JSON.stringify(next.steps) !== JSON.stringify(prior.steps)) issues.push(`${prior.id} 的操作或预期结果有变化，请对照原需求`);
      }
    }
  } catch (err) {
    issues.push(err instanceof Error ? err.message : '无法读取原型用例');
  }
  return { cases, issues };
}
