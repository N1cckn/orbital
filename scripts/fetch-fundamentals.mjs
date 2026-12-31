// Fetches company fundamentals from SEC EDGAR and saves them to data/fundamentals/<TICKER>.json.
//
// What it stores: the raw numbers exactly as each company reported them, each with the form
// type, period, filing date and a link to the filing. It does NOT store ratios. Ratios are
// calculated from these inputs by js/calc.js, so the site and the tests use the same math.
//
// If a company's fetch fails, its existing file is left untouched (the site keeps showing the
// last good data with its real dates) and the failure is recorded in data/status.json.
//
// Run:  node scripts/fetch-fundamentals.mjs            (all companies)
//       node scripts/fetch-fundamentals.mjs RKLB LMT   (only these)

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { secGetJson, secGetText, filingUrl, sleep } from './lib/sec.mjs';
import { updateStatus } from './lib/status.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Which XBRL tags to look for, in order of preference, for each income/cash-flow line.
// A company entry in data/companies.json can override any of these under "sec".
const DEFAULT_FLOW_CONCEPTS = {
  revenue: ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax'],
  cost_of_revenue: ['CostOfRevenue', 'CostOfGoodsAndServicesSold'],
  gross_profit: ['GrossProfit'],
  operating_income: ['OperatingIncomeLoss'],
  net_income: ['NetIncomeLoss'],
  operating_cash_flow: ['NetCashProvidedByUsedInOperatingActivities'],
  capex: ['PaymentsToAcquirePropertyPlantAndEquipment'],
};
// Some companies report capitalized software on its own line, outside "purchases of property and
// equipment". For those, companies.json lists that tag under sec.capex_software and js/calc.js
// adds the two lines together to get capital expenditures.
// A few companies do not tag an "operating income" line. For those, companies.json lists the tag
// for total operating costs under sec.total_operating_costs, and js/calc.js works out operating
// income as revenue minus total operating costs.
const FLOW_LABELS = {
  revenue: 'Revenue',
  cost_of_revenue: 'Cost of revenue',
  gross_profit: 'Gross profit',
  total_operating_costs: 'Total operating costs and expenses',
  operating_income: 'Operating income',
  net_income: 'Net income',
  operating_cash_flow: 'Cash from operations',
  capex: 'Purchases of property and equipment',
  capex_software: 'Capitalized software',
};
const BACKLOG_CONCEPT = 'RevenueRemainingPerformanceObligation';

const DAY = 86400000;
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const shiftYears = (iso, n) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCFullYear(d.getUTCFullYear() + n);
  return d.toISOString().slice(0, 10);
};
const near = (a, b, tol = 10) => Math.abs(days(a, b)) <= tol;
const isReport = (form) => (/^10-[KQ]/.test(form) ? 1 : 0);

/** Turn one SEC "company facts" entry into the record we store. */
function toFact(entry, concept, cik, docs) {
  const doc = docs.get(entry.accn);
  return {
    val: entry.val,
    ...(entry.start ? { start: entry.start } : {}),
    end: entry.end,
    form: entry.form,
    filed: entry.filed,
    accn: entry.accn,
    url: filingUrl(cik, entry.accn, doc?.primaryDocument),
    concept: `us-gaap:${concept}`,
    entry: 'sec-xbrl',
  };
}

/** All USD entries for the given tags, one per reporting period. */
function pool(usGaap, concepts, cik, docs, manual = []) {
  // Companies sometimes tag the same line under more than one name (for example a rounded figure
  // quoted in the text and the exact figure in the income statement). Use the tag the company
  // uses in its most recent report first; the order in the list only breaks ties.
  const lastUsed = (concept) => (usGaap[concept]?.units?.USD ?? [])
    .filter((e) => isReport(e.form)).reduce((latest, e) => (e.end > latest ? e.end : latest), '');
  const ranked = concepts
    .map((concept, listed) => ({ concept, listed, last: lastUsed(concept) }))
    .sort((a, b) => (a.last === b.last ? a.listed - b.listed : a.last < b.last ? 1 : -1));
  const byPeriod = new Map();
  ranked.forEach(({ concept }, rank) => {
    const entries = usGaap[concept]?.units?.USD ?? [];
    for (const e of entries) {
      const key = `${e.start ?? ''}|${e.end}`;
      const cur = byPeriod.get(key);
      // Within a tag prefer annual and quarterly reports over other forms (proxy statements
      // repeat some figures), then the most recently filed value, because a later filing
      // carries any restatement of an earlier period.
      const better = !cur || rank < cur.rank
        || (rank === cur.rank && (isReport(e.form) > isReport(cur.e.form)
          || (isReport(e.form) === isReport(cur.e.form) && e.filed > cur.e.filed)));
      if (better) byPeriod.set(key, { e, concept, rank });
    }
  });
  const facts = [...byPeriod.values()].map(({ e, concept }) => toFact(e, concept, cik, docs));
  // Hand-entered facts (see data/manual) fill periods the SEC feed does not cover.
  for (const m of manual) {
    const key = `${m.start ?? ''}|${m.end}`;
    if (!byPeriod.has(key)) facts.push(m);
  }
  return facts;
}

