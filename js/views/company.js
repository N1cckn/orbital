// One company's page. The order of the sections is fixed:
// question, three numbers, one chart, (my take), valuation, risks, what's coming up, full financials.

import { loadData, daysApart } from '../data.js';
import { impliedValue, impliedGrowth, VALUATION_YEARS } from '../calc.js';
import { computedRisks } from '../risk.js';
import { revenueChart, valueLine, attachBarTips } from '../chart.js';
import { esc, term, sourceLinks, metricValue, metricPeriod, marker, colorVar } from '../ui.js';
import { formatUsd, formatPct, formatMultiple, formatPrice, formatCount, formatDate, formatEventDate, formatPeriod } from '../format.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DEFAULT_KEY_METRICS = ['ev_to_sales', 'revenue_growth', 'operating_margin'];

/** One plain sentence saying what a headline number means for this company. */
function gloss(key, m) {
  const v = m[key].value;
  if (v == null) return m[key].unavailable ?? '';
  const cents = (x) => (Math.abs(x) >= 1 ? `$${Math.abs(x).toFixed(2)}` : `${Math.round(Math.abs(x) * 100)} cents`);
  switch (key) {
    case 'ev_to_sales': return `The whole business costs $${v.toFixed(2)} for every $1 of yearly revenue.`;
    case 'price_to_sales': return `Investors pay $${v.toFixed(2)} for every $1 of yearly revenue.`;
    case 'price_to_earnings': return `The price equals ${v.toFixed(1)} years of current profit.`;
    case 'revenue_growth': return `Measured over the ${m[key].basis_label}.`;
    case 'operating_margin': return v < 0 ? `It loses ${cents(v)} on operations for every $1 of revenue.` : `It keeps ${cents(v)} of operating profit from every $1 of revenue.`;
    case 'fcf_margin': return v < 0 ? `It uses up ${cents(v)} of cash for every $1 of revenue.` : `It turns every $1 of revenue into ${cents(v)} of spare cash.`;
    default: return '';
  }
}

function fiscalLabel(end) {
  const [y, mo] = end.split('-').map(Number);
  return mo === 12 ? `${y}` : `${MONTHS[mo - 1]} ${y}`;
}

let chartDraw = null; // draws the revenue chart at the width of its container
let redraw = null;    // redraws both charts when the window changes size

function chartSection(company, analysis) {
  chartDraw = null;
  const m = analysis.metrics;
  const bars = analysis.history.map((h) => ({
    label: fiscalLabel(h.fiscal_year_end), sublabel: 'full year', value: h.revenue,
    note: `Fiscal year ended ${formatDate(h.fiscal_year_end)}`,
  }));
  if (m.revenue.value != null && m.revenue.period.type === 'ttm') {
    const [y, mo] = m.revenue.period.end.split('-').map(Number);
    bars.push({ label: 'Last 12 months', sublabel: `to ${MONTHS[mo - 1]} ${y}`, value: m.revenue.value, note: formatPeriod(m.revenue.period), latest: true });
  } else if (bars.length) bars[bars.length - 1].latest = true;
  if (bars.length < 2) return '';

  const first = bars[0], last = bars[bars.length - 1];
  const ratio = last.value / first.value;
  const since = `fiscal ${first.label}`;
  let title;
  if (ratio >= 2) title = `${company.name}'s revenue is ${ratio.toFixed(1)} times what it was in ${since}`;
  else if (ratio >= 1.03) title = `${company.name}'s revenue is up ${Math.round((ratio - 1) * 100)}% since ${since}`;
  else if (ratio <= 0.97) title = `${company.name}'s revenue is down ${Math.round((1 - ratio) * 100)}% since ${since}`;
  else title = `${company.name}'s revenue is about where it was in ${since}`;

  const sources = [...new Map([...analysis.history.flatMap((h) => h.sources), ...m.revenue.sources].map((s) => [s.url, s])).values()];
  chartDraw = (wrap) => {
    wrap.innerHTML = revenueChart(bars, { color: colorVar(company), description: `${title}. Bars show revenue by year.`, width: wrap.clientWidth });
    attachBarTips(wrap);
  };
  return `
    <section class="block" aria-labelledby="chart-title">
      <h2 id="chart-title">${esc(title)}</h2>
      <p class="sub">${term('revenue')} for each full financial year, and for the ${term('ttm', 'last 12 months')}.</p>
      <div class="chart-wrap" id="chart-wrap"></div>
      <details class="table-view">
        <summary>Show these numbers as a table</summary>
        <table><thead><tr><th scope="col">Period</th><th scope="col" class="num">Revenue</th></tr></thead>
        <tbody>${bars.map((b) => `<tr><td>${esc(b.note)}</td><td class="num">${esc(formatUsd(b.value))}</td></tr>`).join('')}</tbody></table>
      </details>
      <p class="source">Source: ${sourceLinks(sources)}</p>
    </section>`;
}

