// CHECK 4: no random number generator may be used for any financial figure.
//
// Scans every file the site ships and every data script. Random numbers are forbidden everywhere,
// with no exceptions: even the background stars on the globe are real catalogue stars.
// Also fails if the old price proxy ever comes back.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, walk, exists } from './helpers.mjs';

// The background stars are scenery. That file is handed the star catalogue; it may not load
// anything itself, and (like everything else) may not use a random source.
const DECORATION_ONLY = ['js/sky.js'];

const shipped = [
  ...walk('js'), ...walk('scripts'), ...walk('css'),
  ...['index.html'].filter(exists),
].filter((f) => /\.(m?js|html|css)$/.test(f));

const RANDOM = [
  [/Math\.random/, 'Math.random'],
  [/getRandomValues|randomUUID|randomBytes|randomInt/, 'crypto random source'],
  [/mulberry32|xorshift|seedrandom|\bLCG\b|mersenne/i, 'seeded random number generator'],
];
const OLD_SOURCES = [
  [/allorigins/i, 'public proxy api.allorigins.win'],
  [/query\d\.finance\.yahoo\.com|feeds\.finance\.yahoo\.com/i, 'unofficial Yahoo Finance endpoint'],
];

test('the scan actually covers the site', () => {
  assert.ok(shipped.includes('js/calc.js'), 'js/calc.js should be scanned');
  assert.ok(shipped.length >= 3, `only ${shipped.length} files scanned`);
});

for (const file of shipped) {
  test(`no random numbers or simulated data in ${file}`, () => {
    const text = readFileSync(path.join(ROOT, file), 'utf8');
    const checks = [...RANDOM, ...OLD_SOURCES];
    for (const [pattern, name] of checks) {
      const line = text.split('\n').findIndex((l) => pattern.test(l));
      assert.equal(line, -1, `${file}:${line + 1} uses ${name}`);
    }
  });
}

for (const file of DECORATION_ONLY.filter(exists)) {
  test(`${file} (background stars) cannot touch financial data`, () => {
    const text = readFileSync(path.join(ROOT, file), 'utf8');
    assert.doesNotMatch(text, /\bimport\b/, `${file} must not import anything`);
    assert.doesNotMatch(text, /fetch\(|\/data\/|calc|price|revenue/i, `${file} must not read data or do financial math`);
  });
}

test('stored data files contain no simulated or placeholder values', () => {
  for (const file of walk('data').filter((f) => f.endsWith('.json'))) {
    const text = readFileSync(path.join(ROOT, file), 'utf8');
    assert.doesNotMatch(text, /"(simulated|synthetic|placeholder|dummy|mock)"\s*:\s*true/i, `${file} is flagged as not real`);
  }
});
