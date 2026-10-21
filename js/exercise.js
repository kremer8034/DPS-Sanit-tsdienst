// Übungen anlegen, Übungscodes und Ergebniscodes.
import { CASE } from './data/cases.js';
import { SCENARIO } from './data/scenarios.js';
import { levelRank } from './data/measures.js';

const rid = () => Math.random().toString(36).slice(2, 8);

// Baut aus Szenario bzw. eigener Fallauswahl eine Übung.
//  mode    'solo' (alles auf einem Gerät), 'trainer' (Übungsleitung), 'device' (Patientengerät)
export function createExercise(o) {
  const sc = o.scenarioId ? SCENARIO[o.scenarioId] : null;
  const phaseSec = Math.round((o.phaseMin || 5) * 60);
  const entries = o.patients || sc.patients.map((p) => ({ case: p.case, arrival: p.arrival }));
  const patients = entries.map((p, i) => ({ no: i + 1, caseId: p.case, arrival: Math.round((p.arrival || 0) * phaseSec) }));
  const level = o.level || sc?.stufe || 'san';
  const nHelpers = o.helpers ?? sc?.helpers ?? 2;
  const ex = {
    v: 1,
    id: o.id || rid(),
    mode: o.mode,
    title: o.title || sc?.name || 'Eigene Übung',
    scenarioId: sc?.id || null,
    art: sc?.art || o.art || 'manv',
    ils: sc?.ils || 'manv',
    lage: sc?.lage || o.lage || '',
    lernziele: sc?.lernziele || [],
    level,
    phaseSec,
    patients,
    helpers:
      o.mode === 'solo'
        ? Array.from({ length: nHelpers }, (_, i) => ({ id: `h${i + 1}`, name: `Helfer:in ${i + 1}`, level }))
        : [],
    kits: o.kits || sc?.kits || ['sanrucksack', 'o2einheit'],
    units: (o.mode === 'solo' ? sc?.units || defaultUnits() : []).map((u) => ({ ...u, delay: Math.round(u.delay * phaseSec) })),
    parallel: o.parallel ?? (o.mode === 'solo' ? 3 : 2),
    material: o.mode === 'solo' ? 'app' : o.material || 'karten',
    trupps: o.trupps || [],
    hosted: o.hosted || null,
    signal: o.signal ?? true,
    clock: { start: o.startAt ?? Date.now(), pausedAt: null, pausedMs: 0 },
    events: [],
    seq: 0,
    endedAt: null,
    imported: {},
    created: Date.now(),
  };
  return ex;
}

function defaultUnits() {
  return [1, 2, 3, 4].map((n) => ({ id: `rtw${n}`, name: `RTW ${n}`, type: 'RTW', trigger: 'ils', delay: 0.4 + n * 0.2, transport: 1, helpers: [], kits: [] }));
}

// Patientenmischung nach Sichtungskategorien (Standard: 15 / 20 / 60 / 5 %).
export function mixCases(count, dist = { I: 0.15, II: 0.2, III: 0.6, ex: 0.05 }, kontext = 'manv', rand = Math.random) {
  const pools = {};
  for (const c of Object.values(CASE)) if (c.kontext.includes(kontext)) (pools[c.sk] ||= []).push(c.id);
  const want = {};
  let sum = 0;
  for (const k of Object.keys(dist)) {
    want[k] = Math.floor(count * dist[k]);
    sum += want[k];
  }
  const order = ['III', 'II', 'I', 'ex'];
  for (let i = 0; sum < count; i++, sum++) want[order[i % order.length]]++;
  const out = [];
  for (const k of Object.keys(want)) {
    const pool = pools[k] || [];
    if (!pool.length) continue;
    const shuffled = [...pool].sort(() => rand() - 0.5);
    for (let i = 0; i < want[k]; i++) out.push(shuffled[i % shuffled.length]);
  }
  while (out.length < count) out.push(pools.III[out.length % pools.III.length]);
  return out.sort(() => rand() - 0.5);
}

// ───────────── Codes ─────────────
// Base64url (UTF-8) von kompaktem JSON. Mit Präfix, damit sich Codes erkennen lassen.

