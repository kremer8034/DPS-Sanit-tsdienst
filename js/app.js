// Einstieg: Ansichten, Taktgeber, Aktionen.
import { S, onRender, render, toast } from './ui/state.js';
import { esc, fmt, fmtLeft } from './ui/h.js';
import { viewRun, sheetHtml } from './ui/views-run.js';
import { viewHome, viewSoloSetup, viewTrainerSetup, viewJoin } from './ui/views-setup.js';
import { viewTrainer, viewPrint, viewResult, joinUrl } from './ui/views-trainer.js';
import { viewDebrief } from './ui/views-debrief.js';
import { viewLibrary, viewHelp, caseDetailHtml } from './ui/views-info.js';
import { simulate, simTime, canStart, canIls, addEvent, runningOn, exerciseEnd } from './engine.js';
import { createExercise, mixCases, decodeExercise, exerciseFromCode, decodeResult, mergeResult } from './exercise.js';
import { MEASURE, ITEMS } from './data/measures.js';
import { saveExercise, loadExercise, deleteExercise, save, load } from './store.js';
import { signal, unlockAudio, setMuted, isMuted, keepAwake } from './sound.js';

const app = document.getElementById('app');
const toastsEl = document.getElementById('toasts');
const LIVE = ['run', 'trainer'];

// ───────────── Rendern ─────────────

function view() {
  switch (S.view) {
    case 'solo-setup': return viewSoloSetup();
    case 'trainer-setup': return viewTrainerSetup();
    case 'join': return viewJoin();
    case 'run': return viewRun();
    case 'trainer': return viewTrainer();
    case 'print': return viewPrint();
    case 'result': return viewResult();
    case 'debrief': return viewDebrief();
    case 'library': return viewLibrary();
    case 'help': return viewHelp();
    default: return viewHome();
  }
}

function refreshSim() {
  if (S.ex) S.sim = simulate(S.ex, simTime(S.ex));
}

function doRender() {
  if (S.ex && [...LIVE, 'result', 'print'].includes(S.view)) refreshSim();
  const keep = {};
  for (const sel of ['.sheet', '.list', '.helpers', '.tabs', '.seg.scroll']) {
    const el = app.querySelector(sel);
    if (el) keep[sel] = [el.scrollTop, el.scrollLeft];
  }
  app.innerHTML = view() + sheetHtml();
  for (const [sel, [top, left]] of Object.entries(keep)) {
    const el = app.querySelector(sel);
    if (el) (el.scrollTop = top), (el.scrollLeft = left);
  }
  S.sig = S.sim && LIVE.includes(S.view) ? signature(S.sim) : null;
  document.title = S.view === 'run' && S.ex ? `${S.ex.title} – DPS` : 'DPS Sanitätsdienst';
}

function renderToasts() {
  toastsEl.innerHTML = S.toasts.map((t) => `<div class="toast ${t.kind}" role="status">${esc(t.text)}</div>`).join('');
}

onRender(doRender, renderToasts);

function signature(sim) {
  const T = sim.t;
  return JSON.stringify([
    sim.started,
    sim.ended,
    S.ex?.clock.pausedAt != null,
    sim.patients.map((p) => [p.status, p.stateId, p.phase, Object.keys(p.revealed).length, p.triage?.sk, runningOn(p, T).map((i) => i.id + (i.done <= T ? 'a' : 'r')).join()]),
    sim.helpers.map((h) => h.busy?.ref ?? 0),
    sim.units.map((u) => u.status),
    sim.ils.length,
    sim.inventory,
  ]);
}

function updateLive(t) {
  for (const el of app.querySelectorAll('[data-until]')) {
    const left = +el.dataset.until - t;
    el.textContent = fmtLeft(left);
    el.classList.toggle('alarm', left <= 5 && left > 0);
  }
  for (const el of app.querySelectorAll('[data-since]')) el.textContent = fmt(t - +el.dataset.since);
  for (const el of app.querySelectorAll('[data-clock]')) el.textContent = fmt(Math.max(0, t));
}

