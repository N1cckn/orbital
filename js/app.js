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

// ---- Light and dark pages ------------------------------------------------------------------
// index.html has already picked one before the page was drawn. The button switches between them
// and remembers the choice on this device. Until a visitor chooses, the page follows the device.
const root = document.documentElement;
const themeButton = document.getElementById('theme-toggle');
function showTheme(theme) {
  root.dataset.theme = theme;
  if (themeButton) themeButton.textContent = theme === 'dark' ? 'Light mode' : 'Dark mode';
}
function storedTheme() {
  try { const t = localStorage.getItem('orbital-theme'); return t === 'dark' || t === 'light' ? t : null; } catch { return null; }
}
if (themeButton) {
  themeButton.hidden = false;
  showTheme(root.dataset.theme === 'dark' ? 'dark' : 'light');
  themeButton.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    showTheme(next);
    try { localStorage.setItem('orbital-theme', next); } catch { /* the choice lasts for this visit only */ }
  });
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', (e) => {
    if (!storedTheme()) showTheme(e.matches ? 'dark' : 'light');
  });
}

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