export function b64urlEncode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function b64urlDecode(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

// Übungscode: alles, was ein Patientengerät braucht.
export function encodeExercise(ex) {
  const d = {
    v: 1,
    i: ex.id,
    n: ex.title,
    s: ex.scenarioId,
    a: ex.art,
    p: ex.patients.map((p) => [p.caseId, p.arrival]),
    ph: ex.phaseSec,
    lv: ex.level,
    ma: ex.material,
    pa: ex.parallel,
    tr: ex.trupps,
    st: Math.round(ex.clock.start / 1000),
    sg: ex.signal ? 1 : 0,
  };
  return 'D1' + b64urlEncode(JSON.stringify(d));
}

export function decodeExercise(code) {
  const c = String(code).trim().replace(/^.*[#&?]j=/, '').replace(/[&#].*$/, '');
  if (!c.startsWith('D1')) throw new Error('Kein gültiger Übungscode');
  const d = JSON.parse(b64urlDecode(c.slice(2)));
  for (const [caseId] of d.p) if (!CASE[caseId]) throw new Error(`Fall ${caseId} ist in dieser App-Version unbekannt`);
  return d;
}

// Übung aus einem decodierten Code; mode 'device' oder 'trainer'.
export function exerciseFromCode(d, mode, hosted = null) {
  const ex = createExercise({
    mode,
    id: d.i,
    title: d.n,
    scenarioId: d.s,
    phaseMin: d.ph / 60,
    level: d.lv,
    material: d.ma,
    parallel: d.pa,
    trupps: d.tr,
    hosted,
    signal: !!d.sg,
    startAt: d.st * 1000,
    patients: d.p.map(([c, arr]) => ({ case: c, arrival: arr / (d.ph || 1) })),
  });
  ex.patients.forEach((p, i) => (p.arrival = d.p[i][1]));
  ex.art = d.a || ex.art;
  return ex;
}

// Ergebniscode eines Patientengeräts: Protokoll der eigenen Patienten.
export function encodeResult(ex) {
  const nos = new Set(ex.hosted || ex.patients.map((p) => p.no));
  const ev = ex.events
    .filter((e) => (e.type === 'm' && nos.has(e.p)) || e.type === 'stop')
    .map((e) => (e.type === 'm' ? [e.id, e.t, e.p, e.m, e.sk || 0, e.by || 0] : [e.id, e.t, 0, '_stop', e.ref]));
  return 'R1' + b64urlEncode(JSON.stringify({ i: ex.id, h: [...nos], e: ev }));
}

export function decodeResult(code) {
  const c = String(code).trim().replace(/^.*[#&?]r=/, '').replace(/[&#].*$/, '');
  if (!c.startsWith('R1')) throw new Error('Kein gültiger Ergebniscode');
  return JSON.parse(b64urlDecode(c.slice(2)));
}

// Ergebnis eines Geräts in die Übung der Leitung übernehmen (ersetzt frühere Daten derselben Patienten).
export function mergeResult(ex, r) {
  if (r.i !== ex.id) throw new Error('Der Ergebniscode gehört zu einer anderen Übung');
  const hosted = new Set(r.h);
  const dropIds = new Set(ex.events.filter((e) => e.type === 'm' && hosted.has(e.p)).map((e) => e.id));
  ex.events = ex.events.filter((e) => !(e.type === 'm' && hosted.has(e.p)) && !(e.type === 'stop' && dropIds.has(e.ref)));
  const map = {};
  for (const x of r.e) {
    if (x[3] === '_stop') continue;
    const id = (ex.seq = (ex.seq || 0) + 1);
    map[x[0]] = id;
    const e = { id, t: x[1], type: 'm', p: x[2], m: x[3] };
    if (x[4]) e.sk = x[4];
    if (x[5]) e.by = x[5];
    ex.events.push(e);
  }
  for (const x of r.e) {
    if (x[3] !== '_stop' || map[x[4]] == null) continue;
    ex.events.push({ id: (ex.seq = ex.seq + 1), t: x[1], type: 'stop', ref: map[x[4]] });
  }
  for (const no of r.h) ex.imported[no] = Date.now();
  return [...hosted];
}

export function qualifies(level, need) {
  return levelRank(level) >= levelRank(need);
}
