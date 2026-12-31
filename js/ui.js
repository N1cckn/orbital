// Small building blocks shared by every page.

import { TERMS } from './terms.js';
import { formatDate, formatMetric, formatPeriod, NOT_AVAILABLE } from './format.js';

/** Make text safe to place inside HTML. */
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/** A finance term the reader can hover over, focus or tap for a one-sentence explanation. */
export function term(key, label) {
  const t = TERMS[key];
  if (!t) return esc(label ?? key);
  return `<button type="button" class="term" data-term="${esc(key)}">${esc(label ?? t.name)}</button>`;
}

/** Links to the filings a figure came from. `compact` gives short labels for tight spaces. */
export function sourceLinks(sources, { compact = false } = {}) {
  if (!sources?.length) return '';
  return sources.map((s) => {
    const isPrice = Boolean(s.name);
    let label;
    if (compact) label = isPrice ? 'Price source' : `${esc(s.form)}, ${formatDate(s.filed)}`;
    else label = isPrice ? `${esc(s.name)}${s.filed ? `, retrieved ${formatDate(s.filed)}` : ''}` : `Form ${esc(s.form)}, filed ${formatDate(s.filed)}`;
    return `<a href="${esc(s.url)}" target="_blank" rel="noopener">${label}</a>`;
  }).join(compact ? ' · ' : '; ');
}

/** A metric's value, or "Not available" with the reason. */
export function metricValue(metric, opts) {
  if (!metric || metric.value == null) {
    return `<span class="na" title="${esc(metric?.unavailable ?? '')}">${NOT_AVAILABLE}</span>`;
  }
  const caveat = metric.caveat && opts?.caveat !== false ? ` <span class="caveat">${esc(metric.caveat)}</span>` : '';
  return esc(formatMetric(metric, opts)) + caveat;
}

export function metricPeriod(metric) {
  if (!metric || metric.value == null) return esc(metric?.unavailable ?? '');
  return esc(formatPeriod(metric.period));
}

// ---- Term explanations (one shared pop-up) -------------------------------------------------

let tip = null;
let tipFor = null;

function hideTip() {
  if (!tip) return;
  tip.hidden = true;
  if (tipFor) tipFor.removeAttribute('aria-describedby');
  tipFor = null;
}

let tipShownAt = 0;
function showTip(button) {
  const t = TERMS[button.dataset.term];
  if (!t) return;
  tipShownAt = performance.now();
  if (!tip) {
    tip = document.createElement('div');
    tip.id = 'term-tip';
    tip.className = 'tip';
    tip.setAttribute('role', 'tooltip');
    document.body.appendChild(tip);
  }
  tip.innerHTML = `<strong>${esc(t.name)}</strong><span>${esc(t.text)}</span>`;
  tip.hidden = false;
  tipFor = button;
  button.setAttribute('aria-describedby', 'term-tip');
  const r = button.getBoundingClientRect();
  const w = Math.min(300, window.innerWidth - 24);
  tip.style.width = `${w}px`;
  const left = Math.max(12, Math.min(r.left, window.innerWidth - w - 12));
  tip.style.left = `${left + window.scrollX}px`;
  const below = r.bottom + 8;
  const fitsBelow = below + tip.offsetHeight < window.innerHeight;
  tip.style.top = `${(fitsBelow ? below : r.top - tip.offsetHeight - 8) + window.scrollY}px`;
}

export function installTermTips() {
  const from = (e) => (e.target instanceof Element ? e.target.closest('.term') : null);
  document.addEventListener('mouseover', (e) => { const b = from(e); if (b) showTip(b); });
  document.addEventListener('mouseout', (e) => { if (from(e) && document.activeElement !== tipFor) hideTip(); });
  document.addEventListener('focusin', (e) => { const b = from(e); if (b) showTip(b); else hideTip(); });
  document.addEventListener('click', (e) => { const b = from(e); if (b) { if (tipFor === b && !tip.hidden && e.detail === 0) hideTip(); else showTip(b); } else hideTip(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });
  window.addEventListener('hashchange', hideTip);
  // Scrolling away hides the note. But reaching a term with the Tab key makes the page scroll to
  // it by itself, and that scroll must not hide the note that has just appeared.
  window.addEventListener('scroll', () => { if (performance.now() - tipShownAt > 400) hideTip(); }, { passive: true });
}

/** Company color as a CSS variable reference (the colors themselves live in css/site.css). */
export const colorVar = (company) => `var(--co-${company.color ?? 'blue'})`;

/** A round dot in the company's color: how its satellites look on the globe. */
export function dot(company, size = 12) {
  const h = size / 2;
  return `<svg class="marker" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true" style="fill:${colorVar(company)}"><circle cx="${h}" cy="${h}" r="${h - 0.5}"/></svg>`;
}

/** A small shape that stands for a company, so identity never depends on color alone. */
export const SHAPES = { blue: 'circle', amber: 'diamond', olive: 'square', magenta: 'triangle', aqua: 'plus' };
export function marker(company, size = 12) {
  const shape = SHAPES[company.color] ?? 'circle';
  const s = size, h = s / 2;
  const paths = {
    circle: `<circle cx="${h}" cy="${h}" r="${h - 1}"/>`,
    square: `<rect x="1.5" y="1.5" width="${s - 3}" height="${s - 3}"/>`,
    diamond: `<path d="M${h} 0.5 L${s - 0.5} ${h} L${h} ${s - 0.5} L0.5 ${h} Z"/>`,
    triangle: `<path d="M${h} 1 L${s - 0.5} ${s - 1} L0.5 ${s - 1} Z"/>`,
    plus: `<path d="M${h - 1.9} 0.5 h3.8 v${s - 1} h-3.8 Z M0.5 ${h - 1.9} h${s - 1} v3.8 h-${s - 1} Z"/>`,
  };
  return `<svg class="marker" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" aria-hidden="true" style="fill:${colorVar(company)}">${paths[shape]}</svg>`;
}
