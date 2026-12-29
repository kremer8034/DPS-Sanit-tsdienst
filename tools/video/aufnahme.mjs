// Nimmt die App-Ansichten für das Einführungsvideo auf (Beispielübung, erfundene Namen).
// Aufruf: node tools/video/aufnahme.mjs <Server> <Datenbank> <Ausgabeordner>
// Der Übungsserver muss mit dem Leitungscode "test-code-1" laufen.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createExercise } from '../../js/exercise.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const [, , SERVER, DB, OUT] = process.argv;
const APP = 'https://dps.alexkremer.click/';
mkdirSync(OUT, { recursive: true });

const api = async (q, b) => (await fetch(`${SERVER}api/index.php?${q}`, { method: 'POST', body: JSON.stringify(b) })).json();
const py = (code, ...a) => execFileSync('python3', ['-c', `import sqlite3,json,sys,time\nc=sqlite3.connect(sys.argv[1],timeout=5)\n${code}\nc.commit()`, DB, ...a]).toString();
const browser = await chromium.launch();
const errors = [];
const open = async (w, h, dsf) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, serviceWorkers: 'block', hasTouch: w < 500 });
  // Die Seite läuft unter der echten Adresse, bedient vom lokalen Übungsserver
  await ctx.route(`${APP}**`, async (r) => {
    const res = await fetch(r.request().url().replace(APP, SERVER), { method: r.request().method(), body: r.request().postDataBuffer() ?? undefined }).catch(() => null);
    if (!res) return r.abort();
    await r.fulfill({ status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'text/plain' }, body: Buffer.from(await res.arrayBuffer()) }).catch(() => {});
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(9000);
  p.on('pageerror', (e) => errors.push(e.message));
  return p;
};

const meta = {};
const wait = (p, ms = 350) => p.waitForTimeout(ms);
const shot = async (p, name, marks = {}) => {
  await p.addStyleTag({ content: '.toasts{display:none!important}' });
  await wait(p);
  meta[name] = {};
  for (const [k, sel] of Object.entries(marks)) {
    const b = await p.locator(sel).first().boundingBox();
    if (b) meta[name][k] = [b.x, b.y, b.width, b.height].map((v) => Math.round(v * 10) / 10);
  }
  await p.screenshot({ path: `${OUT}/${name}.png` });
};

const units = [
  { id: 's1', name: 'UHS-Team 1', type: 'TRUPP', trigger: 'start', delay: 0, transport: 0, seats: 2, helpers: [], kits: ['sanrucksack', 'o2einheit'] },
  { id: 'rtw1', name: 'RTW 1', type: 'RTW', trigger: 'ils', delay: 0.4, transport: 1, seats: 2, helpers: [], kits: ['rtw'] },
  { id: 'ktw1', name: 'KTW 1', type: 'KTW', trigger: 'ils', delay: 0.6, transport: 1, seats: 2, helpers: [], kits: ['ktw'] },
];
const { events, clock, ...cfg } = createExercise({ mode: 'live', title: 'Beispielübung', lage: 'Bei einem Vereinsfest ist ein Stück der Bühne eingebrochen. Mehrere Personen sind verletzt.', art: 'manv', ils: 'manv', phaseMin: 10, startAt: null, units, kits: [], patients: ['G01', 'G02', 'G06', 'G10', 'G05'].map((c) => ({ case: c, arrival: 0 })) });
const made = await api('a=create', { pin: 'test-code-1', cfg });
if (!made.code) throw new Error(JSON.stringify(made));
const { code, token } = made;