function keyNumbers(company, m) {
  const keys = company.key_metrics ?? DEFAULT_KEY_METRICS;
  return `
    <section class="block key-numbers" aria-label="Three key numbers">
      ${keys.map((k) => `
        <div class="key">
          <p class="key-value">${metricValue(m[k], { plus: k === 'revenue_growth' })}</p>
          <p class="key-label">${term(k)}</p>
          <p class="key-gloss">${esc(gloss(k, m))}</p>
          <p class="source">${m[k].value != null ? `${metricPeriod(m[k])}.<br>Sources: ${sourceLinks(m[k].sources, { compact: true })}` : ''}</p>
        </div>`).join('')}
    </section>`;
}

// ---- Valuation ---------------------------------------------------------------------------

function valuationSection(company, entry) {
  const m = entry.analysis.metrics;
  if ([m.revenue, m.net_debt, m.shares].some((x) => x.value == null) || !entry.cases) {
    return `<section class="block"><h2>What would the shares be worth?</h2><p>Not available: the model needs revenue, net debt and a share count, and one of them is missing.</p></section>`;
  }
  const maxMultiple = Math.max(20, Math.ceil(((m.ev_to_sales.value ?? 10) * 1.25) / 5) * 5);
  return `
    <section class="block valuation" aria-labelledby="val-title">
      <h2 id="val-title">What would the shares be worth?</h2>
      <p class="sub">A simple model, the same for every company: grow revenue for five years, value the business at a multiple of that revenue, and bring the result back to today. Move the sliders to test your own view.</p>

      <div class="cases" role="group" aria-label="Starting assumptions">
        ${['bear', 'base', 'bull'].map((c) => `<button type="button" class="case" data-case="${c}" aria-pressed="false">${c[0].toUpperCase()}${c.slice(1)} case</button>`).join('')}
      </div>

      <div class="sliders">
        <label for="s-growth"><span>${term('revenue_growth', 'Revenue growth')} a year, for five years</span> <output id="o-growth"></output></label>
        <input id="s-growth" type="range" min="-10" max="100" step="1">
        <label for="s-multiple"><span>${term('multiple', 'Sales multiple')} in year five</span> <output id="o-multiple"></output></label>
        <input id="s-multiple" type="range" min="5" max="${maxMultiple * 10}" step="1">
        <label for="s-discount"><span>${term('discount_rate', 'Discount rate')} a year</span> <output id="o-discount"></output></label>
        <input id="s-discount" type="range" min="12" max="30" step="1">
      </div>

      <div class="val-result" aria-live="polite">
        <p class="val-headline" id="val-headline"></p>
        <p id="val-steps"></p>
        <p id="val-implied"></p>
      </div>
      <div id="val-line"></div>

      <p class="note">${entry.casesAreCustom
        ? 'The bear, base and bull cases are the author\'s own assumptions.'
        : 'The bear, base and bull cases come from one fixed rule applied to every company, explained on the <a href="#/about">About page</a>. They are starting points for testing, not forecasts.'}
        ${company.model_note ? esc(company.model_note) : ''}
        The model ignores dividends, buybacks, new shares and changes in debt. It is a way to see what a price assumes, not a price target.</p>
    </section>`;
}

