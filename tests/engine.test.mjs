import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CASES, CASE } from '../js/data/cases.js';
import { MEASURES, MEASURE, ABCDE, SK, ITEMS, KITS, DEFAULT_FINDINGS } from '../js/data/measures.js';
import { SCENARIOS } from '../js/data/scenarios.js';
import { simulate, canStart, addEvent, mstartResult, PHASES, canIls, trend, OFF } from '../js/engine.js';
import { createExercise, mixCases, randomSetup } from '../js/exercise.js';
import { evaluate } from '../js/evaluate.js';
import { suggestPlan, seatsOf, planToUnits, autoAssign } from '../js/plan.js';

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

test('HLW und AED gleichzeitig mit zwei Helfern: Kreislauf kehrt zurück, HLW endet', () => {
  const ex = createExercise({ mode: 'solo', patients: [{ case: 'S01', arrival: 0 }], phaseMin: 5, level: 'san', helpers: 2, kits: ['sanrucksack', 'aed'], startAt: 0 });
  addEvent(ex, { type: 'm', t: 5, p: 1, m: 'hlw', h: canStart(ex, simulate(ex, 5), 1, 'hlw').helpers });
  const a = canStart(ex, simulate(ex, 20), 1, 'aed');
  assert.ok(a.ok, a.reason);
  addEvent(ex, { type: 'm', t: 20, p: 1, m: 'aed', h: a.helpers });
  const s = simulate(ex, 301);
  assert.equal(s.patients[0].stateId, 'rosc');
  assert.equal(s.helpers.filter((h) => h.busy).length, 0);
});

test('Tote lassen sich sichten und zählen als gesichtet', () => {
  const ex = createExercise({ mode: 'solo', patients: [{ case: 'X01', arrival: 0 }], phaseMin: 5, startAt: 0 });
  for (const m of ['mstart', 'triage', 'hlw']) assert.ok(canStart(ex, simulate(ex, 1), 1, m).ok, m);
  addEvent(ex, { type: 'm', t: 1, p: 1, m: 'triage', sk: 'ex', h: ['h1'] });
  const ev = evaluate(ex, simulate(ex, 60));
  assert.equal(ev.summary.ungesichtet, 0);
  assert.equal(ev.patients[0].triage.verdict, 'richtig');
});

test('Das Lagebild zeigt die Wirkung sofort, nicht erst am Phasenende', () => {
  const ex = soloBleed();
  addEvent(ex, { type: 'm', t: 5, p: 1, m: 'tourniquet', h: ['h1'] });
  assert.match(simulate(ex, 40).patients[0].findings.bild, /spritzt/);
  const p = simulate(ex, 60).patients[0];
  assert.doesNotMatch(p.findings.bild, /spritzt/);
  assert.deepEqual(p.visible, ['Tourniquet']);
  const ex2 = soloBleed();
  addEvent(ex2, { type: 'm', t: 5, p: 1, m: 'schocklage', h: ['h1'] });
  addEvent(ex2, { type: 'm', t: 60, p: 1, m: 'okh', h: ['h1'] });
  assert.deepEqual(simulate(ex2, 100).patients[0].visible, ['Oberkörper hochgelagert'], 'neue Lagerung ersetzt die alte');
});

test('Sofort-Bilder verweisen auf bekannte Maßnahmen und Befunde', () => {
  for (const c of CASES)
    for (const [sid, st] of Object.entries(c.zustaende))
      for (const [tok, vis] of Object.entries(st.sofort || {})) {
        for (const m of tok.split('|')) assert.ok(MEASURE[m], `${c.id}.${sid}: ${m}`);
        for (const k of Object.keys(vis)) assert.ok(k in DEFAULT_FINDINGS, `${c.id}.${sid}: ${k}`);
      }
});

test('Auswertung verlangt nur Maßnahmen, die mit der Qualifikation möglich waren', () => {
  const run = (level) => {
    const ex = createExercise({ mode: 'solo', patients: [{ case: 'T10', arrival: 0 }], phaseMin: 5, level, startAt: 0 });
    return evaluate(ex, simulate(ex, 1500)).patients[0];
  };
  assert.equal(run('sanh').kritisch.length, 0);
  assert.equal(run('sanh').verpasst.some((v) => /Glukose/.test(v.text)), false);
  assert.equal(run('san').kritisch.length, 2);
});

