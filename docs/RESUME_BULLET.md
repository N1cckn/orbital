# Resume bullets: draft for your approval

**Nothing has been changed on your resume.** You asked to see this first.

## What your resume says now (and why it has to change)

> - Built an interactive web dashboard covering 14 public space and defense companies ... equal-weighted sector index and heatmap
> - Profiled each company on revenue growth, operating margin, P/E, free cash flow and beta, with bear, base and bull price scenarios and risk flags ...
> - Added a peer comparison tool, a growth-versus-profitability map and an IPO watch list.

The rebuilt site covers five companies, not 14. It has no sector index, heatmap, beta, growth-versus-profitability map or IPO watch list. P/E appears only for Lockheed Martin, because the other four lose money.

## Proposed replacement (three bullets)

> **ORBITAL: Space and Defense Equity Research Site** | n1cckn.github.io/orbital
>
> - Built a public research site that values five space and defense companies (Rocket Lab, Lockheed Martin, SpaceX, AST SpaceMobile, Planet Labs) using only figures from their SEC filings, with every number linked to its source filing and date
> - Modeled each company with a five-year revenue-multiple valuation, bear, base and bull cases and adjustable assumptions, including a reverse calculation of the revenue growth each share price implies
> - Set up automated checks that block any update where a ratio does not match its inputs or a figure lacks a source, plus a scheduled refresh of the data from SEC EDGAR

## A shorter two-bullet version

> - Built a public site that values five space and defense companies from their SEC filings, with every figure linked to its source filing and calculated in code from the reported inputs
> - Modeled bear, base and bull valuations for each and the revenue growth each share price implies, with automated checks that fail if any ratio does not match its inputs

## Before you use either version

1. **The site must be live first.** These describe the rebuilt site. It is on the `rebuild` branch and is not merged or deployed. Until you publish it, the live site is still the old one.
2. **"Built" and AI tools.** The About page says the site was built with AI coding tools. If an interviewer asks, your answer needs to match that (see question 1 in `docs/INTERVIEW_QUESTIONS.md`). If you would rather be explicit on the resume, change the first bullet to start "Directed the build of ... using AI coding tools".
3. **"bear, base and bull cases".** Today these follow a fixed rule, not your own assumptions. The bullet is accurate as written, but it is stronger once you have set your own cases in `data/cases.json`.
4. **"scheduled refresh".** The scheduled job is written. It starts running only after the branch is merged to `main`. Check the Actions tab for a green run before you rely on this phrase.
