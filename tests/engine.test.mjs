import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CASES, CASE } from '../js/data/cases.js';
import { MEASURE, SK, ITEMS, KITS, DEFAULT_FINDINGS } from '../js/data/measures.js';
import { SCENARIOS } from '../js/data/scenarios.js';
import { simulate, canStart, addEvent, mstartResult, PHASES, canIls } from '../js/engine.js';
import { createExercise, encodeExercise, decodeExercise, exerciseFromCode, encodeResult, decodeResult, mergeResult, mixCases } from '../js/exercise.js';
import { evaluate } from '../js/evaluate.js';

const tokens = (when) => when.flatMap((t) => t.replace(/^!/, '').split('|'));

test('Fallbibliothek ist konsistent', () => {
  const ids = new Set();
  for (const c of CASES) {
    assert.ok(!ids.has(c.id), `doppelte ID ${c.id}`);
    ids.add(c.id);
    assert.ok(c.zustaende[c.start], `${c.id}: Startzustand fehlt`);
    assert.equal(c.zustaende[c.start].sk, c.sk, `${c.id}: Start-SK passt nicht zur Fall-SK`);
    for (const k of Object.keys(c.befund)) assert.ok(k in DEFAULT_FINDINGS, `${c.id}: unbekannter Befund ${k}`);
    for (const [sid, st] of Object.entries(c.zustaende)) {
      assert.ok(SK[st.sk], `${c.id}.${sid}: SK fehlt`);
      if (st.else) assert.ok(c.zustaende[st.else], `${c.id}.${sid}: else → ${st.else} fehlt`);
      for (const r of st.rules || []) {
        assert.ok(c.zustaende[r.then], `${c.id}.${sid}: then → ${r.then} fehlt`);
        for (const m of tokens(r.when)) assert.ok(MEASURE[m], `${c.id}.${sid}: Maßnahme ${m} unbekannt`);
      }
      for (const k of Object.keys(st.befund || {})) assert.ok(k in DEFAULT_FINDINGS, `${c.id}.${sid}: unbekannter Befund ${k}`);
      for (const m of st.endOngoing || []) assert.ok(MEASURE[m]?.ongoing, `${c.id}.${sid}: endOngoing ${m}`);
    }
    for (const k of c.kritisch) for (const m of k.any) assert.ok(MEASURE[m], `${c.id}: kritisch ${m}`);
    for (const s of c.schaedlich) {
      assert.ok(MEASURE[s.m], `${c.id}: schaedlich ${s.m}`);
      for (const st of s.states || []) assert.ok(c.zustaende[st], `${c.id}: schaedlich-Zustand ${st}`);
    }
    for (const m of Object.keys(c.effekte || {})) assert.ok(MEASURE[m], `${c.id}: Effekt ${m}`);
    // Alle Zustände erreichbar
    const seen = new Set([c.start]);
    const stack = [c.start];
    while (stack.length) {
      const st = c.zustaende[stack.pop()];
      for (const n of [st.else, ...(st.rules || []).map((r) => r.then)]) if (n && !seen.has(n)) seen.add(n), stack.push(n);
    }
    for (const sid of Object.keys(c.zustaende)) assert.ok(seen.has(sid), `${c.id}: Zustand ${sid} unerreichbar`);
  }
});

test('Start-SK entspricht dem mSTaRT-Ergebnis der Ausgangsbefunde', () => {
  for (const c of CASES) {
    const st = c.zustaende[c.start];
    const f = { ...DEFAULT_FINDINGS, ...c.befund, ...(st.dead ? { af: 0, gehfaehig: false } : {}), ...(st.befund || {}) };
    assert.equal(mstartResult(f), c.sk, `${c.id} (${c.titel})`);
  }
});

test('Alle Zustände: SK passt zu mSTaRT (Toleranz für Zustände ohne Atmung)', () => {
  const off = [];
  for (const c of CASES) {
    for (const [sid, st] of Object.entries(c.zustaende)) {
      if (st.dead) continue;
      const f = { ...DEFAULT_FINDINGS, ...c.befund, ...(st.befund || {}) };
      const r = mstartResult(f);
      if (r !== st.sk) off.push(`${c.id}.${sid}: mSTaRT ${r}, hinterlegt ${st.sk}`);
    }
  }
  assert.deepEqual(off, []);
});

