// Fetches daily closing prices and saves them to data/prices/<TICKER>.json.
//
// THIS SCRIPT DOES NOTHING UNLESS A PRICE API KEY IS PROVIDED.
// It reads the key from the ALPHAVANTAGE_API_KEY environment variable, which the scheduled
// GitHub Action fills from GitHub Secrets. The key is never written to the repo or the page.
//
// Why it is off by default: Alpha Vantage's free terms cover "personal, non-commercial use" and
// do not clearly allow showing the data on a public site. Add the key only after Alpha Vantage
// (or another provider) has agreed in writing to public display. Until then the site uses the
// single hand-entered closing price in each data/prices file and labels it as such.
//
// If a fetch fails, the existing file is left untouched and the failure is recorded in
// data/status.json. Prices are never estimated or filled in.
//
// Run:  ALPHAVANTAGE_API_KEY=... node scripts/fetch-prices.mjs

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { updateStatus } from './lib/status.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEY = process.env.ALPHAVANTAGE_API_KEY;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchDaily(ticker) {
  // "compact" returns the latest 100 trading days and is what the free tier allows.
  const url = `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${encodeURIComponent(ticker)}&outputsize=compact&apikey=${KEY}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`price request failed (${res.status})`);
  const body = await res.json();
  const series = body['Time Series (Daily)'];
  if (!series) throw new Error(body.Note || body.Information || body['Error Message'] || 'no daily series in the response');
  const closes = Object.entries(series)
    .map(([date, row]) => ({ date, close: Number(row['4. close']) }))
    .filter((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.date) && Number.isFinite(c.close) && c.close > 0);
  if (!closes.length) throw new Error('daily series was empty');
  return closes;
}

async function main() {
  if (!KEY) {
    console.log('prices: no ALPHAVANTAGE_API_KEY set, leaving the stored prices untouched');
    return;
  }
  const { companies } = JSON.parse(await readFile(path.join(ROOT, 'data/companies.json'), 'utf8'));
  let failures = 0;
  for (const { ticker } of companies) {
    const file = path.join(ROOT, `data/prices/${ticker}.json`);
    try {
      const fresh = await fetchDaily(ticker);
      let existing = null;
      try { existing = JSON.parse(await readFile(file, 'utf8')); } catch { /* no file yet */ }
      // Keep earlier feed history so the stored series grows past 100 days over time.
      const merged = new Map();
      if (existing?.kind === 'feed') for (const c of existing.closes) merged.set(c.date, c.close);
      for (const c of fresh) merged.set(c.date, c.close);
      const closes = [...merged.entries()].map(([date, close]) => ({ date, close })).sort((a, b) => (a.date < b.date ? -1 : 1));
      const out = {
        ticker,
        kind: 'feed',
        adjusted: false,
        _readme: 'Daily closing prices as traded (not adjusted for splits or dividends).',
        source: { name: 'Alpha Vantage', url: 'https://www.alphavantage.co/', retrieved: new Date().toISOString().slice(0, 10) },
        closes,
      };
      await writeFile(file, JSON.stringify(out, null, 2) + '\n');
      await updateStatus(ROOT, 'prices', ticker, { ok: true });
      console.log(`ok    ${ticker}  ${closes.length} closes, latest ${closes[closes.length - 1].date}`);
    } catch (err) {
      failures++;
      await updateStatus(ROOT, 'prices', ticker, { ok: false, error: String(err.message ?? err) });
      console.error(`FAIL  ${ticker}  ${err.message ?? err}  (kept the existing file)`);
    }
    await sleep(15000); // the free tier allows only a few requests a minute
  }
  if (failures) process.exitCode = 1;
}

main();
