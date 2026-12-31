// Shared helpers for the tests: loading the stored data and listing the site's files.

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const readJson = (rel) => JSON.parse(readFileSync(path.join(ROOT, rel), 'utf8'));
export const exists = (rel) => existsSync(path.join(ROOT, rel));

export const companies = readJson('data/companies.json').companies;
export const tickers = companies.map((c) => c.ticker);
export const fundamentals = (t) => readJson(`data/fundamentals/${t}.json`);
export const prices = (t) => (exists(`data/prices/${t}.json`) ? readJson(`data/prices/${t}.json`) : null);

/** Today's date as YYYY-MM-DD (UTC). */
export const today = () => new Date().toISOString().slice(0, 10);

/** Every file under a folder, as paths relative to the repo root. */
export function walk(rel) {
  const dir = path.join(ROOT, rel);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const child = path.join(rel, name);
    return statSync(path.join(ROOT, child)).isDirectory() ? walk(child) : [child];
  });
}

/** Turn "$882M", "38.3x", "-27.6%" back into a number, with the size of one display step. */
export function parseDisplayed(text) {
  const clean = text.replace('\u2212', '-').replace(/[$,+]/g, '');
  const m = /^(-?[\d.]+)\s*([TBMx%]?)/.exec(clean);
  if (!m) return null;
  const decimals = (m[1].split('.')[1] ?? '').length;
  const scale = { T: 1e12, B: 1e9, M: 1e6, x: 1, '%': 0.01, '': 1 }[m[2]];
  return { value: Number(m[1]) * scale, step: 10 ** -decimals * scale };
}
