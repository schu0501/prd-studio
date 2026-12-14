import type { AnnotationItem } from '../types';

export interface PickedElementPayload {
  selector: string;
  tagName: string;
  elementText: string;
  htmlSnippet?: string;
  moduleId?: string;
  moduleName?: string;
  xPct: number;
  yPct: number;
}

export const MODULE_FALLBACK_SELECTORS =
  'header, section, [role="dialog"], [id*="modal"], [id*="drawer"], [id*="dialog"], [id*="sheet"], [id*="panel"]';

const BRIDGE_SCRIPT = `<script data-prd-studio-ui="true">
(function() {
  if (window.__prdStudioBridgeInstalled) return;
  window.__prdStudioBridgeInstalled = true;

  var annotateMode = false;
  var subtleMode = true;
  var currentPins = [];
  var hoveredEl = null;
  var activePreviewRestore = null;

  var highlightBox = document.createElement('div');
  highlightBox.setAttribute('data-prd-studio-ui', 'true');
  highlightBox.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483640;border:2px solid #4f46e5;background:rgba(79,70,229,0.10);border-radius:6px;display:none;transition:all 60ms ease;';

  var hoverLabel = document.createElement('div');
  hoverLabel.setAttribute('data-prd-studio-ui', 'true');
  hoverLabel.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483641;background:#312e81;color:#fff;font-size:11px;font-family:monospace;padding:2px 6px;border-radius:4px;white-space:nowrap;max-width:260px;overflow:hidden;text-overflow:ellipsis;display:none;';

  var pinLayer = document.createElement('div');
  pinLayer.setAttribute('data-prd-studio-ui', 'true');
  pinLayer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483639;';

  function ensureMounts() {
    if (!document.body) return false;
    if (!highlightBox.isConnected) document.body.appendChild(highlightBox);
    if (!hoverLabel.isConnected) document.body.appendChild(hoverLabel);
    if (!pinLayer.isConnected) document.body.appendChild(pinLayer);
    return true;
  }

  function isStudioUi(el) {
    return !!(el && el.closest && el.closest('[data-prd-studio-ui="true"]'));
  }

  function buildSelector(el) {
    if (!el || el.nodeType !== 1) return 'body';
    if (el.id && /^[A-Za-z_][A-Za-z0-9_-]*$/.test(el.id)) {
      return '#' + el.id;
    }
    var parts = [];
    var cur = el;
    while (cur && cur.nodeType === 1 && cur !== document.documentElement) {
      if (cur.id && /^[A-Za-z_][A-Za-z0-9_-]*$/.test(cur.id)) {
        parts.unshift('#' + cur.id);
        break;
      }
      var tag = cur.tagName.toLowerCase();
      var siblings = cur.parentElement ? Array.from(cur.parentElement.children).filter(function(c) {
        return c.tagName === cur.tagName;
      }) : [];
      if (siblings.length > 1) {
        var idx = siblings.indexOf(cur) + 1;
        tag += ':nth-of-type(' + idx + ')';
      }
      parts.unshift(tag);
      cur = cur.parentElement;
      if (parts.length >= 5) break;
    }
    return parts.join(' > ') || 'body';
  }

  function getElementSummary(el) {
    if (!el) return '';
    var txt = (el.innerText || el.getAttribute('placeholder') || el.getAttribute('aria-label') || el.tagName || '').replace(/\\s+/g, ' ').trim();
    return txt.slice(0, 60);
  }

  function getHtmlSnippet(el) {
    if (!el || !el.outerHTML) return '';
    return el.outerHTML.replace(/\\s+/g, ' ').trim().slice(0, 220);
  }

  function updateHover(el) {
    if (!ensureMounts()) return;
    if (!annotateMode || !el || isStudioUi(el) || el === document.documentElement || el === document.body) {
      highlightBox.style.display = 'none';
      hoverLabel.style.display = 'none';
      return;
    }
    var rect = el.getBoundingClientRect();
    highlightBox.style.display = 'block';
    highlightBox.style.left = rect.left + 'px';
    highlightBox.style.top = rect.top + 'px';
    highlightBox.style.width = rect.width + 'px';
    highlightBox.style.height = rect.height + 'px';

    var textPreview = getElementSummary(el);
    hoverLabel.textContent = '<' + el.tagName.toLowerCase() + '> ' + (textPreview ? textPreview.slice(0, 24) : '');
    hoverLabel.style.display = 'block';
    hoverLabel.style.left = Math.max(6, Math.min(window.innerWidth - 260, rect.left)) + 'px';
    hoverLabel.style.top = Math.max(6, rect.top - 24) + 'px';
  }

  function renderPins() {
    if (!ensureMounts()) return;
    pinLayer.innerHTML = '';
    currentPins.forEach(function(pin) {
      var target = null;
      try {
        if (pin.selector) target = document.querySelector(pin.selector);
      } catch (e) {}

      var x = 0;
      var y = 0;
      if (target) {
        var r = target.getBoundingClientRect();
        x = r.right + 2;
        y = r.top - 8;
      } else {
        x = (pin.xPct / 100) * window.innerWidth;
        y = (pin.yPct / 100) * window.innerHeight;
      }

      if (x < -20 || y < -20 || x > window.innerWidth + 20 || y > window.innerHeight + 20) {
        return;
      }

      var badge = document.createElement('button');
      badge.type = 'button';
      badge.setAttribute('data-prd-studio-ui', 'true');
      badge.setAttribute('data-pin-id', pin.id);
      badge.textContent = '#' + pin.index;
      var bg = pin.status === 'applied' ? '#059669' : (pin.priority === 'must' ? '#e11d48' : '#4f46e5');
      var sizeCss = subtleMode
        ? 'min-width:20px;height:20px;padding:0 5px;font-size:10px;opacity:0.72;'
        : 'min-width:24px;height:24px;padding:0 6px;font-size:11px;opacity:1;';
      badge.style.cssText = 'position:fixed;pointer-events:auto;left:' + Math.max(6, Math.min(window.innerWidth - 28, x - 10)) + 'px;top:' + Math.max(6, Math.min(window.innerHeight - 28, y)) + 'px;' + sizeCss + 'border-radius:999px;border:1.5px solid rgba(255,255,255,0.92);background:' + bg + ';color:#fff;font-weight:700;cursor:pointer;box-shadow:0 3px 10px rgba(2,6,23,0.45);display:flex;align-items:center;justify-content:center;transition:opacity 120ms ease, transform 120ms ease;';
      badge.title = pin.comment || '';
      badge.addEventListener('mouseenter', function() {
        badge.style.opacity = '1';
        badge.style.transform = 'scale(1.08)';
      });
      badge.addEventListener('mouseleave', function() {
        badge.style.opacity = subtleMode ? '0.72' : '1';
        badge.style.transform = 'scale(1)';
      });
      badge.addEventListener('click', function(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        window.parent.postMessage({ type: 'PIN_CLICKED', payload: { id: pin.id } }, '*');
      });
      pinLayer.appendChild(badge);
    });
  }

  function focusPin(pin) {
    if (!pin) return;
    var target = null;
    try {
      if (pin.selector) target = document.querySelector(pin.selector);
    } catch (e) {}
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      var prevOutline = target.style.outline;
      var prevOffset = target.style.outlineOffset;
      target.style.outline = '3px solid #f59e0b';
      target.style.outlineOffset = '2px';
      setTimeout(function() {
        target.style.outline = prevOutline;
        target.style.outlineOffset = prevOffset;
        renderPins();
      }, 1500);
    }
    setTimeout(renderPins, 250);
  }

  function isElementHidden(el) {
    if (!el) return false;
    if (el.hasAttribute('hidden') || el.classList.contains('hidden')) return true;
    try {
      return window.getComputedStyle(el).display === 'none';
    } catch (e) {
      return false;
    }
  }

  function inferModuleCategory(el) {
    var attrCat = (el.getAttribute('data-prd-module-category') || '').toLowerCase();
    if (attrCat === 'main' || attrCat === 'tab' || attrCat === 'overlay') return attrCat;
    var role = (el.getAttribute('role') || '').toLowerCase();
    var idCls = ((el.id || '') + ' ' + (typeof el.className === 'string' ? el.className : '')).toLowerCase();
    if (role === 'dialog' || /modal|drawer|dialog|sheet|popover/.test(idCls) || (idCls.indexOf('fixed') !== -1 && idCls.indexOf('inset-0') !== -1)) {
      return 'overlay';
    }
    if (role === 'tabpanel' || ((/tab|panel/.test(idCls)) && isElementHidden(el))) {
      return 'tab';
    }
    return 'main';
  }

  function inferModuleLabel(el) {
    var explicitName = el.getAttribute('data-prd-module-name');
    if (explicitName && explicitName.trim()) return explicitName.trim();
    var heading = el.querySelector('h1,h2,h3,h4');
    if (heading && heading.innerText && heading.innerText.trim()) {
      return heading.innerText.trim().slice(0, 32);
    }
    if (el.id) return '#' + el.id;
    return getElementSummary(el).slice(0, 28) || ('<' + el.tagName.toLowerCase() + '>');
  }

  function scanModules() {
    var seen = [];
    var results = [];

    function addCandidate(el) {
      if (!el || isStudioUi(el)) return;
      if (seen.indexOf(el) !== -1) return;
      seen.push(el);
      var prdId = el.getAttribute('data-prd-module') || undefined;
      var sel = prdId ? '[data-prd-module="' + prdId + '"]' : buildSelector(el);
      results.push({
        key: prdId || sel,
        prdModuleId: prdId,
        selector: sel,
        tagName: (el.tagName || 'div').toLowerCase(),
        label: inferModuleLabel(el),
        category: inferModuleCategory(el),
        isHidden: isElementHidden(el)
      });
    }

    document.querySelectorAll('[data-prd-module]').forEach(addCandidate);

    var fallbackSelectors = '${MODULE_FALLBACK_SELECTORS}';
    document.querySelectorAll(fallbackSelectors).forEach(function(el) {
      if (isStudioUi(el)) return;
      var covered = seen.some(function(existing) {
        return existing === el || existing.contains(el) || el.contains(existing);
      });
      if (!covered) addCandidate(el);
    });

    window.parent.postMessage({ type: 'MODULES_SCANNED', payload: results }, '*');
  }

  function restorePreview() {
    if (typeof activePreviewRestore === 'function') {
      activePreviewRestore();
      activePreviewRestore = null;
    }
    var oldBar = document.getElementById('prd-studio-preview-bar');
    if (oldBar && oldBar.parentNode) oldBar.parentNode.removeChild(oldBar);
  }

  function previewModule(selector) {
    restorePreview();
    if (!selector) return;
    var target = null;
    try {
      target = document.querySelector(selector);
    } catch (e) {}
    if (!target) return;

    if (isElementHidden(target) && target.id) {
      var tabKey = target.id.replace(/-panel$/, '');
      var tabBtn = document.querySelector('[data-tab="' + tabKey + '"]');
      if (tabBtn && typeof tabBtn.click === 'function') {
        tabBtn.click();
      }
    }

    if (isElementHidden(target)) {
      var hadHiddenClass = target.classList.contains('hidden');
      var prevDisplay = target.style.display;
      var hadHiddenAttr = target.hasAttribute('hidden');
      if (hadHiddenClass) target.classList.remove('hidden');
      if (hadHiddenAttr) target.removeAttribute('hidden');
      if (window.getComputedStyle(target).display === 'none') {
        target.style.display = 'flex';
      }

      var bar = document.createElement('div');
      bar.id = 'prd-studio-preview-bar';
      bar.setAttribute('data-prd-studio-ui', 'true');
      bar.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483645;background:#0f172a;color:#e2e8f0;border:1px solid #334155;border-radius:999px;padding:6px 14px;font-size:12px;display:flex;align-items:center;gap:10px;box-shadow:0 8px 24px rgba(0,0,0,0.45);';
      var labelSpan = document.createElement('span');
      labelSpan.appendChild(document.createTextNode('正在预览隐藏模块：'));
      var boldName = document.createElement('b');
      boldName.textContent = inferModuleLabel(target);
      labelSpan.appendChild(boldName);
      bar.appendChild(labelSpan);
      var closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.textContent = '关闭恢复';
      closeBtn.style.cssText = 'background:#4f46e5;color:#fff;border:none;border-radius:999px;padding:2px 10px;font-size:11px;font-weight:600;cursor:pointer;';
      closeBtn.addEventListener('click', function() {
        restorePreview();
        scanModules();
        renderPins();
      });
      bar.appendChild(closeBtn);
      document.body.appendChild(bar);

      activePreviewRestore = function() {
        if (hadHiddenClass) target.classList.add('hidden');
        if (hadHiddenAttr) target.setAttribute('hidden', '');
        target.style.display = prevDisplay;
      };
    }

    try {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (e) {}

    var prevOutline = target.style.outline;
    var prevOffset = target.style.outlineOffset;
    target.style.outline = '3px solid #22d3ee';
    target.style.outlineOffset = '2px';
    setTimeout(function() {
      target.style.outline = prevOutline;
      target.style.outlineOffset = prevOffset;
      renderPins();
    }, 1800);
    setTimeout(renderPins, 200);
  }

  document.addEventListener('mousemove', function(e) {
    if (!annotateMode) return;
    var target = e.target;
    if (isStudioUi(target)) return;
    hoveredEl = target;
    updateHover(target);
  }, true);

  document.addEventListener('click', function(e) {
    if (!annotateMode) return;
    if (isStudioUi(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    var target = e.target;
    var docW = Math.max(document.documentElement.scrollWidth, window.innerWidth);
    var docH = Math.max(document.documentElement.scrollHeight, window.innerHeight);
    var xPct = Math.round(((e.clientX + window.scrollX) / docW) * 100);
    var yPct = Math.round(((e.clientY + window.scrollY) / docH) * 100);
    var modEl = target && target.closest ? target.closest('[data-prd-module]') : null;
    var moduleId = modEl ? modEl.getAttribute('data-prd-module') || undefined : undefined;
    var moduleName = modEl ? (modEl.getAttribute('data-prd-module-name') || inferModuleLabel(modEl)) : undefined;
    window.parent.postMessage({
      type: 'ELEMENT_PICKED',
      payload: {
        selector: buildSelector(target),
        tagName: (target.tagName || 'div').toLowerCase(),
        elementText: getElementSummary(target),
        htmlSnippet: getHtmlSnippet(target),
        moduleId: moduleId,
        moduleName: moduleName,
        xPct: Math.max(1, Math.min(99, xPct)),
        yPct: Math.max(1, Math.min(99, yPct))
      }
    }, '*');
  }, true);

  window.addEventListener('scroll', renderPins, true);
  window.addEventListener('resize', renderPins);

  window.addEventListener('message', function(event) {
    var msg = event.data || {};
    if (msg.type === 'SET_ANNOTATE_MODE') {
      annotateMode = !!msg.enabled;
      document.documentElement.style.cursor = annotateMode ? 'crosshair' : '';
      if (!annotateMode) {
        hoveredEl = null;
        highlightBox.style.display = 'none';
        hoverLabel.style.display = 'none';
      }
    } else if (msg.type === 'RENDER_PINS') {
      currentPins = Array.isArray(msg.pins) ? msg.pins : [];
      if (typeof msg.subtle === 'boolean') subtleMode = msg.subtle;
      renderPins();
    } else if (msg.type === 'FOCUS_PIN') {
      focusPin(msg.pin);
    } else if (msg.type === 'SCAN_MODULES') {
      scanModules();
    } else if (msg.type === 'PREVIEW_MODULE') {
      previewModule(msg.selector);
    } else if (msg.type === 'CLEAR_MODULE_PREVIEW') {
      restorePreview();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      ensureMounts();
      renderPins();
      scanModules();
      window.parent.postMessage({ type: 'IFRAME_READY' }, '*');
    });
  } else {
    ensureMounts();
    renderPins();
    scanModules();
    window.parent.postMessage({ type: 'IFRAME_READY' }, '*');
  }
})();
<\/script>`;