function wireValuation(root, company, entry) {
  const m = entry.analysis.metrics;
  const headline = root.querySelector('#val-headline');
  if (!headline) return null;
  const base = { revenue: m.revenue.value, netDebt: m.net_debt.value, shares: m.shares.value };
  const price = m.price.value;
  const inputs = { growth: root.querySelector('#s-growth'), multiple: root.querySelector('#s-multiple'), discount: root.querySelector('#s-discount') };
  const outputs = { growth: root.querySelector('#o-growth'), multiple: root.querySelector('#o-multiple'), discount: root.querySelector('#o-discount') };
  const caseValues = Object.fromEntries(['bear', 'base', 'bull'].map((c) => [c, impliedValue(base, entry.cases[c])?.perShare]));
  let active = 'base';

  // Sliders hold whole numbers (percent, tenths of a multiple, half-percents) so no rounding creeps in.
  const read = () => (active !== 'custom'
    ? entry.cases[active]
    : { growth: Number(inputs.growth.value) / 100, multiple: Number(inputs.multiple.value) / 10, discount: Number(inputs.discount.value) / 200 });
  const setCase = (name) => {
    const c = entry.cases[name];
    inputs.growth.value = String(Math.round(c.growth * 100));
    inputs.multiple.value = String(Math.round(c.multiple * 10));
    inputs.discount.value = String(Math.round(c.discount * 200));
    active = name;
    update();
  };

  function update() {
    const a = read();
    outputs.growth.textContent = formatPct(a.growth);
    outputs.multiple.textContent = formatMultiple(a.multiple);
    outputs.discount.textContent = formatPct(a.discount);
    for (const b of root.querySelectorAll('.case')) b.setAttribute('aria-pressed', String(b.dataset.case === active));

    const out = impliedValue(base, a);
    const value = out.perShare;
    let compare = '';
    if (price != null) {
      const diff = value / price - 1;
      compare = value <= 0
        ? ` Today's price is ${formatPrice(price)}.`
        : ` That is ${formatPct(Math.abs(diff))} ${diff >= 0 ? 'above' : 'below'} today's price of ${formatPrice(price)}.`;
    }
    headline.innerHTML = value <= 0
      ? `With these assumptions the model gives the shares <strong>no value</strong>: the company's net debt is larger than what the business would be worth.${esc(compare)}`
      : `With these assumptions the model values one share at <strong>${esc(formatPrice(value))}</strong>.${esc(compare)}`;

    const cashWord = base.netDebt < 0 ? `add its ${formatUsd(-base.netDebt)} of spare cash` : `subtract its ${formatUsd(base.netDebt)} of net debt`;
    root.querySelector('#val-steps').textContent =
      `How: revenue of ${formatUsd(base.revenue)} growing ${formatPct(a.growth)} a year becomes ${formatUsd(out.futureRevenue)} in ${VALUATION_YEARS} years. `
      + `At ${formatMultiple(a.multiple)} that revenue the business would be worth ${formatUsd(out.futureEnterpriseValue)} then, `
      + `which is ${formatUsd(out.enterpriseValueToday)} today at a ${formatPct(a.discount)} discount rate. `
      + `Then ${cashWord} and divide by ${formatCount(base.shares)} shares.`;

    const g = price != null ? impliedGrowth({ ...base, price }, a) : null;
    root.querySelector('#val-implied').innerHTML = g == null
      ? ''
      : `<strong>What today's price assumes:</strong> at the same multiple and discount rate, revenue would have to grow <strong>${esc(formatPct(g))} a year</strong> for five years to justify ${esc(formatPrice(price))}. `
        + (m.revenue_growth.value != null ? `It grew ${esc(formatPct(m.revenue_growth.value))} over the ${esc(m.revenue_growth.basis === 'ytd' ? 'latest year-to-date period' : 'last 12 months')}.` : '');

    const points = ['bear', 'base', 'bull'].map((c) => ({ key: c, label: c[0].toUpperCase() + c.slice(1), value: caseValues[c] }));
    if (active === 'custom') points.push({ key: 'you', label: 'Yours', value });
    const line = root.querySelector('#val-line');
    line.innerHTML = valueLine(points, price, { width: line.clientWidth });
  }

  for (const el of Object.values(inputs)) el.addEventListener('input', () => { active = 'custom'; update(); });
  for (const b of root.querySelectorAll('.case')) b.addEventListener('click', () => setCase(b.dataset.case));
  setCase('base');
  return update;
}

// ---- Risks, events, financials -------------------------------------------------------------

function risksSection(company, entry, matureMultiple) {
  const filed = (company.about?.risks ?? []).map((r) => `<li>${esc(r.text)} <span class="source">Source: <a href="${esc(r.source_url)}" target="_blank" rel="noopener">${esc(r.source_name)}</a></span></li>`);
  const peer = company.ticker === 'LMT' ? null : matureMultiple;
  const computed = computedRisks(entry.analysis.metrics, peer).map((r) => `<li>${esc(r.text)} <span class="source">Worked out from the figures below. ${sourceLinks(r.sources)}</span></li>`);
  const all = [...computed, ...filed];
  return `
    <section class="block" aria-labelledby="risk-title">
      <h2 id="risk-title">What could go wrong</h2>
      ${all.length ? `<ul class="flags">${all.join('')}</ul>` : '<p>No risk flags are recorded for this company.</p>'}
    </section>`;
}