const editing = () => {
  const a = document.activeElement;
  return a && app.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'radio' && a.type !== 'checkbox';
};

// ───────────── Taktgeber ─────────────

function tick() {
  if (!S.ex || !LIVE.includes(S.view)) return;
  const prev = S.sim;
  const sim = simulate(S.ex, simTime(S.ex));
  if (prev && prev.started !== undefined) announce(prev, sim);
  S.sim = sim;
  if (sim.ended && S.ex.endedAt == null && S.ex.mode !== 'trainer') {
    S.ex.endedAt = sim.end;
    persist();
  }
  if (signature(sim) !== S.sig && !editing() && S.sheet?.type !== 'scan') doRender();
  else updateLive(sim.t);
}

// Signale bei abgeschlossenen Maßnahmen, eintreffenden Fahrzeugen, neuen Patienten, Phasenwechsel.
function announce(prev, sim) {
  const ex = S.ex;
  const mine = (no) => ex.mode === 'solo' || (ex.hosted || []).includes(no);
  if (!prev.started && sim.started) {
    signal('patient');
    toast('Die Übung beginnt.', 'accent');
    return;
  }
  const prevDone = new Set(prev.instances.filter((i) => !i.cancelled && i.done <= prev.t).map((i) => i.id));
  const fresh = sim.instances.filter((i) => !i.cancelled && i.done <= sim.t && !prevDone.has(i.id) && i.start <= prev.t && mine(i.p));
  if (fresh.length) {
    signal('done');
    if (ex.mode === 'solo') for (const i of fresh.slice(0, 2)) toast(`Patient ${i.p}: ${MEASURE[i.m].name} – fertig`);
  }
  for (const u of sim.units) {
    const was = prev.units.find((x) => x.id === u.id);
    if (was?.status === 'anfahrt' && u.status === 'vorort') {
      signal('arrive');
      toast(`${u.name} ist eingetroffen.`, 'accent');
    }
  }
  for (const p of sim.patients) {
    const was = prev.patients.find((x) => x.no === p.no);
    if (!mine(p.no) || !was) continue;
    if (was.status === 'wartet' && p.status !== 'wartet') {
      signal('patient');
      toast(ex.mode === 'solo' ? `Neuer Patient: Patient ${p.no}` : `Patient ${p.no} ist jetzt da.`, 'accent');
    } else if (ex.signal && p.status === 'aktiv' && was.phase !== p.phase) {
      signal('phase');
    }
  }
  if (!prev.ended && sim.ended) {
    signal('arrive');
    toast('Die Übung ist beendet.', 'accent');
  }
}

setInterval(tick, 250);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    if (S.view === 'run') keepAwake(true);
    tick();
  }
});

// ───────────── Speichern ─────────────

function persist() {
  if (!S.ex) return;
  saveExercise(S.ex);
  save('current', { id: S.ex.id, mode: S.ex.mode });
}

function openExercise(ex, viewName) {
  S.ex = ex;
  S.sim = simulate(ex, simTime(ex));
  S.sel = ex.mode === 'device' ? ex.hosted?.[0] ?? null : null;
  S.tab = 'pat';
  S.sheet = null;
  S.seenPatients = {};
  persist();
  go(viewName || (ex.mode === 'trainer' ? 'trainer' : 'run'));
}

function go(v) {
  S.view = v;
  S.sheet = null;
  if (v === 'run') keepAwake(true);
  else keepAwake(false);
  render();
  window.scrollTo(0, 0);
}

// ───────────── Maßnahmen ─────────────

function addAndSave(ev) {
  const e = addEvent(S.ex, ev);
  persist();
  refreshSim();
  render();
  return e;
}

function startMeasure(p, m, extra = {}) {
  refreshSim();
  const chk = canStart(S.ex, S.sim, p, m, extra.u ? { unit: extra.u } : {});
  if (!chk.ok) {
    signal('error');
    toast(chk.reason);
    return false;
  }
  addAndSave({ type: 'm', t: S.sim.t, p, m, h: chk.helpers, ...(S.trupp ? { by: S.trupp } : {}), ...extra });
  const def = MEASURE[m];
  if (S.ex.mode === 'device' && S.ex.material === 'karten' && def.material) {
    toast(`Materialkarte ablegen: ${Object.keys(def.material).map((k) => ITEMS[k].name).join(', ')}`, 'accent');
  }
  return true;
}

