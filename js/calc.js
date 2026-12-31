// All of the site's financial math lives in this one file.
//
// The page and the automated tests both import it, so a number on screen is always the result
// of a formula below applied to figures stored in /data. Nothing here invents, smooths or
// estimates a value: when an input is missing, the result is "not available" with a reason.
//
// Plain-English definitions (also shown on the site):
//   Last 12 months      = last full fiscal year + this year so far - the same stretch last year
//   Capital expenditures = purchases of property and equipment (+ capitalized software if separate)
//   Free cash flow      = cash from operations - capital expenditures
//   Market value        = share price x shares outstanding (all share classes)
//   Net debt            = total debt - cash and short-term investments (negative means net cash)
//   Enterprise value    = market value + net debt
//   Price to sales      = market value / revenue
//   EV to sales         = enterprise value / revenue
//   Price to earnings   = market value / net income (only when the company is profitable)

const DAY = 86400000;
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

/** A result that could not be calculated, with the reason shown to the reader. */
const unavailable = (key, label, kind, reason) => ({ key, label, kind, value: null, unavailable: reason, inputs: [], formula: null, period: null });

/** Collapse a list of input facts into the distinct filings they came from. */
export function sourcesOf(inputs) {
  const seen = new Map();
  for (const f of inputs) {
    if (!f?.url) continue;
    const key = `${f.url}|${f.form}`;
    if (!seen.has(key)) seen.set(key, { form: f.form, filed: f.filed ?? f.retrieved ?? null, url: f.url, name: f.source_name ?? null });
  }
  return [...seen.values()];
}

// ---------------------------------------------------------------------------------------
// Income-statement and cash-flow lines (figures that cover a period of time)
// ---------------------------------------------------------------------------------------

/** Add up a 12-month figure from its stored pieces. */
export function sumTtm(pieces) {
  if (!pieces) return null;
  if (pieces.ytd) return pieces.annual.val + pieces.ytd.val - pieces.prior_ytd.val;
  return pieces.annual.val;
}

function periodOf(pieces) {
  if (pieces.ytd) {
    // The 12 months ending at the latest quarter.
    const end = pieces.ytd.end;
    const start = new Date(Date.parse(pieces.prior_ytd.end) + DAY).toISOString().slice(0, 10);
    return { type: 'ttm', start, end };
  }
  return { type: 'fiscal_year', start: pieces.annual.start, end: pieces.annual.end };
}

const piecesList = (p) => (p.ytd
  ? [{ role: 'Last full fiscal year', ...p.annual }, { role: 'This fiscal year so far', ...p.ytd }, { role: 'Same stretch last year (subtracted)', ...p.prior_ytd }]
  : [{ role: 'Last full fiscal year', ...p.annual }]);

/** One reported line (revenue, net income, ...) over the last 12 months. */
export function flowMetric(fund, key, label) {
  const line = fund.flow?.[key];
  if (!line?.ttm_inputs) return unavailable(key, label, 'usd', 'Not reported by the company in a form the SEC data feed carries.');
  const p = line.ttm_inputs;
  return {
    key, label, kind: 'usd',
    value: sumTtm(p),
    period: periodOf(p),
    inputs: piecesList(p),
    formula: p.ytd ? 'Last full fiscal year + this fiscal year so far - the same stretch last year' : 'Last full fiscal year, as reported',
  };
}

/** Revenue growth. Uses 12 months vs the 12 months before when the filings allow it. */
export function revenueGrowth(fund) {
  const key = 'revenue_growth';
  const label = 'Revenue growth';
  const line = fund.flow?.revenue;
  if (!line) return unavailable(key, label, 'pct', 'No revenue figures available.');
  const now = line.ttm_inputs;
  const before = line.prior_ttm_inputs;
  if (now && before) {
    return {
      key, label, kind: 'pct',
      value: sumTtm(now) / sumTtm(before) - 1,
      basis: 'ttm',
      basis_label: 'last 12 months vs the 12 months before',
      period: periodOf(now),
      inputs: [...piecesList(now), ...piecesList(before).map((f) => ({ ...f, role: `Year-earlier figure: ${f.role.toLowerCase()}` }))],
      formula: 'Revenue for the last 12 months / revenue for the 12 months before - 1',
    };
  }
  if (line.ytd_inputs) {
    const { ytd, prior_ytd } = line.ytd_inputs;
    const months = Math.round(daysBetween(ytd.start, ytd.end) / 30.4);
    return {
      key, label, kind: 'pct',
      value: ytd.val / prior_ytd.val - 1,
      basis: 'ytd',
      basis_label: `first ${months} months of this fiscal year vs the same months a year earlier (not a 12-month figure)`,
      period: { type: 'ytd', start: ytd.start, end: ytd.end },
      inputs: [{ role: 'This fiscal year so far', ...ytd }, { role: 'Same stretch last year', ...prior_ytd }],
      formula: 'Revenue this fiscal year so far / revenue for the same stretch last year - 1',
    };
  }
  return unavailable(key, label, 'pct', 'The filings do not yet cover two comparable periods.');
}