function eventsSection(events) {
  return `
    <section class="block" aria-labelledby="events-title">
      <h2 id="events-title">What is coming up</h2>
      ${events.length ? `<ul class="events">${events.map((e) => `
        <li>
          <span class="event-date">${esc(formatEventDate(e.date))}</span>
          <span class="event-body"><span class="event-title">${esc(e.title)}</span>
            <span class="tag ${e.status}">${e.status === 'confirmed' ? 'Confirmed date' : 'Estimated'}</span>
            ${e.basis ? `<span class="event-basis">${esc(e.basis)}</span>` : ''}
            <span class="source">Source: <a href="${esc(e.source_url)}" target="_blank" rel="noopener">${esc(e.source_name)}</a></span>
          </span>
        </li>`).join('')}</ul>` : '<p>No dated events are recorded. Past events are removed automatically.</p>'}
    </section>`;
}

const FINANCIAL_ROWS = [
  ['Sales', ['revenue', 'revenue_growth', 'backlog']],
  ['Profit', ['gross_profit', 'gross_margin', 'operating_income', 'operating_margin', 'net_income']],
  ['Cash flow', ['operating_cash_flow', 'capex', 'free_cash_flow', 'fcf_margin']],
  ['Balance sheet', ['cash', 'debt', 'net_debt', 'shares']],
  ['Market', ['price', 'market_cap', 'enterprise_value', 'price_to_sales', 'ev_to_sales', 'price_to_earnings', 'return_1y']],
];

function financialsSection(entry) {
  const m = entry.analysis.metrics;
  const fund = entry.fund;
  const rows = FINANCIAL_ROWS.map(([group, keys]) => `
    <tr class="group"><th colspan="5" scope="colgroup">${esc(group)}</th></tr>
    ${keys.map((k) => `
      <tr>
        <th scope="row">${term(k, m[k].label)}</th>
        <td class="num">${metricValue(m[k], { plus: k === 'revenue_growth' || k === 'return_1y' })}</td>
        <td>${m[k].value != null ? metricPeriod(m[k]) : ''}</td>
        <td>${esc(m[k].value != null ? m[k].formula : m[k].unavailable)}${m[k].derived ? ' (the company does not report this line itself)' : ''}</td>
        <td>${sourceLinks(m[k].sources)}</td>
      </tr>`).join('')}`).join('');

  const fact = (figure, role, f) => `
    <tr>
      <td>${esc(figure)}</td><td>${esc(role)}</td>
      <td class="num">${esc(f.val.toLocaleString('en-US'))}</td>
      <td>${f.start ? `${esc(formatDate(f.start))} to ${esc(formatDate(f.end))}` : `As of ${esc(formatDate(f.end))}`}</td>
      <td><a href="${esc(f.url)}" target="_blank" rel="noopener">Form ${esc(f.form)}, filed ${esc(formatDate(f.filed))}</a>${f.entry === 'hand-entered' ? ` <span class="tag estimated">Hand-entered</span> ${esc(f.where ?? '')}` : ''}</td>
    </tr>`;
  const inputs = [];
  for (const line of Object.values(fund.flow)) {
    const p = line.ttm_inputs;
    inputs.push(fact(line.label, 'Last full fiscal year', p.annual));
    if (p.ytd) { inputs.push(fact(line.label, 'This fiscal year so far', p.ytd)); inputs.push(fact(line.label, 'Same stretch last year', p.prior_ytd)); }
  }
  const prior = fund.flow.revenue.prior_ttm_inputs;
  if (prior) {
    inputs.push(fact('Revenue, for growth', 'Fiscal year before last', prior.annual));
    if (prior.ytd) inputs.push(fact('Revenue, for growth', 'Same stretch two years ago', prior.prior_ytd));
  }
  for (const f of fund.balance.cash.components) inputs.push(fact('Cash and short-term investments', f.label, f));
  for (const f of fund.balance.debt.components) inputs.push(fact('Total debt', f.label, f));
  if (fund.balance.backlog) inputs.push(fact('Contracted backlog', 'Remaining performance obligations', fund.balance.backlog));
  for (const f of fund.shares.classes) inputs.push(fact('Shares outstanding', f.class, f));

  return `
    <section class="block" aria-labelledby="fin-title">
      <h2 id="fin-title">Full financials</h2>
      <details class="financials">
        <summary>Show every figure, how it is calculated and where it comes from</summary>
        <div class="table-scroll"><table>
          <thead><tr><th scope="col">Figure</th><th scope="col" class="num">Value</th><th scope="col">Period</th><th scope="col">How it is calculated</th><th scope="col">Source</th></tr></thead>
          <tbody>${rows}</tbody>
        </table></div>
        <h3>The reported numbers behind them</h3>
        <p class="sub">Amounts in US dollars, exactly as stored. Each link opens the filing the number was taken from.</p>
        <div class="table-scroll"><table>
          <thead><tr><th scope="col">Figure</th><th scope="col">Piece</th><th scope="col" class="num">Amount</th><th scope="col">Period</th><th scope="col">Source</th></tr></thead>
          <tbody>${inputs.join('')}</tbody>
        </table></div>
      </details>
    </section>`;
}

