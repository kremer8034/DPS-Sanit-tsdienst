// Simulations-Engine. Rein funktional: Der Zustand jeder Übung ergibt sich
// vollständig aus Konfiguration + Ereignisprotokoll + Zeitpunkt. Dadurch lässt
// sich jede Übung jederzeit (auch nach dem Neuladen) exakt rekonstruieren und
// nachträglich auswerten.
import { MEASURE, ITEMS, KITS, SK, DEFAULT_FINDINGS, DEAD_FINDINGS, levelRank } from './data/measures.js';
import { CASE } from './data/cases.js';

export const PHASES = 5;
export const ILS_DUR = 60; // Lagemeldung / Nachforderung bindet eine Helferin 60 s

// ───────────── Zeit ─────────────

// Patienten der Übung einschließlich der von der Leitung nachgelegten.
export function allPatients(ex) {
  const extra = ex.events.filter((e) => e.type === 'patient' && CASE[e.caseId]);
  return ex.patients.concat(extra.map((e, i) => ({ no: ex.patients.length + i + 1, caseId: e.caseId, arrival: e.t })));
}

export function exerciseEnd(ex) {
  return Math.max(...allPatients(ex).map((p) => p.arrival)) + PHASES * ex.phaseSec;
}

// Übungszeit in Sekunden (negativ = Übung hat noch nicht begonnen).
// Live-Übungen rechnen mit der Serverzeit (offset = Server − Gerät).
export function simTime(ex, nowMs = Date.now() + (ex.offset || 0)) {
  const c = ex.clock;
  if (c.start == null) return -1;
  const ref = c.pausedAt ?? nowMs;
  const t = (ref - c.start - (c.pausedMs || 0)) / 1000;
  return ex.endedAt != null ? Math.min(t, ex.endedAt) : t;
}

// ───────────── Hilfen ─────────────

const byDone = (a, b) => a.done - b.done || a.start - b.start;

function stateAt(c, transitions, x) {
  let s = c.start;
  for (const tr of transitions) if (tr.t <= x) s = tr.to;
  return s;
}

export function mstartPanel(f) {
  return {
    gehfaehig: !!f.gehfaehig,
    blutung: !!f.blutungStark,
    atmung: f.af > 0,
    af30: f.af > 30,
    radialis: !!f.radialis,
    befehle: !!f.befehle,
  };
}

// Ergebnis nach mSTaRT aus den Befunden (für Lernhilfe und Tests).
export function mstartResult(f) {
  const m = mstartPanel(f);
  if (m.gehfaehig) return 'III';
  if (m.blutung) return 'I';
  if (!m.atmung) return 'ex';
  if (m.af30 || !m.radialis || !m.befehle) return 'I';
  return 'II';
}

// Schweregrad eines Zustands: Die Sichtungskategorie allein reicht nicht, denn auch
// innerhalb von „rot“ kann es einem Patienten deutlich schlechter gehen.
export function severity(c, stateId) {
  const st = c.zustaende[stateId];
  if (st.dead) return 100;
  const f = { ...DEFAULT_FINDINGS, ...c.befund, ...(st.befund || {}) };
  const sys = parseInt(f.rr, 10);
  return (
    { III: 0, II: 10, I: 20, IV: 30, ex: 100 }[st.sk] +
    (15 - f.gcs) +
    (f.spo2 == null ? 20 : Math.max(0, 95 - f.spo2) * 0.7) +
    (f.radialis ? 0 : 3) +
    (Number.isNaN(sys) ? 10 : Math.max(0, 110 - sys) * 0.15) +
    Math.max(0, f.puls - 100, 55 - f.puls) * 0.1 +
    Math.max(0, f.af - 20) * 0.25 +
    Math.max(0, 36.5 - f.temp, f.temp - 38) * 1.5
  );
}
// 1 = schlechter, −1 = besser, 0 = im Wesentlichen gleich
export function trend(c, from, to) {
  const d = severity(c, to) - severity(c, from);
  return d >= 2 ? 1 : d <= -2 ? -1 : 0;
}

// ───────────── Instanzen ─────────────