function live(o = {}) {
  const ex = createExercise({ mode: 'live', patients: [{ case: 'T01', arrival: 0 }, { case: 'G01', arrival: 0 }], phaseMin: 5, kits: ['sanrucksack', 'ktw'], startAt: 0, units: [{ id: 'nef1', name: 'NEF 1', type: 'NEF', trigger: 'ils', delay: 1, transport: 0, helpers: [{ name: 'Notärztin', level: 'na' }], kits: [] }], ...o });
  for (const [pid, level] of [['pa', 'san'], ['pb', 'sanh']]) addEvent(ex, { type: 'join', t: -1, pid, name: pid, trupp: 'A', level });
  return ex;
}

test('Live: eine Person kann nur an einer Stelle arbeiten', () => {
  const ex = live();
  const c = canStart(ex, simulate(ex, 1), 1, 'druckverband', { me: 'pa' });
  assert.deepEqual(c.helpers, ['pa']);
  addEvent(ex, { type: 'm', t: 1, p: 1, m: 'druckverband', h: c.helpers });
  assert.match(canStart(ex, simulate(ex, 5), 2, 'puls', { me: 'pa' }).reason, /gebunden/);
  assert.ok(canStart(ex, simulate(ex, 5), 2, 'puls', { me: 'pb' }).ok);
  assert.match(canStart(ex, simulate(ex, 5), 2, 'rr', { me: 'pb' }).reason, /Qualifikation/);
});

test('Live: Zwei-Personen-Maßnahme braucht eine freie Kolleg:in; „zwei Helfer“ schafft sie allein', () => {
  const ex = live();
  const c = canStart(ex, simulate(ex, 1), 1, 'vakuum', { me: 'pa' });
  assert.equal(c.needMates, 1);
  assert.deepEqual(canStart(ex, simulate(ex, 1), 1, 'vakuum', { me: 'pa', mates: ['pb'] }).helpers, ['pa', 'pb']);
  addEvent(ex, { type: 'm', t: 1, p: 2, m: 'bodycheck', h: ['pb'] });
  assert.equal(canStart(ex, simulate(ex, 5), 1, 'vakuum', { me: 'pa', mates: ['pb'] }).ok, false);
  const two = live({ hands: 2 });
  assert.deepEqual(canStart(two, simulate(two, 1), 1, 'vakuum', { me: 'pa' }).helpers, ['pa', 'pa~1']);
});

test('Live: Eingriffe der Leitung – Fahrzeug, Zustand, neuer Patient, Durchsage', () => {
  const ex = live();
  assert.match(canStart(ex, simulate(ex, 10), 1, 'na_therapie', { me: 'pa' }).reason, /Qualifikation/);
  addEvent(ex, { type: 'unit', t: 10, u: 'nef1' });
  assert.deepEqual(canStart(ex, simulate(ex, 11), 1, 'na_therapie', { me: 'pa' }).helpers, ['nef1-0']);
  addEvent(ex, { type: 'set', t: 20, p: 1, to: 'c_stabil' });
  assert.equal(simulate(ex, 19).patients[0].stateId, 'a');
  assert.equal(simulate(ex, 25).patients[0].stateId, 'c_stabil');
  addEvent(ex, { type: 'patient', t: 30, caseId: 'G02' });
  assert.equal(simulate(ex, 29).patients.length, 2);
  const s = simulate(ex, 40);
  assert.equal(s.patients[2].no, 3);
  assert.equal(s.patients[2].arrival, 30);
  assert.equal(s.end, 30 + PHASES * 300);
  addEvent(ex, { type: 'msg', t: 45, text: 'Test' });
  assert.equal(simulate(ex, 50).messages.length, 1);
});

