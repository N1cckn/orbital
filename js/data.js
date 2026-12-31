// Loads the JSON files in /data and runs the shared math on them.
// Nothing here creates a number: if a file is missing, the figure is "Not available".

import { analyze, defaultCases, upcomingEvents } from './calc.js';

async function getJson(path, { optional = false } = {}) {
  try {
    const res = await fetch(path, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    return await res.json();
  } catch (err) {
    if (optional) return null;
    throw err;
  }
}

let cache = null;

/** Everything except the satellite orbits (those are loaded only by the globe). */
export function loadData() {
  if (!cache) cache = build();
  return cache;
}

async function build() {
  const [registry, eventsFile, status, casesFile, takesFile] = await Promise.all([
    getJson('data/companies.json'),
    getJson('data/events.json', { optional: true }),
    getJson('data/status.json', { optional: true }),
    getJson('data/cases.json', { optional: true }),
    getJson('data/takes.json', { optional: true }),
  ]);
  const companies = await Promise.all(registry.companies.map(async (company) => {
    const [fund, prices] = await Promise.all([
      getJson(`data/fundamentals/${company.ticker}.json`, { optional: true }),
      getJson(`data/prices/${company.ticker}.json`, { optional: true }),
    ]);
    const analysis = fund ? analyze(fund, prices) : null;
    // A company can flag figures that an event has overtaken (see "caveat" in data/companies.json).
    // The label is shown next to each flagged figure wherever it appears.
    if (analysis && company.caveat) {
      for (const key of company.caveat.metrics) if (analysis.metrics[key]?.value != null) analysis.metrics[key].caveat = company.caveat.label;
    }
    return { company, fund, prices, analysis };
  }));
  const byTicker = Object.fromEntries(companies.map((c) => [c.company.ticker, c]));

  // The "mature company" multiple used by the starting cases is Lockheed Martin's own EV to sales.
  const matureMultiple = byTicker.LMT?.analysis?.metrics.ev_to_sales.value ?? null;
  for (const c of companies) {
    const m = c.analysis?.metrics;
    const custom = casesFile?.cases?.[c.company.ticker] ?? null;
    c.cases = custom ?? (m ? defaultCases({ recentGrowth: m.revenue_growth.value, evToSales: m.ev_to_sales.value, matureMultiple }) : null);
    c.casesAreCustom = Boolean(custom);
    c.take = takesFile?.takes?.[c.company.ticker] ?? null;
  }

  const today = localToday();
  return {
    companies, byTicker, status, today, matureMultiple,
    eventsFor: (ticker) => upcomingEvents(eventsFile?.events ?? [], today, ticker),
  };
}

/** Today's date where the reader is, as YYYY-MM-DD. */
export function localToday() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

let satellites = null;
export function loadSatellites() {
  if (!satellites) satellites = getJson('data/satellites.json');
  return satellites;
}

let stars = null;
export function loadStars() {
  if (!stars) stars = getJson('data/stars.json');
  return stars;
}

/** Whole days between two YYYY-MM-DD dates. */
export const daysApart = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