test('Material und Kits referenzieren bekannte Artikel', () => {
  for (const m of Object.values(MEASURE)) for (const it of Object.keys(m.material || {})) assert.ok(ITEMS[it], `${m.id}: ${it}`);
  for (const [k, kit] of Object.entries(KITS)) for (const it of Object.keys(kit.items)) assert.ok(ITEMS[it], `${k}: ${it}`);
});

test('Szenarien referenzieren bekannte Fälle und Kits', () => {
  for (const s of SCENARIOS) {
    for (const p of s.patients) assert.ok(CASE[p.case], `${s.id}: ${p.case}`);
    for (const k of s.kits) assert.ok(KITS[k], `${s.id}: ${k}`);
    for (const u of s.units) for (const k of u.kits) assert.ok(KITS[k], `${s.id}/${u.id}: ${k}`);
    for (const p of s.patients) assert.ok(CASE[p.case].kontext.includes(s.art), `${s.id}: ${p.case} passt nicht zu ${s.art}`);
  }
});

function soloBleed() {
  return createExercise({ mode: 'solo', patients: [{ case: 'T01', arrival: 0 }], phaseMin: 5, level: 'san', helpers: 2, kits: ['sanrucksack'] , startAt: 0});
}

test('Unbehandelte arterielle Blutung: Schock nach Phase 1, Tod nach Phase 2', () => {
  const ex = soloBleed();
  assert.equal(simulate(ex, 299).patients[0].stateId, 'a');
  assert.equal(simulate(ex, 300).patients[0].stateId, 'b_schock');
  assert.equal(simulate(ex, 600).patients[0].stateId, 'tot');
  assert.equal(simulate(ex, 600).patients[0].status, 'tot');
});

test('Tourniquet rechtzeitig: Blutung gestillt, Material verbraucht, Helfer gebunden', () => {
  const ex = soloBleed();
  const sim0 = simulate(ex, 10);
  const chk = canStart(ex, sim0, 1, 'tourniquet');
  assert.ok(chk.ok, chk.reason);
  addEvent(ex, { type: 'm', t: 10, p: 1, m: 'tourniquet', h: chk.helpers });
  const sim1 = simulate(ex, 20);
  assert.equal(sim1.inventory.tourniquet, 0);
  assert.equal(sim1.helpers.filter((h) => h.busy).length, 1);
  assert.equal(canStart(ex, sim1, 1, 'tourniquet').ok, false);
  const sim2 = simulate(ex, 60);
  assert.equal(sim2.helpers.filter((h) => h.busy).length, 0);
  assert.equal(sim2.patients[0].findings.blutungStark, false);
  assert.equal(simulate(ex, 300).patients[0].stateId, 'b_gestillt');
});

test('Laufende Maßnahme zählt nur, solange sie läuft', () => {
  const ex = soloBleed();
  const k = addEvent(ex, { type: 'm', t: 5, p: 1, m: 'kompression', h: ['h1'] });
  assert.equal(simulate(ex, 300).patients[0].stateId, 'b_gestillt');
  const ex2 = soloBleed();
  const k2 = addEvent(ex2, { type: 'm', t: 5, p: 1, m: 'kompression', h: ['h1'] });
  addEvent(ex2, { type: 'stop', t: 200, ref: k2.id });
  assert.equal(simulate(ex2, 300).patients[0].stateId, 'b_schock');
  assert.ok(k);
});

test('Abdrücken endet automatisch mit dem Druckverband und gibt die Helferin frei', () => {
  const ex = soloBleed();
  addEvent(ex, { type: 'm', t: 5, p: 1, m: 'kompression', h: ['h1'] });
  addEvent(ex, { type: 'm', t: 6, p: 1, m: 'druckverband', h: ['h2'] });
  const sim = simulate(ex, 100);
  assert.equal(sim.helpers.filter((h) => h.busy).length, 0);
  assert.equal(simulate(ex, 300).patients[0].stateId, 'b_gestillt');
});

