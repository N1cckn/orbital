// CHECK 1: a displayed ratio must match its inputs.
//
// For every company, this recalculates each figure straight from the raw numbers stored in
// /data, using plain arithmetic written out here (not the site's own code), and compares it with
// (a) the value the site's math produces and (b) the text the site displays.

import test from 'node:test';
import assert from 'node:assert/strict';
import { tickers, fundamentals, prices, parseDisplayed } from './helpers.mjs';
import { analyze, impliedValue, impliedGrowth, defaultCases } from '../js/calc.js';
import { formatMetric, NOT_AVAILABLE } from '../js/format.js';

const close = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

/** Twelve-month total, written out independently of js/calc.js. */
function ttm(line) {
  const p = line?.ttm_inputs;
  if (!p) return null;
  return p.ytd ? p.annual.val + p.ytd.val - p.prior_ytd.val : p.annual.val;
}
const sum = (list) => list.reduce((s, x) => s + x.val, 0);

for (const t of tickers) {
  const fund = fundamentals(t);
  const px = prices(t);
  const m = analyze(fund, px).metrics;

  // Independent recalculation from the stored raw inputs.
  const revenue = ttm(fund.flow.revenue);
  const costOfRevenue = ttm(fund.flow.cost_of_revenue);
  const grossProfit = fund.flow.gross_profit ? ttm(fund.flow.gross_profit) : costOfRevenue != null ? revenue - costOfRevenue : null;
  const operatingIncome = fund.flow.operating_income ? ttm(fund.flow.operating_income)
    : fund.flow.total_operating_costs ? revenue - ttm(fund.flow.total_operating_costs) : null;
  const netIncome = ttm(fund.flow.net_income);
  const ocf = ttm(fund.flow.operating_cash_flow);
  const capexPpe = ttm(fund.flow.capex);
  const capex = capexPpe != null && fund.flow.capex_software ? capexPpe + ttm(fund.flow.capex_software) : capexPpe;
  const fcf = ocf != null && capex != null ? ocf - capex : null;
  const cash = sum(fund.balance.cash.components);
  const debt = sum(fund.balance.debt.components);
  const shares = sum(fund.shares.classes);
  const lastClose = px?.closes?.length ? [...px.closes].sort((a, b) => (a.date < b.date ? 1 : -1))[0].close : null;
  const marketCap = lastClose != null ? lastClose * shares : null;
  const ev = marketCap != null ? marketCap + debt - cash : null;
  const prior = fund.flow.revenue.prior_ttm_inputs;
  const priorRevenue = prior ? (prior.ytd ? prior.annual.val + prior.ytd.val - prior.prior_ytd.val : prior.annual.val) : null;
  const ytd = fund.flow.revenue.ytd_inputs;
  const growth = priorRevenue != null ? revenue / priorRevenue - 1 : ytd ? ytd.ytd.val / ytd.prior_ytd.val - 1 : null;

  const expected = {
    revenue, gross_profit: grossProfit, operating_income: operatingIncome, net_income: netIncome,
    operating_cash_flow: ocf, capex, free_cash_flow: fcf,
    cash, debt, net_debt: debt - cash, shares,
    revenue_growth: growth,
    gross_margin: grossProfit != null && revenue > 0 ? grossProfit / revenue : null,
    operating_margin: operatingIncome != null && revenue > 0 ? operatingIncome / revenue : null,
    fcf_margin: fcf != null && revenue > 0 ? fcf / revenue : null,
    market_cap: marketCap, enterprise_value: ev,
    price_to_sales: marketCap != null && revenue > 0 ? marketCap / revenue : null,
    ev_to_sales: ev != null && revenue > 0 ? ev / revenue : null,
    price_to_earnings: marketCap != null && netIncome > 0 ? marketCap / netIncome : null,
  };

  test(`${t}: every calculated figure matches its stored inputs`, () => {
    for (const [key, want] of Object.entries(expected)) {
      const got = m[key];
      assert.ok(got, `${t} ${key}: metric missing`);
      if (want == null) {
        assert.equal(got.value, null, `${t} ${key}: expected "not available" but the site shows a value`);
        assert.ok(got.unavailable, `${t} ${key}: a missing figure must say why`);
      } else {
        assert.ok(close(got.value, want), `${t} ${key}: site calculates ${got.value}, inputs give ${want}`);
      }
    }
  });

  test(`${t}: the text on screen matches the calculated value`, () => {
    for (const [key, want] of Object.entries(expected)) {
      const shown = formatMetric(m[key]);
      if (want == null) { assert.equal(shown, NOT_AVAILABLE, `${t} ${key}`); continue; }
      const parsed = parseDisplayed(shown);
      assert.ok(parsed, `${t} ${key}: cannot read displayed text "${shown}"`);
      // The displayed number may only differ from the true value by rounding to the digits shown.
      assert.ok(Math.abs(parsed.value - want) <= parsed.step / 2 + 1e-9 * Math.abs(want),
        `${t} ${key}: page shows "${shown}" but the inputs give ${want}`);
    }
  });

  test(`${t}: valuation model output matches its formula`, () => {
    if (m.revenue.value == null || m.net_debt.value == null || m.shares.value == null) return;
    const assumptions = { growth: 0.2, multiple: 5, discount: 0.1 };
    const base = { revenue: m.revenue.value, netDebt: m.net_debt.value, shares: m.shares.value };
    const out = impliedValue(base, assumptions);
    const byHand = (revenue * 1.2 ** 5 * 5 / 1.1 ** 5 - (debt - cash)) / shares;
    assert.ok(close(out.perShare, byHand), `${t}: model gives ${out.perShare}, formula gives ${byHand}`);
    if (lastClose != null) {
      // Feeding the market-implied growth back into the model must return today's price.
      const g = impliedGrowth({ ...base, price: lastClose }, assumptions);
      if (g != null) assert.ok(Math.abs(impliedValue(base, { ...assumptions, growth: g }).perShare - lastClose) < 1e-6 * lastClose);
    }
  });
}

test('starting cases follow the published rule', () => {
  const c = defaultCases({ recentGrowth: 0.6, evToSales: 30, matureMultiple: 2 });
  assert.deepEqual(c.bear, { growth: 0.15, multiple: 2, discount: 0.1 });
  assert.deepEqual(c.base, { growth: 0.3, multiple: 4.5, discount: 0.1 });
  assert.deepEqual(c.bull, { growth: 0.5, multiple: 10, discount: 0.1 });
  // A mature company keeps its own multiple in every case.
  const mature = defaultCases({ recentGrowth: 0.08, evToSales: 2, matureMultiple: 2 });
  assert.deepEqual([mature.bear.multiple, mature.base.multiple, mature.bull.multiple], [2, 2, 2]);
});
