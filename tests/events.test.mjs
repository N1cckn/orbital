// CHECK 3: an upcoming event must never be in the past.
//
// The page builds its "coming up" lists with upcomingEvents() from js/calc.js. These tests prove
// that function drops anything whose date has passed, and that nothing it returns today is stale.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readJson, exists, today } from './helpers.mjs';
import { upcomingEvents, eventEnd } from '../js/calc.js';

test('past events are removed and the rest are sorted soonest first', () => {
  const events = [
    { ticker: 'AAA', title: 'yesterday', date: '2027-03-09' },
    { ticker: 'AAA', title: 'today', date: '2027-03-10' },
    { ticker: 'AAA', title: 'next week', date: '2027-03-17' },
    { ticker: 'AAA', title: 'this month, day unknown', date: '2027-03' },
    { ticker: 'AAA', title: 'last month, day unknown', date: '2027-02' },
    { ticker: 'AAA', title: 'this quarter', date: '2027-Q1' },
    { ticker: 'AAA', title: 'last quarter', date: '2026-Q4' },
    { ticker: 'BBB', title: 'other company', date: '2027-04-01' },
  ];
  const shown = upcomingEvents(events, '2027-03-10', 'AAA').map((e) => e.title);
  assert.deepEqual(shown, ['today', 'next week', 'this month, day unknown', 'this quarter']);
});

test('an event with only a month or quarter stays until that window has fully passed', () => {
  assert.equal(eventEnd({ date: '2027-02' }), '2027-02-28');
  assert.equal(eventEnd({ date: '2027-Q1' }), '2027-03-31');
  assert.equal(eventEnd({ date: '2027-H1' }), '2027-06-30');
  assert.equal(eventEnd({ date: '2027-02-25' }), '2027-02-25');
});

test('nothing the site lists as upcoming today is in the past', () => {
  if (!exists('data/events.json')) return;
  const { events } = readJson('data/events.json');
  const now = today();
  for (const e of upcomingEvents(events, now)) {
    assert.ok(eventEnd(e) >= now, `"${e.title}" (${e.date}) is listed as upcoming but has passed`);
  }
});
