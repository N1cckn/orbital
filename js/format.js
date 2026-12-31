// Turns numbers and dates into the text shown on the page.
// Used by the page and checked by the tests, so what is displayed always matches the math.

const MINUS = '\u2212'; // a real minus sign, easier to read than a hyphen
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const NOT_AVAILABLE = 'Not available';

const sign = (v) => (v < 0 ? MINUS : '');

/** $882M, $79.1B, $2.05T */
export function formatUsd(v) {
  if (v == null || !Number.isFinite(v)) return NOT_AVAILABLE;
  const a = Math.abs(v);
  if (a >= 1e12) return `${sign(v)}$${(a / 1e12).toFixed(2)}T`;
  if (a >= 1e9) return `${sign(v)}$${(a / 1e9).toFixed(a >= 1e11 ? 0 : 1)}B`;
  if (a >= 1e6) return `${sign(v)}$${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1)}M`;
  return `${sign(v)}$${Math.round(a).toLocaleString('en-US')}`;
}

/** 59.0% (with a leading + for growth figures when asked) */
export function formatPct(v, { plus = false } = {}) {
  if (v == null || !Number.isFinite(v)) return NOT_AVAILABLE;
  const a = Math.abs(v * 100);
  const digits = a >= 1000 ? 0 : 1;
  return `${v < 0 ? MINUS : plus ? '+' : ''}${a.toFixed(digits)}%`;
}

/** 38.3x */
export function formatMultiple(v) {
  if (v == null || !Number.isFinite(v)) return NOT_AVAILABLE;
  return `${sign(v)}${Math.abs(v).toFixed(Math.abs(v) >= 100 ? 0 : 1)}x`;
}

/** 632.0M, 13.58B */
export function formatCount(v) {
  if (v == null || !Number.isFinite(v)) return NOT_AVAILABLE;
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  return Math.round(v).toLocaleString('en-US');
}

/** $53.46 */
export function formatPrice(v) {
  if (v == null || !Number.isFinite(v)) return NOT_AVAILABLE;
  return `${sign(v)}$${Math.abs(v).toFixed(2)}`;
}

/** The display text for any metric produced by js/calc.js. */
export function formatMetric(metric, opts = {}) {
  if (!metric || metric.value == null) return NOT_AVAILABLE;
  switch (metric.kind) {
    case 'usd': return formatUsd(metric.value);
    case 'pct': return formatPct(metric.value, opts);
    case 'multiple': return formatMultiple(metric.value);
    case 'count': return formatCount(metric.value);
    case 'usd_per_share': return formatPrice(metric.value);
    default: return String(metric.value);
  }
}

/** "Sep 30, 2026" from "2026-09-30". Dates are plain calendar dates, so no time zones are involved. */
export function formatDate(iso) {
  if (!iso) return NOT_AVAILABLE;
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

/** An event date, only as precise as its source: "Feb 25, 2027", "Feb 2027", "Jan to Mar 2027". */
export function formatEventDate(date) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return formatDate(date);
  if (/^\d{4}-\d{2}$/.test(date)) { const [y, m] = date.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; }
  const q = /^(\d{4})-Q([1-4])$/.exec(date);
  if (q) { const s = (Number(q[2]) - 1) * 3; return `${MONTHS[s]} to ${MONTHS[s + 2]} ${q[1]}`; }
  const h = /^(\d{4})-H([12])$/.exec(date);
  if (h) return h[2] === '1' ? `Jan to Jun ${h[1]}` : `Jul to Dec ${h[1]}`;
  return date;
}

/** "12 months to Sep 30, 2026", "As of Sep 30, 2026", ... */
export function formatPeriod(period) {
  if (!period) return '';
  switch (period.type) {
    case 'ttm': return `12 months to ${formatDate(period.end)}`;
    case 'fiscal_year': return `Fiscal year to ${formatDate(period.end)}`;
    case 'ytd': return `${formatDate(period.start)} to ${formatDate(period.end)}`;
    case 'range': return `${formatDate(period.start)} to ${formatDate(period.end)}`;
    default: return `As of ${formatDate(period.end)}`;
  }
}
