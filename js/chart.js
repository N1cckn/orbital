// Charts, drawn as plain SVG. No chart library.

import { esc } from './ui.js';
import { formatUsd, formatPrice } from './format.js';

/** Round axis steps: 1, 2 or 5 times a power of ten. */
function niceStep(max, target = 4) {
  const raw = max / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

/** A bar whose top (or bottom, for a negative value) is rounded and whose base is square. */
function barPath(x, y0, y1, w, r) {
  const up = y1 < y0;
  const h = Math.abs(y1 - y0);
  const rr = Math.min(r, h, w / 2);
  if (up) return `M${x},${y0} V${y1 + rr} Q${x},${y1} ${x + rr},${y1} H${x + w - rr} Q${x + w},${y1} ${x + w},${y1 + rr} V${y0} Z`;
  return `M${x},${y0} V${y1 - rr} Q${x},${y1} ${x + rr},${y1} H${x + w - rr} Q${x + w},${y1} ${x + w},${y1 - rr} V${y0} Z`;
}

/**
 * Revenue by year as bars.
 * bars: [{ label, sublabel, value, note, latest }]
 */
export function revenueChart(bars, { color, description, width = 720 }) {
  // Drawn at the real width of its container, so text stays the same readable size on a phone.
  const W = Math.max(300, Math.round(width)), H = Math.round(Math.max(240, Math.min(340, W * 0.6))), left = 56, right = 12, top = 28, bottom = 52;
  const max = Math.max(...bars.map((b) => b.value), 0);
  const step = niceStep(max);
  const yMax = Math.ceil(max / step) * step;
  const plotW = W - left - right, plotH = H - top - bottom;
  const y = (v) => top + plotH - (v / yMax) * plotH;
  const slot = plotW / bars.length;
  const bw = Math.min(64, slot * 0.56);

  const ticks = [];
  for (let v = 0; v <= yMax + step / 2; v += step) ticks.push(v);

  const grid = ticks.map((v) => `
    <line x1="${left}" x2="${W - right}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? 'axis' : 'grid'}"/>
    <text x="${left - 8}" y="${y(v) + 4}" text-anchor="end" class="tick">${esc(formatUsd(v))}</text>`).join('');

  const marks = bars.map((b, i) => {
    const x = left + slot * i + (slot - bw) / 2;
    const cxm = x + bw / 2;
    return `
    <g class="bar" tabindex="0" role="img" aria-label="${esc(`${b.label}${b.sublabel ? ` (${b.sublabel})` : ''}: ${formatUsd(b.value)}`)}" data-tip="${esc(`${b.note}|${formatUsd(b.value)}`)}">
      <rect x="${left + slot * i}" y="${top}" width="${slot}" height="${plotH}" class="hit"/>
      <path d="${barPath(x, y(0), y(b.value), bw, 4)}" fill="${color}" ${b.latest ? 'class="latest"' : ''}/>
      ${b.latest ? `<text x="${cxm}" y="${y(b.value) - 8}" text-anchor="middle" class="value">${esc(formatUsd(b.value))}</text>` : ''}
      <text x="${cxm}" y="${H - bottom + 18}" text-anchor="middle" class="cat">${esc(b.label)}</text>
      ${b.sublabel ? `<text x="${cxm}" y="${H - bottom + 34}" text-anchor="middle" class="cat sub">${esc(b.sublabel)}</text>` : ''}
    </g>`;
  }).join('');

  return `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(description)}">${grid}${marks}</svg>`;
}

/**
 * A number line: where the bear, base and bull values and "your" value sit next to today's price.
 * points: [{ key, label, value }]   price: number
 */
export function valueLine(points, price, { width = 720 } = {}) {
  const W = Math.max(300, Math.round(width)), left = 14, right = 14;
  const values = [...points.map((p) => p.value), price].filter((v) => Number.isFinite(v));
  const max = Math.max(...values, 0) * 1.08 || 1;
  const min = 0;
  const x = (v) => left + ((Math.max(min, Math.min(max, v)) - min) / (max - min)) * (W - left - right);

  // Put each label on the lowest row where it does not run into the label before it.
  const CHAR = 7.4, ROW = 20;
  const sorted = [...points].filter((p) => Number.isFinite(p.value)).sort((a, b) => a.value - b.value);
  const rowEnds = [];
  const placed = sorted.map((p) => {
    // A value at or below zero means "no value for the shares"; it is drawn at zero.
    const text = p.value <= 0 ? `${p.label}: no value` : `${p.label} ${formatPrice(p.value)}`;
    const w = text.length * CHAR;
    const px = x(Math.max(0, p.value));
    const start = Math.max(0, Math.min(W - w, px - w / 2));
    let row = rowEnds.findIndex((end) => end + 10 <= start);
    if (row === -1) { row = rowEnds.length; rowEnds.push(0); }
    rowEnds[row] = start + w;
    return { ...p, text, px, start, row };
  });
  const rows = Math.max(1, rowEnds.length);
  const axisY = 14 + rows * ROW + 12;
  const H = axisY + 54;

  const step = niceStep(max - min, W < 480 ? 3 : 5);
  const ticks = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) ticks.push(v);
  const tickMarks = ticks.map((v) => `
    <line x1="${x(v)}" x2="${x(v)}" y1="${axisY}" y2="${axisY + 5}" class="axis"/>
    <text x="${x(v)}" y="${axisY + 20}" text-anchor="middle" class="tick">${esc(formatPrice(v).replace(/\.00$/, ''))}</text>`).join('');

  const marks = placed.map((p) => {
    const ty = 14 + (rows - 1 - p.row) * ROW + 4;
    return `
      <g class="vl-case ${p.key === 'you' ? 'you' : ''}">
        <line x1="${p.px}" x2="${p.px}" y1="${ty + 5}" y2="${axisY}" class="stem"/>
        <circle cx="${p.px}" cy="${axisY}" r="${p.key === 'you' ? 6 : 4.5}"/>
        <text x="${p.start}" y="${ty}" class="vl-label">${esc(p.text)}</text>
      </g>`;
  }).join('');

  let priceMark = '';
  if (Number.isFinite(price)) {
    const text = `Today's price ${formatPrice(price)}`;
    const w = text.length * CHAR * 1.05;
    const pxp = x(price);
    const start = Math.max(0, Math.min(W - w, pxp - w / 2));
    priceMark = `
      <g class="vl-price">
        <line x1="${pxp}" x2="${pxp}" y1="${axisY - 12}" y2="${axisY + 30}"/>
        <text x="${start}" y="${axisY + 46}" class="vl-label">${esc(text)}</text>
      </g>`;
  }

  const summary = `${placed.map((p) => p.text).join(', ')}. Today's price ${formatPrice(price)}.`;
  return `<svg class="chart value-line" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(summary)}">
    <line x1="${left}" x2="${W - right}" y1="${axisY}" y2="${axisY}" class="axis"/>${tickMarks}${priceMark}${marks}</svg>`;
}

/** Hover and keyboard-focus pop-up for bars. Call once per chart container. */
export function attachBarTips(container) {
  container.querySelector('.chart-tip')?.remove();
  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  tip.hidden = true;
  container.appendChild(tip);
  const show = (g) => {
    const [label, value] = g.dataset.tip.split('|');
    tip.innerHTML = `<strong>${esc(value)}</strong><span>${esc(label)}</span>`;
    tip.hidden = false;
    const box = container.getBoundingClientRect();
    const r = g.querySelector('path').getBoundingClientRect();
    const xMid = r.left + r.width / 2 - box.left;
    tip.style.left = `${Math.max(4, Math.min(box.width - tip.offsetWidth - 4, xMid - tip.offsetWidth / 2))}px`;
    tip.style.top = `${Math.max(0, r.top - box.top - tip.offsetHeight - 8)}px`;
  };
  const hide = () => { tip.hidden = true; };
  for (const g of container.querySelectorAll('.bar')) {
    g.addEventListener('pointerenter', () => show(g));
    g.addEventListener('pointerleave', hide);
    g.addEventListener('focus', () => show(g));
    g.addEventListener('blur', hide);
  }
}
