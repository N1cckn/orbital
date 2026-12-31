// The Companies page: the five companies in one plain list.

import { loadData } from '../data.js';
import { esc, term, metricValue, marker } from '../ui.js';
import { formatDate } from '../format.js';

export async function renderCompanies(root) {
  const data = await loadData();
  const priceDates = [...new Set(data.companies.map((c) => c.analysis?.metrics.price.period?.end).filter(Boolean))];
  root.innerHTML = `
    <div class="page">
      <h1 tabindex="-1">Which company do you want to look at?</h1>
      <p class="lede">Five companies that make money from space. Open one to see the full analysis.</p>
      <div class="table-scroll"><table class="company-list">
        <thead><tr>
          <th scope="col">Company</th>
          <th scope="col" class="num">${term('market_cap')}</th>
          <th scope="col" class="num">${term('revenue')}, ${term('ttm', 'last 12 months')}</th>
          <th scope="col" class="num">${term('revenue_growth')}</th>
          <th scope="col" class="num">${term('operating_margin')}</th>
        </tr></thead>
        <tbody>
          ${data.companies.map(({ company, analysis }) => {
            const m = analysis?.metrics;
            return `<tr>
              <th scope="row">${marker(company, 12)} <a href="#/company/${esc(company.ticker)}">${esc(company.name)}</a>
                <span class="what">${esc(company.about?.summary ?? '')}</span></th>
              <td class="num" data-label="Market value">${m ? metricValue(m.market_cap) : 'Not available'}</td>
              <td class="num" data-label="Revenue, last 12 months">${m ? metricValue(m.revenue) : 'Not available'}</td>
              <td class="num" data-label="Revenue growth${m?.revenue_growth.basis === 'ytd' ? ' (year to date)' : ''}">${m ? metricValue(m.revenue_growth, { plus: true }) : 'Not available'}${m?.revenue_growth.basis === 'ytd' ? '<span class="what">year to date, not 12 months</span>' : ''}</td>
              <td class="num" data-label="Operating margin">${m ? metricValue(m.operating_margin) : 'Not available'}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table></div>
      <p class="source">Revenue and margins come from each company's latest SEC filings. Market value uses the closing share price on ${priceDates.map((d) => esc(formatDate(d))).join(' and ')}. Open a company to see the source of every figure.</p>
    </div>`;
  return 'Companies';
}
