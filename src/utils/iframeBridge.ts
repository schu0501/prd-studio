import type { AnnotationItem } from '../types';

export interface PickedElementPayload {
  selector: string;
  tagName: string;
  elementText: string;
  htmlSnippet?: string;
  xPct: number;
  yPct: number;
}

const BRIDGE_SCRIPT = `<script data-prd-studio-ui="true">
(function() {
  if (window.__prdStudioBridgeInstalled) return;
  window.__prdStudioBridgeInstalled = true;

  var annotateMode = false;
  var subtleMode = true;
  var currentPins = [];
  var hoveredEl = null;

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
    window.parent.postMessage({
      type: 'ELEMENT_PICKED',
      payload: {
        selector: buildSelector(target),
        tagName: (target.tagName || 'div').toLowerCase(),
        elementText: getElementSummary(target),
        htmlSnippet: getHtmlSnippet(target),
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
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      ensureMounts();
      renderPins();
      window.parent.postMessage({ type: 'IFRAME_READY' }, '*');
    });
  } else {
    ensureMounts();
    renderPins();
    window.parent.postMessage({ type: 'IFRAME_READY' }, '*');
  }
})();
<\/script>`;

export function injectAnnotationBridge(rawHtml: string): string {
  if (!rawHtml.trim()) {
    return `<!doctype html><html><body></body>${BRIDGE_SCRIPT}</html>`;
  }
  if (/<\/body>/i.test(rawHtml)) {
    return rawHtml.replace(/<\/body>/i, `${BRIDGE_SCRIPT}</body>`);
  }
  if (/<\/html>/i.test(rawHtml)) {
    return rawHtml.replace(/<\/html>/i, `${BRIDGE_SCRIPT}</html>`);
  }
  return `${rawHtml}${BRIDGE_SCRIPT}`;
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
