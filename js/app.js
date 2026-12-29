// Einstieg: Ansichten, Taktgeber, Aktionen.
import { S, onRender, render, toast } from './ui/state.js';
import { esc, fmt, fmtLeft } from './ui/h.js';
import { viewRun, runSheet, mstartHelp, rulesHelp, schemeHelp, isLive } from './ui/views-run.js';
import { viewHome, viewSolo, viewJoin, soloForm } from './ui/views-setup.js';
import { viewLeadSetup, leadForm, ensurePlan, lageOf } from './ui/views-wizard.js';
import { viewLead, viewKarten, leadPatientSheet, joinUrl } from './ui/views-lead.js';
import { viewBeamer, tickReplay } from './ui/views-beamer.js';
import { viewDebrief } from './ui/views-debrief.js';
import { viewLibrary, viewHelp, caseDetailHtml } from './ui/views-info.js';
import { icon } from './ui/h.js';
import { simulate, simTime, canStart, canIls, addEvent, runningOn, exerciseEnd, OFF } from './engine.js';
import { createExercise, randomSetup, rid } from './exercise.js';
import { TYPES, MAX_SEATS, planToUnits, autoAssign } from './plan.js';
import { MEASURE } from './data/measures.js';
import { saveExercise, loadExercise, deleteExercise, save, load, remove } from './store.js';
import { signal, unlockAudio, setMuted, isMuted, keepAwake } from './sound.js';
import { L, act, settled, connect, disconnect, control, createLive, joinLive, checkPin, peek, poll, sessions, forget } from './live.js';

const app = document.getElementById('app');
const toastsEl = document.getElementById('toasts');
const LIVE = ['run', 'lead', 'beamer'];

const VIEWS = {
  home: viewHome,
  solo: viewSolo,
  'lead-setup': viewLeadSetup,
  join: viewJoin,
  run: viewRun,
  lead: viewLead,
  beamer: viewBeamer,
  karten: viewKarten,
  debrief: viewDebrief,
  library: viewLibrary,
  help: viewHelp,
};

// ───────────── Rendern ─────────────

function refreshSim() {
  if (S.ex) S.sim = simulate(S.ex, simTime(S.ex));
}

let dragging = false; // Person wird gerade auf ein Fahrzeug gezogen
let pressing = false; // Finger liegt auf: Knopf nicht unter dem Finger austauschen
let dirty = false;
let shown = ''; // zuletzt gezeigte Ansicht samt Dialog

function doRender() {
  // Beim Scannen nicht neu zeichnen, sonst reißt das Kamerabild ab
  if (pressing || dragging || (S.sheet?.type === 'scan' && document.getElementById('scanvideo'))) {
    dirty = true;
    return;
  }
  dirty = false;
  if (S.ex && LIVE.includes(S.view)) refreshSim();
  const key = `${S.view}|${S.view === 'lead-setup' ? S.form.lead?.step : ''}|${S.tab}|${S.sel}|${S.sheet ? JSON.stringify([S.sheet.type, S.sheet.g, S.sheet.p, S.sheet.f]) : ''}`;
  const same = key === shown;
  const scroll = {};
  for (const sel of ['.sheet', '.list', '.helpers', '.seg.scroll']) {
    const el = app.querySelector(sel);
    if (el) scroll[sel] = [el.scrollTop, el.scrollLeft];
  }
  const open = new Set([...app.querySelectorAll('details[open] > summary')].map((x) => x.textContent.slice(0, 40)));
  // Noch nicht übernommene Eingaben überstehen das Neuzeichnen
  const typed = (x) => (x.tagName === 'SELECT' ? x.selectedIndex > 0 && !x.options[x.selectedIndex].defaultSelected : x.value !== x.defaultValue);
  const fields = same ? [...app.querySelectorAll('input:not([type=radio]):not([type=checkbox]), select, textarea')].filter(typed).map((x) => [x.id, x.name, x.value]) : [];
  const focus = same && document.activeElement?.id;

  app.innerHTML = (VIEWS[S.view] || viewHome)() + sheetHtml();

  for (const [sel, [top, left]] of Object.entries(scroll)) {
    const el = app.querySelector(sel);
    if (el) (el.scrollTop = same ? top : 0), (el.scrollLeft = left);
  }
  for (const s of app.querySelectorAll('details > summary')) if (open.has(s.textContent.slice(0, 40))) s.parentElement.open = true;
  for (const [id, name, value] of fields) {
    const el = id ? document.getElementById(id) : name && app.querySelector(`[name="${name}"]:not([type=radio])`);
    if (el && value !== '' && el.value !== value) el.value = value;
  }
  if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
  shown = key;
  S.sig = S.sim && LIVE.includes(S.view) ? signature(S.sim) : null;
  document.title = LIVE.includes(S.view) && S.ex ? `${S.ex.title} – DPS` : 'DPS Sanitätsdienst';
}