test('Vorhersage nennt, was bis zum Phasenende fehlt', () => {
  const ex = live();
  const f = simulate(ex, 10).patients[0].forecast;
  assert.equal(f.to, 'b_schock');
  assert.equal(f.t, 300);
  assert.match(f.missing[0], /tourniquet/);
  addEvent(ex, { type: 'm', t: 10, p: 1, m: 'tourniquet', h: ['pa'] });
  assert.equal(simulate(ex, 12).patients[0].forecast.to, 'b_gestillt', 'laufende Maßnahme wird rechtzeitig fertig');
});

test('Zufallslagen sind spielbar', () => {
  for (const k of ['manv', 'sandienst']) {
    const ex = createExercise({ mode: 'solo', ...randomSetup(12, k), startAt: 0 });
    assert.equal(ex.patients.length, 12);
    assert.equal(ex.ils, k === 'manv' ? 'manv' : 'pool');
    assert.ok(simulate(ex, 100).units.length > 3);
  }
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

test('Schweregrad: Verschlechterung wird auch innerhalb derselben Kategorie erkannt', () => {
  const T01 = CASE.T01;
  assert.equal(trend(T01, 'a', 'b_schock'), 1);
  assert.equal(trend(T01, 'a', 'b_gestillt'), -1);
  assert.equal(trend(CASE.T03, 'c_spannung', 'd_peri'), 1);
  // Der erste Schritt ohne Hilfe führt nie zu einer Besserung (Ausnahme: erholt sich von selbst)
  for (const c of CASES) {
    const st = c.zustaende[c.start];
    if (st.else) assert.ok(trend(c, c.start, st.else) >= 0, c.id);
    for (const r of st.rules || []) if (!r.bad) assert.ok(trend(c, c.start, r.then) <= trend(c, c.start, st.else || c.start), `${c.id}: Regel zu ${r.then}`);
  }
});

test('Fahrzeugplan: Plätze reichen, niemand allein, Szenario ist spielbar', () => {
  for (const sc of SCENARIOS)
    for (const people of [1, 2, 5, 8, 9, 13, 24, 30]) {
      const plan = suggestPlan({ scenario: sc.id, phase: 10, people });
      assert.equal(seatsOf(plan), people, `${sc.id}/${people}`);
      assert.ok(plan.some((u) => u.when === 'start' && !u.min && u.seats), `${sc.id}: niemand zu Beginn vor Ort`);
      if (people > 1) assert.ok(!plan.some((u) => u.seats === 1), `${sc.id}/${people}: jemand allein`);
      assert.equal(new Set(plan.map((u) => u.id)).size, plan.length);
      const ex = createExercise({ mode: 'live', scenarioId: sc.id, phaseMin: 10, startAt: 0, units: planToUnits(plan, 10), kits: [] });
      assert.ok(simulate(ex, 1).inventory.druckverband > 0, `${sc.id}: kein Material zu Beginn`);
      for (const u of ex.units) for (const k of u.kits) assert.ok(KITS[k], k);
    }
});

function crewed() {
  const units = planToUnits([
    { id: 'k', name: 'KTW', type: 'KTW', when: 'start', min: 0, seats: 2 },
    { id: 'r', name: 'RTW', type: 'RTW', when: 'ils', min: 5, seats: 2 },
  ], 10);
  const ex = createExercise({ mode: 'live', patients: [{ case: 'T01' }, { case: 'G01' }], phaseMin: 10, startAt: 0, units, kits: [] });
  addEvent(ex, { type: 'join', t: -1, pid: 'pa', name: 'A', level: 'san', unit: 'k' });
  addEvent(ex, { type: 'join', t: -1, pid: 'pb', name: 'B', level: 'san', unit: 'r' });
  addEvent(ex, { type: 'join', t: -1, pid: 'pc', name: 'C', level: 'san' });
  return ex;
}

test('Besatzung ist erst mit ihrem Fahrzeug vor Ort und bringt dessen Material mit', () => {
  const ex = crewed();
  assert.equal(simulate(ex, -4).people.length, 3, 'im Countdown sichtbar');
  let s = simulate(ex, 10);
  assert.ok(canStart(ex, s, 1, 'puls', { me: 'pa' }).ok);
  assert.match(canStart(ex, s, 1, 'puls', { me: 'pb' }).reason, /noch nicht vor Ort/);
  assert.ok(canStart(ex, s, 1, 'puls', { me: 'pc' }).ok, 'ohne Fahrzeug sofort da');
  addEvent(ex, { type: 'ils', t: 10, h: ['pa'], counts: { I: 1 } });
  s = simulate(ex, 100);
  assert.equal(s.people[1].arriveT, 370);
  assert.equal(s.inventory.infusion, undefined);
  s = simulate(ex, 371);
  assert.ok(canStart(ex, s, 1, 'puls', { me: 'pb' }).ok);
  assert.equal(s.inventory.infusion, 4);
});

test('Umsetzen: vor Beginn frei, wer schon vor Ort ist, bleibt vor Ort', () => {
  const ex = crewed();
  addEvent(ex, { type: 'assign', t: -1, pid: 'pc', u: 'r' });
  assert.equal(simulate(ex, 5).people[2].arriveT, null);
  addEvent(ex, { type: 'assign', t: 20, pid: 'pa', u: 'r' });
  const s = simulate(ex, 30);
  assert.equal(s.people[0].unit, 'r');
  assert.ok(canStart(ex, s, 1, 'puls', { me: 'pa' }).ok);
  addEvent(ex, { type: 'assign', t: 40, pid: 'pb', u: 'k' });
  assert.equal(simulate(ex, 45).people[1].arriveT, 40, 'nachgerückt auf ein Fahrzeug vor Ort');
  addEvent(ex, { type: 'assign', t: 50, pid: 'pb', u: 'none' });
  assert.equal(simulate(ex, 55).people[1].unit, null);
});

test('Automatische Einteilung füllt Plätze, lässt Eingeteilte stehen, mischt Qualifikationen', () => {
  const units = [{ id: 'a', seats: 2 }, { id: 'b', seats: 2 }, { id: 'n', seats: 0 }];
  const people = [['1', 'rs'], ['2', 'rs'], ['3', 'sanh'], ['4', 'sanh'], ['5', 'san']].map(([pid, level]) => ({ pid, level, unit: null }));
  const out = autoAssign(people, units);
  assert.equal(out.length, 4);
  const lv = (u) => out.filter((x) => x.unit === u).map((x) => people.find((p) => p.pid === x.pid).level);
  assert.ok(lv('a').includes('rs') && lv('b').includes('rs'));
  // Weniger Leute als Plätze: frühe Fahrzeuge voll statt überall eine Person
  const four = ['a', 'b', 'c', 'd'].map((id, i) => ({ id, seats: i ? 2 : 3, trigger: i ? 'ils' : 'start', delay: i * 60 }));
  const cnt = (n) => Object.entries(Object.groupBy(autoAssign(Array.from({ length: n }, (_, i) => ({ pid: `x${i}`, level: 'san', unit: null })), [...four].reverse()), (x) => x.unit)).map(([k, v]) => k + v.length).sort().join();
  assert.equal(cnt(4), 'a2,b2');
  assert.equal(cnt(5), 'a3,b2');
  people[0].unit = 'b';
  assert.ok(!autoAssign(people, units).some((x) => x.pid === '1'));
});

test('Auswertung je Besatzung: gemeinsam, erste Handlung, wer war wo', () => {
  const ex = crewed();
  addEvent(ex, { type: 'assign', t: -1, pid: 'pc', u: 'k' });
  addEvent(ex, { type: 'm', t: 30, p: 1, m: 'bodycheck', h: ['pa'] });
  addEvent(ex, { type: 'm', t: 30, p: 1, m: 'anamnese', h: ['pc'] });
  addEvent(ex, { type: 'm', t: 200, p: 2, m: 'rr', h: ['pa'] });
  const ev = evaluate(ex, simulate(ex, 300));
  const k = ev.teams.find((t) => t.id === 'k');
  assert.equal(k.firstAfter, 30);
  assert.deepEqual(k.patients, { 1: 2, 2: 1 });
  assert.ok(Math.abs(k.together - 90 / 150) < 0.05, String(k.together));
  assert.equal(ev.teams.find((t) => t.id === 'r').arriveT, null);
  assert.deepEqual(ev.patients[0].crews, ['KTW']);
  assert.ok(ev.pearls.analyse.some((x) => /nie eingetroffen/.test(x)));
});

test('ABCDE: Jede Untersuchung und Behandlung ist genau einem Buchstaben zugeordnet', () => {
  for (const m of Object.values(MEASURE)) {
    if (m.cat === 'sicht' || m.id === 'na_therapie') assert.equal(m.abc, undefined, m.id);
    else assert.match(m.abc || '', /^[xA-E]$/, m.id);
  }
});

test('1. Minute: Überblick deckt Trauma-Check auf, Orientierung folgt dem Bewusstsein', () => {
  assert.equal(ABCDE[0].id, 'x');
  assert.equal(MEASURE.kompression.abc, 'x');
  assert.equal(MEASURE.erstcheck.abc, 'x');
  const ex = createExercise({ mode: 'solo', patients: [{ case: 'T04', arrival: 0 }, { case: 'T02', arrival: 0 }], phaseMin: 5, level: 'san', helpers: 2, kits: ['sanrucksack'], startAt: 0 });
  ex.events.push({ type: 'm', id: 'a', t: 0, p: 1, m: 'erstcheck', h: [ex.helpers[0].id] }, { type: 'm', id: 'b', t: 0, p: 2, m: 'bewusstsein', h: [ex.helpers[1].id] });
  const sim = simulate(ex, 61);
  assert.match(sim.patients[0].revealed.traumacheck.v, /Becken/);
  assert.equal(sim.patients[0].revealed.orient, undefined);
  assert.equal(sim.patients[0].findings.orient, 'ja');
  assert.equal(sim.patients[1].revealed.orient.v, 'nicht prüfbar');
});

test('Fälle widersprechen sich nicht: Keine gute Regel verlangt eine Maßnahme, die als Fehler gilt', () => {
  for (const c of CASES) {
    const harm = (m, s) => c.schaedlich.some((h) => h.m === m && (!h.states || h.states.includes(s)));
    for (const [sid, st] of Object.entries(c.zustaende))
      for (const r of (st.rules || []).filter((x) => !x.bad))
        for (const tok of r.when.filter((x) => !x.startsWith('!')))
          assert.ok(tok.split('|').some((m) => !harm(m, sid)), `${c.id} ${sid} ${tok}`);
    for (const k of c.kritisch) assert.ok(k.any.some((m) => !harm(m, c.start)), `${c.id} ${k.label}`);
  }
  const praxis = CASES.filter((c) => c.quelle === 'leitfaden');
  assert.equal(praxis.length, 35);
  for (const c of praxis) assert.match(c.id, /^(SL|\d|[A-E])-\d$/);
});

test('Bewusstlose geben keine Schmerzstärke an, FAST ist nicht prüfbar, schnelle Atmung heißt nicht normal', () => {
  for (const c of CASES) {
    for (const id of Object.keys(c.zustaende)) {
      const ex = createExercise({ mode: 'live', title: 'x', patients: [{ case: c.id }], units: [], phaseMin: 5, startAt: 0 });
      addEvent(ex, { type: 'set', p: 1, to: id, t: 1 });
      const f = simulate(ex, 2).patients[0].findings;
      if (['U', 'P'].includes(f.avpu)) assert.deepEqual([typeof f.schmerz, /nicht prüfbar/.test(f.befast)], ['string', true], `${c.id}/${id}`);
      if (f.af > 24) assert.doesNotMatch(f.atmung, /^normal/, `${c.id}/${id}`);
    }
  }
});

test('Abfahrt: was am Patienten noch in Arbeit ist, bricht ab; Aussichtsloses wird nicht mehr begonnen', () => {
  const ex = createExercise({ mode: 'solo', scenarioId: 'kleinbus', phaseMin: 5, startAt: 0 });
  addEvent(ex, { type: 'm', t: 1, p: 4, m: 'transport', u: 'ktw1', h: ['h1'] });
  assert.equal(canStart(ex, simulate(ex, 60), 4, 'bodycheck').reason, 'Der Patient fährt vorher ab');
  assert.ok(canStart(ex, simulate(ex, 60), 4, 'waerme').ok);
  addEvent(ex, { type: 'm', t: 60, p: 4, m: 'bodycheck', h: ['h2'] });
  const s = simulate(ex, 122);
  assert.ok(s.patients[3].measures[1].cancelled);
  assert.equal(s.helpers[1].busy, null);
});

test('Früh beendet: noch nicht eingetroffene Patienten und offene Fristen zählen nicht als Versäumnis', () => {
  const ex = createExercise({ mode: 'solo', scenarioId: 'openair', phaseMin: 5, startAt: 0 });
  ex.endedAt = 100;
  const { summary, patients } = evaluate(ex, simulate(ex, 1e6));
  assert.equal(patients.length, 2);
  assert.deepEqual([summary.patients, summary.ungesichtet, summary.kritischAll], [2, 2, 0]);
});

test('Abgemeldete Personen verschwinden aus der Übung', () => {
  const ex = createExercise({ mode: 'live', scenarioId: 'einstieg', units: [], phaseMin: 5, startAt: 0 });
  for (const pid of ['pa', 'pb']) addEvent(ex, { type: 'join', pid, name: pid, level: 'san', t: -1 });
  addEvent(ex, { type: 'assign', pid: 'pa', u: OFF, t: -1 });
  const s = simulate(ex, 5);
  assert.deepEqual([s.people.map((p) => p.pid), s.helpers.map((h) => h.id)], [['pb'], ['pb']]);
});

test('Unbekannte Sichtungskategorie oder Maßnahme im Protokoll wird übergangen', () => {
  const ex = createExercise({ mode: 'solo', scenarioId: 'einstieg', phaseMin: 5, startAt: 0 });
  addEvent(ex, { type: 'm', t: 1, p: 1, m: 'triage', sk: 'lila', h: ['h1'] });
  addEvent(ex, { type: 'm', t: 1, p: 1, m: 'constructor', h: ['h1'] });
  assert.equal(simulate(ex, 50).instances.length, 0);
});

test('Zufallslage: Schon ab 4 Patienten ist jemand schwer verletzt', () => {
  for (const n of [4, 5, 6, 8, 10]) assert.ok(mixCases(n).some((id) => CASE[id].sk === 'I'), `${n} Patienten`);
});

test('Zufällig gespielte Übungen: Material nie negativ, niemand doppelt gebunden, Auswertung geht auf', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  for (let run = 0; run < 40; run++) {
    const ex = createExercise({ mode: 'solo', scenarioId: pick(SCENARIOS).id, phaseMin: 5, startAt: 0 });
    for (let t = 0; t < 2400; t += rnd() * 40) {
      const s = simulate(ex, t);
      if (s.ended) break;
      assert.ok(Object.values(s.inventory).every((n) => n >= 0));
      for (const h of s.helpers) assert.ok(h.intervals.filter((x) => x.from <= t && t < x.to).length < 2);
      const m = pick(MEASURES).id;
      const p = pick(s.patients).no;
      const u = m === 'transport' ? pick(s.units.filter((x) => x.free))?.id : undefined;
      const c = canStart(ex, s, p, m, { unit: u });
      if (c.ok) addEvent(ex, { type: 'm', p, m, h: c.helpers, t, ...(u ? { u } : {}), ...(m === 'triage' ? { sk: pick(['I', 'II', 'III', 'ex']) } : {}) });
      const ils = canIls(ex, simulate(ex, t));
      if (rnd() < 0.05 && ils.ok) addEvent(ex, { type: 'ils', h: ils.helpers, t, ...(ex.ils === 'pool' ? { req: { RTW: 1 } } : { counts: { I: 1 } }) });
    }
    const e = evaluate(ex, simulate(ex, 1e6)).summary;
    assert.equal(e.richtig + e.unter + e.ueber + e.ungesichtet, e.patients);
  }
});