function buildInstances(ex, T) {
  const stops = {};
  for (const e of ex.events) if (e.type === 'stop' && e.t <= T) stops[e.ref] = Math.min(stops[e.ref] ?? Infinity, e.t);
  const out = [];
  for (const e of ex.events) {
    if (e.type !== 'm' || e.t > T) continue;
    if (!Object.hasOwn(MEASURE, e.m) || (e.m === 'triage' && !Object.hasOwn(SK, e.sk))) continue;
    const def = MEASURE[e.m];
    const done = e.t + def.dur;
    const stopT = stops[e.id] ?? Infinity;
    const cancelled = stopT < done;
    out.push({ id: e.id, ev: e, p: e.p, m: e.m, def, start: e.t, done, stopT, cancelled, end: cancelled ? stopT : def.ongoing ? stopT : done });
  }
  return out;
}

// ───────────── Patient ─────────────

function simPatient(ex, pat, list, sets, T) {
  const c = CASE[pat.caseId];
  const arrival = pat.arrival;

  // Laufende Maßnahmen, die durch eine andere Maßnahme enden (Abdrücken → Druckverband)
  for (const i of list) {
    if (!i.def.ongoing || i.cancelled) continue;
    for (const j of list) {
      if (i.def.endedBy?.includes(j.m) && !j.cancelled && j.done >= i.start && j.done <= T) i.end = Math.min(i.end, Math.max(j.done, i.done));
    }
  }

  const transport = list.filter((i) => i.m === 'transport' && !i.cancelled).sort(byDone)[0] || null;
  const leftT = transport && transport.done <= T ? transport.done : null;

  // Fährt der Patient ab, bricht ab, was an ihm noch in Arbeit ist
  if (leftT != null) for (const i of list) if (!i.cancelled && i.done > leftT) Object.assign(i, { cancelled: true, stopT: leftT, end: leftT });

  const isDone = (m, b) => list.some((i) => i.m === m && !i.cancelled && i.done <= b && (!i.def.ongoing || i.end > b));
  const missingOf = (when, b) =>
    when.filter((tok) => (tok.startsWith('!') ? isDone(tok.slice(1), b) : !tok.split('|').some((a) => isDone(a, b))));

  let stateId = c.start;
  const transitions = [];
  // Laufende Maßnahmen, die der neue Zustand beendet (Kreislauf wieder da → HLW endet)
  const enter = (next, b) => {
    stateId = next;
    const ns = c.zustaende[next];
    for (const i of list) {
      if (!i.def.ongoing || i.cancelled || i.done > b || i.end <= b) continue;
      if (ns.endOngoing?.includes(i.m)) i.end = b;
    }
  };
  // Eingriffe der Übungsleitung: Patient wird von Hand in einen Zustand gesetzt
  const pending = sets.filter((e) => c.zustaende[e.to]).sort((a, b) => a.t - b.t);
  const applySets = (until) => {
    while (pending.length && pending[0].t <= until && (leftT == null || pending[0].t < leftT)) {
      const e = pending.shift();
      transitions.push({ t: e.t, phase: Math.min(PHASES, Math.floor((e.t - arrival) / ex.phaseSec) + 1), from: stateId, to: e.to, rule: -1, manual: true, missing: [] });
      enter(e.to, e.t);
    }
  };
  for (let k = 1; k <= PHASES; k++) {
    const b = arrival + k * ex.phaseSec;
    if (b > T) break;
    applySets(b);
    if (leftT != null && leftT <= b) break;
    const st = c.zustaende[stateId];
    if (st.dead) continue;
    const rules = st.rules || [];
    let next = st.else ?? stateId;
    let ruleIdx = -1;
    for (let r = 0; r < rules.length; r++) {
      if (missingOf(rules[r].when, b).length === 0) {
        next = rules[r].then;
        ruleIdx = r;
        break;
      }
    }
    const good = rules.find((r) => !r.bad);
    const missing = (ruleIdx === -1 || rules[ruleIdx].bad) && good ? missingOf(good.when, b) : [];
    transitions.push({ t: b, phase: k, from: stateId, to: next, rule: ruleIdx, bad: ruleIdx >= 0 && !!rules[ruleIdx].bad, missing });
    enter(next, b);
  }
  applySets(T);
  if (leftT != null) for (const i of list) if (i.def.ongoing && i.end > leftT) i.end = leftT;

  // Was am nächsten Phasenende passiert, wenn nichts mehr dazukommt (nur für die Übungsleitung)
  const forecast = () => {
    const st = c.zustaende[stateId];
    const next = arrival + (Math.max(0, Math.floor((T - arrival) / ex.phaseSec)) + 1) * ex.phaseSec;
    if (T < arrival || st.dead || leftT != null || next > arrival + PHASES * ex.phaseSec) return null;
    const rules = st.rules || [];
    const hit = rules.find((r) => missingOf(r.when, next).length === 0);
    const good = rules.find((r) => !r.bad);
    return { t: next, to: hit ? hit.then : st.else ?? stateId, missing: (!hit || hit !== good) && good ? missingOf(good.when, next) : [] };
  };

  const findingsAt = (x) => {
    const sid = stateAt(c, transitions, x);
    const st = c.zustaende[sid];
    let f = { ...DEFAULT_FINDINGS, ...c.befund };
    if (st.dead) f = { ...f, ...DEAD_FINDINGS };
    f = { ...f, ...(st.befund || {}) };
    if (!st.dead && c.effekte) {
      for (const i of [...list].sort(byDone)) {
        if (i.cancelled || i.done > x || (i.def.ongoing && i.end <= x)) continue;
        if (c.effekte[i.m]) Object.assign(f, c.effekte[i.m]);
      }
    }
    // Was man sofort sieht, wenn die Maßnahme in diesem Zustand wirkt (nicht erst am Phasenende)
    for (const [tok, vis] of Object.entries(st.sofort || {})) {
      if (tok.split('|').some((m) => isDone(m, x))) Object.assign(f, vis);
    }
    if (f.atmung === DEFAULT_FINDINGS.atmung && f.af > 20) f.atmung = 'beschleunigt';
    if (c.befund.blutungStark && !f.blutungStark && !st.dead && f.bodycheck === c.befund.bodycheck) f.bodycheck += ' Die Blutung steht inzwischen.';
    // Wer nicht wach wird, kann nichts angeben und nicht mitmachen
    if (['U', 'P'].includes(f.avpu)) {
      f.schmerz = 'nicht zu erfragen';
      f.befast = 'nicht prüfbar, Patient reagiert nicht';
      if (!['U', 'P'].includes(c.befund.avpu || 'A') && !c.zustaende[c.start].dead) f.anamnese = `Patient antwortet nicht mehr. Bereits bekannt bzw. von Umstehenden: ${f.anamnese}`;
    }
    if (f.avpu !== 'A') f.orient = 'nicht prüfbar';
    else f.orient ??= f.gcs === 15 ? 'ja' : 'nein, nicht vollständig';
    return f;
  };

  const complete = list.filter((i) => !i.cancelled && i.done <= T).sort(byDone);

  const revealed = {};
  for (const i of complete) {
    if (!i.def.reveals) continue;
    const f = findingsAt(i.done);
    for (const k of i.def.reveals) revealed[k] = { v: k === 'mstart' ? mstartPanel(f) : f[k], t: i.done };
  }

  // Sichtbar angelegtes Material und Lagerung – für alle am Patienten erkennbar
  const visible = [];
  for (const i of complete) {
    const v = i.def.sicht;
    if (!v || (i.def.ongoing && i.end <= T)) continue;
    if (i.def.lage) for (let k = visible.length - 1; k >= 0; k--) if (visible[k].lage) visible.splice(k, 1);
    if (!visible.some((x) => x.text === v)) visible.push({ text: v, lage: !!i.def.lage });
  }

  const triages = complete.filter((i) => i.m === 'triage').map((i) => ({ sk: i.ev.sk, t: i.done }));
  const st = c.zustaende[stateId];
  const status = T < arrival ? 'wartet' : leftT != null ? 'transportiert' : st.dead ? 'tot' : 'aktiv';
  const elapsed = T - arrival;
  const phase = Math.min(PHASES, Math.max(1, Math.floor(elapsed / ex.phaseSec) + 1));

  return {
    no: pat.no,
    caseId: pat.caseId,
    case: c,
    arrival,
    status,
    stateId,
    state: st,
    sk: st.sk,
    findings: findingsAt(T),
    findingsAt,
    revealed,
    visible: visible.map((v) => v.text),
    triage: triages.at(-1) || null,
    triages,
    transitions,
    forecast: forecast(),
    measures: list,
    transport,
    leftT,
    phase,
    phaseEnd: arrival + phase * ex.phaseSec,
    finished: elapsed >= PHASES * ex.phaseSec,
  };
}