const CDN_TAILWIND_RE =
  /<script[^>]*src=["']https?:\/\/(?:cdn\.tailwindcss\.com|unpkg\.com\/@tailwindcss\/browser[^"']*|cdn\.jsdelivr\.net\/npm\/@tailwindcss\/browser[^"']*)["'][^>]*>\s*<\/script>/gi;

export function ensureLocalTailwindAndBaseCss(html: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'http://127.0.0.1:5178';
  const localTwScript = `<script src="${origin}/vendor/tailwind-browser.js"></script>`;
  const baseGuardStyle = `<style data-prd-studio-ui="true">.hidden{display:none!important;}</style>`;

  let result = html;
  if (CDN_TAILWIND_RE.test(result)) {
    CDN_TAILWIND_RE.lastIndex = 0;
    result = result.replace(CDN_TAILWIND_RE, localTwScript);
  } else if (/<\/head>/i.test(result)) {
    result = result.replace(/<\/head>/i, `${localTwScript}\n</head>`);
  } else {
    result = `${localTwScript}\n${result}`;
  }

  if (/<\/head>/i.test(result)) {
    result = result.replace(/<\/head>/i, `${baseGuardStyle}\n</head>`);
  } else {
    result = `${baseGuardStyle}\n${result}`;
  }
  return result;
}

export function injectAnnotationBridge(rawHtml: string): string {
  if (!rawHtml.trim()) {
    return ensureLocalTailwindAndBaseCss(`<!doctype html><html><head></head><body></body>${BRIDGE_SCRIPT}</html>`);
  }
  const withLocalTw = ensureLocalTailwindAndBaseCss(rawHtml);
  if (/<\/body>/i.test(withLocalTw)) {
    return withLocalTw.replace(/<\/body>/i, `${BRIDGE_SCRIPT}</body>`);
  }
  if (/<\/html>/i.test(withLocalTw)) {
    return withLocalTw.replace(/<\/html>/i, `${BRIDGE_SCRIPT}</html>`);
  }
  return `${withLocalTw}${BRIDGE_SCRIPT}`;
}

export function serializePinsForIframe(annotations: AnnotationItem[]) {
  return annotations.map((a) => ({
    id: a.id,
    index: a.index,
    selector: a.selector,
    xPct: a.xPct,
    yPct: a.yPct,
    comment: a.comment,
    priority: a.priority,
    status: a.status,
  }));
}