function ratio(key, label, kind, top, bottom, formula, { requirePositiveBottom = true } = {}) {
  if (top.value == null) return unavailable(key, label, kind, top.unavailable);
  if (bottom.value == null) return unavailable(key, label, kind, bottom.unavailable);
  if (requirePositiveBottom && bottom.value <= 0) return unavailable(key, label, kind, `Not meaningful: ${bottom.label.toLowerCase()} is zero or negative.`);
  return { key, label, kind, value: top.value / bottom.value, period: top.period ?? bottom.period, inputs: [...top.inputs, ...bottom.inputs], formula };
}

function difference(key, label, a, b, formula) {
  if (a.value == null) return unavailable(key, label, 'usd', a.unavailable);
  if (b.value == null) return unavailable(key, label, 'usd', b.unavailable);
  return { key, label, kind: 'usd', value: a.value - b.value, period: a.period, inputs: [...a.inputs, ...b.inputs], formula };
}

// ---------------------------------------------------------------------------------------
// Balance-sheet figures (a snapshot on one date)
// ---------------------------------------------------------------------------------------

function sumComponents(key, label, group) {
  if (!group?.components?.length) return unavailable(key, label, 'usd', 'Not available in the latest filing.');
  return {
    key, label, kind: 'usd',
    value: group.components.reduce((s, c) => s + c.val, 0),
    period: { type: 'instant', end: group.components[0].end },
    inputs: group.components.map((c) => ({ role: c.label, ...c })),
    formula: group.components.length > 1 ? group.components.map((c) => c.label).join(' + ') : 'As reported',
  };
}

export function sharesOutstanding(fund) {
  const s = fund.shares;
  if (!s?.classes?.length) return unavailable('shares', 'Shares outstanding', 'count', 'Not available in the latest filing.');
  return {
    key: 'shares', label: 'Shares outstanding', kind: 'count',
    value: s.classes.reduce((sum, c) => sum + c.val, 0),
    period: { type: 'instant', end: s.as_of },
    inputs: s.classes.map((c) => ({ role: s.classes.length > 1 ? `${c.class} shares` : 'Shares on the report cover page', ...c })),
    formula: s.classes.length > 1 ? 'All share classes added together' : 'As reported on the cover page of the latest report',
  };
}

// ---------------------------------------------------------------------------------------
// Share price
// ---------------------------------------------------------------------------------------

/** The latest stored closing price, with where it came from. */
export function latestPrice(prices) {
  const closes = prices?.closes ?? [];
  if (!closes.length) return unavailable('price', 'Share price', 'usd_per_share', 'No share price is stored yet.');
  const last = closes.reduce((a, b) => (b.date > a.date ? b : a));
  return {
    key: 'price', label: 'Share price', kind: 'usd_per_share',
    value: last.close,
    period: { type: 'instant', end: last.date },
    price_kind: prices.kind,
    inputs: [{ role: 'Closing share price', val: last.close, end: last.date, form: prices.kind === 'feed' ? 'Daily price feed' : 'Price entered by hand', retrieved: prices.source.retrieved ?? null, url: prices.source.url, source_name: prices.source.name }],
    formula: prices.kind === 'feed' ? 'Latest daily closing price from the price feed' : 'One closing price copied by hand from the cited page',
  };
}

/**
 * Price change over the last year. Returned as "not available" unless the stored history really
 * covers a full year: a company that listed six months ago does not get a one-year return.
 */