// ───────────── Einheiten, Helfer, Material ─────────────

function simUnits(ex, inst, T) {
  const ils = ex.events
    .filter((e) => e.type === 'ils' && e.t <= T)
    .map((e) => ({ ...e, done: e.t + ILS_DUR }))
    .sort((a, b) => a.t - b.t);
  const firstIls = ils.find((e) => e.done <= T);
  const alarmed = {};
  // Pool: jede Nachforderung alarmiert die nächsten freien Einheiten des Typs
  for (const e of ils) {
    if (e.done > T || !e.req) continue;
    for (const [type, n] of Object.entries(e.req)) {
      let left = n;
      for (const u of ex.units) {
        if (left <= 0) break;
        if (u.trigger === 'pool' && u.type === type && alarmed[u.id] == null) {
          alarmed[u.id] = e.done;
          left--;
        }
      }
    }
  }
  return ex.units.map((u) => {
    let alarmT = null;
    if (u.trigger === 'start') alarmT = 0;
    else if (u.trigger === 'ils') alarmT = firstIls ? firstIls.done : null;
    else if (u.trigger === 'pool') alarmT = alarmed[u.id] ?? null;
    let arriveT = alarmT == null ? null : alarmT + u.delay;
    const sent = ex.events.find((e) => e.type === 'unit' && e.u === u.id && e.t <= T);
    if (sent && (arriveT == null || sent.t < arriveT)) {
      arriveT = sent.t;
      if (alarmT == null || alarmT > sent.t) alarmT = sent.t;
    }
    const used = inst.filter((i) => i.m === 'transport' && i.ev.u === u.id && !i.cancelled);
    const loads = used.length;
    const gone = used.find((i) => i.done <= T);
    let status = 'bereit';
    if (alarmT != null) status = T < arriveT ? 'anfahrt' : 'vorort';
    if (gone) status = 'abtransport';
    else if (loads >= (u.transport || 0) && u.transport > 0) status = 'beladen';
    return { ...u, alarmT, arriveT, status, free: status === 'vorort' && loads < (u.transport || 0), patients: used.map((i) => i.p) };
  });
}