onRender(doRender, () => {
  // Stehende Meldungen nicht neu aufbauen, sonst blinken sie und werden doppelt vorgelesen
  for (const el of [...toastsEl.children]) if (!S.toasts.some((t) => String(t.id) === el.dataset.id)) el.remove();
  for (const t of S.toasts) {
    if (toastsEl.querySelector(`[data-id="${t.id}"]`)) continue;
    toastsEl.insertAdjacentHTML('beforeend', `<div class="toast ${t.kind}" data-id="${t.id}">${esc(t.text)}</div>`);
  }
});

function sheetHtml() {
  const s = S.sheet;
  if (!s) return '';
  let inner;
  if (s.type === 'mstart') inner = mstartHelp();
  else if (s.type === 'rules') inner = rulesHelp() + schemeHelp();
  else if (s.type === 'case') inner = s.html;
  else if (s.type === 'leadPat') inner = leadPatientSheet(s.p);
  else if (s.type === 'scan') inner = `<h2>QR-Code scannen</h2><video id="scanvideo" playsinline muted></video><p class="muted small" id="scanmsg">Kamera wird gestartet …</p>`;
  else if (s.type === 'beamer')
    inner = `<h2>Beamer-Ansicht</h2><p class="muted">Code der Übung eingeben. Dieser Bildschirm zeigt dann den Beitritts-Code, die Übungsuhr und später die Nachbesprechung.</p><form class="row nowrap" data-form="beamer"><input id="beamcode" class="codein" type="text" name="code" maxlength="5" placeholder="CODE" autocapitalize="characters" autocomplete="off" aria-label="Code der Übung"><button class="btn primary big" type="submit">Öffnen</button></form>`;
  else if (s.type === 'pin')
    inner = `<h2>Leitungscode</h2><p class="muted">${s.again ? 'Zum Anlegen der neuen Übung bitte den Leitungscode eingeben.' : 'Die Fallbibliothek enthält alle Lösungen und ist der Übungsleitung vorbehalten.'}</p><form class="stack" data-form="pin"><input id="pinin" type="password" name="pin" autocomplete="current-password" aria-label="Leitungscode" required><button class="btn primary block" type="submit">Weiter</button></form>`;
  else if (s.type === 'confirm') {
    const [title, text, go] = {
      end: ['Übung beenden?', 'Die Uhr wird angehalten und die Auswertung erstellt.', 'endSolo'],
      endLive: ['Übung für alle beenden?', 'Danach sind keine Maßnahmen mehr möglich. Der Beamer zeigt den Zeitraffer.', 'endLive'],
      del: ['Übung löschen?', 'Die gespeicherte Übung wird von diesem Gerät entfernt.', 'deleteEx'],
      delLive: ['Übung vom Server löschen?', 'Protokoll und Namen werden sofort und endgültig gelöscht.', 'delLive'],
    }[s.what];
    inner = `<h2>${title}</h2><p>${text}</p><div class="row"><button class="btn primary" data-act="${go}" data-id="${esc(s.id || '')}" data-mode="${esc(s.mode || '')}">Ja</button><button class="btn" data-act="closeSheet">Abbrechen</button></div>`;
  } else inner = runSheet(s);
  return `<div class="scrim" data-act="scrim"><div class="sheet" role="dialog" aria-modal="true">
    <button class="iconbtn sheet-x" data-act="closeSheet" aria-label="Schließen">${icon.close}</button>${inner}</div></div>`;
}