// Beamer vor der Übung und Anmeldung
const bm = await open(1280, 720, 1.5);
const a = await open(375, 700, 3);
for (const [n, l] of [['Sam', 'san'], ['Robin', 'rs'], ['Toni', 'sanh']]) made[n] = await api(`a=join&code=${code}`, { name: n, level: l });
await bm.goto(`${APP}#b=${code}`);
await bm.waitForSelector('.qrbig');
await shot(bm, 'beamer-qr', { qr: '.b-join > section', qrbig: '.qrbig', code: '.b-code' });
await a.goto(`${APP}#k=${code}`);
await a.fill('#joinname', 'Kim');
await shot(a, 'anmelden', { name: '#joinname', level: '.seg', go: 'button:has-text("Mitmachen")' });
await a.click('button:has-text("Mitmachen")');
await a.waitForSelector('text=Du bist dabei');
await shot(a, 'dabei');
const rows = JSON.parse(py("print(json.dumps([json.loads(x[0]) for x in c.execute('select body from ev where code=?',(sys.argv[2],))]))", code));
const pid = Object.fromEntries(rows.filter((e) => e.type === 'join').map((e) => [e.name, e.pid]));
const assign = (n, u) => api(`a=event&code=${code}`, { token, after: 0, ev: { type: 'assign', pid: pid[n], u } });
await assign('Kim', 'rtw1'); await assign('Robin', 'rtw1'); await assign('Sam', 's1'); await assign('Toni', 's1');
await a.waitForSelector('h2:has-text("RTW 1")');
await shot(a, 'fahrzeug', { box: '.panel:has(h2:has-text("RTW 1"))' });

// Protokoll mit Zeitstempel einfügen und die Übungsuhr stellen
const put = (evs, now) => py(`s=c.execute('select seq from ex where code=?',(sys.argv[2],)).fetchone()[0]
for t,e in json.loads(sys.argv[3]):
  s+=1;c.execute('insert into ev values(?,?,?,?)',(sys.argv[2],s,t,json.dumps(e)))
c.execute('update ex set seq=?,start=?,cv=cv+1 where code=?',(s,int(time.time()*1000)-int(sys.argv[4])*1000,sys.argv[2]))`, code, JSON.stringify(evs), String(now));
const m = (t, p, x, n, o = {}) => [t, { type: 'm', p, m: x, h: [pid[n]], ...o }];

await api(`a=control&code=${code}`, { token, op: 'start' });
put([[20, { type: 'ils', h: [pid.Sam], counts: { I: 0, II: 1, III: 3, ex: 0 } }], m(85, 1, 'mstart', 'Sam')], 175);
await a.waitForSelector('text=Ihr seid auf Anfahrt');
await shot(a, 'anfahrt', { uhr: '.countdown-big', funk: '.panel:has(.log)' });
await bm.waitForSelector('.b-units');
await shot(bm, 'beamer-lauf');
put([m(120, 1, 'triage', 'Sam', { sk: 'III' })], 330);
await a.waitForSelector('.finder');
await wait(a, 3800);
await shot(a, 'karte-suchen', { scan: '.finder button', nr: '.finder form' });
await a.fill('#findno', '3');
await a.click('text=Öffnen');
await a.waitForSelector('.pat');
await shot(a, 'patient', { bild: '.scene', bar: '.actbar', diag: '.actbar button:nth-child(1)', treat: '.actbar button:nth-child(2)', sicht: '.actbar button:nth-child(3)', trans: '.actbar button:nth-child(4)' });

// Untersuchen
await a.click('.actbar button:nth-child(1)');
await shot(a, 'untersuchen', { abc: '.abc', c: '.abc button[data-f=C]', eins: '.mbtn[data-m=erstcheck]' });
await a.click('.abc button[data-f=C]');
await shot(a, 'untersuchen-c', { c: '.abc button[data-f=C]', rr: '.mbtn[data-m=rr]' });
await a.click('.mbtn[data-m=rr]');
await a.waitForSelector('.me.busy');
await shot(a, 'messen-0', { me: '.me.busy', run: '.runitem' });
const t0 = JSON.parse(py("print(json.dumps([time.time()*1000-c.execute('select start from ex where code=?',(sys.argv[2],)).fetchone()[0]]))", code))[0] / 1000;
for (const [i, d] of [[1, 20], [2, 40]]) { put([], Math.round(t0 + d)); await wait(a, 1500); await shot(a, `messen-${i}`, { me: '.me.busy', run: '.runitem' }); }
put([], Math.round(t0 + 66));
await a.waitForSelector('.finding:has-text("Blutdruck")');
await wait(a, 3600);
await shot(a, 'messwert', { wert: '.finding:has-text("Blutdruck")' });