// Eine Person kann ein oder zwei Helfer:innen spielen („1 Helfer = 2 Helfer“).
export const slotId = (pid, k) => (k ? `${pid}~${k}` : pid);

// Angemeldete Personen mit Fahrzeug und Eintreffzeit. Wer auf einem Fahrzeug sitzt,
// ist erst mit ihm vor Ort; ohne Fahrzeug sofort. Wer schon da ist, bleibt da,
// auch wenn die Leitung die Person später umsetzt.
// Von der Leitung abgemeldet (doppelt angemeldet, nicht erschienen)
export const OFF = 'abgemeldet';

export function crewList(ex, units, T) {
  const byId = Object.fromEntries(units.map((u) => [u.id, u]));
  const list = [];
  const arrival = (unit, t) => {
    if (!unit) return Math.max(0, t);
    const a = byId[unit].arriveT;
    return a == null ? null : Math.max(a, t, 0);
  };
  for (const e of ex.events) {
    if (e.t > Math.max(T, -1)) continue;
    if (e.type === 'join') {
      const unit = byId[e.unit] ? e.unit : null;
      list.push({ pid: e.pid, name: e.name, level: e.level || ex.level, unit, arriveT: arrival(unit, e.t), trupp: e.trupp });
    } else if (e.type === 'assign') {
      const p = list.find((x) => x.pid === e.pid);
      if (!p) continue;
      if (e.u === OFF) {
        list.splice(list.indexOf(p), 1);
        continue;
      }
      p.unit = byId[e.u] ? e.u : null;
      if (ex.clock.start == null || e.t < 0 || p.arriveT == null || p.arriveT > e.t) p.arriveT = arrival(p.unit, e.t);
    }
  }
  for (const p of list) p.crew = byId[p.unit]?.name || p.trupp || '';
  return list;
}

