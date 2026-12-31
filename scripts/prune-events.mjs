// Deletes events whose date (or date window) has passed from data/events.json.
// The page already hides past events on its own; this keeps the stored file tidy as well.
// Deleted events remain in the repository's git history.
//
// Run:  node scripts/prune-events.mjs

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { eventEnd } from '../js/calc.js';

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data/events.json');
const data = JSON.parse(await readFile(file, 'utf8'));
const today = new Date().toISOString().slice(0, 10);

const keep = data.events.filter((e) => {
  const end = eventEnd(e);
  return end && end >= today;
});
const removed = data.events.length - keep.length;
if (removed > 0) {
  data.events = keep;
  await writeFile(file, JSON.stringify(data, null, 2) + '\n');
}
console.log(`events: ${keep.length} upcoming, ${removed} past removed`);
