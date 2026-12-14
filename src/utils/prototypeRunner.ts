import type { TargetPlatformId } from '../types';
import { ensureLocalTailwindAndBaseCss } from './iframeBridge';
import type { CheckStep, PrototypeCase } from './prototypeCases';

// 此函数整体注入独立的 sandbox iframe，只能依赖浏览器原生 API。
function checkInFrame(steps: CheckStep[], token: string) {
  document.currentScript?.remove();
  let failure = '';
  window.addEventListener('error', e => { failure = e.message || '页面脚本出错'; });
  window.addEventListener('unhandledrejection', e => { failure = String(e.reason); });
  window.addEventListener('submit', e => e.preventDefault());
  window.addEventListener('click', e => {
    if (e.target instanceof Element && e.target.closest('a[href]:not([href^="#"])')) e.preventDefault();
  });
  window.addEventListener('load', async () => {
    let index = 0;
    try {
      await new Promise(resolve => setTimeout(resolve, 100));
      const seen = new Set<string>();
      for (const [op, selector, expected] of steps) {
        index++;
        if (failure) break;
        const action = op === 'click' || op === 'fill';
        const until = Date.now() + (action ? 500 : 1000);
        while (true) {
          const nodes = document.querySelectorAll<HTMLElement>(selector);
          if (nodes.length > 1) throw Error(`${selector} 匹配了多个元素`);
          const node = nodes[0];
          const visible = node && node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden';
          if (op === 'hidden' && !visible && (node || seen.has(selector))) break;
          if (visible && op === 'visible') break;
          if (visible && op === 'text' && node.innerText.trim() === expected) break;
          if (visible && op === 'value' && 'value' in node && node.value === expected) break;
          if (visible && action && getComputedStyle(node).pointerEvents !== 'none' && !node.matches(':disabled,[aria-disabled="true"]')) {
            for (const [type, target] of steps) {
              if (type === 'hidden' && document.querySelector(target)) seen.add(target);
            }
            if (op === 'click') node.click();
            else {
              if (!node.matches('input:not([type=file]),textarea,select') || node.matches('[readonly]')) throw Error(`${selector} 不可填写`);
              (node as HTMLInputElement).value = expected ?? '';
              node.dispatchEvent(new Event('input', { bubbles: true }));
              node.dispatchEvent(new Event('change', { bubbles: true }));
            }
            break;
          }
          if (Date.now() >= until) {
            const description = { click: '可点击', fill: '可填写', visible: '可见', hidden: '已隐藏', text: '文本为', value: '值为' }[op];
            throw Error(`${selector} 未达到预期 · ${description}${expected ?? ''}`);
          }
          await new Promise(resolve => setTimeout(resolve, 50));
        }
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    } catch (err) {
      failure ||= `第 ${index} 步 · ${err instanceof Error ? err.message : '执行失败'}`;
    }
    parent.postMessage({ token, failure, overflow: document.documentElement.scrollWidth > innerWidth + 1 }, '*');
  }, { once: true });
}

function runFrame(html: string, width: number, steps: CheckStep[], signal: AbortSignal) {
  return new Promise<{ failure: string; overflow: boolean }>(resolve => {
    const frame = document.createElement('iframe');
    frame.sandbox.add('allow-scripts');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}px;height:844px;border:0;pointer-events:none`;
    const token = crypto.randomUUID();
    const args = JSON.stringify(steps).replace(/</g, '\\u003c');
    const csp = `default-src 'none'; script-src 'unsafe-inline' ${location.origin}/vendor/tailwind-browser.js; style-src 'unsafe-inline'; img-src data: blob:; form-action 'none'; base-uri 'none'`;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const policy = doc.createElement('meta');
    policy.httpEquiv = 'Content-Security-Policy';
    policy.content = csp;
    const script = doc.createElement('script');
    script.textContent = `(${checkInFrame.toString()})(${args},"${token}")`;
    doc.head.prepend(policy, script);
    frame.srcdoc = '<!doctype html>' + doc.documentElement.outerHTML;
    function finish(failure: string, overflow = false) {
      clearTimeout(timer);
      window.removeEventListener('message', receive);
      signal.removeEventListener('abort', cancel);
      frame.remove();
      resolve({ failure, overflow });
    }
    function receive(event: MessageEvent) {
      if (event.source !== frame.contentWindow || event.data?.token !== token || typeof event.data.failure !== 'string') return;
      finish(event.data.failure.slice(0, 300), event.data.overflow === true);
    }
    const cancel = () => finish('已停止');
    const timer = setTimeout(() => finish('原型加载或操作超时'), 6500);
    window.addEventListener('message', receive);
    signal.addEventListener('abort', cancel, { once: true });
    document.body.appendChild(frame);
  });
}

export async function runPrototypeChecks(raw: string, platform: TargetPlatformId | undefined, cases: PrototypeCase[], signal: AbortSignal) {
  const widths = platform === 'mobile-app' || platform === 'miniprogram' ? [390] :
    platform?.startsWith('desktop') ? [1280] : [1280, 390];
  const html = ensureLocalTailwindAndBaseCss(raw);
  const issues = new Set<string>();
  const passed: string[] = [];
  for (const item of cases.length ? cases : [{ id: '页面加载', steps: [] }]) {
    let ok = true;
    for (const width of widths) {
      signal.throwIfAborted();
      const { failure, overflow } = await runFrame(html, width, item.steps, signal);
      if (overflow) issues.add(`${width}px 下存在整页横向溢出`);
      if (failure) {
        ok = false;
        issues.add(`${item.id} · ${width}px · ${failure}`);
      }
    }
    if (ok && cases.length) passed.push(item.id);
  }
  return { passed, issues: [...issues], widths };
}