function takeSection(take) {
  if (!take?.paragraphs?.length) return ''; // left off the page until Nicholas has written it
  return `
    <section class="block" aria-labelledby="take-title">
      <h2 id="take-title">My take</h2>
      ${take.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}
      ${take.written ? `<p class="source">Written ${esc(formatDate(take.written))}.</p>` : ''}
    </section>`;
}

export async function renderCompany(root, ticker) {
  const data = await loadData();
  const entry = data.byTicker[ticker];
  if (!entry) {
    root.innerHTML = `<div class="page"><h1 tabindex="-1">Company not found</h1><p>This site covers ${data.companies.map((c) => `<a href="#/company/${esc(c.company.ticker)}">${esc(c.company.name)}</a>`).join(', ')}.</p></div>`;
    return 'Company not found';
  }
  const { company, analysis } = entry;
  if (!analysis) {
    root.innerHTML = `<div class="page"><h1 tabindex="-1">${esc(company.name)}</h1><p>Not available: the financial data for this company could not be loaded.</p></div>`;
    return company.name;
  }
  const m = analysis.metrics;
  const failed = data.status?.fundamentals?.[ticker];
  const priceAge = m.price.value != null ? daysApart(m.price.period.end, data.today) : null;
  const priceLine = m.price.value == null
    ? 'Share price: not available.'
    : `Share price: ${formatPrice(m.price.value)}, the close on ${formatDate(m.price.period.end)}${m.price.price_kind === 'reference' ? ', entered by hand' : ''} (${sourceLinks(m.price.sources)})${priceAge > 7 ? `. That price is ${priceAge} days old` : ''}.`;

  root.innerHTML = `
    <article class="page company" style="--co:${colorVar(company)}">
      <p class="crumb"><a href="#/companies">Companies</a></p>
      <h1 tabindex="-1">${esc(company.question ?? company.name)}</h1>
      <p class="lede">${marker(company, 14)} <strong>${esc(company.name)}</strong> (${esc(company.exchange)}: ${esc(company.ticker)}). ${esc(company.about?.summary ?? '')}</p>
      <p class="source">Figures come from ${term(analysis.report.form === '10-K' ? 'form_10k' : 'form_10q', `Form ${analysis.report.form}`)} for the period ended ${esc(formatDate(analysis.report.period))},
        <a href="${esc(analysis.report.url)}" target="_blank" rel="noopener">filed ${esc(formatDate(analysis.report.filed))}</a>. ${priceLine}
        ${failed && failed.ok === false ? `<strong>The last automatic update (${esc(formatDate(failed.last_attempt))}) failed, so these are the figures saved on ${esc(formatDate(failed.last_success ?? analysis.fetched_at))}.</strong>` : ''}</p>
      ${(company.about?.notices ?? []).length ? `<div class="notices" role="note"><h2>Read this first</h2><ul>${company.about.notices.map((n) => `<li>${esc(n.text)} <span class="source">Source: <a href="${esc(n.source_url)}" target="_blank" rel="noopener">${esc(n.source_name)}</a></span></li>`).join('')}</ul></div>` : ''}
      ${keyNumbers(company, m)}
      ${chartSection(company, analysis)}
      ${takeSection(entry.take)}
      ${valuationSection(company, entry)}
      ${risksSection(company, entry, data.matureMultiple)}
      ${eventsSection(data.eventsFor(ticker))}
      ${financialsSection(entry)}
      <p class="crumb"><a href="#/compare/${esc(ticker)}/${esc(ticker === 'LMT' ? 'RKLB' : 'LMT')}">Compare ${esc(company.name)} with ${ticker === 'LMT' ? 'Rocket Lab' : 'Lockheed Martin'}</a></p>
    </article>`;

  const wrap = root.querySelector('#chart-wrap');
  const updateValuation = wireValuation(root, company, entry);
  const draw = () => { if (wrap && chartDraw) chartDraw(wrap); updateValuation?.(); };
  if (wrap && chartDraw) chartDraw(wrap);
  window.removeEventListener('resize', redraw);
  let timer = null;
  redraw = () => { clearTimeout(timer); timer = setTimeout(() => { if (root.contains(wrap)) draw(); }, 120); };
  window.addEventListener('resize', redraw);
  return company.name;
}