/** Pick the pieces needed for a trailing-twelve-month figure: last full year + this year to date - same stretch last year. */
function pickFlow(facts) {
  const durations = facts.filter((f) => f.start);
  const annuals = durations
    .filter((f) => { const n = days(f.start, f.end); return n >= 350 && n <= 380; })
    .sort((a, b) => (a.end < b.end ? 1 : -1));
  if (!annuals.length) return null;
  const annual = annuals[0];

  const startOfYear = new Date(Date.parse(annual.end) + DAY).toISOString().slice(0, 10);
  const ytd = durations
    .filter((f) => f.end > annual.end && days(f.start, f.end) < 350 && near(f.start, startOfYear))
    .sort((a, b) => (a.end < b.end ? 1 : -1))[0] ?? null;

  const find = (start, end) => durations.find((f) => near(f.start, start) && near(f.end, end)) ?? null;
  const priorAnnual = find(shiftYears(annual.start, -1), shiftYears(annual.end, -1));
  const priorYtd = ytd ? find(shiftYears(ytd.start, -1), shiftYears(ytd.end, -1)) : null;
  const twoAgoYtd = ytd ? find(shiftYears(ytd.start, -2), shiftYears(ytd.end, -2)) : null;

  // A year-to-date figure is only usable for a 12-month total if last year's matching stretch exists.
  const ttm = ytd && priorYtd ? { annual, ytd, prior_ytd: priorYtd } : ytd ? null : { annual };
  let priorTtm = null;
  if (ytd && priorYtd && priorAnnual && twoAgoYtd) priorTtm = { annual: priorAnnual, ytd: priorYtd, prior_ytd: twoAgoYtd };
  else if (!ytd && priorAnnual) priorTtm = { annual: priorAnnual };

  return {
    ttm_inputs: ttm,
    prior_ttm_inputs: priorTtm,
    ytd_inputs: ytd && priorYtd ? { ytd, prior_ytd: priorYtd } : null,
    annual_history: annuals.slice(0, 5).reverse(),
  };
}

/** Latest balance-sheet value for one tag. */
function latestInstant(usGaap, concept, cik, docs) {
  const entries = (usGaap[concept]?.units?.USD ?? []).filter((e) => !e.start);
  if (!entries.length) return null;
  const best = entries.reduce((a, b) => (b.end > a.end || (b.end === a.end && b.filed > a.filed) ? b : a));
  return toFact(best, concept, cik, docs);
}

/** Shares outstanding from the cover page of the latest 10-Q or 10-K, one entry per share class. */
async function fetchShares(cik, filing) {
  const accNoDash = filing.accn.replace(/-/g, '');
  const cikNum = String(Number(cik));
  const index = await secGetJson(`https://www.sec.gov/Archives/edgar/data/${cikNum}/${accNoDash}/index.json`);
  const xml = index.directory.item.map((i) => i.name).find((n) => n.endsWith('_htm.xml'));
  if (!xml) throw new Error(`no XBRL instance document in ${filing.accn}`);
  const text = await secGetText(`https://www.sec.gov/Archives/edgar/data/${cikNum}/${accNoDash}/${xml}`);

  const contexts = new Map();
  for (const m of text.matchAll(/<(?:xbrli:)?context id="([^"]+)">([\s\S]*?)<\/(?:xbrli:)?context>/g)) {
    const members = [...m[2].matchAll(/<xbrldi:explicitMember[^>]*>([^<]+)</g)].map((x) => x[1].trim());
    const instant = /<(?:xbrli:)?instant>([^<]+)</.exec(m[2])?.[1]?.trim();
    contexts.set(m[1], { members, instant });
  }
  const classes = [];
  for (const m of text.matchAll(/<dei:EntityCommonStockSharesOutstanding\b([^>]*)>([^<]+)</g)) {
    const ctx = contexts.get(/contextRef="([^"]+)"/.exec(m[1])?.[1]);
    if (!ctx?.instant) continue;
    const member = ctx.members.find((x) => /Class/i.test(x)) ?? null;
    const label = member
      ? member.replace(/^.*:/, '').replace(/Member$/, '').replace(/^Common/, '').replace(/([a-z])([A-Z])/g, '$1 $2').trim()
      : 'Common stock';
    classes.push({
      class: label,
      val: Number(m[2]),
      end: ctx.instant,
      form: filing.form,
      filed: filing.filed,
      accn: filing.accn,
      url: filing.url,
      concept: 'dei:EntityCommonStockSharesOutstanding',
      entry: 'sec-xbrl',
    });
  }
  if (!classes.length) throw new Error(`no cover-page share count found in ${filing.accn}`);
  return classes;
}