function signature(sim) {
  const T = sim.t;
  return JSON.stringify([
    sim.started,
    sim.ended,
    S.ex.clock,
    S.ex.mode === 'live' ? [S.ex.events.length, L.online] : 0,
    sim.patients.map((p) => [p.status, p.stateId, p.phase, Object.keys(p.revealed).length, p.triage?.sk, runningOn(p, T).map((i) => i.id + (i.done <= T ? 'a' : T - i.start < 5 ? 'u' : 'r')).join()]),
    sim.helpers.map((h) => h.busy?.ref ?? 0),
    sim.units.map((u) => u.status),
    sim.ils.map((e) => e.t + 60 <= T),
    sim.messages.map((m) => T - m.t < 90),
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

let heard = null; // zuletzt angesagter Stand; Neuzeichnen zwischendurch darf keine Meldung verschlucken
let moving = false; // Beamer wechselt zur Folgeübung

function tick() {
  if (dirty && !pressing && !dragging) doRender();
  if (!S.ex || !LIVE.includes(S.view)) return void (heard = null);
  const sim = simulate(S.ex, simTime(S.ex));
  if (heard?.ex === S.ex) announce(heard.sim, sim);
  heard = { ex: S.ex, sim };
  S.sim = sim;
  if (sim.ended && S.ex.endedAt == null) {
    if (!isLive()) {
      S.ex.endedAt = sim.end;
      persist();
    } else if (L.role === 'trainer') endOnServer();
  }
  if (signature(sim) !== S.sig && !editing() && S.sheet?.type !== 'scan') doRender();
  else updateLive(sim.t);
  if (S.view === 'beamer') {
    const next = S.ex.events.findLast((e) => e.type === 'beam' && e.view === 'next');
    if (!next) tickReplay(app);
    else if (!moving) {
      moving = true;
      openLive(next.to, 'beamer').finally(() => setTimeout(() => (moving = false), 3000));
    }
  }
}

let ending = false;
async function endOnServer() {
  if (ending) return;
  ending = true;
  try {
    await control('end');
  } catch {
    /* nächster Takt versucht es erneut */
  }
  setTimeout(() => (ending = false), 5000);
}

// Töne und Hinweise: fertige Maßnahmen, Fahrzeuge, neue Patienten, Durchsagen.
function announce(prev, sim) {
  const live = isLive();
  const player = !live || L.role === 'player';
  if (!prev.started && sim.started) {
    signal('patient');
    if (player) toast('Die Übung beginnt.', 'accent');
    return;
  }
  if (live && player) {
    const at = (s) => s.people.find((p) => p.pid === L.pid);
    const [a, b] = [at(prev), at(sim)];
    const u = b && sim.units.find((x) => x.id === b.unit);
    if (a && b && a.unit !== b.unit) toast(u ? `Du gehörst jetzt zu ${u.name}.` : 'Du bist keinem Fahrzeug mehr zugeteilt.', 'accent');
    const here = (s) => s.helpers.some((h) => h.pid === L.pid);
    if (a && sim.started && !here(prev) && here(sim)) {
      signal('patient');
      toast('Ihr seid an der Einsatzstelle eingetroffen.', 'accent');
    }
  }
  if (player) {
    const mine = (i) => !live || (i.ev.h || []).some((h) => h.split('~')[0] === L.pid);
    const before = new Set(prev.instances.filter((i) => !i.cancelled && i.done <= prev.t).map((i) => i.id));
    const fresh = sim.instances.filter((i) => !i.cancelled && i.done <= sim.t && i.done > prev.t - 3 && !before.has(i.id) && i.start <= prev.t && mine(i));
    if (fresh.length) {
      signal('done');
      for (const i of fresh.slice(0, 2)) if (S.sel !== i.p || S.tab !== 'pat') toast(`Patient ${i.p}: ${MEASURE[i.m].name} – fertig`);
    }
  }
  for (const u of sim.units) {
    if (prev.units.find((x) => x.id === u.id)?.status === 'anfahrt' && u.status === 'vorort') {
      signal('arrive');
      // Das eigene Fahrzeug ist oben schon gemeldet
      const own = live && player && sim.people.find((p) => p.pid === L.pid)?.unit === u.id;
      if (S.view !== 'beamer' && !own) toast(`${u.name} ist eingetroffen.`, 'accent');
    }
  }
  for (const p of sim.patients) {
    const was = prev.patients.find((x) => x.no === p.no);
    if (p.status === 'wartet' || (was && was.status !== 'wartet')) continue;
    signal('patient');
    if (L.role === 'trainer') toast(S.ex.karten ? `Jetzt Karte ${p.no} auslegen.` : `Patient ${p.no} ist da.`, 'accent');
    else if (S.view !== 'beamer') toast(live && S.ex.karten ? `Neuer Patient gemeldet: Nummer ${p.no}` : `Neuer Patient: Patient ${p.no}`, 'accent');
  }
  if (sim.messages.length > prev.messages.length && L.role !== 'trainer') {
    signal('arrive');
    if (S.view !== 'beamer') toast(sim.messages.at(-1).text, 'accent');
  }
  if (!prev.ended && sim.ended) {
    signal('arrive');
    if (S.view !== 'beamer') toast('Die Übung ist beendet.', 'accent');
  }
}

setInterval(tick, 250);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (LIVE.includes(S.view)) keepAwake(true);
  if (L.code) poll();
  tick();
});
// Training allein: Wird die Seite geschlossen, hält die Uhr an.
window.addEventListener('pagehide', () => pauseSolo());

// ───────────── Navigation ─────────────

function persist() {
  if (!S.ex || isLive()) return;
  saveExercise(S.ex);
  save('current', { id: S.ex.id, mode: S.ex.mode });
}

function go(v) {
  S.view = v;
  S.sheet = null;
  keepAwake(LIVE.includes(v));
  render();
  window.scrollTo(0, 0);
}

function openSolo(ex) {
  S.ex = ex;
  refreshSim();
  Object.assign(S, { sel: null, tab: 'pat', seen: {} });
  persist();
  go('run');
}

function pauseSolo() {
  if (!S.ex || isLive() || S.ex.endedAt != null || S.ex.clock.pausedAt != null) return;
  S.ex.clock.pausedAt = Date.now();
  persist();
}
function resumeSolo() {
  const c = S.ex.clock;
  if (c.pausedAt == null) return;
  c.pausedMs += Date.now() - c.pausedAt;
  c.pausedAt = null;
  persist();
}

// Mit einer Live-Übung verbinden; Rolle und Zugang stammen aus der gemerkten Sitzung.
async function openLive(code, role) {
  const s = sessions().find((x) => x.code === code && x.role === role);
  if (role !== 'beamer' && !s) return false;
  try {
    if (!(await connect({ code, role, token: s?.token, pid: s?.pid, name: s?.name }))) return false;
  } catch (e) {
    if (e.status === 404 && s) forget(code, role);
    toast(e.message);
    return false;
  }
  Object.assign(S, { sel: null, tab: 'pat', seen: {}, move: null, allUnits: false, found: load(`found.${code}`, []) });
  refreshSim();
  if (role === 'beamer') session('beam', code);
  else save('current', { live: code, role });
  go({ player: 'run', trainer: 'lead', beamer: 'beamer' }[role]);
  return true;
}

// Beamer-Fenster merkt sich seine Rolle nur für dieses Fenster.
function session(k, v) {
  try {
    if (v === undefined) return sessionStorage.getItem(`dps.${k}`);
    if (v === null) sessionStorage.removeItem(`dps.${k}`);
    else sessionStorage.setItem(`dps.${k}`, v);
  } catch {
    /* ohne Speicher */
  }
  return null;
}

async function startJoin(raw) {
  const code = String(raw || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (code.length !== 5) return toast('Der Code besteht aus fünf Buchstaben.');
  if (sessions().some((s) => s.code === code && s.role === 'player') && (await openLive(code, 'player'))) return;
  try {
    const r = await peek(code);
    if (r.clock.ended != null) return toast('Diese Übung ist schon beendet.');
    S.join = { code, cfg: r.cfg, events: r.events };
    S.form.join = null;
    go('join');
  } catch (e) {
    toast(e.message);
  }
}

function findPatient(no) {
  refreshSim();
  if (!S.sim?.started) return toast('Die Übung hat noch nicht begonnen.');
  const sp = S.sim.patients.find((p) => p.no === no && p.status !== 'wartet');
  if (!sp) {
    signal('error');
    return toast(`Patient ${no || ''} gibt es hier (noch) nicht.`);
  }
  if (!S.found.includes(no)) {
    S.found.push(no);
    save(`found.${L.code}`, S.found);
  }
  S.tab = 'pat';
  S.sheet = null;
  A.sel({ p: no });
}

// ───────────── Handeln ─────────────

function addAndSave(ev) {
  addEvent(S.ex, ev);
  persist();
  render();
}

function startMeasure(p, m, extra = {}) {
  const { mates, ...fields } = extra;
  const make = (ex, sim) => {
    const chk = canStart(ex, sim, p, m, { unit: extra.u, me: isLive() ? L.pid : null, mates });
    if (!chk.ok) return { error: chk.reason };
    if (chk.needMates) return { error: 'mates' };
    return { type: 'm', p, m, h: chk.helpers, ...fields };
  };
  let ev;
  if (isLive()) ev = act(make);
  else {
    refreshSim();
    ev = make(S.ex, S.sim);
    if (!ev.error) addEvent(S.ex, { ...ev, t: S.sim.t });
    persist();
  }
  if (ev.error === 'mates') return openSheet({ type: 'mates', p, m, extra: fields });
  if (ev.error) {
    signal('error');
    return toast(ev.error);
  }
  S.sheet = null;
  render();
}

function lead(ev, note) {
  const r = act(() => ev);
  if (r.error) return toast(r.error);
  if (note) toast(note);
  render();
}

// Neue Übung mit demselben Szenario; Beamer und Handys werden mitgenommen
async function followUp() {
  const { events, clock, cv, endedAt, offset, ...cfg } = S.debrief.ex;
  const code = await createLive({ ...cfg, created: Date.now() }, load('pin'));
  act(() => ({ type: 'beam', view: 'next', to: code }));
  if (!(await settled())) toast('Beamer und Handys wurden nicht erreicht. Bitte den neuen Code dort eingeben.');
  await openLive(code, 'trainer');
}

async function busy(fn) {
  if (S.busy) return;
  S.busy = true;
  render();
  try {
    await fn();
  } catch (e) {
    if (e.status === 403 && /Leitungscode/.test(e.message)) remove('pin');
    toast(e.message || 'Das hat nicht geklappt.');
  }
  S.busy = false;
  render();
}

const A = {
  go: (d) => go(d.view),
  home: () => {
    pauseSolo();
    if (L.code) disconnect();
    S.ex = S.sim = S.join = null;
    remove('current');
    session('beam', null);
    go('home');
  },
  tab: (d) => {
    if (S.tab === d.tab && S.sel) S.sel = null;
    S.tab = d.tab;
    render();
    window.scrollTo(0, 0);
  },
  sel: (d) => {
    S.sel = d.p ? +d.p : null;
    S.tab = 'pat';
    if (S.sel) S.seen[S.sel] = true;
    render();
    if (window.innerWidth < 920) window.scrollTo(0, 0);
  },
  act: (d) => openSheet({ type: 'act', g: d.g, p: +d.p }),
  abc: (d) => openSheet({ ...S.sheet, f: S.sheet.f === d.f ? '' : d.f }),
  measure: (d) => startMeasure(+d.p, d.m),
  mate: (d) => startMeasure(S.sheet.p, S.sheet.m, { ...S.sheet.extra, mates: [d.id] }),
  triage: (d) => startMeasure(+d.p, 'triage', { sk: d.sk }),
  transport: (d) => startMeasure(+d.p, 'transport', { u: d.u }),
  stop: (d) => {
    const ref = +d.ref;
    const make = (ex, sim) => {
      const i = sim.instances.find((x) => x.id === ref);
      if (!i || i.cancelled || i.end <= sim.t) return { error: 'Schon beendet.' };
      const active = i.def.ongoing && i.done <= sim.t;
      if (!active && sim.t - i.start >= 6) return { error: 'Laufende Maßnahmen werden nicht unterbrochen.' };
      return { type: 'stop', ref };
    };
    if (isLive()) {
      const ev = act(make);
      if (ev.error) toast(ev.error);
      return render();
    }
    refreshSim();
    const ev = make(S.ex, S.sim);
    if (ev.error) return toast(ev.error);
    addAndSave({ ...ev, t: S.sim.t });
  },
  pause: () => {
    if (S.ex.clock.pausedAt != null) resumeSolo();
    else pauseSolo();
    render();
  },
  begin: () => {
    resumeSolo();
    closeSheet();
  },
  mute: () => {
    setMuted(!isMuted());
    save('muted', isMuted());
    render();
  },
  sheet: (d) => openSheet({ type: d.type }),
  closeSheet: () => closeSheet(),
  scrim: (d, el, ev) => {
    if (ev.target === el && S.sheet?.type !== 'briefing') closeSheet();
  },
  step: (d, el) => {
    const i = el.parentElement.querySelector('input');
    i.value = Math.max(+i.min, Math.min(+i.max, (+i.value || 0) + +d.d));
  },
  confirm: (d) => openSheet({ type: 'confirm', what: d.what, id: d.id, mode: d.mode }),
  endSolo: () => {
    refreshSim();
    S.ex.endedAt = Math.max(0, S.sim.t);
    persist();
    A.openDebrief();
  },
  openDebrief: () => {
    refreshSim();
    S.debrief = { ex: S.ex, sim: S.sim };
    go('debrief');
  },
  again: () => {
    const ex = structuredClone(S.debrief.ex);
    const now = Date.now();
    Object.assign(ex, { id: rid(), events: [], seq: 0, endedAt: null, created: now, clock: { start: now, pausedAt: now, pausedMs: 0 } });
    openSolo(ex);
    openSheet({ type: 'briefing' });
  },
  exportJson: () => {
    const { ex } = S.debrief;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(ex, null, 2)], { type: 'application/json' }));
    a.download = `dps-${ex.title.replace(/[^\wäöüÄÖÜß-]+/g, '_')}-${new Date(ex.created).toISOString().slice(0, 10)}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  print: () => window.print(),
  resume: (d) => {
    const ex = loadExercise(d.id, d.mode);
    if (!ex) return toast('Übung nicht gefunden.');
    openSolo(ex);
  },
  deleteEx: (d) => {
    deleteExercise(d.id, d.mode);
    closeSheet();
  },
  library: () => (load('pin') ? go('library') : openSheet({ type: 'pin' })),
  libCase: (d) => openSheet({ type: 'case', html: caseDetailHtml(d.id) }),
  // Einführungsvideo gleich auf der Startseite abspielen, danach wieder das Titelbild zeigen
  film: (d, knopf) => {
    const v = document.getElementById('film');
    const zeigen = (an) => {
      knopf.hidden = an;
      v.controls = an;
    };
    v.onended = () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      zeigen(false);
      v.load();
    };
    v.onerror = () => {
      zeigen(false);
      toast('Das Video lässt sich gerade nicht laden. Es braucht Internet.');
    };
    zeigen(true);
    if (v.error) v.load();
    v.play().catch(() => {});
    v.focus({ preventScroll: true });
  },
  scan: () => {
    openSheet({ type: 'scan' });
    startScan();
  },

  // Live-Übung
  reconnect: (d) => openLive(d.code, d.role),
  forget: (d) => {
    forget(d.code, d.role);
    render();
  },
  rejoin: () => {
    const code = L.code;
    forget(code, 'player');
    disconnect();
    startJoin(code);
  },
  nextLive: (d) => {
    S.lastUnit = S.sim?.people.find((p) => p.pid === L.pid)?.unit || null; // Fahrzeug in die Folgeübung mitnehmen
    disconnect();
    startJoin(d.code);
  },
  leadStep: (d) => {
    const form = app.querySelector('[data-key=lead]');
    if (form) takeForm(form);
    leadForm().step = +d.n;
    go('lead-setup');
  },
  leadLast: () => {
    S.form.lead = { ...leadForm(), ...load('leadLast'), step: 3 };
    go('lead-setup');
  },
  planReset: () => {
    const f = leadForm();
    f.plan = null;
    ensurePlan(f);
    render();
  },
  planAdd: (d) => {
    const plan = leadForm().plan;
    const base = d.type === 'TRUPP' ? 'Trupp' : d.type;
    let n = plan.filter((u) => u.type === d.type).length + 1;
    while (plan.some((u) => u.name === `${base} ${n}`)) n++;
    const free = Array.from({ length: 99 }, (_, i) => `n${i + 1}`).find((id) => !plan.some((u) => u.id === id));
    const late = plan.find((u) => u.when !== 'start')?.when || 'ils';
    plan.push({ id: free, name: `${base} ${n}`, type: d.type, when: d.type === 'TRUPP' ? 'start' : late, min: d.type === 'TRUPP' ? 0 : 5, seats: TYPES[d.type].seats, transport: TYPES[d.type].transport });
    render();
    document.getElementById(`u.name.${free}`)?.scrollIntoView({ block: 'center' });
  },
  planDel: (d) => {
    const f = leadForm();
    f.plan = f.plan.filter((u) => u.id !== d.id);
    render();
  },
  seat: (d) => {
    const u = leadForm().plan.find((x) => x.id === d.id);
    u.seats = Math.max(0, Math.min(MAX_SEATS, u.seats + +d.d));
    render();
  },
  pick: (d) => {
    S.move = S.move === d.pid ? null : d.pid;
    render();
  },
  assign: (d) => assign(S.move, d.u),
  signOff: (d) => {
    S.move = null;
    lead({ type: 'assign', pid: d.pid, u: OFF }, 'Person abgemeldet.');
  },
  autoAssign: () => {
    for (const a of autoAssign(S.sim.people, S.sim.units)) act(() => ({ type: 'assign', pid: a.pid, u: a.unit }));
    S.move = null;
    render();
  },
  showUnits: () => {
    S.allUnits = true;
    render();
  },
  ctl: async (d) => {
    try {
      await control(d.op);
      render();
      return true;
    } catch (e) {
      toast(e.message);
      return false;
    }
  },
  endLive: async () => {
    closeSheet();
    if (await A.ctl({ op: 'end' })) A.tab({ tab: 'beamer' });
  },
  delLive: async () => {
    if (!(await A.ctl({ op: 'delete' }))) return closeSheet();
    A.home();
    toast('Übung gelöscht.');
  },
  againLive: () => (load('pin') ? busy(followUp) : openSheet({ type: 'pin', again: true })),
  leadPat: (d) => openSheet({ type: 'leadPat', p: +d.p }),
  setState: (d) => {
    lead({ type: 'set', p: +d.p, to: d.to }, `Patient ${d.p} geändert.`);
    closeSheet();
  },
  sendUnit: (d) => lead({ type: 'unit', u: d.u }),
  msgQuick: (d) => lead({ type: 'msg', text: d.text }, 'Durchsage gesendet.'),
  beam: (d) => lead({ type: 'beam', view: d.v, ...(d.p ? { p: +d.p } : {}) }),
  shareJoin: async () => {
    try {
      await navigator.share({ title: S.ex.title, text: `Übung ${L.code}`, url: joinUrl(L.code) });
    } catch {
      /* abgebrochen */
    }
  },
  fullscreen: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {})),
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

// ───────────── Formulare ─────────────

function assign(pid, u) {
  S.move = null;
  if (!pid) return render();
  lead({ type: 'assign', pid, u });
}

function takeForm(form) {
  const f = (S.form[form.dataset.key] ||= {});
  for (const [k, v] of new FormData(form).entries()) if (k !== 'pin') f[k] = v;
}

const clamp = (v, lo, hi, d) => Math.max(lo, Math.min(hi, Math.round(+v) || d));

const F = {
  code: (fd) => startJoin(fd.get('code')),
  beamer: (fd) => openLive(String(fd.get('code')).toUpperCase().trim(), 'beamer'),
  find: (fd, form) => {
    form.reset();
    document.activeElement?.blur();
    findPatient(+fd.get('no'));
  },
  startSolo: () => {
    const f = soloForm();
    const o = { mode: 'solo', level: f.level, phaseMin: +f.phase };
    if (f.scenario === 'zufall') {
      const n = clamp(f.count, 2, 30, 6);
      Object.assign(o, randomSetup(n, f.kontext), { helpers: f.helpers === 'auto' ? Math.max(2, Math.ceil(n / 4)) : +f.helpers });
    } else {
      o.scenarioId = f.scenario;
      if (f.helpers !== 'auto') o.helpers = +f.helpers;
    }
    const ex = createExercise(o);
    ex.clock.pausedAt = ex.clock.start; // Die Uhr läuft erst nach der Lagebeschreibung
    openSolo(ex);
    openSheet({ type: 'briefing' });
  },
  leadNext: (fd) => {
    const f = leadForm();
    f.people = clamp(f.people, 1, 80, 8);
    f.count = clamp(f.count, 2, 30, 10);
    if (f.step < 4) {
      ensurePlan(f);
      f.step++;
      return go('lead-setup');
    }
    busy(async () => {
      const o = {
        mode: 'live',
        startAt: null,
        level: f.level,
        phaseMin: +f.phase,
        hands: +f.hands,
        karten: f.karten === 'ja',
        wahl: f.wahl,
      };
      if (f.scenario === 'zufall') Object.assign(o, randomSetup(clamp(f.count, 2, 30, 10), f.kontext));
      else o.scenarioId = f.scenario;
      Object.assign(o, { units: planToUnits(ensurePlan(f), +f.phase), kits: [] });
      if (f.title?.trim()) o.title = f.title.trim();
      const pin = load('pin') || String(fd.get('pin') || '').trim();
      const { events, clock, ...cfg } = createExercise(o);
      cfg.lage = lageOf(f).trim();
      const code = await createLive(cfg, pin);
      save('pin', pin);
      save('leadLast', { ...f, step: 1 });
      S.form.lead = null;
      await openLive(code, 'trainer');
    });
  },
  join: () =>
    busy(async () => {
      const f = S.form.join;
      const same = S.join.cfg.units?.some((u) => u.id === S.lastUnit && u.seats);
      await joinLive(S.join.code, { ...f, unit: f.unit || (same ? S.lastUnit : ''), title: S.join.cfg.title });
      S.lastUnit = null;
      save('name', f.name);
      save('level', f.level);
      unlockAudio();
      await openLive(S.join.code, 'player');
    }),
  pin: (fd) =>
    busy(async () => {
      const pin = String(fd.get('pin')).trim();
      await checkPin(pin);
      save('pin', pin);
      if (!S.sheet?.again) return go('library');
      S.sheet = null;
      await followUp();
    }),
  msg: (fd, form) => {
    lead({ type: 'msg', text: String(fd.get('text')).trim() }, 'Durchsage gesendet.');
    clearForm(form);
  },
  note: (fd, form) => {
    lead({ type: 'note', text: String(fd.get('text')).trim() });
    clearForm(form);
  },
  addPatient: (fd) => lead({ type: 'patient', caseId: String(fd.get('caseId')) }),
  ils: (fd) => {
    const ev = {};
    if (S.ex.ils === 'pool') {
      ev.req = {};
      for (const k of ['RTW', 'NEF', 'KTW']) if (+fd.get(k) > 0) ev.req[k] = clamp(fd.get(k), 0, 9, 0);
      if (!Object.keys(ev.req).length) return toast('Bitte mindestens ein Fahrzeug anfordern.');
    } else {
      ev.counts = {};
      for (const k of ['I', 'II', 'III', 'ex']) ev.counts[k] = clamp(fd.get(k), 0, 99, 0);
    }
    const make = (ex, sim) => {
      const chk = canIls(ex, sim, isLive() ? L.pid : null);
      return chk.ok ? { type: 'ils', h: chk.helpers, ...ev } : { error: chk.reason };
    };
    S.sheet = null;
    if (isLive()) {
      const r = act(make);
      if (r.error) return toast(r.error);
      return render();
    }
    refreshSim();
    const r = make(S.ex, S.sim);
    if (r.error) return toast(r.error);
    addAndSave({ ...r, t: S.sim.t });
  },
};

function clearForm(form) {
  document.activeElement?.blur();
  const id = form.querySelector('input')?.id;
  const el = id && document.getElementById(id);
  if (el) el.value = '';
}

// ───────────── QR-Scanner ─────────────

let stream = null;
let scanTimer = null;
async function startScan() {
  const say = (t) => {
    const el = document.getElementById('scanmsg');
    if (el) el.textContent = t;
  };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const video = document.getElementById('scanvideo');
    if (!video) return stopScan();
    video.srcObject = stream;
    await video.play();
    const detect = await detector();
    say(S.view === 'home' ? 'QR-Code vom Beamer ins Bild halten.' : 'Karte ins Bild halten.');
    let working = false;
    scanTimer = setInterval(async () => {
      if (working || !video.videoWidth) return;
      working = true;
      const text = await detect(video).catch(() => null);
      working = false;
      if (!text || !scanTimer) return;
      closeSheet();
      openLink(text);
    }, 250);
  } catch {
    say(`Die Kamera ist nicht verfügbar. Bitte ${S.view === 'home' ? 'den Code' : 'die Nummer der Karte'} eintippen.`);
  }
}

// Eingebaute Erkennung, sonst jsQR (iPhone, ältere Browser)
async function detector() {
  if ('BarcodeDetector' in window) {
    try {
      const det = new window.BarcodeDetector({ formats: ['qr_code'] });
      await det.detect(document.createElement('canvas')).catch(() => {});
      return async (video) => (await det.detect(video))[0]?.rawValue;
    } catch {
      /* weiter mit jsQR */
    }
  }
  const { default: jsQR } = await import('./vendor/jsqr.js');
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d', { willReadFrequently: true });
  return async (video) => {
    const k = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * k);
    canvas.height = Math.round(video.videoHeight * k);
    g.drawImage(video, 0, 0, canvas.width, canvas.height);
    const img = g.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data;
  };
}
function stopScan() {
  clearInterval(scanTimer);
  scanTimer = null;
  if (stream) for (const t of stream.getTracks()) t.stop();
  stream = null;
}

// Inhalte von QR-Codes und Adressen: #k=CODE mitmachen, #b=CODE Beamer, #p=NR Patientenkarte
function openLink(text) {
  const m = String(text).match(/#([kbp])=([A-Za-z0-9]+)/);
  if (!m) {
    toast('Dieser QR-Code gehört nicht zu dieser App.');
    return false;
  }
  if (m[1] === 'k') startJoin(m[2]);
  else if (m[1] === 'b') openLive(m[2].toUpperCase(), 'beamer');
  else if (L.role === 'player') findPatient(+m[2]);
  else openCardFresh(+m[2]);
  return true;
}

// Karte mit der Kamera-App gescannt: zuerst wieder mit der letzten Übung verbinden
async function openCardFresh(no) {
  const s = sessions().find((x) => x.role === 'player' && Date.now() - x.at < 12 * 3600e3);
  if (s && (await openLive(s.code, 'player'))) return findPatient(no);
  toast('Bitte zuerst mit dem Code der Übung mitmachen.');
  go('home');
}

// ───────────── Ereignisse ─────────────

app.addEventListener('pointerdown', () => (pressing = true));
for (const e of ['pointerup', 'pointercancel']) window.addEventListener(e, () => setTimeout(() => (pressing = false), 60));

app.addEventListener('click', (ev) => {
  pressing = false;
  unlockAudio();
  const el = ev.target.closest('[data-act]');
  if (!el || !app.contains(el) || el.disabled) return;
  A[el.dataset.act]?.(el.dataset, el, ev);
});

app.addEventListener('submit', (ev) => {
  const form = ev.target.closest('[data-form]');
  if (!form) return;
  ev.preventDefault();
  pressing = false;
  const fd = new FormData(form);
  if (form.dataset.key) takeForm(form);
  F[form.dataset.form]?.(fd, form);
});

app.addEventListener('change', (ev) => {
  const el = ev.target;
  const kind = el.dataset.change;
  if (kind === 'form') {
    const key = el.closest('[data-key]')?.dataset.key;
    if (!key) return;
    (S.form[key] ||= {})[el.name] = el.value;
    if (key === 'lead' && ['scenario', 'kontext'].includes(el.name)) Object.assign(S.form.lead, { title: '', lage: null });
    if (['scenario', 'kontext', 'karten', 'phase', 'wahl'].includes(el.name)) render();
  } else if (kind === 'unit') {
    const u = leadForm().plan?.find((x) => x.id === el.dataset.id);
    if (!u) return;
    if (el.dataset.k === 'min') u.min = clamp(el.value, 0, 180, 0);
    else if (el.dataset.k === 'name') u.name = el.value.trim().slice(0, 30) || u.name;
    else {
      u.when = el.value;
      if (u.when !== 'start' && !u.min) u.min = 5;
    }
    render();
  } else if (kind === 'lib') {
    (S.form.lib ||= { sk: 'alle', kontext: 'alle', quelle: 'alle' })[el.name] = el.value;
    render();
  } else if (kind === 'cards') {
    S.cards = clamp(el.value, 1, 60, 16);
    el.blur();
    render();
  }
});

// Personen mit der Maus auf Fahrzeuge ziehen (am Tablet und Handy: antippen)
app.addEventListener('dragstart', (ev) => {
  const el = ev.target.closest?.('[data-pid]');
  if (!el) return;
  dragging = true;
  S.move = el.dataset.pid;
  ev.dataTransfer.setData('text/plain', el.dataset.pid);
  ev.dataTransfer.effectAllowed = 'move';
});
app.addEventListener('dragover', (ev) => {
  const lane = dragging && ev.target.closest?.('[data-lane]');
  for (const x of app.querySelectorAll('.lane.over')) if (x !== lane) x.classList.remove('over');
  if (!lane) return;
  ev.preventDefault();
  lane.classList.add('over');
});
app.addEventListener('drop', (ev) => {
  const lane = ev.target.closest?.('[data-lane]');
  if (!dragging || !lane) return;
  ev.preventDefault();
  dragging = pressing = false;
  assign(S.move, lane.dataset.lane);
});
app.addEventListener('dragend', () => {
  dragging = pressing = false;
  S.move = null;
  render();
});

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && S.sheet && S.sheet.type !== 'briefing') closeSheet();
});

// ───────────── Start ─────────────

async function boot() {
  setMuted(!!load('muted', false));
  const h = location.hash;
  if (/#[kbp]=/.test(h)) {
    history.replaceState(null, '', location.pathname + location.search);
    render();
    if (openLink(h)) return;
  }
  const beam = session('beam');
  if (beam && (await openLive(beam, 'beamer'))) return;
  const cur = load('current');
  if (cur?.live) {
    render();
    const s = sessions().find((x) => x.code === cur.live && x.role === cur.role);
    if (s && Date.now() - s.at < 12 * 3600e3 && (await openLive(cur.live, cur.role))) return;
  } else if (cur) {
    const ex = loadExercise(cur.id, cur.mode);
    if (ex && ex.v === 2 && ex.endedAt == null && simTime(ex) < exerciseEnd(ex)) return openSolo(ex);
  }
  render();
}

window.addEventListener('hashchange', () => {
  const h = location.hash;
  if (!/#[kbp]=/.test(h)) return;
  history.replaceState(null, '', location.pathname + location.search);
  openLink(h);
});

boot();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
