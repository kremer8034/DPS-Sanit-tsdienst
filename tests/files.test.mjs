import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

test('Service Worker speichert alle App-Dateien für den Offline-Betrieb', () => {
  const sw = readFileSync('sw.js', 'utf8');
  for (const f of [...walk('js'), ...walk('css'), ...walk('icons')]) assert.ok(sw.includes(`'${f}'`), `${f} fehlt in sw.js`);
});