export function oneYearReturn(prices) {
  const key = 'return_1y';
  const label = 'One-year price change';
  const closes = [...(prices?.closes ?? [])].sort((a, b) => (a.date < b.date ? -1 : 1));
  if (closes.length < 2) return unavailable(key, label, 'pct', 'Needs a daily price history, which is not stored yet.');
  const last = closes[closes.length - 1];
  const target = new Date(Date.parse(last.date) - 365 * DAY).toISOString().slice(0, 10);
  // The closing price on, or within a week before, the date one year earlier.
  const start = [...closes].reverse().find((c) => c.date <= target);
  if (!start || daysBetween(start.date, target) > 7) return unavailable(key, label, 'pct', 'The stored price history is shorter than one year.');
  const src = { form: 'Daily price feed', url: prices.source.url, source_name: prices.source.name };
  return {
    key, label, kind: 'pct',
    value: last.close / start.close - 1,
    period: { type: 'range', start: start.date, end: last.date },
    inputs: [{ role: 'Latest close', val: last.close, end: last.date, ...src }, { role: 'Close one year earlier', val: start.close, end: start.date, ...src }],
    formula: 'Latest closing price / closing price one year earlier - 1',
  };
}

// ---------------------------------------------------------------------------------------
// Everything shown for one company
// ---------------------------------------------------------------------------------------

export function analyze(fund, prices) {
  const revenue = flowMetric(fund, 'revenue', 'Revenue');
  const costOfRevenue = flowMetric(fund, 'cost_of_revenue', 'Cost of revenue');
  const netIncome = flowMetric(fund, 'net_income', 'Net income');
  const operatingCashFlow = flowMetric(fund, 'operating_cash_flow', 'Cash from operations');
  // Capital expenditures: purchases of property and equipment, plus capitalized software when
  // the company reports that on a separate line.
  let capex = flowMetric(fund, 'capex', 'Capital expenditures');
  if (capex.value != null && fund.flow?.capex_software?.ttm_inputs) {
    const software = flowMetric(fund, 'capex_software', 'Capitalized software');
    capex = {
      ...capex,
      value: capex.value + software.value,
      inputs: [
        ...capex.inputs.map((f) => ({ ...f, role: `Property and equipment: ${f.role.toLowerCase()}` })),
        ...software.inputs.map((f) => ({ ...f, role: `Capitalized software: ${f.role.toLowerCase()}` })),
      ],
      formula: 'Purchases of property and equipment + capitalized software, each for the last 12 months',
    };
  }

  // Gross profit: use the company's own line when it reports one, otherwise revenue - cost of revenue.
  let grossProfit = flowMetric(fund, 'gross_profit', 'Gross profit');
  if (grossProfit.value == null && costOfRevenue.value != null) {
    grossProfit = { ...difference('gross_profit', 'Gross profit', revenue, costOfRevenue, 'Revenue - cost of revenue'), derived: true };
  } else if (grossProfit.value == null) {
    grossProfit = unavailable('gross_profit', 'Gross profit', 'usd', 'The company does not report a cost-of-revenue line, so gross profit cannot be worked out.');
  }

  // Operating income: the company's own line, otherwise revenue - total operating costs.
  let operatingIncome = flowMetric(fund, 'operating_income', 'Operating income');
  if (operatingIncome.value == null && fund.flow?.total_operating_costs) {
    const costs = flowMetric(fund, 'total_operating_costs', 'Total operating costs');
    operatingIncome = { ...difference('operating_income', 'Operating income', revenue, costs, 'Revenue - total operating costs'), derived: true };
  }

  const freeCashFlow = difference('free_cash_flow', 'Free cash flow', operatingCashFlow, capex, 'Cash from operations - capital expenditures');
  const growth = revenueGrowth(fund);
  const grossMargin = ratio('gross_margin', 'Gross margin', 'pct', grossProfit, revenue, 'Gross profit / revenue');
  const operatingMargin = ratio('operating_margin', 'Operating margin', 'pct', operatingIncome, revenue, 'Operating income / revenue');
  const fcfMargin = ratio('fcf_margin', 'Free cash flow margin', 'pct', freeCashFlow, revenue, 'Free cash flow / revenue');

  const cash = sumComponents('cash', 'Cash and short-term investments', fund.balance?.cash);
  const debt = sumComponents('debt', 'Total debt', fund.balance?.debt);
  const netDebt = difference('net_debt', 'Net debt', debt, cash, 'Total debt - cash and short-term investments');
  const backlog = fund.balance?.backlog
    ? { key: 'backlog', label: 'Contracted backlog', kind: 'usd', value: fund.balance.backlog.val, period: { type: 'instant', end: fund.balance.backlog.end }, inputs: [{ role: 'Remaining performance obligations', ...fund.balance.backlog }], formula: 'As reported in the filing as "remaining performance obligations": revenue under signed contracts that has not been earned yet' }
    : unavailable('backlog', 'Contracted backlog', 'usd', 'The company does not report this figure in the SEC data feed.');
  const shares = sharesOutstanding(fund);

  const price = latestPrice(prices);
  let marketCap;
  if (price.value == null) marketCap = unavailable('market_cap', 'Market value', 'usd', price.unavailable);
  else if (shares.value == null) marketCap = unavailable('market_cap', 'Market value', 'usd', shares.unavailable);
  else marketCap = { key: 'market_cap', label: 'Market value', kind: 'usd', value: price.value * shares.value, period: price.period, inputs: [...price.inputs, ...shares.inputs], formula: 'Share price x shares outstanding' };

  let enterpriseValue;
  if (marketCap.value == null) enterpriseValue = unavailable('enterprise_value', 'Enterprise value', 'usd', marketCap.unavailable);
  else if (netDebt.value == null) enterpriseValue = unavailable('enterprise_value', 'Enterprise value', 'usd', netDebt.unavailable);
  else enterpriseValue = { key: 'enterprise_value', label: 'Enterprise value', kind: 'usd', value: marketCap.value + netDebt.value, period: marketCap.period, inputs: [...marketCap.inputs, ...netDebt.inputs], formula: 'Market value + net debt' };

  const priceToSales = ratio('price_to_sales', 'Price to sales', 'multiple', marketCap, revenue, 'Market value / revenue for the last 12 months');
  const evToSales = ratio('ev_to_sales', 'EV to sales', 'multiple', enterpriseValue, revenue, 'Enterprise value / revenue for the last 12 months');
  const priceToEarnings = ratio('price_to_earnings', 'Price to earnings', 'multiple', marketCap, netIncome, 'Market value / net income for the last 12 months');

  const metrics = {
    revenue, revenue_growth: growth, cost_of_revenue: costOfRevenue, gross_profit: grossProfit, gross_margin: grossMargin,
    operating_income: operatingIncome, operating_margin: operatingMargin, net_income: netIncome,
    operating_cash_flow: operatingCashFlow, capex, free_cash_flow: freeCashFlow, fcf_margin: fcfMargin,
    cash, debt, net_debt: netDebt, backlog, shares,
    price, market_cap: marketCap, enterprise_value: enterpriseValue,
    price_to_sales: priceToSales, ev_to_sales: evToSales, price_to_earnings: priceToEarnings,
    return_1y: oneYearReturn(prices),
  };
  for (const m of Object.values(metrics)) m.sources = sourcesOf(m.inputs);
  return {
    ticker: fund.ticker,
    report: fund.latest_report,
    fetched_at: fund.fetched_at,
    metrics,
    history: annualHistory(fund),
  };
}

