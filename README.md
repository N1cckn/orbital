# Orbital — Space Economy Markets

A single-file research dashboard for the space economy: aerospace, satellite and defense companies in one place, with a daily briefing, a launch tracker and a built-in AI assistant. Built as a portfolio project exploring the intersection of space and finance.

**Live demo:** https://n1cckn.github.io/orbital/

---

## What it does

**Briefing** — The landing page. A plain-language daily summary written automatically from the data: a headline, the index move and market breadth, three things to know (biggest mover, next catalyst, next launch), a sector scorecard, and what's coming up.

**Markets** — An equal-weight sector index (ORBX) across 14 public companies, a market-cap heatmap colored by the day's moves, top gainers and decliners, a full coverage table with 30-day trend lines and composite scores, a growth-vs-profitability positioning chart, and an upcoming-catalysts calendar.

**Companies** — A deep dive on each name: price charts from intraday to full history since IPO, a 50-day average, bull/base/bear scenario projections inside a volatility cone, fundamentals, risk metrics (volatility, max drawdown, Sharpe), a transparent 0–100 Orbital Score with its factor breakdown, and a valuation sandbox (growth, exit multiple and discount-rate sliders → implied share price).

**Compare** — Up to four companies rebased to 100, plus a side-by-side metrics table that highlights the best value in each row.

**Portfolio lab** — Allocate a hypothetical $10,000 across up to six names (with presets) and backtest it over 12 months against the index: return, outperformance, volatility, drawdown, Sharpe, an allocation donut and a correlation matrix.

**Launches** — A launch schedule tied to the companies in coverage, with a live countdown to the next launch, status for each mission, recent results, and a 12-month launch-cadence chart.

**Orbit** — An interactive diagram of the constellations behind the stocks (Iridium, Planet, AST SpaceMobile, Globalstar, GPS, the GEO belt and more) plus the real Mars orbiter fleet. Click a satellite to see what it is and which company it ties back to.

**Private markets** — The private pipeline (SpaceX/Starlink, Anduril, Sierra Space, Axiom, Relativity and more) with estimated valuations, last raises and listing outlook.

**News** — Live headlines from Yahoo Finance ticker feeds, with automatic fallback to GDELT and Hacker News. Stories are tagged with tickers, filterable by company, refresh every 5 minutes, and link to the original publisher.

**Ask Orbital (AI assistant)** — A chat panel on every page. Out of the box it answers from the dashboard's own data: company profiles, risks, scenarios, comparisons, rankings ("which defense company is cheapest?"), launches, catalysts, private companies, your portfolio and definitions of every metric. Visitors can add their own Anthropic API key in its settings to get open-ended answers from Claude, which receives a snapshot of the dashboard as context.

Also included: a static market strip, search with Ctrl/⌘ K (which can hand any query to the assistant), a watchlist, shareable links to each page (e.g. `#launch`), and full mobile support.

## Tech notes

- **Zero dependencies, one file.** Vanilla JavaScript, hand-built SVG and canvas charts, CSS custom properties. No frameworks and no build step — open `index.html` in any modern browser.
- **Editorial design system, tuned for comfortable reading.** Dark text on a dimmed warm-stone background (no pure white), body text at about 13:1 contrast (above the WCAG AAA 7:1 bar without the harshness of pure black on white), paragraphs capped near 70 characters per line, serif headlines (Newsreader) with Inter for interface text, and one terracotta accent.
- **Real quotes when available, simulation otherwise.** The app tries delayed Yahoo Finance quotes and falls back to seeded random walks (reconstructed back to each company's IPO). The header always says which one you're seeing.
- **Analytics are computed, not hardcoded** — Sharpe ratios, drawdowns, correlations, the scoring model, backtests and the daily briefing all derive from the price series at runtime.
- **Bring-your-own-key AI.** The site is static, so it never holds a secret key. Visitors who connect Claude send requests straight from their browser to `api.anthropic.com`; the key stays in their browser and can be removed at any time.

## Disclaimer

Company fundamentals, catalysts, the launch schedule and private valuations are illustrative demo data. Prices are simulated unless the header shows market data. Nothing here is investment advice. News headlines come from third-party feeds and belong to their publishers.

## Roadmap

Real market data through a keyed API, an always-on assistant through a small backend proxy (so visitors don't need their own key), persistent watchlists and portfolios, more coverage, and earnings-call summaries per company.
