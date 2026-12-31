// The About page: why the site exists, where every number comes from, and what the model cannot do.

import { loadData } from '../data.js';
import { CASE_RULE, VALUATION_YEARS } from '../calc.js';
import { esc, term } from '../ui.js';
import { formatDate, formatMultiple, formatPct } from '../format.js';

const REPO = 'https://github.com/N1cckn/orbital';

export async function renderAbout(root) {
  const data = await loadData();
  const dates = data.companies.filter((c) => c.analysis).map((c) => `${esc(c.company.name)}: ${esc(formatDate(c.analysis.report.period))}`).join('; ');
  const mature = data.matureMultiple;
  root.innerHTML = `
    <article class="page about">
      <h1 tabindex="-1">How this site works, and what it cannot tell you</h1>

      <section class="block">
        <h2>Why it exists</h2>
        <p>ORBITAL is a student project by Nicholas Nelson, a finance student at Florida International University. It takes five space and defense companies and asks one question of each: is it worth its price? Every number is taken from a public filing and can be traced back to it.</p>
        <p><strong>For education only, not investment advice.</strong></p>
      </section>

      <section class="block">
        <h2>Where the numbers come from</h2>
        <ul class="plain">
          <li><strong>Company financials:</strong> the US Securities and Exchange Commission's EDGAR system, which publishes the figures companies report in their ${term('form_10k', 'annual (10-K)')} and ${term('form_10q', 'quarterly (10-Q)')} reports. Each figure on a company page links to the filing it came from, with the filing date. Latest periods used: ${dates}.</li>
          <li><strong>SpaceX full-year figures:</strong> SpaceX listed in June 2026 and has not filed an annual report yet, so its 2023 to 2025 full-year figures were typed in by hand from its IPO prospectus. They are marked "hand-entered" wherever they appear.</li>
          <li><strong>Share prices:</strong> one closing price per company, copied by hand from a public quote page and shown with its date. The site does not store a daily price feed, because none of the free price services clearly allows their data to be shown on a public website. Until a provider gives written permission, the site shows no price chart and no one-year return, and says "Not available" instead.</li>
          <li><strong>Upcoming events:</strong> company announcements, SEC filings and launch schedules. Each event is marked "confirmed" (the source gives the exact day) or "estimated" (the source gives a window, or the date is based on last year). Events disappear once their date has passed.</li>
          <li><strong>Satellites on the globe:</strong> real orbits from <a href="https://celestrak.org/" target="_blank" rel="noopener">CelesTrak</a>, which republishes US Space Force tracking data. The site calculates each satellite's position from its orbit. It is not a live feed, time is sped up 60 times, and heights are compressed to fit the screen. Starlink is shown as a sample because there are more than ten thousand satellites.</li>
          <li><strong>Earth on the globe:</strong> NASA photographs. The sunlit side is NASA's Blue Marble picture for the current month, so snow cover matches the season. The night side is NASA's Black Marble picture of city lights. The line between day and night is worked out from where the Sun actually is at the moment shown. There are no clouds, because NASA's picture is a cloud-free composite, not today's weather.</li>
          <li><strong>Stars behind the globe:</strong> the real night sky, from the Yale Bright Star Catalogue (about 9,000 stars, everything visible to the naked eye), each at its true position, brightness and color.</li>
        </ul>
        <p>A full table of every figure with its link is in the project's <a href="${REPO}/blob/main/docs/FIGURES.md" target="_blank" rel="noopener">figures table</a>.</p>
      </section>

      <section class="block">
        <h2>How the figures are calculated</h2>
        <p>Ratios are never typed in. The site stores only the reported inputs and calculates everything else from them in the reader's browser.</p>
        <ul class="plain">
          <li><strong>${term('ttm', 'Last 12 months')}:</strong> last full fiscal year, plus this year so far, minus the same stretch last year. This puts every company on a full year even though their financial years end on different dates.</li>
          <li><strong>${term('free_cash_flow')}:</strong> cash from operations minus ${term('capex', 'capital expenditures')}. Capital expenditures here means purchases of property and equipment, plus capitalized software where a company reports that separately. It leaves out money spent buying other companies, radio spectrum and other rights, which matters most for AST SpaceMobile and SpaceX.</li>
          <li><strong>${term('market_cap')}:</strong> share price times the common shares on the cover page of the latest report, counting every class of common stock. Preferred shares, options and convertible notes are not counted.</li>
          <li><strong>${term('enterprise_value')}:</strong> market value plus debt, minus cash and short-term investments. Debt is the borrowings and convertible notes on the balance sheet. Cash that is restricted and investments that mature in more than a year are not counted. Each company's exact lines are listed in its full financials.</li>
          <li><strong>${term('price_to_earnings')}:</strong> shown only when the company made a profit over the last 12 months.</li>
          <li><strong>Anything that cannot be calculated</strong> from real, stored inputs is shown as "Not available" with the reason. Nothing is estimated or filled in.</li>
        </ul>
      </section>

      <section class="block">
        <h2>How the valuation model works</h2>
        <ol class="plain">
          <li>Take revenue for the last 12 months and grow it at a chosen rate for ${VALUATION_YEARS} years.</li>
          <li>Value the business in year ${VALUATION_YEARS} at a chosen ${term('multiple', 'multiple')} of that revenue.</li>
          <li>Bring that value back to today using a ${term('discount_rate', 'discount rate')}.</li>
          <li>Subtract ${term('net_debt', 'net debt')} and divide by the number of shares.</li>
        </ol>
        <p>The model can also be run backwards: given today's price, it works out the revenue growth the price needs. That is the "what today's price assumes" line on each company page.</p>
        <h3>The starting cases</h3>
        <p>Until the author writes his own assumptions for a company, the bear, base and bull cases follow one fixed rule, the same for every company:</p>
        <ul class="plain">
          <li><strong>Growth:</strong> the bull case keeps the most recent growth rate (capped at ${formatPct(CASE_RULE.growthCap.bull)}). The base case halves it (capped at ${formatPct(CASE_RULE.growthCap.base)}). The bear case quarters it (capped at ${formatPct(CASE_RULE.growthCap.bear)}).</li>
          <li><strong>Multiple in year five:</strong> the bear case uses what a mature contractor gets today, which is Lockheed Martin's own EV to sales${mature ? ` (${esc(formatMultiple(mature))})` : ''}. The bull case keeps the company's own multiple, but no more than ${CASE_RULE.bullMultipleCap} times the mature one. The base case sits halfway between.</li>
          <li><strong>Discount rate:</strong> ${formatPct(CASE_RULE.discount)} a year in every case.</li>
        </ul>
        <h3>What the model leaves out</h3>
        <ul class="plain">
          <li>It values sales, not profit. Two companies with the same sales and very different margins get the same value.</li>
          <li>It ignores dividends and share buybacks, so it undervalues a company like Lockheed Martin that returns a lot of cash to shareholders.</li>
          <li>It ignores new shares. Companies that lose money usually issue more shares, which makes each existing share worth less.</li>
          <li>It keeps debt and cash fixed at today's level for five years.</li>
          <li>The answer is very sensitive to the multiple and the discount rate, which nobody knows in advance. Use it to see what a price assumes, not to predict a price.</li>
        </ul>
      </section>

      <section class="block">
        <h2>How the site is kept honest</h2>
        <p>Automated checks run every time the data or the code changes. They fail, and block the update, if:</p>
        <ul class="plain">
          <li>a displayed ratio does not match the inputs it is calculated from;</li>
          <li>any figure is missing its source link or its date;</li>
          <li>an event listed as upcoming is in the past;</li>
          <li>a random number generator appears anywhere in the site's code.</li>
        </ul>
        <p>A scheduled job refreshes the SEC data on weekdays. If a refresh fails, the site keeps the last good data and shows its real date. It never falls back to made-up numbers.</p>
      </section>

      <section class="block">
        <h2>How it was built</h2>
        <p>This site was built with AI coding tools (Claude Code). The code, data files and checks are public in the <a href="${REPO}" target="_blank" rel="noopener">GitHub repository</a>.</p>
        <p>Contact: <a href="mailto:nnels036@fiu.edu">nnels036@fiu.edu</a></p>
      </section>
    </article>`;
  return 'About';
}
