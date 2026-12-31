# Share prices: what the site does now, and how to switch on daily prices

## The problem

The brief asks for daily closing prices from "a reputable source with a free tier whose terms allow public display". I checked the terms of the main free price services (Alpha Vantage, Tiingo, Twelve Data, Polygon/Massive, Financial Modeling Prep, EODHD, Finnhub, Alpaca, Stooq, Yahoo). **None of their free tiers clearly allows two things this site needs:** showing the prices on a public website, and saving them in a public GitHub repository. Most say "personal use only" or forbid redistribution.

Using one of them anyway would be a licence problem you would have to defend in an interview. So the site does not do it.

## What the site does instead (a judgment call for you to review)

- Each company has **one closing price, typed in by hand**, with its date and the page it was copied from (`data/prices/<TICKER>.json`). Today that is the close on December 30, 2026 from stockanalysis.com.
- The page labels it "entered by hand" and shows its date. If it is more than a week old, the page says how many days old it is.
- There is **no price chart and no one-year return**. Those show "Not available", because they need a daily history the site is not licensed to store.
- Market value, EV to sales and the "what the price assumes" line all use that one dated price.

To refresh a price by hand: edit the file, change `date`, `close` and `retrieved`, and commit. The tests check that the file still has a source and a date.

If you would rather show no price at all until a feed is licensed, delete the five files in `data/prices/`. Every figure that needs a price will then say "Not available".

## How to switch on daily prices

The code for a daily feed is already written and switched off (`scripts/fetch-prices.mjs`). It uses Alpha Vantage, because their support page says they offer free access for "verified open-source or educational projects". To turn it on:

1. **Get written permission.** Send the email below. Check the current contact address on https://www.alphavantage.co/support/ first (when I checked it was premium@alphavantage.co).
2. **Get a free API key** at https://www.alphavantage.co/support/#api-key.
3. **Save the key as a GitHub Secret**, never in the code: repository Settings, then Secrets and variables, then Actions, then "New repository secret". Name it `ALPHAVANTAGE_API_KEY`.
4. The scheduled update will then save daily closes automatically. The one-year return appears by itself once a full year of history exists for a company (never for a company with less than a year of trading).

### Draft email (edit it into your own words)

> Subject: Permission request: student project displaying daily closing prices
>
> Hello,
>
> I am a finance student at Florida International University. I have built a small, free, non-commercial educational website that analyses five space and defense companies using their SEC filings: https://n1cckn.github.io/orbital/ (source code: https://github.com/N1cckn/orbital).
>
> I would like to use the Alpha Vantage free API to fetch **daily closing prices for five US tickers** (RKLB, LMT, SPCX, ASTS, PL) once per trading day. That is five requests a day.
>
> Before I do, I want to confirm that your terms allow two things:
>
> 1. Displaying those daily closing prices, and figures calculated from them, on the public website, with "Price data: Alpha Vantage" shown as the source.
> 2. Storing the daily closes in the project's public GitHub repository, which is how the site keeps its data.
>
> The site carries no advertising, charges nothing and states "For education only, not investment advice."
>
> If this is not permitted on the free tier, could you tell me which plan would allow it?
>
> Thank you,
> Nicholas Nelson
> nnels036@fiu.edu

Keep their reply. If they say yes, add a line to the About page naming Alpha Vantage as the price source.