/** Revenue and operating income by fiscal year, for the chart. Only years the filings report. */
export function annualHistory(fund) {
  const rev = fund.flow?.revenue?.annual_history ?? [];
  const opLine = fund.flow?.operating_income?.annual_history ?? null;
  const costLine = fund.flow?.total_operating_costs?.annual_history ?? null;
  return rev.map((r) => {
    const sameYear = (f) => f.end === r.end;
    let op = opLine?.find(sameYear) ?? null;
    let opVal = op ? op.val : null;
    if (opVal == null && costLine) {
      const c = costLine.find(sameYear);
      if (c) { op = c; opVal = r.val - c.val; }
    }
    return { fiscal_year_end: r.end, revenue: r.val, operating_income: opVal, sources: sourcesOf([r, op]) };
  });
}

// ---------------------------------------------------------------------------------------
// Valuation model (the sliders)
// ---------------------------------------------------------------------------------------
//
// One deliberately simple model, the same for every company:
//   1. Grow today's revenue at a chosen rate for five years.
//   2. Value the company in year five at a chosen multiple of that revenue.
//   3. Discount that value back to today at a chosen yearly rate.
//   4. Subtract net debt and divide by the share count to get a value per share.
// It ignores dividends, buybacks, new shares and changes in debt along the way.

export const VALUATION_YEARS = 5;

