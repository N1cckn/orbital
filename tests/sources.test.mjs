// CHECK 2: every figure must carry its source and its date.
//
// Walks every stored number (fundamentals, prices, events, company facts) and fails if any one
// is missing the filing type, period, filing date or link. Also checks that every figure the
// site calculates can name the filings it was built from.

import test from 'node:test';
import assert from 'node:assert/strict';
import { tickers, companies, fundamentals, prices, readJson, exists } from './helpers.mjs';
import { analyze } from '../js/calc.js';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const SEC_URL = /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/\d{18}\/.+/;

function assertFact(f, where) {
  assert.ok(Number.isFinite(f.val), `${where}: value is not a number`);
  assert.match(f.end ?? '', ISO, `${where}: missing period end date`);
  assert.ok(f.form, `${where}: missing form type`);
  assert.match(f.filed ?? '', ISO, `${where}: missing filing date`);
  assert.match(f.url ?? '', SEC_URL, `${where}: missing or non-SEC source link`);
  assert.ok(f.accn, `${where}: missing SEC accession number`);
  assert.ok(f.filed >= f.end, `${where}: filed (${f.filed}) before the period ended (${f.end})`);
  if (f.entry === 'hand-entered') assert.ok(f.where, `${where}: a hand-entered figure must say where in the filing it is`);
}

for (const t of tickers) {
  test(`${t}: every stored fundamental has form, period, filing date and link`, () => {
    const fund = fundamentals(t);
    assert.match(fund.fetched_at ?? '', /^\d{4}-\d{2}-\d{2}T/, 'missing fetch time');
    assert.ok(fund.latest_report?.url, 'missing latest report link');
    let count = 0;
    for (const [key, line] of Object.entries(fund.flow)) {
      for (const group of [line.ttm_inputs, line.prior_ttm_inputs, line.ytd_inputs]) {
        for (const [role, f] of Object.entries(group ?? {})) {
          assertFact(f, `${t} ${key} ${role}`);
          assert.match(f.start ?? '', ISO, `${t} ${key} ${role}: missing period start date`);
          count++;
        }
      }
      line.annual_history.forEach((f, i) => { assertFact(f, `${t} ${key} annual_history[${i}]`); count++; });
    }
    for (const group of ['cash', 'debt']) {
      for (const f of fund.balance[group].components) { assertFact(f, `${t} ${group} "${f.label}"`); count++; }
    }
    if (fund.balance.backlog) { assertFact(fund.balance.backlog, `${t} backlog`); count++; }
    for (const f of fund.shares.classes) { assertFact(f, `${t} shares ${f.class}`); count++; }
    assert.ok(count > 10, `${t}: suspiciously few figures (${count})`);
  });

  test(`${t}: balance-sheet figures all share one date`, () => {
    const fund = fundamentals(t);
    for (const f of [...fund.balance.cash.components, ...fund.balance.debt.components]) {
      assert.equal(f.end, fund.balance.as_of, `${t} "${f.label}" is dated ${f.end}, balance sheet is ${fund.balance.as_of}`);
    }
  });

  test(`${t}: each 12-month figure is built from one reporting tag, not a mix`, () => {
    // A company can tag the same line under two names with different values (a rounded figure in
    // the text and the exact one in the statement). Mixing them would give a wrong total.
    const fund = fundamentals(t);
    for (const [key, line] of Object.entries(fund.flow)) {
      const facts = [line.ttm_inputs, line.prior_ttm_inputs].flatMap((g) => Object.values(g ?? {})).filter((f) => f.entry === 'sec-xbrl');
      const tags = new Set(facts.map((f) => f.concept));
      assert.ok(tags.size <= 1, `${t} ${key} mixes tags: ${[...tags].join(', ')}`);
    }
  });

  test(`${t}: income and cash-flow lines all cover the same period as revenue`, () => {
    const fund = fundamentals(t);
    const end = (line) => (line.ttm_inputs.ytd ?? line.ttm_inputs.annual).end;
    for (const [key, line] of Object.entries(fund.flow)) {
      assert.equal(end(line), end(fund.flow.revenue), `${t} ${key} covers a different period from revenue`);
    }
  });

  test(`${t}: stored share price has a date and a source`, () => {
    const px = prices(t);
    if (!px) return; // no price stored is allowed: the site then shows "Not available"
    assert.ok(['reference', 'feed'].includes(px.kind), 'price file must say whether it is a hand-entered reference price or a feed');
    assert.ok(px.source?.name && /^https:\/\//.test(px.source?.url ?? ''), 'price file missing source name or link');
    assert.ok(px.closes.length > 0, 'price file has no closes');
    for (const c of px.closes) {
      assert.match(c.date, ISO, 'close missing date');
      assert.ok(Number.isFinite(c.close) && c.close > 0, `bad close on ${c.date}`);
    }
  });

  test(`${t}: every figure the site shows can name its sources and its date`, () => {
    const { metrics } = analyze(fundamentals(t), prices(t));
    for (const [key, m] of Object.entries(metrics)) {
      if (m.value == null) { assert.ok(m.unavailable, `${t} ${key}: no value and no reason`); continue; }
      assert.ok(m.sources.length > 0, `${t} ${key}: shown without a source`);
      for (const s of m.sources) assert.match(s.url, /^https:\/\//, `${t} ${key}: source without a link`);
      assert.match(m.period?.end ?? '', ISO, `${t} ${key}: shown without a date`);
      assert.ok(m.formula, `${t} ${key}: shown without saying how it was calculated`);
    }
  });
}

test('every company fact, notice and risk flag has a source link', () => {
  for (const c of companies) {
    const about = c.about ?? {};
    for (const group of ['notices', 'risks']) {
      for (const item of about[group] ?? []) {
        assert.ok(item.text, `${c.ticker} ${group}: empty text`);
        assert.match(item.source_url ?? '', /^https:\/\//, `${c.ticker} ${group} "${item.text.slice(0, 40)}...": missing source link`);
        assert.ok(item.source_name, `${c.ticker} ${group}: missing source name`);
      }
    }
    if (about.summary) assert.match(about.summary_source_url ?? '', /^https:\/\//, `${c.ticker}: summary sentence missing source link`);
  }
});

test('every event has a date, a status and a source link', () => {
  if (!exists('data/events.json')) return;
  const { events } = readJson('data/events.json');
  for (const e of events) {
    const where = `${e.ticker} "${e.title}"`;
    assert.ok(tickers.includes(e.ticker), `${where}: unknown ticker`);
    assert.match(e.date ?? '', /^\d{4}(-\d{2}(-\d{2})?|-Q[1-4]|-H[12])?$/, `${where}: bad date`);
    assert.ok(['confirmed', 'estimated'].includes(e.status), `${where}: status must be confirmed or estimated`);
    assert.match(e.source_url ?? '', /^https:\/\//, `${where}: missing source link`);
    assert.ok(e.source_name, `${where}: missing source name`);
    if (e.status === 'estimated') assert.ok(e.basis, `${where}: an estimated date must say what the estimate is based on`);
    if (e.status === 'confirmed') assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/, `${where}: a confirmed event needs an exact day`);
  }
});
