// The Globe page: the first thing a visitor sees.

import { loadData, loadSatellites, loadStars, daysApart } from '../data.js';
import { esc, dot, metricValue } from '../ui.js';
import { formatDate } from '../format.js';

let globe = null;

export async function renderHome(root) {
  const data = await loadData();
  root.innerHTML = `
    <section class="globe-page" aria-labelledby="home-title">
      <canvas id="sky" class="globe-canvas globe-layer" aria-hidden="true"></canvas>
      <canvas id="earth" class="globe-canvas globe-layer" aria-hidden="true"></canvas>
      <canvas id="globe" class="globe-canvas" tabindex="0" role="img"
        aria-label="A rotating globe of Earth with the satellites linked to each of the five companies. Drag or use the arrow keys to turn it. The list of companies below does the same job for screen readers."></canvas>
      <img class="globe-still" data-src="assets/globe-still.jpg" alt="Earth seen from space with satellites around it" hidden>

      <div class="globe-side">
        <div class="globe-intro">
          <h1 id="home-title" tabindex="-1">Five space and defense companies, valued from their own SEC filings.</h1>
          <p class="byline">Built by Nicholas Nelson, finance student at FIU.
            <a href="https://github.com/N1cckn" target="_blank" rel="noopener">GitHub</a>
            <a href="mailto:nnels036@fiu.edu">Email</a></p>
        </div>

        <div class="globe-legend">
          <h2>Pick a company</h2>
          <ul>
            ${data.companies.map(({ company }) => `
              <li><button type="button" class="legend-item" data-ticker="${esc(company.ticker)}" aria-pressed="false">
                ${dot(company, 11)}
                <span class="legend-name">${esc(company.name)}</span>
                <span class="legend-sats" data-sats="${esc(company.ticker)}">${esc(company.globe?.label ?? '')}</span>
              </button></li>`).join('')}
          </ul>
        </div>

        <div class="globe-note">
          <p id="globe-status">Loading satellite orbits.</p>
          <button type="button" id="globe-toggle" class="quiet" hidden>Pause</button>
        </div>
      </div>
      <div class="globe-stage" id="globe-stage" aria-hidden="true"></div>

      <aside class="panel" id="panel" aria-label="Selected company" hidden></aside>
    </section>`;

  const canvas = root.querySelector('#globe');
  const status = root.querySelector('#globe-status');
  const toggle = root.querySelector('#globe-toggle');
  const panel = root.querySelector('#panel');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let satData = null;
  let pickedSatellite = null;

  function describe(ticker) {
    const orbitAge = satData ? daysApart(satData.elements_to, data.today) : 0;
    const base = satData
      ? `Each dot is a real satellite, placed from orbits published by CelesTrak on ${formatDate(satData.elements_to)}. This is calculated, not a live feed. ${globe?.isRunning() ? 'Time runs 60 times faster than real life so you can see them move. ' : 'Motion is paused. '}Heights above Earth are compressed to fit the screen.${globe?.photographic() ? ' Day, night and the stars are shown as they are at that moment. Earth photographs: NASA.' : ''}${orbitAge > 14 ? ` The orbit data is ${orbitAge} days old, so positions are approximate.` : ''}`
      : '';
    if (!ticker) return base;
    const { company } = data.byTicker[ticker];
    const group = satData?.groups.find((g) => g.ticker === ticker);
    const counted = group ? (group.shown < group.total ? `${group.shown.toLocaleString('en-US')} of ${group.total.toLocaleString('en-US')} shown` : `all ${group.total} shown`) : '';
    return `${company.globe.label}${counted ? ` (${counted})` : ''}${pickedSatellite ? `, including ${pickedSatellite}` : ''}. ${company.globe.relation} ${base}`;
  }

  function select(ticker, satelliteName = null, { focusPanel = false } = {}) {
    pickedSatellite = satelliteName;
    for (const b of root.querySelectorAll('.legend-item')) b.setAttribute('aria-pressed', String(b.dataset.ticker === ticker));
    globe?.select(ticker);
    status.textContent = describe(ticker);
    if (!ticker) { panel.hidden = true; panel.innerHTML = ''; return; }
    const { company, analysis } = data.byTicker[ticker];
    const m = analysis?.metrics;
    const priceDate = m?.price.value != null ? formatDate(m.price.period.end) : null;
    panel.innerHTML = `
      <h2 tabindex="-1">${dot(company, 13)} ${esc(company.name)}</h2>
      <p>${esc(company.about?.summary ?? '')}</p>
      <dl class="panel-numbers">
        <div><dt>Market value${priceDate ? `, ${esc(priceDate)}` : ''}</dt><dd>${m ? metricValue(m.market_cap) : 'Not available'}</dd></div>
        <div><dt>Revenue, last 12 months</dt><dd>${m ? metricValue(m.revenue) : 'Not available'}</dd></div>
        <div><dt>Revenue growth${m?.revenue_growth.basis === 'ytd' ? ', year to date' : ''}</dt><dd>${m ? metricValue(m.revenue_growth, { plus: true }) : 'Not available'}</dd></div>
      </dl>
      <a class="button" href="#/company/${esc(company.ticker)}">See the full analysis</a>
      <button type="button" class="panel-close">Close</button>`;
    panel.hidden = false;
    panel.querySelector('.panel-close').addEventListener('click', () => {
      select(null);
      root.querySelector(`.legend-item[data-ticker="${ticker}"]`)?.focus();
    });
    if (focusPanel) panel.querySelector('h2').focus();
  }

  for (const b of root.querySelectorAll('.legend-item')) {
    b.addEventListener('click', (e) => select(b.getAttribute('aria-pressed') === 'true' ? null : b.dataset.ticker, null, { focusPanel: e.detail === 0 }));
  }
  root.querySelector('.globe-page').addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) panel.querySelector('.panel-close').click(); });

  function showStill(reason) {
    for (const layer of root.querySelectorAll('.globe-canvas')) layer.hidden = true;
    const still = root.querySelector('.globe-still');
    still.src = still.dataset.src; // only downloaded when it is needed
    still.hidden = false;
    root.querySelector('.globe-page').classList.add('still');
    status.textContent = `${reason} This is a still picture. The company list works as normal.`;
    toggle.hidden = true;
  }

  try {
    // The star catalogue is optional: without it the globe still runs, on a plain black sky.
    const [{ createGlobe }, sats, stars] = await Promise.all([import('../globe.js'), loadSatellites(), loadStars().catch(() => null)]);
    if (!root.isConnected) return;
    satData = sats;
    const styles = getComputedStyle(canvas);
    const groups = data.companies
      .map(({ company }) => {
        const g = sats.groups.find((x) => x.ticker === company.ticker);
        return g ? { ticker: company.ticker, color: styles.getPropertyValue(`--co-${company.color}`).trim(), sats: g.sats } : null;
      })
      .filter(Boolean);
    for (const g of sats.groups) {
      const label = root.querySelector(`[data-sats="${g.ticker}"]`);
      const { company } = data.byTicker[g.ticker] ?? {};
      if (label && company) label.textContent = g.shown < g.total ? `${company.globe.label}, ${g.shown.toLocaleString('en-US')} of ${g.total.toLocaleString('en-US')} shown` : `${company.globe.label}, ${g.total}`;
    }
    // NASA publishes one Blue Marble photograph per month, so snow and vegetation match the season.
    const month = String(new Date().getUTCMonth() + 1).padStart(2, '0');
    globe = await createGlobe(canvas, groups, {
      stage: root.querySelector('#globe-stage'), startRunning: !reduceMotion,
      confineToStage: () => window.matchMedia('(max-width: 860px)').matches, onPick: (ticker, name) => select(ticker, name),
      skyCanvas: root.querySelector('#sky'), earthCanvas: root.querySelector('#earth'), stars,
      textures: (kind, size) => (kind === 'day' ? `assets/earth/day-${month}-${size}.jpg` : `assets/earth/night-${size}.jpg`),
    });
    if (!root.isConnected) { globe.destroy(); globe = null; return; }
    toggle.hidden = false;
    toggle.textContent = globe.isRunning() ? 'Pause' : 'Play';
    toggle.addEventListener('click', () => {
      globe.setRunning(!globe.isRunning());
      toggle.textContent = globe.isRunning() ? 'Pause' : 'Play';
      status.textContent = describe(root.querySelector('.legend-item[aria-pressed="true"]')?.dataset.ticker ?? null);
    });
    status.textContent = describe(null);
  } catch (err) {
    console.error(err);
    showStill('The interactive globe could not start in this browser.');
  }
}

export function leaveHome() {
  globe?.destroy();
  globe = null;
}
