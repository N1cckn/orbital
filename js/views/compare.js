// The Compare page: two companies side by side on six measures, with a plain warning
// whenever the comparison is not like for like.

import { loadData, daysApart } from '../data.js';
import { esc, term, metricValue, marker, colorVar, sourceLinks } from '../ui.js';
import { formatDate, formatMultiple } from '../format.js';

const MEASURES = ['market_cap', 'revenue', 'revenue_growth', 'operating_margin', 'fcf_margin', 'ev_to_sales'];

function warnings(a, b) {
  const out = [];
  const ma = a.analysis.metrics, mb = b.analysis.metrics;
  const na = a.company.name, nb = b.company.name;

  const endA = ma.revenue.period?.end, endB = mb.revenue.period?.end;
  if (endA && endB && Math.abs(daysApart(endA, endB)) > 20) {
    out.push(`The 12 months are not the same 12 months. ${na}'s end on ${formatDate(endA)} and ${nb}'s end on ${formatDate(endB)}.`);
  }
  for (const [x, name] of [[ma, na], [mb, nb]]) {
    if (x.revenue_growth.basis === 'ytd') out.push(`${name}'s growth figure covers the ${x.revenue_growth.basis_label}. The other company's covers a full 12 months.`);
  }
  if (ma.revenue.value && mb.revenue.value) {
    const [big, small, ratio] = ma.revenue.value >= mb.revenue.value ? [na, nb, ma.revenue.value / mb.revenue.value] : [nb, na, mb.revenue.value / ma.revenue.value];
    if (ratio >= 10) out.push(`${big} has ${Math.round(ratio)} times the revenue of ${small}. A small company can post a high growth percentage by adding far fewer dollars, so the growth rates are not like for like.`);
  }
  const lossA = ma.operating_margin.value != null && ma.operating_margin.value < 0;
  const lossB = mb.operating_margin.value != null && mb.operating_margin.value < 0;
  if (lossA !== lossB) {
    const [loser, earner] = lossA ? [na, nb] : [nb, na];
    out.push(`${earner} is profitable and ${loser} is not, so they cannot be compared on price to earnings. EV to sales is used here because it works for both, but it says nothing about profit.`);
  }
  if (ma.ev_to_sales.value != null && mb.ev_to_sales.value != null) {
    const [hi, lo, hv, lv] = ma.ev_to_sales.value >= mb.ev_to_sales.value ? [na, nb, ma.ev_to_sales.value, mb.ev_to_sales.value] : [nb, na, mb.ev_to_sales.value, ma.ev_to_sales.value];
    if (hv / lv >= 5) out.push(`${hi} costs ${formatMultiple(hv)} sales and ${lo} costs ${formatMultiple(lv)}. That gap is the market betting on very different futures. It does not by itself make either one cheap or expensive.`);
  }
  for (const c of [a, b]) {
    for (const n of c.company.about?.notices ?? []) if (n.compare) out.push(`${n.text} <span class="source">Source: <a href="${esc(n.source_url)}" target="_blank" rel="noopener">${esc(n.source_name)}</a></span>`);
  }
  return out;
}

function row(key, a, b) {
  const ma = a.analysis.metrics[key], mb = b.analysis.metrics[key];
  const va = ma.value, vb = mb.value;
  const max = Math.max(Math.abs(va ?? 0), Math.abs(vb ?? 0)) || 1;
  const anyNegative = (va ?? 0) < 0 || (vb ?? 0) < 0;
  const bar = (entry, v) => {
    if (v == null) return '<span class="cmp-bar"></span>';
    const size = (Math.abs(v) / max) * (anyNegative ? 50 : 100);
    const start = anyNegative ? (v < 0 ? 50 - size : 50) : 0;
    return `<span class="cmp-bar ${anyNegative ? 'has-zero' : ''}"><span class="cmp-fill" style="left:${start}%;width:${Math.max(size, 0.8)}%;background:${colorVar(entry.company)}"></span></span>`;
  };
  const cell = (entry, metric) => `
    <td>
      <span class="cmp-value">${metricValue(metric, { plus: key === 'revenue_growth' })}</span>
      ${bar(entry, metric.value)}
      <span class="source">${metric.value != null && key === 'revenue_growth' && metric.basis === 'ytd' ? 'Year to date, not 12 months' : ''}</span>
    </td>`;
  return `<tr><th scope="row">${term(key)}</th>${cell(a, ma)}${cell(b, mb)}</tr>`;
}

export async function renderCompare(root, tickerA, tickerB, navigate) {
  const data = await loadData();
  const tickers = data.companies.map((c) => c.company.ticker);
  const ta = tickers.includes(tickerA) ? tickerA : 'RKLB';
  let tb = tickers.includes(tickerB) ? tickerB : 'LMT';
  if (tb === ta) tb = tickers.find((t) => t !== ta);
  const a = data.byTicker[ta], b = data.byTicker[tb];
  const options = (selected) => data.companies.map(({ company }) => `<option value="${esc(company.ticker)}" ${company.ticker === selected ? 'selected' : ''}>${esc(company.name)}</option>`).join('');

  const ready = a.analysis && b.analysis;
  const notes = ready ? warnings(a, b) : [];
  root.innerHTML = `
    <div class="page compare">
      <h1 tabindex="-1">How do two companies compare?</h1>
      <form class="pickers" aria-label="Choose two companies">
        <label>First company <select id="pick-a">${options(ta)}</select></label>
        <label>Second company <select id="pick-b">${options(tb)}</select></label>
      </form>
      ${!ready ? '<p>Not available: the financial data for one of these companies could not be loaded.</p>' : `
      ${notes.length ? `<div class="notices" role="note"><h2>Before you compare</h2><ul>${notes.map((n) => `<li>${n}</li>`).join('')}</ul></div>` : ''}
      <div class="table-scroll"><table class="cmp">
        <thead><tr><th scope="col">Measure</th>
          <th scope="col">${marker(a.company, 12)} <a href="#/company/${esc(ta)}">${esc(a.company.name)}</a></th>
          <th scope="col">${marker(b.company, 12)} <a href="#/company/${esc(tb)}">${esc(b.company.name)}</a></th></tr></thead>
        <tbody>${MEASURES.map((k) => row(k, a, b)).join('')}</tbody>
      </table></div>
      <p class="source">Bars compare the two companies on that row only; each row has its own scale. Revenue and margins cover the 12 months to
        ${esc(formatDate(a.analysis.metrics.revenue.period.end))} (${esc(a.company.name)}) and ${esc(formatDate(b.analysis.metrics.revenue.period.end))} (${esc(b.company.name)}).
        Market value uses the ${esc(formatDate(a.analysis.metrics.price.period?.end))} closing price.
        Sources: ${esc(a.company.name)}: ${sourceLinks(a.analysis.metrics.revenue.sources)}. ${esc(b.company.name)}: ${sourceLinks(b.analysis.metrics.revenue.sources)}.</p>`}
    </div>`;

  const pickA = root.querySelector('#pick-a'), pickB = root.querySelector('#pick-b');
  const go = () => navigate(`#/compare/${pickA.value}/${pickB.value}`);
  pickA.addEventListener('change', go);
  pickB.addEventListener('change', go);
  return `Compare ${a.company.name} and ${b.company.name}`;
}
