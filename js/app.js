// Page routing. The address after the # decides what is shown, so links, refresh and the
// back button all work:  #/  #/companies  #/company/RKLB  #/compare/RKLB/LMT  #/about

import { installTermTips } from './ui.js';
import { renderHome, leaveHome } from './views/home.js';
import { renderCompanies } from './views/companies.js';
import { renderCompany } from './views/company.js';
import { renderCompare } from './views/compare.js';
import { renderAbout } from './views/about.js';

const app = document.getElementById('app');
const SITE = 'ORBITAL';
let first = true;
let token = 0;

function parse() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  return { name: parts[0] ?? 'globe', args: parts.slice(1) };
}

const navigate = (hash) => { location.hash = hash; };

async function route() {
  const mine = ++token;
  const { name, args } = parse();
  leaveHome();
  const isGlobe = name === 'globe';
  document.documentElement.classList.toggle('on-globe', isGlobe);
  for (const a of document.querySelectorAll('nav a[data-route]')) {
    const on = a.dataset.route === (name === 'company' ? 'companies' : name);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  let title;
  try {
    if (isGlobe) { await renderHome(app); title = null; }
    else if (name === 'companies') title = await renderCompanies(app);
    else if (name === 'company') title = await renderCompany(app, (args[0] ?? '').toUpperCase());
    else if (name === 'compare') title = await renderCompare(app, (args[0] ?? '').toUpperCase(), (args[1] ?? '').toUpperCase(), navigate);
    else if (name === 'about') title = await renderAbout(app);
    else { app.innerHTML = '<div class="page"><h1 tabindex="-1">Page not found</h1><p><a href="#/">Go to the globe</a></p></div>'; title = 'Page not found'; }
  } catch (err) {
    console.error(err);
    app.innerHTML = '<div class="page"><h1 tabindex="-1">The data could not be loaded</h1><p>Nothing is shown rather than showing numbers that might be wrong. Please reload the page.</p></div>';
    title = 'Error';
  }
  if (mine !== token) return;
  document.title = title ? `${title} | ${SITE}` : `${SITE}: five space and defense companies, valued from their SEC filings`;
  if (!first) {
    window.scrollTo(0, 0);
    app.querySelector('h1')?.focus({ preventScroll: true }); // tell screen readers the page changed
  }
  first = false;
}

installTermTips();
// "Skip to content" must not change the address (the address is used for routing).
document.querySelector('.skip')?.addEventListener('click', (e) => {
  e.preventDefault();
  (app.querySelector('h1') ?? app).focus();
});
window.addEventListener('hashchange', route);
route();
