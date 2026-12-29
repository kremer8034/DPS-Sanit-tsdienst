// Startet den Übungsserver mit PHP und prüft Zugänge, Reihenfolge und Gleichzeitigkeit.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PHP = spawnSync('php', ['-m']).stdout?.toString().includes('pdo_sqlite');
const opt = { skip: PHP ? false : 'PHP mit pdo_sqlite nicht vorhanden' };
const PORT = 8123;
let proc, dir;

const call = async (q, body) => {
  const r = await fetch(`http://127.0.0.1:${PORT}/api/index.php?${q}`, body ? { method: 'POST', body: JSON.stringify(body) } : {});
  return { status: r.status, ...(await r.json()) };
};
const cfg = { title: 'Test', patients: [{ no: 1, caseId: 'T01', arrival: 0 }] };

before(async () => {
  if (!PHP) return;
  dir = mkdtempSync(join(tmpdir(), 'dps-'));
  writeFileSync(join(dir, 'leitungscode.txt'), 'geheim-1\n');
  proc = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', '.'], { env: { ...process.env, DPS_DATA: dir, PHP_CLI_SERVER_WORKERS: '8' }, stdio: 'ignore', detached: true });
  for (let i = 0; i < 50; i++) {
    try {
      await call('a=poll&code=AAAAA');
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
});
after(() => {
  if (proc) process.kill(-proc.pid);
  if (dir) rmSync(dir, { recursive: true, force: true });
});

async function started(n = 1) {
  const { code, token } = await call('a=create', { pin: 'geheim-1', cfg });
  const ps = [];
  for (let i = 0; i < n; i++) ps.push(await call(`a=join&code=${code}`, { name: `P${i}`, level: 'san' }));
  await call(`a=control&code=${code}`, { token, op: 'start' });
  return { code, token, ps };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('Leitungscode: nur mit richtigem Code, Klartextdatei wird gelöscht', opt, async () => {
  assert.equal((await call('a=create', { pin: 'falsch', cfg })).status, 403);
  assert.equal((await call('a=pin', { pin: 'geheim-1' })).ok, true);
  assert.equal(existsSync(join(dir, 'leitungscode.txt')), false);
  assert.equal((await call('a=poll&code=ZZZZZ')).status, 404);
  assert.equal((await call('a=poll&code=../x')).status, 400);
});

test('Ablauf: Beitritt, Start, Handlung, Pause, Ende, Löschen', opt, async () => {
  const { code, token, ps } = await started();
  const me = ps[0];
  const ev = { type: 'm', p: 1, m: 'puls', h: [me.pid] };
  assert.match((await call(`a=event&code=${code}`, { token: me.token, after: 1, ev })).error, /noch nicht begonnen/);
  // Einteilung auf Fahrzeuge geht schon vor dem Start, aber nur durch die Leitung
  assert.equal((await call(`a=event&code=${code}`, { token: me.token, after: 0, ev: { type: 'assign', pid: me.pid, u: 'rtw1' } })).status, 403);
  const as = await call(`a=event&code=${code}`, { token, after: 0, ev: { type: 'assign', pid: me.pid, u: 'rtw1' } });
  assert.deepEqual([as.events.at(-1).pid, as.events.at(-1).u], [me.pid, 'rtw1']);
  await wait(5200);
  const ok = await call(`a=event&code=${code}`, { token: me.token, after: 2, ev: { ...ev, unfug: '<script>' } });
  assert.equal(ok.seq, 3);
  assert.equal(ok.events[0].by, me.pid);
  assert.equal('unfug' in ok.events[0], false);
  const stale = await call(`a=event&code=${code}`, { token: me.token, after: 2, ev });
  assert.equal(stale.status, 409);
  assert.equal(stale.retry, true);
  assert.equal(stale.events.length, 1);
  // Teilnehmende dürfen nicht eingreifen, Fremde gar nichts
  assert.equal((await call(`a=event&code=${code}`, { token: me.token, after: 2, ev: { type: 'set', p: 1, to: 'tot' } })).status, 403);
  assert.equal((await call(`a=event&code=${code}`, { token: 'x', after: 2, ev })).status, 403);
  assert.equal((await call(`a=control&code=${code}`, { token: me.token, op: 'end' })).status, 403);
  // Pause hält die Uhr an
  await call(`a=control&code=${code}`, { token, op: 'pause' });
  assert.match((await call(`a=event&code=${code}`, { token: me.token, after: 2, ev })).error, /unterbrochen/);
  await wait(300);
  const c = (await call(`a=control&code=${code}`, { token, op: 'resume' })).clock;
  assert.ok(c.pausedMs >= 300 && c.pausedAt === null);
  const end = await call(`a=control&code=${code}`, { token, op: 'end' });
  assert.ok(end.clock.ended > 0);
  assert.match((await call(`a=event&code=${code}`, { token: me.token, after: 2, ev })).error, /beendet/);
  assert.equal((await call(`a=event&code=${code}`, { token, after: 0, ev: { type: 'beam', view: 'fragen' } })).status, 200);
  assert.equal((await call(`a=control&code=${code}`, { token, op: 'delete' })).deleted, true);
  assert.equal((await call(`a=poll&code=${code}`)).status, 404);
});

test('Gleichzeitigkeit: Von 30 gleichzeitigen Handlungen auf demselben Stand gewinnt genau eine', opt, async () => {
  const { code, ps } = await started(30);
  await wait(5200);
  const seq = (await call(`a=poll&code=${code}`)).seq;
  const rs = await Promise.all(ps.map((p) => call(`a=event&code=${code}`, { token: p.token, after: seq, ev: { type: 'm', p: 1, m: 'tourniquet', h: [p.pid] } })));
  assert.equal(rs.filter((r) => r.status === 200).length, 1);
  assert.equal(rs.filter((r) => r.retry).length, 29);
});

test('Verlorene Antwort: dieselbe Handlung zweimal gesendet zählt einmal', opt, async () => {
  const { code, token } = await started();
  const ev = { type: 'note', text: 'Gute Übergabe', cid: 'abc123' };
  const a = await call(`a=event&code=${code}`, { token, after: 0, ev });
  const b = await call(`a=event&code=${code}`, { token, after: 0, ev });
  assert.deepEqual([a.seq, b.status, b.seq, b.events.filter((e) => e.type === 'note').length], [2, 200, 2, 1]);
});