function allHelpers(ex, units, people, T) {
  const list = (ex.helpers || []).map((h) => ({ ...h, arriveT: 0 }));
  const live = ex.mode === 'live';
  if (live) {
    const n = ex.hands || 1;
    for (const p of people) {
      if (p.arriveT == null || p.arriveT > T) continue;
      for (let k = 0; k < n; k++) list.push({ id: slotId(p.pid, k), pid: p.pid, slot: k, name: n > 1 ? `${p.name} ${k + 1}` : p.name, trupp: p.crew, crewId: p.unit, level: p.level, arriveT: p.arriveT });
    }
  }
  for (const u of units) {
    if (u.arriveT == null || u.arriveT > T) continue;
    // Live spielen echte Personen; nur die Notärztin kommt als Rolle dazu
    u.helpers.forEach((h, idx) => (!live || h.level === 'na') && list.push({ id: `${u.id}-${idx}`, name: h.name, level: h.level, unit: u.id, arriveT: u.arriveT }));
  }
  return list;
}

function helperIntervals(ex, inst) {
  const iv = {};
  const add = (h, from, to, info) => (iv[h] ||= []).push({ from, to, ...info });
  for (const i of inst) {
    const until = i.def.ongoing && i.def.bindsHelper ? i.end : i.cancelled ? i.stopT : i.done;
    for (const h of i.ev.h || []) add(h, i.start, until, { p: i.p, m: i.m, ref: i.id });
  }
  for (const e of ex.events) if (e.type === 'ils') for (const h of e.h || []) add(h, e.t, e.t + ILS_DUR, { p: null, m: 'ils', ref: e.id });
  return iv;
}

function inventory(ex, inst, units, T) {
  const inv = {};
  const addKit = (k) => {
    for (const [item, n] of Object.entries(KITS[k]?.items || {})) inv[item] = (inv[item] || 0) + n;
  };
  for (const k of ex.kits || []) addKit(k);
  for (const u of units) if (u.arriveT != null && u.arriveT <= T) for (const k of u.kits || []) addKit(k);
  const firstTriage = {};
  for (const i of [...inst].sort((a, b) => a.start - b.start)) {
    if (i.m === 'triage' && !i.cancelled && firstTriage[i.p] == null) firstTriage[i.p] = i.id;
  }
  for (const i of inst) {
    if (!i.def.material) continue;
    if (i.m === 'triage' && firstTriage[i.p] !== i.id) continue;
    for (const [item, n] of Object.entries(i.def.material)) {
      if (ITEMS[item].type === 'material') {
        if (!i.cancelled) inv[item] = (inv[item] || 0) - n;
      } else {
        const until = i.def.ongoing ? i.end : i.cancelled ? i.stopT : i.done;
        if (i.start <= T && T < until) inv[item] = (inv[item] || 0) - n;
      }
    }
  }
  return inv;
}

// ───────────── Gesamtsimulation ─────────────

