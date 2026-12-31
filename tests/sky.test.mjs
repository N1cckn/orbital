// The globe shows real day and night and real stars. These checks make sure the Sun is where an
// almanac says it is, and that the star catalogue is the published one and not made up.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './helpers.mjs';
import { sunDirection, subsolarPoint } from '../js/astro.js';

test('the Sun is overhead at the right latitude on the solstices and equinoxes', () => {
  // Well-known values: about 23.44 degrees north in June, 23.44 south in December, the equator in March and September.
  assert.ok(Math.abs(subsolarPoint(new Date('2026-06-21T08:25:00Z')).lat - 23.44) < 0.05);
  assert.ok(Math.abs(subsolarPoint(new Date('2026-12-21T20:50:00Z')).lat + 23.44) < 0.05);
  assert.ok(Math.abs(subsolarPoint(new Date('2026-03-20T14:46:00Z')).lat) < 0.05);
  assert.ok(Math.abs(subsolarPoint(new Date('2026-09-23T00:05:00Z')).lat) < 0.05);
});

test('at noon in Greenwich the Sun is overhead near the Greenwich meridian', () => {
  // The Sun runs up to about 16 minutes (4 degrees) early or late over the year: the "equation of time".
  for (const day of ['2026-01-15', '2026-04-15', '2026-07-15', '2026-11-03']) {
    const { lon } = subsolarPoint(new Date(`${day}T12:00:00Z`));
    assert.ok(Math.abs(lon) < 4.3, `${day}: Sun overhead at longitude ${lon.toFixed(2)}`);
  }
  // On November 3 the Sun is about 16.4 minutes early: by noon it has already passed Greenwich
  // and is overhead 4.1 degrees to the west.
  assert.ok(Math.abs(subsolarPoint(new Date('2026-11-03T12:00:00Z')).lon + 4.1) < 0.15);
  // In mid-February it is about 14.2 minutes late: at noon it is still 3.55 degrees to the east.
  assert.ok(Math.abs(subsolarPoint(new Date('2026-02-11T12:00:00Z')).lon - 3.55) < 0.15);
  // Four days a year the Sun is exactly on time: around April 15, June 13 and September 1 (and December 25).
  for (const day of ['2026-04-15', '2026-06-13', '2026-09-01']) {
    assert.ok(Math.abs(subsolarPoint(new Date(`${day}T12:00:00Z`)).lon) < 0.15, `${day} should be on time`);
  }
});

test('the Sun direction is a unit vector', () => {
  const [x, y, z] = sunDirection(new Date('2026-12-31T00:00:00Z'));
  assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-9);
});

test('the star catalogue is the Yale Bright Star Catalogue, with real, recognizable stars', () => {
  const cat = JSON.parse(readFileSync(path.join(ROOT, 'data/stars.json'), 'utf8'));
  assert.match(cat.source, /Yale Bright Star Catalogue/);
  assert.match(cat.source_url, /^https?:\/\//);
  assert.equal(cat.stars.length, cat.count * 4);
  assert.ok(cat.count > 9000 && cat.count < 9200, `unexpected star count ${cat.count}`);
  const star = (i) => ({ ra: cat.stars[i * 4] / 100, dec: cat.stars[i * 4 + 1] / 100, mag: cat.stars[i * 4 + 2] / 100 });
  // The brightest star in the sky is Sirius: right ascension 101.29 degrees, declination -16.72, magnitude -1.46.
  const sirius = star(0);
  assert.ok(Math.abs(sirius.ra - 101.29) < 0.02 && Math.abs(sirius.dec + 16.72) < 0.02 && Math.abs(sirius.mag + 1.46) < 0.01);
  // The second brightest is Canopus: 95.99, -52.70, magnitude -0.72.
  const canopus = star(1);
  assert.ok(Math.abs(canopus.ra - 95.99) < 0.02 && Math.abs(canopus.dec + 52.70) < 0.02 && Math.abs(canopus.mag + 0.72) < 0.01);
  for (let i = 0; i < cat.count; i++) {
    const s = star(i);
    assert.ok(s.ra >= 0 && s.ra < 360 && s.dec >= -90 && s.dec <= 90 && s.mag > -2 && s.mag < 9, `star ${i} out of range`);
  }
});