test('Befunde werden erst nach der Messung sichtbar und als Momentaufnahme gespeichert', () => {
  const ex = soloBleed();
  addEvent(ex, { type: 'm', t: 0, p: 1, m: 'rr', h: ['h1'] });
  assert.equal(simulate(ex, 30).patients[0].revealed.rr, undefined);
  assert.equal(simulate(ex, 60).patients[0].revealed.rr.v, '110/80');
  // nach Verschlechterung bleibt der alte Wert stehen, bis neu gemessen wird
  assert.equal(simulate(ex, 400).patients[0].revealed.rr.v, '110/80');
  assert.equal(simulate(ex, 400).patients[0].findings.rr, '75/40');
});

test('Transport friert den Zustand ein und belegt das Fahrzeug', () => {
  const ex = createExercise({ mode: 'solo', scenarioId: 'kleinbus', phaseMin: 5, startAt: 0 });
  const sim = simulate(ex, 1);
  const ktw = sim.units.find((u) => u.free);
  assert.ok(ktw, 'eigener KTW vor Ort');
  const chk = canStart(ex, sim, 4, 'transport', { unit: ktw.id });
  assert.ok(chk.ok, chk.reason);
  addEvent(ex, { type: 'm', t: 1, p: 4, m: 'transport', u: ktw.id, h: chk.helpers });
  const later = simulate(ex, 1500);
  const p4 = later.patients.find((p) => p.no === 4);
  assert.equal(p4.status, 'transportiert');
  assert.equal(p4.stateId, 'a');
  assert.equal(later.units.find((u) => u.id === ktw.id).status, 'abtransport');
});

test('Lagemeldung alarmiert Einheiten, die verzögert eintreffen und Helfer mitbringen', () => {
  const ex = createExercise({ mode: 'solo', scenarioId: 'kleinbus', phaseMin: 5, startAt: 0 });
  assert.equal(simulate(ex, 100).units.find((u) => u.id === 'rtw1').status, 'bereit');
  const ok = canIls(ex, simulate(ex, 10));
  addEvent(ex, { type: 'ils', t: 10, h: ok.helpers, counts: { I: 2, II: 2, III: 2, ex: 1 } });
  const s = simulate(ex, 80);
  assert.equal(s.units.find((u) => u.id === 'rtw1').status, 'anfahrt');
  const nef = s.units.find((u) => u.id === 'nef1');
  const s2 = simulate(ex, nef.arriveT + 1);
  assert.equal(s2.units.find((u) => u.id === 'nef1').status, 'vorort');
  assert.ok(s2.helpers.some((h) => h.level === 'na'));
});

test('Pool-Nachforderung alarmiert nur die angeforderten Typen', () => {
  const ex = createExercise({ mode: 'solo', scenarioId: 'openair', phaseMin: 5, startAt: 0 });
  addEvent(ex, { type: 'ils', t: 0, h: ['h1'], req: { RTW: 1 } });
  const s = simulate(ex, 61);
  assert.equal(s.units.filter((u) => u.alarmT != null).length, 1);
  assert.equal(s.units.find((u) => u.alarmT != null).type, 'RTW');
});

test('Gestaffelte Patienten: Phasen laufen ab dem Auffinden', () => {
  const ex = createExercise({ mode: 'solo', scenarioId: 'openair', phaseMin: 5, startAt: 0 });
  const p2 = ex.patients[1];
  assert.equal(p2.arrival, 60);
  const s = simulate(ex, 30);
  assert.equal(s.patients[1].status, 'wartet');
  assert.equal(canStart(ex, s, 2, 'mstart').ok, false);
  assert.equal(simulate(ex, 60 + 300).patients[1].stateId, 'b_gleich');
});

test('HLW bindet zwei Helfer; ROSC beendet die HLW', () => {
  const ex = createExercise({ mode: 'solo', patients: [{ case: 'S01', arrival: 0 }], phaseMin: 5, level: 'san', helpers: 2, kits: ['sanrucksack', 'aed', 'o2einheit'], startAt: 0 });
  const c = canStart(ex, simulate(ex, 5), 1, 'hlw');
  assert.ok(c.ok);
  assert.equal(c.helpers.length, 2);
  addEvent(ex, { type: 'm', t: 5, p: 1, m: 'hlw', h: c.helpers });
  assert.equal(canStart(ex, simulate(ex, 20), 1, 'aed').ok, false, 'niemand frei');
  ex.helpers.push({ id: 'h3', name: 'H3', level: 'san' });
  const a = canStart(ex, simulate(ex, 20), 1, 'aed');
  assert.ok(a.ok, a.reason);
  addEvent(ex, { type: 'm', t: 20, p: 1, m: 'aed', h: a.helpers });
  const s = simulate(ex, 301);
  assert.equal(s.patients[0].stateId, 'rosc');
  assert.equal(s.helpers.filter((h) => h.busy).length, 0);
});