async function loadManual(company) {
  if (!company.manual_facts) return {};
  const raw = JSON.parse(await readFile(path.join(ROOT, company.manual_facts), 'utf8'));
  const byMetric = {};
  for (const f of raw.facts) {
    (byMetric[f.metric] ??= []).push({
      val: f.val, start: f.start, end: f.end,
      form: raw.source.form, filed: raw.source.filed, accn: raw.source.accn, url: raw.source.url,
      concept: null, entry: 'hand-entered', where: f.where,
    });
  }
  return byMetric;
}

async function buildCompany(company) {
  const cik = company.cik;
  const [facts, subs] = [
    await secGetJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`),
    await secGetJson(`https://data.sec.gov/submissions/CIK${cik}.json`),
  ];
  const usGaap = facts.facts['us-gaap'] ?? {};
  const recent = subs.filings.recent;
  const docs = new Map();
  recent.accessionNumber.forEach((accn, i) => docs.set(accn, {
    form: recent.form[i], filed: recent.filingDate[i], period: recent.reportDate[i], primaryDocument: recent.primaryDocument[i],
  }));
  const manual = await loadManual(company);

  const wanted = { ...DEFAULT_FLOW_CONCEPTS };
  if (company.sec?.total_operating_costs) wanted.total_operating_costs = company.sec.total_operating_costs;
  if (company.sec?.capex_software) wanted.capex_software = company.sec.capex_software;
  const flow = {};
  for (const [metric, defaults] of Object.entries(wanted)) {
    const concepts = company.sec?.[metric] ?? defaults;
    const picked = pickFlow(pool(usGaap, concepts, cik, docs, manual[metric]));
    if (picked?.ttm_inputs) flow[metric] = { label: FLOW_LABELS[metric], ...picked };
  }
  if (!flow.revenue) throw new Error('no usable revenue figures found');
  // Every line must cover the same period as revenue. A tag the company stopped using years ago
  // would otherwise slip through with old numbers; those lines are dropped, not shown.
  const periodEnd = (m) => (m.ttm_inputs.ytd ?? m.ttm_inputs.annual).end;
  for (const metric of Object.keys(flow)) {
    if (periodEnd(flow[metric]) !== periodEnd(flow.revenue)) delete flow[metric];
  }

  const component = (list) => list.map(({ concept, label }) => {
    const f = latestInstant(usGaap, concept, cik, docs);
    if (!f) throw new Error(`balance-sheet tag not found: ${concept}`);
    return { label, ...f };
  });
  const cash = component(company.sec.cash);
  const debt = component(company.sec.debt);
  const balanceDate = cash[0].end;
  for (const f of [...cash, ...debt]) {
    if (f.end !== balanceDate) throw new Error(`balance-sheet dates do not match: ${f.concept} is ${f.end}, expected ${balanceDate}`);
  }
  const backlog = latestInstant(usGaap, BACKLOG_CONCEPT, cik, docs);

  // Latest quarterly or annual report: used for the cover-page share count.
  const idx = recent.form.findIndex((f) => f === '10-Q' || f === '10-K');
  if (idx < 0) throw new Error('no 10-Q or 10-K found');
  const latest = {
    form: recent.form[idx], filed: recent.filingDate[idx], period: recent.reportDate[idx], accn: recent.accessionNumber[idx],
    url: filingUrl(cik, recent.accessionNumber[idx], recent.primaryDocument[idx]),
  };
  const shares = await fetchShares(cik, latest);

  return {
    ticker: company.ticker,
    cik,
    entity_name: facts.entityName,
    source: 'SEC EDGAR (XBRL company facts and filing documents)',
    fetched_at: new Date().toISOString(),
    latest_report: latest,
    flow,
    balance: {
      as_of: balanceDate,
      cash: { label: 'Cash and short-term investments', components: cash },
      debt: { label: 'Total debt', components: debt },
      ...(backlog && backlog.end === balanceDate ? { backlog: { label: 'Contracted backlog (remaining performance obligations)', ...backlog } } : {}),
    },
    shares: { label: 'Shares outstanding (all classes)', as_of: shares[0].end, classes: shares },
  };
}

async function main() {
  const registry = JSON.parse(await readFile(path.join(ROOT, 'data/companies.json'), 'utf8'));
  const only = process.argv.slice(2).map((t) => t.toUpperCase());
  const list = registry.companies.filter((c) => !only.length || only.includes(c.ticker));
  await mkdir(path.join(ROOT, 'data/fundamentals'), { recursive: true });

  let failures = 0;
  for (const company of list) {
    try {
      const out = await buildCompany(company);
      await writeFile(path.join(ROOT, `data/fundamentals/${company.ticker}.json`), JSON.stringify(out, null, 2) + '\n');
      await updateStatus(ROOT, 'fundamentals', company.ticker, { ok: true });
      console.log(`ok    ${company.ticker}  latest report ${out.latest_report.form} for ${out.latest_report.period}`);
    } catch (err) {
      failures++;
      await updateStatus(ROOT, 'fundamentals', company.ticker, { ok: false, error: String(err.message ?? err) });
      console.error(`FAIL  ${company.ticker}  ${err.message ?? err}  (kept the existing file)`);
    }
    await sleep(300);
  }
  if (failures) process.exitCode = 1;
}

main();