// Behandeln
await a.click('.actbar button:nth-child(2)');
await shot(a, 'behandeln', { abc: '.abc', e: '.abc button[data-f=E]', druck: '.mbtn[data-m=kompression]' });
await a.click('.abc button[data-f=E]');
await a.locator('.mbtn[data-m=schiene]').scrollIntoViewIfNeeded();
await shot(a, 'behandeln-e', { schiene: '.mbtn[data-m=schiene]' });
await a.click('.mbtn[data-m=schiene]');
await a.waitForSelector('.me.busy');
await shot(a, 'schienen', { run: '.runitem' });
await a.click('.topbar [data-act=sel]');
await shot(a, 'liste', { funk: '.botnav button:nth-child(2)', mat: '.botnav button:nth-child(3)' });
await a.click('.botnav button:nth-child(3)');
await shot(a, 'material');
await a.click('.botnav button:nth-child(1)');
await a.click('.pcard[data-p="3"]');

// Phasenende: mit Schiene besser
put([], 604);
await a.waitForSelector('text=Phase 2 von 5');
await shot(a, 'besser', { bild: '.scene' });

// Sichten, Funk, Übergeben
await a.click('.actbar button:nth-child(3)');
await shot(a, 'sichten', { start: '.mbtn[data-m=mstart]', farben: '.skpick' });
await a.keyboard.press('Escape');
await a.click('.topbar [data-act=sel]');
await a.click('.botnav button:nth-child(2)');
await shot(a, 'funk', { go: '[data-type=ils]' });
const ils = a.locator('[data-type=ils]').first();
if (await ils.count()) { await ils.click(); await shot(a, 'lagemeldung', { form: '.sheet form', go: '.sheet form button[type=submit]' }); await a.keyboard.press('Escape'); }
await a.click('.botnav button:nth-child(1)');
await a.click('.pcard[data-p="3"]');
await a.click('.actbar button:nth-child(4)');
await shot(a, 'uebergeben', { u: '.sheet .unit' });
await a.keyboard.press('Escape');
await wait(a, 300);

// Seite geschlossen und wieder geöffnet: Die App führt von selbst zurück in die Übung
await a.goto('about:blank');
await a.goto(APP);
await a.waitForSelector('.botnav, .actbar');

// Unterbrechung, Ende, Nachbesprechung
await api(`a=control&code=${code}`, { token, op: 'pause' });
await a.waitForSelector('text=unterbrochen');
await shot(a, 'pause', { box: '.banner' });
await api(`a=control&code=${code}`, { token, op: 'resume' });
put([m(620, 2, 'mstart', 'Toni'), m(660, 2, 'triage', 'Toni', { sk: 'III' }), m(640, 3, 'triage', 'Kim', { sk: 'III' }), m(700, 4, 'mstart', 'Robin'), m(740, 4, 'triage', 'Robin', { sk: 'III' }), m(790, 4, 'okh', 'Robin'), m(720, 5, 'mstart', 'Sam'), m(760, 5, 'triage', 'Sam', { sk: 'III' }), m(800, 5, 'lagerung', 'Sam'), m(840, 5, 'kuehlen', 'Sam'), m(850, 1, 'kuehlen', 'Toni'), m(900, 3, 'transport', 'Kim', { u: 'rtw1' })], 1500);
await wait(a, 1500);
await api(`a=control&code=${code}`, { token, op: 'end' });
await api(`a=event&code=${code}`, { token, after: 0, ev: { type: 'beam', view: 'ergebnis' } });
await bm.waitForSelector('text=Ergebnis');
await shot(bm, 'beamer-ergebnis');

writeFileSync(`${OUT}/marken.json`, JSON.stringify(meta, null, 1));
console.log(Object.keys(meta).length, 'Aufnahmen; Fehler:', errors.join(' | ') || 'keine');
await browser.close();