export function simulate(ex, t) {
  const end = Math.min(ex.endedAt ?? Infinity, exerciseEnd(ex));
  const T = Math.min(t, end);
  const inst = buildInstances(ex, T);
  const sets = ex.events.filter((e) => e.type === 'set' && e.t <= T);
  const patients = allPatients(ex)
    .filter((p) => p.no <= ex.patients.length || p.arrival <= T)
    .map((p) => simPatient(ex, p, inst.filter((i) => i.p === p.no), sets.filter((e) => e.p === p.no), T));
  const units = simUnits(ex, inst, T);
  const people = ex.mode === 'live' ? crewList(ex, units, T) : [];
  const helpers = allHelpers(ex, units, people, T);
  const iv = helperIntervals(ex, inst);
  for (const h of helpers) {
    const busy = (iv[h.id] || []).find((x) => x.from <= T && T < x.to);
    h.busy = busy || null;
    h.intervals = iv[h.id] || [];
  }
  return {
    t: T,
    started: ex.clock.start != null && T >= 0,
    ended: T >= end,
    end,
    patients,
    units,
    people,
    helpers,
    inventory: inventory(ex, inst, units, T),
    messages: ex.events.filter((e) => e.type === 'msg' && e.t <= T),
    instances: inst,
    ils: ex.events.filter((e) => e.type === 'ils' && e.t <= T),
  };
}

// ───────────── Aktionen prüfen ─────────────

export function runningOn(sp, T) {
  return sp.measures.filter((i) => !i.cancelled && i.start <= T && (i.done > T || (i.def.ongoing && i.end > T)));
}

// Prüft, ob eine Maßnahme jetzt starten darf. Liefert { ok, reason, helpers }.
export function canStart(ex, sim, pNo, mId, opts = {}) {
  const def = MEASURE[mId];
  const sp = sim.patients.find((p) => p.no === pNo);
  const T = sim.t;
  if (!def || !sp) return { ok: false, reason: 'Unbekannt' };
  if (!sim.started) return { ok: false, reason: 'Übung hat noch nicht begonnen' };
  if (sim.ended) return { ok: false, reason: 'Übung beendet' };
  if (sp.status === 'wartet') return { ok: false, reason: 'Patient noch nicht aufgefunden' };
  if (sp.status === 'transportiert') return { ok: false, reason: 'Patient ist abtransportiert' };
  const running = runningOn(sp, T);
  if (running.some((i) => i.m === mId)) return { ok: false, reason: def.ongoing ? 'Läuft bereits' : 'Wird gerade durchgeführt' };
  const hands = running.filter((i) => i.done > T || i.def.bindsHelper).reduce((n, i) => n + (i.def.helpers || 1), 0);
  if (ex.parallel && hands + (def.helpers || 1) > ex.parallel) return { ok: false, reason: `Höchstens ${ex.parallel} Helfer gleichzeitig am Patienten` };
  for (const r of def.requires || []) {
    if (!sp.measures.some((i) => i.m === r && !i.cancelled && i.done <= T)) return { ok: false, reason: `Erst: ${MEASURE[r].name}` };
  }
  if (def.special === 'transport') {
    const u = sim.units.find((x) => x.id === opts.unit);
    if (!sim.units.some((x) => x.free)) return { ok: false, reason: 'Kein Transportmittel vor Ort' };
    if (opts.unit && (!u || !u.free)) return { ok: false, reason: 'Fahrzeug nicht verfügbar' };
  }

  if (sim.inventory && def.material) {
    const firstTriage = mId === 'triage' && !sp.measures.some((i) => i.m === 'triage' && !i.cancelled);
    for (const [item, n] of Object.entries(def.material)) {
      if (mId === 'triage' && !firstTriage) continue;
      if ((sim.inventory[item] || 0) < n) return { ok: false, reason: `${ITEMS[item].name} nicht verfügbar` };
    }
  }

  const leaving = running.find((i) => i.m === 'transport');
  if (leaving && T + def.dur > leaving.done) return { ok: false, reason: 'Der Patient fährt vorher ab' };

  const need = def.helpers || 1;
  const free = sim.helpers.filter((h) => !h.busy);
  const qualified = (h) => levelRank(h.level) >= levelRank(def.level);
  if (opts.me) return canStartAs(sim, def, need, free, qualified, opts);
  if (opts.helpers) {
    const chosen = opts.helpers.map((id) => free.find((h) => h.id === id)).filter(Boolean);
    if (chosen.length < need) return { ok: false, reason: 'Gewählte Helfer:innen sind nicht frei' };
    if (!chosen.some(qualified)) return { ok: false, reason: 'Keine ausreichende Qualifikation' };
    return { ok: true, helpers: chosen.slice(0, need).map((h) => h.id) };
  }
  if (!sim.helpers.some(qualified)) return { ok: false, reason: 'Keine ausreichende Qualifikation vor Ort' };
  if (free.length < need) return { ok: false, reason: need > 1 ? `${need} freie Helfer:innen nötig` : 'Keine Helfer:in frei' };
  const lead = free.filter(qualified).sort((a, b) => levelRank(a.level) - levelRank(b.level))[0];
  if (!lead) return { ok: false, reason: 'Qualifizierte Kraft ist beschäftigt' };
  const rest = free.filter((h) => h !== lead).sort((a, b) => levelRank(a.level) - levelRank(b.level)).slice(0, need - 1);
  return { ok: true, helpers: [lead.id, ...rest.map((h) => h.id)] };
}

