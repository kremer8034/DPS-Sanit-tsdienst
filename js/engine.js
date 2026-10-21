// Simulations-Engine. Rein funktional: Der Zustand jeder Übung ergibt sich
// vollständig aus Konfiguration + Ereignisprotokoll + Zeitpunkt. Dadurch lässt
// sich jede Übung jederzeit (auch nach dem Neuladen) exakt rekonstruieren und
// nachträglich auswerten.
import { MEASURE, ITEMS, KITS, DEFAULT_FINDINGS, DEAD_FINDINGS, SK_RANK, levelRank } from './data/measures.js';
import { CASE } from './data/cases.js';

export const PHASES = 5;
export const ILS_DUR = 60; // Lagemeldung / Nachforderung bindet eine Helferin 60 s

// ───────────── Zeit ─────────────

export function exerciseEnd(ex) {
  return Math.max(...ex.patients.map((p) => p.arrival)) + PHASES * ex.phaseSec;
}

// Übungszeit in Sekunden (negativ = Übung hat noch nicht begonnen).
export function simTime(ex, nowMs = Date.now()) {
  const c = ex.clock;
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

// ───────────── Instanzen ─────────────

function buildInstances(ex, T) {
  const stops = {};
  for (const e of ex.events) if (e.type === 'stop' && e.t <= T) stops[e.ref] = Math.min(stops[e.ref] ?? Infinity, e.t);
  const out = [];
  for (const e of ex.events) {
    if (e.type !== 'm' || e.t > T) continue;
    const def = MEASURE[e.m];
    if (!def) continue;
    const done = e.t + def.dur;
    const stopT = stops[e.id] ?? Infinity;
    const cancelled = stopT < done;
    out.push({ id: e.id, ev: e, p: e.p, m: e.m, def, start: e.t, done, stopT, cancelled, end: cancelled ? stopT : def.ongoing ? stopT : done });
  }
  return out;
}

// ───────────── Patient ─────────────

function simPatient(ex, pat, list, T) {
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

  const isDone = (m, b) => list.some((i) => i.m === m && !i.cancelled && i.done <= b && (!i.def.ongoing || i.end > b));
  const missingOf = (when, b) =>
    when.filter((tok) => (tok.startsWith('!') ? isDone(tok.slice(1), b) : !tok.split('|').some((a) => isDone(a, b))));

  let stateId = c.start;
  const transitions = [];
  for (let k = 1; k <= PHASES; k++) {
    const b = arrival + k * ex.phaseSec;
    if (b > T) break;
    if (leftT != null && leftT <= b) break;
    const st = c.zustaende[stateId];
    if (st.dead) break;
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
    stateId = next;
    const ns = c.zustaende[next];
    for (const i of list) {
      if (!i.def.ongoing || i.cancelled || i.done > b || i.end <= b) continue;
      if (ns.endOngoing?.includes(i.m)) i.end = b;
    }
  }
  if (leftT != null) for (const i of list) if (i.def.ongoing && i.end > leftT) i.end = leftT;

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
    return f;
  };

  const complete = list.filter((i) => !i.cancelled && i.done <= T).sort(byDone);

  const revealed = {};
  for (const i of complete) {
    if (!i.def.reveals) continue;
    const f = findingsAt(i.done);
    for (const k of i.def.reveals) revealed[k] = { v: k === 'mstart' ? mstartPanel(f) : f[k], t: i.done };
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
    triage: triages.at(-1) || null,
    triages,
    transitions,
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
    const arriveT = alarmT == null ? null : alarmT + u.delay;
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

function allHelpers(ex, units, T) {
  const list = (ex.helpers || []).map((h) => ({ ...h, arriveT: 0 }));
  for (const u of units) {
    if (u.arriveT == null || u.arriveT > T) continue;
    u.helpers.forEach((h, idx) => list.push({ id: `${u.id}-${idx}`, name: h.name, level: h.level, unit: u.id, arriveT: u.arriveT }));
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
  const patients = ex.patients.map((p) => simPatient(ex, p, inst.filter((i) => i.p === p.no), T));
  const units = simUnits(ex, inst, T);
  const helpers = allHelpers(ex, units, T);
  const iv = helperIntervals(ex, inst);
  for (const h of helpers) {
    const busy = (iv[h.id] || []).find((x) => x.from <= T && T < x.to);
    h.busy = busy || null;
    h.intervals = iv[h.id] || [];
  }
  const trackMaterial = ex.mode === 'solo' || ex.material === 'app';
  return {
    t: T,
    started: T >= 0,
    ended: T >= end,
    end,
    patients,
    units,
    helpers,
    inventory: trackMaterial ? inventory(ex, inst, units, T) : null,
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
  if (ex.mode !== 'solo' && levelRank(def.level) > levelRank(ex.level)) return { ok: false, reason: 'Über eurer Qualifikation' };

  const running = runningOn(sp, T);
  if (running.some((i) => i.m === mId)) return { ok: false, reason: def.ongoing ? 'Läuft bereits' : 'Wird gerade durchgeführt' };
  const hands = running.filter((i) => i.done > T || i.def.bindsHelper).reduce((n, i) => n + (i.def.helpers || 1), 0);
  if (ex.parallel && hands + (def.helpers || 1) > ex.parallel) return { ok: false, reason: `Höchstens ${ex.parallel} Helfer gleichzeitig am Patienten` };
  for (const r of def.requires || []) {
    if (!sp.measures.some((i) => i.m === r && !i.cancelled && i.done <= T)) return { ok: false, reason: `Erst: ${MEASURE[r].name}` };
  }
  if (def.special === 'transport') {
    if (ex.mode === 'solo') {
      const u = sim.units.find((x) => x.id === opts.unit);
      if (!sim.units.some((x) => x.free)) return { ok: false, reason: 'Kein Transportmittel vor Ort' };
      if (opts.unit && (!u || !u.free)) return { ok: false, reason: 'Fahrzeug nicht verfügbar' };
    }
  }

  if (sim.inventory && def.material) {
    const firstTriage = mId === 'triage' && !sp.measures.some((i) => i.m === 'triage' && !i.cancelled);
    for (const [item, n] of Object.entries(def.material)) {
      if (mId === 'triage' && !firstTriage) continue;
      if ((sim.inventory[item] || 0) < n) return { ok: false, reason: `${ITEMS[item].name} nicht verfügbar` };
    }
  }

  if (ex.mode !== 'solo') return { ok: true, helpers: [] };

  const need = def.helpers || 1;
  const free = sim.helpers.filter((h) => !h.busy);
  const qualified = (h) => levelRank(h.level) >= levelRank(def.level);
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

export function canIls(ex, sim) {
  if (!sim.started || sim.ended) return { ok: false, reason: 'Übung läuft nicht' };
  if (ex.mode !== 'solo') return { ok: true, helpers: [] };
  const free = sim.helpers.filter((h) => !h.busy);
  if (!free.length) return { ok: false, reason: 'Keine Helfer:in frei' };
  return { ok: true, helpers: [free[0].id] };
}

// ───────────── Übung anlegen ─────────────

export function nextId(ex) {
  ex.seq = (ex.seq || 0) + 1;
  return ex.seq;
}

export function addEvent(ex, ev) {
  const e = { id: nextId(ex), ...ev, t: Math.round(ev.t * 10) / 10 };
  ex.events.push(e);
  return e;
}

export function trueCounts(sim) {
  const c = { I: 0, II: 0, III: 0, IV: 0, ex: 0 };
  for (const p of sim.patients) if (p.status !== 'wartet') c[p.sk] = (c[p.sk] || 0) + 1;
  return c;
}

export { SK_RANK };
