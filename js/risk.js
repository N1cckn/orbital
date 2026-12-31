// Risk flags worked out from the stored figures by fixed rules. Each one quotes the figure that
// triggered it. Flags that come from a company's own filings live in data/companies.json instead.

import { formatUsd, formatPct, formatMultiple } from './format.js';

export function computedRisks(metrics, peerMultiple) {
  const flags = [];
  const m = metrics;
  const add = (text, metric) => flags.push({ text, sources: metric.sources, period: metric.period, computed: true });

  if (m.operating_margin.value != null && m.operating_margin.value < 0) {
    const loss = Math.abs(m.operating_margin.value);
    const amount = loss >= 1 ? `$${loss.toFixed(2)}` : `${Math.round(loss * 100)} cents`;
    add(`It loses money on its operations: about ${amount} for every dollar of revenue (operating margin ${formatPct(m.operating_margin.value)}).`, m.operating_margin);
  }
  if (m.free_cash_flow.value != null && m.free_cash_flow.value < 0) {
    let text = `It is using up cash: free cash flow was ${formatUsd(m.free_cash_flow.value)} over the last 12 months.`;
    if (m.cash.value != null && m.cash.value > 0) {
      const years = m.cash.value / Math.abs(m.free_cash_flow.value);
      text += years < 10
        ? ` At that pace the cash it holds would last about ${years < 2 ? years.toFixed(1) : Math.round(years)} years without new funding.`
        : '';
    }
    add(text, m.free_cash_flow);
  }
  if (m.net_debt.value != null && m.net_debt.value > 0 && m.operating_income.value != null && m.operating_income.value <= 0) {
    add(`It owes ${formatUsd(m.net_debt.value)} more than it holds in cash while still losing money.`, m.net_debt);
  }
  if (m.ev_to_sales.value != null && peerMultiple != null && m.ev_to_sales.value > 5 * peerMultiple) {
    add(`The price is high next to its sales: ${formatMultiple(m.ev_to_sales.value)} revenue, against ${formatMultiple(peerMultiple)} for Lockheed Martin. A price like that depends on years of fast growth.`, m.ev_to_sales);
  }
  return flags;
}