// Live-Übung: Jede Person handelt mit den eigenen Händen. Reicht eine Person nicht,
// wählt sie freie Kolleg:innen dazu (opts.mates); ohne Auswahl meldet needMates, wie viele fehlen.
function canStartAs(sim, def, need, free, qualified, opts) {
  const mine = free.filter((h) => h.pid === opts.me);
  if (!sim.helpers.some((h) => h.pid === opts.me)) return { ok: false, reason: sim.people.some((p) => p.pid === opts.me) ? 'Dein Fahrzeug ist noch nicht vor Ort' : 'Du bist nicht in der Übung' };
  const own = sim.helpers.find((h) => h.pid === opts.me);
  if (!qualified(own)) {
    // Über der eigenen Qualifikation: eine freie Notärztin vor Ort übernimmt
    const pro = free.find((h) => h.unit && qualified(h));
    if (pro) return { ok: true, helpers: [pro.id], by: pro.name };
    return { ok: false, reason: sim.helpers.some((h) => h.unit && qualified(h)) ? 'Notärztin ist beschäftigt' : 'Über deiner Qualifikation' };
  }
  if (!mine.length) return { ok: false, reason: 'Du bist gerade gebunden' };
  const team = mine.slice(0, need);
  if (team.length < need) {
    const mates = (opts.mates || []).map((id) => free.find((h) => h.id === id && h.pid && h.pid !== opts.me)).filter(Boolean);
    team.push(...mates.slice(0, need - team.length));
  }
  if (team.length < need) {
    const others = free.filter((h) => h.pid && h.pid !== opts.me);
    if (others.length < need - team.length) return { ok: false, reason: `${need} freie Helfer:innen nötig` };
    if (opts.mates) return { ok: false, reason: 'Gewählte Person ist nicht mehr frei' };
    return { ok: true, helpers: team.map((h) => h.id), needMates: need - team.length };
  }
  return { ok: true, helpers: team.map((h) => h.id) };
}

export function canIls(ex, sim, me = null) {
  if (!sim.started || sim.ended) return { ok: false, reason: 'Übung läuft nicht' };
  const free = sim.helpers.filter((h) => !h.busy && (!me || h.pid === me));
  if (!free.length) return { ok: false, reason: me ? 'Du bist gerade gebunden' : 'Keine Helfer:in frei' };
  return { ok: true, helpers: [free[0].id] };
}

// ───────────── Übung anlegen ─────────────

export function nextId(ex) {
  ex.seq = (ex.seq || 0) + 1;
  return ex.seq;
}

// Auf Zehntel abrunden: Aufgerundet läge die Handlung kurz in der Zukunft und wäre noch unsichtbar
export const stamp = (t) => Math.floor(t * 10 + 1e-6) / 10;

export function addEvent(ex, ev) {
  const e = { id: nextId(ex), ...ev, t: stamp(ev.t) };
  ex.events.push(e);
  return e;
}

export function trueCounts(sim) {
  const c = { I: 0, II: 0, III: 0, IV: 0, ex: 0 };
  for (const p of sim.patients) if (p.status !== 'wartet') c[p.sk] = (c[p.sk] || 0) + 1;
  return c;
}