export function impliedValue({ revenue, netDebt, shares }, { growth, multiple, discount }, years = VALUATION_YEARS) {
  if (![revenue, netDebt, shares, growth, multiple, discount].every(Number.isFinite) || shares <= 0) return null;
  const futureRevenue = revenue * (1 + growth) ** years;
  const futureEnterpriseValue = futureRevenue * multiple;
  const enterpriseValueToday = futureEnterpriseValue / (1 + discount) ** years;
  const equityValue = enterpriseValueToday - netDebt;
  return { futureRevenue, futureEnterpriseValue, enterpriseValueToday, equityValue, perShare: equityValue / shares };
}

/** The yearly revenue growth that would make the model's value per share equal today's price. */
export function impliedGrowth({ revenue, netDebt, shares, price }, { multiple, discount }, years = VALUATION_YEARS) {
  if (![revenue, netDebt, shares, price, multiple, discount].every(Number.isFinite) || revenue <= 0 || multiple <= 0) return null;
  const enterpriseValueNeeded = price * shares + netDebt;
  if (enterpriseValueNeeded <= 0) return null;
  return (enterpriseValueNeeded * (1 + discount) ** years / (revenue * multiple)) ** (1 / years) - 1;
}

/**
 * Starting assumptions for the bear, base and bull cases. These follow one fixed rule for every
 * company so that no case is hand-tuned. A company entry in data/cases.json replaces them.
 *
 *   Growth (a year, for five years). Fast growth usually fades as a company gets bigger, so:
 *     bull = the recent growth rate holds            (capped at 50%)
 *     base = growth fades to half the recent rate    (capped at 30%)
 *     bear = growth fades to a quarter of it         (capped at 15%)
 *   Sales multiple in year five. High multiples usually shrink as growth slows, so:
 *     bear = what a mature contractor gets today (Lockheed Martin's EV to sales), or the
 *            company's own multiple if that is already lower
 *     bull = the company's own multiple today, but no more than 5x the mature multiple
 *     base = halfway between bear and bull (geometric mean)
 *   Discount rate: 10% a year in every case.
 */
export const CASE_RULE = { growthShare: { bear: 0.25, base: 0.5, bull: 1 }, growthCap: { bear: 0.15, base: 0.3, bull: 0.5 }, bullMultipleCap: 5, discount: 0.1 };

export function defaultCases({ recentGrowth, evToSales, matureMultiple }) {
  if (![recentGrowth, evToSales, matureMultiple].every(Number.isFinite) || evToSales <= 0 || matureMultiple <= 0) return null;
  const round = (x, places) => Number(x.toFixed(places));
  const bear = Math.min(evToSales, matureMultiple);
  const bull = Math.max(bear, Math.min(evToSales, matureMultiple * CASE_RULE.bullMultipleCap));
  const multiples = { bear, base: Math.sqrt(bear * bull), bull };
  const out = {};
  for (const name of ['bear', 'base', 'bull']) {
    const growth = Math.max(0, Math.min(recentGrowth * CASE_RULE.growthShare[name], CASE_RULE.growthCap[name]));
    out[name] = { growth: round(growth, 2), multiple: round(multiples[name], 1), discount: CASE_RULE.discount }; // whole percents and tenths, so the sliders can show them exactly
  }
  return out;
}

// ---------------------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------------------

/** Last day an event could still happen, given how precisely its date is known. */
export function eventEnd(event) {
  if (event.date_end) return event.date_end;
  const d = event.date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  if (/^\d{4}-\d{2}$/.test(d)) {
    const [y, m] = d.split('-').map(Number);
    return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); // last day of that month
  }
  const q = /^(\d{4})-Q([1-4])$/.exec(d);
  if (q) return new Date(Date.UTC(Number(q[1]), Number(q[2]) * 3, 0)).toISOString().slice(0, 10);
  const h = /^(\d{4})-H([12])$/.exec(d);
  if (h) return new Date(Date.UTC(Number(h[1]), Number(h[2]) * 6, 0)).toISOString().slice(0, 10);
  if (/^\d{4}$/.test(d)) return `${d}-12-31`;
  return null;
}

/** Events that have not passed yet, soonest first. `today` is a YYYY-MM-DD date. */
export function upcomingEvents(events, today, ticker = null) {
  return events
    .filter((e) => (!ticker || e.ticker === ticker))
    .map((e) => ({ ...e, _end: eventEnd(e) }))
    .filter((e) => e._end && e._end >= today)
    .sort((a, b) => (a._end < b._end ? -1 : a._end > b._end ? 1 : 0))
    .map(({ _end, ...e }) => e);
}
