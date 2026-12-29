// Übungen anlegen: Szenario, eigene Zusammenstellung oder Zufallslage.
import { CASE } from './data/cases.js';
import { SCENARIO } from './data/scenarios.js';

export const rid = () => Math.random().toString(36).slice(2, 8);

// Baut aus Szenario bzw. Patientenliste eine Übung.
//  mode   'solo' = alles auf einem Gerät, 'live' = jede Person mit eigenem Handy über den Server
//  hands  live: wie viele Helfer:innen eine Person spielt (1 oder 2)
//  karten live: Patienten liegen als nummerierte Karten im Raum, sonst Liste auf dem Handy
export function createExercise(o) {
  const sc = o.scenarioId ? SCENARIO[o.scenarioId] : null;
  const live = o.mode === 'live';
  const phaseSec = Math.round((o.phaseMin || 5) * 60);
  const entries = o.patients || sc.patients.map((p) => ({ case: p.case, arrival: p.arrival }));
  const level = o.level || sc?.stufe || 'san';
  const nHelpers = o.helpers ?? sc?.helpers ?? 2;
  return {
    v: 2,
    id: o.id || rid(),
    mode: o.mode,
    title: o.title || sc?.name || 'Eigene Übung',
    scenarioId: sc?.id || null,
    art: sc?.art || o.art || 'manv',
    ils: sc?.ils || o.ils || 'manv',
    lage: sc?.lage || o.lage || '',
    lernziele: sc?.lernziele || [],
    level,
    phaseSec,
    patients: entries.map((p, i) => ({ no: i + 1, caseId: p.case, arrival: Math.round((p.arrival || 0) * phaseSec) })),
    helpers: live ? [] : Array.from({ length: nHelpers }, (_, i) => ({ id: `h${i + 1}`, name: `Helfer:in ${i + 1}`, level })),
    hands: o.hands || 1,
    karten: o.karten ?? true,
    wahl: o.wahl || 'leitung', // live: wer teilt auf die Fahrzeuge ein, 'leitung' oder 'selbst'
    kits: o.kits || sc?.kits || ['sanrucksack', 'o2einheit'],
    units: (o.units || sc?.units || []).map((u) => ({ ...u, delay: Math.round(u.delay * phaseSec) })),
    parallel: o.parallel ?? (live ? 4 : 3),
    clock: { start: o.startAt === undefined ? Date.now() : o.startAt, pausedAt: null, pausedMs: 0 },
    events: [],
    seq: 0,
    endedAt: null,
    created: Date.now(),
  };
}

// Zufallslage mit passenden Einheiten.
export function randomSetup(count, kontext, rand = Math.random) {
  const sandienst = kontext === 'sandienst';
  const rtw = (i, trigger, delay) => ({ id: `rtw${i}`, name: `RTW ${i}`, type: 'RTW', trigger, delay, transport: 1, helpers: [], kits: [] });
  const nef = (i, trigger, delay) => ({ id: `nef${i}`, name: `NEF ${i}`, type: 'NEF', trigger, delay, transport: 0, helpers: [{ name: `Notärztin NEF ${i}`, level: 'na' }], kits: [] });
  const units = sandienst
    ? [1, 2, 3, 4].map((i) => rtw(i, 'pool', 0.5 + i * 0.05)).concat([1, 2].map((i) => nef(i, 'pool', 0.6)))
    : Array.from({ length: Math.ceil(count / 2) + 1 }, (_, i) => rtw(i + 1, 'ils', 0.4 + i * 0.15)).concat([nef(1, 'ils', 0.5)]);
  const kits = ['o2einheit', 'aed'];
  for (let i = 0; i < Math.max(1, Math.ceil(count / 6)); i++) kits.unshift('sanrucksack');
  return {
    patients: mixCases(count, undefined, kontext, rand).map((c, i) => ({ case: c, arrival: sandienst ? i * 0.35 : 0 })),
    title: sandienst ? `Zufallslage Sanitätsdienst (${count})` : `Zufallslage MANV (${count})`,
    art: kontext,
    ils: sandienst ? 'pool' : 'manv',
    units,
    kits,
    lage: sandienst
      ? 'Sanitätsdienst bei einer Großveranstaltung. Patienten kommen nacheinander zur Unfallhilfsstelle.'
      : 'Unklare Lage mit mehreren Verletzten. Ihr seid als Erste vor Ort.',
  };
}

// Patientenmischung nach Sichtungskategorien (Standard: 15 / 20 / 60 / 5 %).
export function mixCases(count, dist = { I: 0.15, II: 0.2, III: 0.6, ex: 0.05 }, kontext = 'manv', rand = Math.random) {
  const pools = {};
  for (const c of Object.values(CASE)) if (c.kontext.includes(kontext)) (pools[c.sk] ||= []).push(c.id);
  const want = {};
  for (const k of Object.keys(dist)) want[k] = Math.floor(count * dist[k] + 1e-9);
  // Rest nach größtem Bruchteil: So ist auch in kleinen Lagen jemand schwer verletzt
  const rest = Object.keys(dist).sort((a, b) => count * dist[b] - want[b] - (count * dist[a] - want[a]));
  for (let i = 0, open = count - Object.values(want).reduce((a, b) => a + b, 0); i < open; i++) want[rest[i % rest.length]]++;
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
