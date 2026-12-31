// Records when each data source last updated successfully, in data/status.json.
// The site reads this to show the real age of its data and to say when an update failed.

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export async function updateStatus(root, source, key, { ok, error = null }) {
  const file = path.join(root, 'data/status.json');
  let status = {};
  try { status = JSON.parse(await readFile(file, 'utf8')); } catch { /* first run */ }
  const now = new Date().toISOString();
  const prev = status[source]?.[key] ?? {};
  status[source] ??= {};
  status[source][key] = {
    last_attempt: now,
    last_success: ok ? now : prev.last_success ?? null,
    ok,
    error: ok ? null : error,
  };
  await writeFile(file, JSON.stringify(status, null, 2) + '\n');
}
