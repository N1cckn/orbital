# ORBITAL

**Five space and defense companies, valued from their own SEC filings.**

A student project by Nicholas Nelson (finance, Florida International University).

Live site: https://n1cckn.github.io/orbital/

![The ORBITAL globe page: Earth on a night sky with each company's satellites](docs/screenshot.jpg)

**For education only, not investment advice.**

## What it does

ORBITAL asks one question about each company: is it worth its price? It covers Rocket Lab, Lockheed Martin, SpaceX, AST SpaceMobile and Planet Labs.

- **Globe.** Earth from NASA photographs, lit by the Sun's real position, with the real satellites tied to each company and the real stars behind it. Pick a company to see one sentence, three numbers and a link to the full analysis.
- **Companies.** One page per company, always in the same order: the question, three key numbers, one chart, a valuation model with sliders, risk flags, upcoming events, and the full financials with a source link for every figure.
- **Compare.** Two companies side by side on six measures, with a plain warning whenever the comparison is not like for like.
- **About.** Where the numbers come from, how the model works and what it leaves out.
- **Light or dark.** Every page except the globe can be read light or dark; the button is at the top right and follows the visitor's device until they choose.

## The rule the site is built on

Every number is real, sourced and dated, or it is not shown.

- Financial figures come from SEC EDGAR. Each one carries its form type, period, filing date and a link to the filing.
- Ratios are never typed in. The site stores only the reported inputs and calculates the rest in the browser.
- If something cannot be calculated from real inputs, the page says "Not available" and gives the reason.
- There is no simulated data and no random number generator anywhere in the code.
- If an automatic update fails, the site keeps the last good data and shows its real date.

A table of every figure with its source link is in [docs/FIGURES.md](docs/FIGURES.md).

## Where the data comes from

| Data | Source | How it gets here |
|---|---|---|
| Revenue, profit, cash flow, cash, debt, backlog | SEC EDGAR "company facts" | `scripts/fetch-fundamentals.mjs`, run on a schedule |
| Shares outstanding (all classes) | Cover page of the latest 10-Q or 10-K | Same script |
| SpaceX full-year 2023 to 2025 | SpaceX IPO prospectus (Form 424B4) | Typed in by hand in `data/manual/SPCX.json`, marked "hand-entered" |
| Share price | One closing price per company from a public quote page | Typed in by hand in `data/prices/`. See [docs/PRICE_FEED.md](docs/PRICE_FEED.md) for why |
| Upcoming events | Company releases, SEC filings, launch schedules | `data/events.json`, each marked confirmed or estimated |
| Satellite orbits | CelesTrak | `scripts/fetch-satellites.mjs` |
| Earth photographs | NASA Blue Marble (one per month) and Black Marble (city lights) | `assets/earth/`, built by `scripts/dev/build-earth-textures.py` |
| Day and night line | The Sun's position, calculated for the moment shown | `js/astro.js` |
| Stars | Yale Bright Star Catalogue, 5th edition | `data/stars.json`, built by `scripts/dev/build-stars.py` |
| Coastlines (used if the photographs cannot be shown) | Natural Earth (public domain) | `assets/land.png` |

## The four automated checks

`npm test` runs these (85 tests in all) with nothing to install beyond Node.js 22. They also run on every push and before every scheduled data update.

1. **A displayed ratio must match its inputs.** Each figure is recalculated from the raw stored numbers by separate code and compared with what the site shows.
2. **Every figure must have a source and a date.**
3. **An upcoming event must not be in the past.**
4. **No random number generator** may appear in any file the site ships.

## Run it on your own computer

You need [Node.js](https://nodejs.org/) 22 or newer and Python 3 (for the simple local web server).

```bash
npm test
```

```bash
npm run serve
```

Then open http://localhost:8080 in a browser.

## Update the data by hand

The scheduled job (`.github/workflows/update-data.yml`) does this every weekday. To run the steps yourself:

```bash
npm run update:fundamentals
```

```bash
npm run update:satellites
```

```bash
npm run update:events
```

```bash
npm run figures
```

## Add a company

1. Add an entry to `data/companies.json`: ticker, name, SEC CIK number, the names of its cash and debt lines, a one-sentence summary with a source link, a color and which satellites stand for it.
2. Run `npm run update:fundamentals`.
3. Add a file in `data/prices/` with one dated, sourced closing price.
4. Run `npm test`. The checks will tell you if a source or date is missing.

## How the files are laid out

```
index.html            the page shell (header, footer)
css/site.css          all styling
js/calc.js            every formula (shared by the site and the tests)
js/format.js          turns numbers into the text shown
js/views/             one file per page: home (globe), companies, company, compare, about
js/globe.js           places the satellites and runs the globe
js/earth-gl.js        draws Earth from the NASA photographs
js/astro.js           where the Sun is (for day and night)
js/sky.js             draws the stars
data/                 all data, as JSON
scripts/              the scripts that fetch and tidy the data
tests/                the automated checks
docs/                 figures table, design notes, demo script, interview questions
```

## Things to know

- The valuation model is deliberately simple and has real limits. They are listed on the About page.
- The bear, base and bull cases currently come from one fixed rule applied to every company. They are placeholders until the author writes his own in `data/cases.json`.
- The "My take" section appears on a company page only once the author has written it in `data/takes.json`.
- This site was built with AI coding tools (Claude Code).

## Credits

- Financial data: U.S. Securities and Exchange Commission, EDGAR.
- Satellite orbits: [CelesTrak](https://celestrak.org/).
- Orbit calculations: [satellite.js](https://github.com/shashwatak/satellite-js) (MIT licence).
- Typeface: IBM Plex Sans (SIL Open Font Licence).
- Earth photographs: NASA Earth Observatory, [Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/) and Black Marble 2016 (public domain).
- Stars: Yale Bright Star Catalogue, 5th revised edition (Hoffleit and Warren, 1991).
- Coastlines: [Natural Earth](https://www.naturalearthdata.com/) (public domain).

The earlier version of this project (14 companies, simulated prices) is commit `78f87ef` in the history.