test('Gruppenmodus: parallele Maßnahmen je Patient begrenzt, Qualifikation geprüft', () => {
  const ex = createExercise({ mode: 'device', patients: [{ case: 'T01', arrival: 0 }], phaseMin: 15, level: 'sanh', parallel: 2, startAt: 0 });
  addEvent(ex, { type: 'm', t: 1, p: 1, m: 'bodycheck' });
  addEvent(ex, { type: 'm', t: 1, p: 1, m: 'anamnese' });
  const s = simulate(ex, 5);
  assert.match(canStart(ex, s, 1, 'puls').reason, /Höchstens 2/);
  assert.match(canStart(ex, simulate(ex, 200), 1, 'rr').reason, /Qualifikation/);
});

test('Übungscode und Ergebniscode: Hin und zurück', () => {
  const trainer = createExercise({ mode: 'trainer', scenarioId: 'kleinbus', phaseMin: 15, startAt: 1_700_000_000_000 });
  const code = encodeExercise(trainer);
  const d = decodeExercise(`https://x.example/#j=${code}`);
  const dev = exerciseFromCode(d, 'device', [1, 2]);
  assert.equal(dev.patients.length, trainer.patients.length);
  assert.equal(dev.clock.start, trainer.clock.start);
  const m = addEvent(dev, { type: 'm', t: 5, p: 1, m: 'kompression', by: 'Trupp 1' });
  addEvent(dev, { type: 'm', t: 7, p: 2, m: 'o2' });
  addEvent(dev, { type: 'stop', t: 950, ref: m.id });
  addEvent(dev, { type: 'm', t: 30, p: 1, m: 'triage', sk: 'I' });
  const r = decodeResult(encodeResult(dev));
  mergeResult(trainer, r);
  mergeResult(trainer, r); // erneutes Einlesen ersetzt, verdoppelt nicht
  assert.equal(trainer.events.filter((e) => e.type === 'm').length, 3);
  const sim = simulate(trainer, 15 * 60);
  assert.equal(sim.patients[0].stateId, 'b_gestillt');
  assert.equal(sim.patients[0].triage.sk, 'I');
});

test('Auswertung erkennt Untertriage, verpasste Bedingungen und schädliche Maßnahmen', () => {
  const ex = createExercise({ mode: 'solo', patients: [{ case: 'T10', arrival: 0 }, { case: 'T01', arrival: 0 }], phaseMin: 5, level: 'san', helpers: 2, kits: ['sanrucksack'], startAt: 0 });
  addEvent(ex, { type: 'm', t: 10, p: 2, m: 'triage', sk: 'II', h: ['h1'] });
  addEvent(ex, { type: 'm', t: 310, p: 1, m: 'glukose', h: ['h2'] });
  const sim = simulate(ex, 25 * 60);
  const ev = evaluate(ex, sim);
  const p1 = ev.patients[0];
  const p2 = ev.patients[1];
  assert.equal(p2.triage.verdict, 'unter');
  assert.equal(p2.outcome, 'tot');
  assert.ok(p2.verpasst[0].text.includes('Tourniquet'));
  assert.equal(p1.schaedlich.length, 1);
  assert.equal(p1.kritisch.find((k) => k.label.startsWith('BZ')).status, 'fehlt');
  assert.ok(ev.pearls.analyse.length > 0);
});

test('Patientenmischung trifft die gewünschte Anzahl', () => {
  let seed = 1;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const mix = mixCases(20, undefined, 'manv', rand);
  assert.equal(mix.length, 20);
  for (const id of mix) assert.ok(CASE[id]);
});

test('Jeder Fall durchläuft unbehandelt alle Phasen ohne Fehler', () => {
  for (const c of CASES) {
    const ex = createExercise({ mode: 'solo', patients: [{ case: c.id, arrival: 0 }], phaseMin: 1, startAt: 0 });
    const s = simulate(ex, PHASES * 60);
    assert.ok(s.ended);
    assert.ok(s.patients[0].findings.bild, `${c.id}: kein Bild`);
  }
});
