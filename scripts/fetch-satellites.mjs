// Fetches real orbital elements from CelesTrak and saves them to data/satellites.json.
// The globe uses these to calculate where each satellite is at the moment you look at it.
//
// "Orbital elements" are the published numbers that describe a satellite's orbit (its tilt,
// height, where it was at a given time). CelesTrak republishes them from US Space Force tracking.
//
// Which satellites are shown for each company is set in data/companies.json under "globe".
// To be polite to CelesTrak, this only re-downloads when the stored file is 6 or more days old
// (orbits change slowly, so a week-old orbit still puts the dot in the right place on a globe).
// If the download fails, the existing file is kept and the failure is recorded in data/status.json.
//
// Run:  node scripts/fetch-satellites.mjs          (add --force to ignore the 6-day rule)

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { updateStatus } from './lib/status.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data/satellites.json');
const USER_AGENT = 'ORBITAL student research site (github.com/N1cckn/orbital)';
const MIN_AGE_DAYS = 6;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The fields the orbit math needs. Everything else CelesTrak sends is dropped.
const KEEP = ['OBJECT_NAME', 'OBJECT_ID', 'EPOCH', 'MEAN_MOTION', 'ECCENTRICITY', 'INCLINATION', 'RA_OF_ASC_NODE',
  'ARG_OF_PERICENTER', 'MEAN_ANOMALY', 'EPHEMERIS_TYPE', 'CLASSIFICATION_TYPE', 'NORAD_CAT_ID', 'ELEMENT_SET_NO',
  'REV_AT_EPOCH', 'BSTAR', 'MEAN_MOTION_DOT', 'MEAN_MOTION_DDOT'];

async function query(q) {
  const url = `https://celestrak.org/NORAD/elements/gp.php?${q}&FORMAT=json`;
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`CelesTrak ${q} failed (${res.status})`);
  const text = await res.text();
  if (!text.trim().startsWith('[')) throw new Error(`CelesTrak ${q}: ${text.slice(0, 80)}`);
  return { url, rows: JSON.parse(text) };
}

async function main() {
  let existing = null;
  try { existing = JSON.parse(await readFile(OUT, 'utf8')); } catch { /* first run */ }
  if (existing && !process.argv.includes('--force')) {
    const ageDays = (Date.now() - Date.parse(existing.fetched_at)) / 86400000;
    if (ageDays < MIN_AGE_DAYS) { console.log(`satellites: stored file is ${ageDays.toFixed(1)} days old, not re-downloading yet`); return; }
  }

  const { companies } = JSON.parse(await readFile(path.join(ROOT, 'data/companies.json'), 'utf8'));
  const groups = [];
  for (const c of companies) {
    const g = c.globe;
    if (!g) continue;
    const byId = new Map();
    const urls = [];
    for (const q of g.queries) {
      const { url, rows } = await query(q);
      urls.push(url);
      for (const r of rows) byId.set(r.NORAD_CAT_ID, r);
      await sleep(1500);
    }
    let rows = [...byId.values()].sort((a, b) => a.NORAD_CAT_ID - b.NORAD_CAT_ID);
    if (g.include) { const re = new RegExp(g.include); rows = rows.filter((r) => re.test(r.OBJECT_NAME)); }
    if (g.exclude) { const re = new RegExp(g.exclude); rows = rows.filter((r) => !re.test(r.OBJECT_NAME)); }
    const total = rows.length;
    if (!total) throw new Error(`${c.ticker}: CelesTrak returned no satellites`);
    // For very large constellations keep an evenly spaced sample (every k-th satellite by catalog number).
    if (g.sample && total > g.sample) {
      const step = total / g.sample;
      rows = Array.from({ length: g.sample }, (_, i) => rows[Math.floor(i * step)]);
    }
    groups.push({
      ticker: c.ticker,
      total,
      shown: rows.length,
      source_urls: urls,
      sats: rows.map((r) => Object.fromEntries(KEEP.map((k) => [k, r[k]]))),
    });
    console.log(`ok    ${c.ticker}  ${rows.length} of ${total} satellites`);
  }

  const epochs = groups.flatMap((g) => g.sats.map((s) => s.EPOCH)).sort();
  const out = {
    _readme: 'Real orbital elements from CelesTrak (which republishes US Space Force tracking data). The globe calculates each satellite position from these with the standard SGP4 orbit model. They are calculated positions, not a live feed.',
    source: { name: 'CelesTrak', url: 'https://celestrak.org/NORAD/elements/' },
    fetched_at: new Date().toISOString(),
    elements_from: epochs[0].slice(0, 10),
    elements_to: epochs[epochs.length - 1].slice(0, 10),
    groups,
  };
  await writeFile(OUT, JSON.stringify(out) + '\n');
  await updateStatus(ROOT, 'satellites', 'celestrak', { ok: true });
}

main().catch(async (err) => {
  await updateStatus(ROOT, 'satellites', 'celestrak', { ok: false, error: String(err.message ?? err) });
  console.error(`FAIL  satellites  ${err.message ?? err}  (kept the existing file)`);
  process.exitCode = 1;
});