// ───────────── Aktionen ─────────────

const A = {
  go: (d) => go(d.view),
  home: () => {
    S.join = null;
    go('home');
  },
  tab: (d) => {
    S.tab = d.tab;
    render();
  },
  sel: (d) => {
    S.sel = d.p ? +d.p : null;
    if (S.sel) S.seenPatients[S.sel] = true;
    render();
    if (window.innerWidth < 920) window.scrollTo(0, 0);
  },
  measure: (d) => {
    const p = +d.p;
    const def = MEASURE[d.m];
    refreshSim();
    const chk = canStart(S.ex, S.sim, p, d.m, def.special === 'transport' ? { unit: S.sim.units.find((u) => u.free)?.id } : {});
    if (!chk.ok) {
      signal('error');
      toast(chk.reason);
      return;
    }
    if (def.special === 'triage') return openSheet({ type: 'triage', p });
    if (def.special === 'transport') return openSheet({ type: 'transport', p });
    startMeasure(p, d.m);
  },
  triage: (d) => {
    if (startMeasure(+d.p, 'triage', { sk: d.sk })) closeSheet();
  },
  transport: (d) => {
    if (startMeasure(+d.p, 'transport', d.u ? { u: d.u } : {})) closeSheet();
  },
  stop: (d) => {
    refreshSim();
    const i = S.sim.instances.find((x) => x.id === +d.ref);
    if (!i) return;
    const T = S.sim.t;
    const active = i.def.ongoing && i.done <= T;
    if (!active && T - i.start >= 5) {
      toast('Laufende Maßnahmen werden nicht unterbrochen.');
      return;
    }
    addAndSave({ type: 'stop', t: T, ref: i.id });
  },
  pause: () => {
    const c = S.ex.clock;
    if (c.pausedAt != null) {
      c.pausedMs += Date.now() - c.pausedAt;
      c.pausedAt = null;
    } else c.pausedAt = Date.now();
    persist();
    render();
  },
  mute: () => {
    setMuted(!isMuted());
    save('muted', isMuted());
    render();
  },
  sheet: (d) => openSheet({ type: d.type }),
  closeSheet: () => closeSheet(),
  scrim: (d, el, ev) => {
    if (ev.target === el) closeSheet();
  },
  togglePhase: () => {
    S.ex.showPhase = S.ex.showPhase === false;
    persist();
    closeSheet();
  },
  confirm: (d) => openSheet({ type: 'confirm', what: d.what, id: d.id, mode: d.mode }),
  endSolo: () => {
    refreshSim();
    S.ex.endedAt = Math.max(0, S.sim.t);
    persist();
    A.openDebrief();
  },
  endDevice: () => {
    refreshSim();
    S.ex.endedAt = Math.max(0, S.sim.t);
    persist();
    go('result');
  },
  endTrainer: () => {
    refreshSim();
    S.ex.endedAt = Math.max(0, S.sim.t);
    persist();
    closeSheet();
  },
  openDebrief: () => {
    S.debrief = { ex: S.ex, sim: simulate(S.ex, simTime(S.ex)) };
    go('debrief');
  },
  trainerDebrief: () => {
    const ex = S.ex;
    const lastEnd = Math.max(0, ...ex.events.filter((e) => e.type === 'm').map((e) => e.t + MEASURE[e.m].dur));
    const T = Math.min(exerciseEnd(ex), Math.max(simTime({ ...ex, endedAt: null }), lastEnd));
    const evalEx = { ...ex, endedAt: null };
    S.debrief = { ex: evalEx, sim: simulate(evalEx, T), only: Object.keys(ex.imported || {}).map(Number) };
    go('debrief');
  },
  showResult: () => go('result'),
  again: () => {
    const old = S.debrief.ex;
    const ex = structuredClone(old);
    Object.assign(ex, { id: Math.random().toString(36).slice(2, 8), events: [], seq: 0, endedAt: null, created: Date.now(), clock: { start: Date.now(), pausedAt: null, pausedMs: 0 } });
    openExercise(ex, 'run');
  },
  exportJson: () => {
    const { ex } = S.debrief;
    const blob = new Blob([JSON.stringify(ex, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `dps-${ex.title.replace(/[^\w-]+/g, '_')}-${new Date(ex.created).toISOString().slice(0, 10)}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  print: () => window.print(),
  copy: (d) => {
    const el = document.getElementById(d.target);
    const text = el?.textContent || '';
    const fallback = () => {
      const r = document.createRange();
      r.selectNodeContents(el);
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
      toast('Text markiert – bitte kopieren.');
    };
    try {
      navigator.clipboard.writeText(text).then(() => toast('Kopiert.'), fallback);
    } catch {
      fallback();
    }
  },
  shareJoin: () => share(`Übung: ${S.ex.title}`, joinUrl(S.ex)),
  shareResult: () => share('DPS-Ergebnis', document.getElementById('rescode')?.textContent || ''),
  resume: (d) => {
    const ex = loadExercise(d.id, d.mode);
    if (!ex) return toast('Übung nicht gefunden.');
    openExercise(ex);
  },
  deleteEx: (d) => {
    deleteExercise(d.id, d.mode);
    closeSheet();
  },
  libCase: (d) => openSheet({ type: 'case', html: caseDetailHtml(d.id) }),
  joinStart: () => {
    const hosted = (S.form.joinSel || []).map(Number).sort((a, b) => a - b);
    if (!hosted.length) return;
    const existing = loadExercise(S.join.i, 'device');
    const ex = existing && JSON.stringify(existing.hosted) === JSON.stringify(hosted) ? existing : exerciseFromCode(S.join, 'device', hosted);
    unlockAudio();
    S.join = null;
    openExercise(ex, 'run');
  },
  scan: (d) => {
    openSheet({ type: 'scan', purpose: d.for });
    startScan(d.for);
  },
};

function closeSheet() {
  stopScan();
  S.sheet = null;
  render();
}
function openSheet(s) {
  S.sheet = s;
  render();
}

async function share(title, url) {
  try {
    await navigator.share({ title, url });
  } catch {
    /* abgebrochen */
  }
}

// ───────────── Formulare ─────────────

const F = {
  startSolo: () => {
    const f = S.form.solo;
    const o = { mode: 'solo', level: f.level, phaseMin: +f.phase };
    if (f.scenario === 'zufall') {
      const n = Math.max(2, Math.min(20, +f.count || 6));
      const ids = mixCases(n, undefined, f.kontext);
      Object.assign(o, randomSetup(ids, f.kontext, n));
      o.helpers = f.helpers === 'auto' ? Math.max(2, Math.ceil(n / 4)) : +f.helpers;
    } else {
      o.scenarioId = f.scenario;
      if (f.helpers !== 'auto') o.helpers = +f.helpers;
    }
    const ex = createExercise({ ...o, signal: false });
    unlockAudio();
    openExercise(ex, 'run');
  },
  startTrainer: () => {
    const f = S.form.trainer;
    const startAt = Math.ceil((Date.now() + +f.startIn * 60000) / 60000) * 60000;
    const o = {
      mode: 'trainer',
      level: f.level,
      phaseMin: +f.phase,
      parallel: +f.parallel,
      material: f.material,
      trupps: String(f.trupps || '').split(',').map((x) => x.trim()).filter(Boolean),
      signal: f.signal === 'on',
      startAt,
    };
    if (f.scenario === 'zufall') {
      const n = Math.max(2, Math.min(30, +f.count || 10));
      Object.assign(o, randomSetup(mixCases(n, undefined, f.kontext), f.kontext, n));
    } else o.scenarioId = f.scenario;
    openExercise(createExercise(o), 'trainer');
  },
  joinCode: (fd) => handleJoin(String(fd.get('code') || '')),
  importResult: (fd) => importResult(String(fd.get('code') || '')),
  ils: (fd) => {
    refreshSim();
    const chk = canIls(S.ex, S.sim);
    if (!chk.ok) return toast(chk.reason);
    const ev = { type: 'ils', t: S.sim.t, h: chk.helpers };
    if (S.ex.ils === 'pool') {
      const req = {};
      for (const k of ['RTW', 'NEF', 'KTW']) if (+fd.get(k) > 0) req[k] = +fd.get(k);
      if (!Object.keys(req).length) return toast('Bitte mindestens ein Fahrzeug anfordern.');
      ev.req = req;
    } else {
      ev.counts = {};
      for (const k of ['I', 'II', 'III', 'ex']) ev.counts[k] = +fd.get(k) || 0;
    }
    S.sheet = null;
    addAndSave(ev);
    toast('Funkspruch an die ILS läuft …');
  },
};

function randomSetup(ids, kontext, n) {
  const sandienst = kontext === 'sandienst';
  const units = sandienst
    ? [1, 2, 3, 4].map((i) => ({ id: `rtw${i}`, name: `RTW ${i}`, type: 'RTW', trigger: 'pool', delay: 0.5 + i * 0.05, transport: 1, helpers: [], kits: [] })).concat(
        [1, 2].map((i) => ({ id: `nef${i}`, name: `NEF ${i}`, type: 'NEF', trigger: 'pool', delay: 0.6, transport: 0, helpers: [{ name: `Notärztin NEF ${i}`, level: 'na' }], kits: [] })),
      )
    : Array.from({ length: Math.ceil(n / 2) + 1 }, (_, i) => ({ id: `rtw${i + 1}`, name: `RTW ${i + 1}`, type: 'RTW', trigger: 'ils', delay: 0.4 + i * 0.15, transport: 1, helpers: [], kits: [] })).concat([
        { id: 'nef1', name: 'NEF 1', type: 'NEF', trigger: 'ils', delay: 0.5, transport: 0, helpers: [{ name: 'Notärztin NEF 1', level: 'na' }], kits: [] },
      ]);
  return {
    patients: ids.map((c, i) => ({ case: c, arrival: sandienst ? i * 0.35 : 0 })),
    title: sandienst ? `Zufallslage Sanitätsdienst (${n})` : `Zufallslage MANV (${n})`,
    art: kontext,
    ils: sandienst ? 'pool' : 'manv',
    units,
    kits: ['sanrucksack', 'o2einheit', 'aed'],
    lage: sandienst ? 'Sanitätsdienst bei einer Großveranstaltung. Patienten kommen nacheinander zur Unfallhilfsstelle.' : 'Unklare Lage mit mehreren Verletzten. Ihr seid als Erste vor Ort.',
  };
}

function handleJoin(text) {
  try {
    const d = decodeExercise(text);
    S.join = d;
    const m = text.match(/[&#?]p=(\d+)/);
    S.form.joinSel = m ? [+m[1]] : [];
    if (m) {
      const existing = loadExercise(d.i, 'device');
      if (existing && existing.hosted?.includes(+m[1])) return openExercise(existing, 'run');
    }
    go('join');
  } catch (e) {
    toast(e.message || 'Code nicht lesbar.');
  }
}

function importResult(text) {
  try {
    const r = decodeResult(text);
    const ex = S.ex?.mode === 'trainer' && S.ex.id === r.i ? S.ex : loadExercise(r.i, 'trainer');
    if (!ex) {
      toast('Zu diesem Ergebnis gibt es auf diesem Gerät keine Übungsleitung.');
      return;
    }
    const nos = mergeResult(ex, r);
    if (S.ex !== ex) S.ex = ex;
    persist();
    if (S.view !== 'trainer') go('trainer');
    else render();
    toast(`Ergebnis für Patient ${nos.join(', ')} übernommen.`, 'accent');
  } catch (e) {
    toast(e.message || 'Code nicht lesbar.');
  }
}

// ───────────── QR-Scanner (wo BarcodeDetector verfügbar ist) ─────────────

let stream = null;
let scanTimer = null;
async function startScan(purpose) {
  const msg = () => document.getElementById('scanmsg');
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const video = document.getElementById('scanvideo');
    video.srcObject = stream;
    await video.play();
    const det = new window.BarcodeDetector({ formats: ['qr_code'] });
    if (msg()) msg().textContent = 'QR-Code ins Bild halten.';
    scanTimer = setInterval(async () => {
      try {
        const codes = await det.detect(video);
        if (codes.length) {
          const text = codes[0].rawValue;
          closeSheet();
          if (purpose === 'result') importResult(text);
          else handleJoin(text);
        }
      } catch {
        /* nächster Versuch */
      }
    }, 300);
  } catch {
    if (msg()) msg().textContent = 'Kamera nicht verfügbar. Bitte den Code einfügen oder die Kamera-App nutzen.';
  }
}
function stopScan() {
  clearInterval(scanTimer);
  scanTimer = null;
  if (stream) for (const t of stream.getTracks()) t.stop();
  stream = null;
}

// ───────────── Ereignisse ─────────────

app.addEventListener('click', (ev) => {
  unlockAudio();
  const el = ev.target.closest('[data-act]');
  if (!el || !app.contains(el) || el.disabled) return;
  const fn = A[el.dataset.act];
  if (!fn) return;
  if (el.tagName === 'A') ev.preventDefault();
  fn(el.dataset, el, ev);
});

app.addEventListener('submit', (ev) => {
  const form = ev.target.closest('[data-form]');
  if (!form) return;
  ev.preventDefault();
  const fd = new FormData(form);
  if (form.dataset.key) {
    const f = (S.form[form.dataset.key] ||= {});
    for (const [k, v] of fd.entries()) f[k] = v;
  }
  F[form.dataset.form]?.(fd);
});

app.addEventListener('change', (ev) => {
  const el = ev.target;
  const kind = el.dataset.change;
  if (!kind) return;
  if (kind === 'form') {
    const key = el.closest('[data-key]')?.dataset.key;
    if (!key) return;
    (S.form[key] ||= {})[el.name] = el.value;
    if (el.name === 'scenario' || el.name === 'kontext') render();
  } else if (kind === 'mcat') {
    S.mcat = el.value;
    render();
  } else if (kind === 'trupp') {
    S.trupp = el.value;
  } else if (kind === 'joinSel') {
    const set = new Set(S.form.joinSel || []);
    if (el.checked) set.add(+el.value);
    else set.delete(+el.value);
    S.form.joinSel = [...set];
    render();
  } else if (kind === 'lib') {
    (S.form.lib ||= { sk: 'alle', kontext: 'alle' })[el.name] = el.value;
    render();
  } else if (kind === 'printKit') {
    S.printOpts.kit = el.value;
    render();
  } else if (kind === 'printCopies') {
    S.printOpts.copies = Math.max(1, Math.min(10, +el.value || 1));
    render();
  }
});

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && S.sheet) closeSheet();
});

// ───────────── Start ─────────────

function boot() {
  setMuted(!!load('muted', false));
  const h = location.hash;
  if (/[#&]j=/.test(h) || /[#&]r=/.test(h)) {
    history.replaceState(null, '', location.pathname + location.search);
    if (/[#&]r=/.test(h)) {
      render();
      importResult(h);
      return;
    }
    handleJoin(h);
    if (S.view !== 'home') return;
  }
  const cur = load('current');
  if (cur && cur.mode !== 'trainer') {
    const ex = loadExercise(cur.id, cur.mode);
    if (ex && ex.endedAt == null && simTime(ex) < exerciseEnd(ex)) return openExercise(ex, 'run');
  }
  render();
}

window.addEventListener('hashchange', () => {
  const h = location.hash;
  if (/[#&]j=/.test(h)) handleJoin(h);
  else if (/[#&]r=/.test(h)) importResult(h);
});

boot();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

