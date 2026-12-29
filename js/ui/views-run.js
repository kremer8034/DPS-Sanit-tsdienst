// Übungsansicht für das Training auf einem Gerät und für Teilnehmende der Live-Übung.
import { S } from './state.js';
import { esc, speech, fmt, fmtLeft, fmtDur, skTag, icon } from './h.js';
import { MEASURES, MEASURE, ABCDE, FINDINGS, formatFinding, ITEMS, SK, levelRank } from '../data/measures.js';
import { UNIT_TYPES } from '../data/scenarios.js';
import { canStart, canIls, runningOn, ILS_DUR, PHASES } from '../engine.js';
import { L, isPending } from '../live.js';
import { isMuted } from '../sound.js';
import { etaText } from './teams.js';
import { feed } from './timeline.js';

export const isLive = () => S.ex?.mode === 'live';
const me = () => (isLive() ? L.pid : null);

export function helperName(sim, id) {
  return sim.helpers.find((h) => h.id === id)?.name || '';
}
export function cd(until, cls = '') {
  return `<span class="cd ${cls}" data-until="${until}">${fmtLeft(until - S.sim.t)}</span>`;
}
export function since(from) {
  return `<span class="cd" data-since="${from}">${fmt(S.sim.t - from)}</span>`;
}

export function topbar({ title, sub, left = '', right = '' }) {
  return `<header class="topbar"><div class="topbar-in">
    ${left}
    <div class="grow"><div class="title">${esc(title)}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>
    ${right}
  </div></header>${isLive() && !L.online ? '<div class="offline" role="status">Keine Verbindung – die Übung läuft auf dem Gerät weiter, Handlungen werden nachgereicht.</div>' : ''}`;
}
export const clockHtml = (sim) => `<span class="clock" data-clock>${fmt(Math.max(0, sim.t))}</span>`;
export const backBtn = (act = 'home', label = 'Zurück') => `<button class="iconbtn" data-act="${act}" aria-label="${label}">${icon.back}</button>`;

export function viewRun() {
  const { ex, sim } = S;
  const live = isLive();
  if (live && !mePerson(sim)) return signedOff(ex);
  if (live && !sim.started) return lobby(ex, sim);
  if (live && !sim.ended && !sim.helpers.some((h) => h.pid === L.pid)) return onTheWay(ex, sim);
  const paused = ex.clock.pausedAt != null;
  const visible = visiblePatients(ex, sim);
  const sp = S.tab === 'pat' ? visible.find((p) => p.no === S.sel) : null;
  const right = `
    ${clockHtml(sim)}
    ${!live && !sim.ended ? `<button class="iconbtn" data-act="pause" aria-label="${paused ? 'Fortsetzen' : 'Pause'}">${paused ? icon.play : icon.pause}</button>` : ''}
    <button class="iconbtn" data-act="sheet" data-type="menu" aria-label="Menü">${icon.menu}</button>`;
  const left = sp ? `<button class="iconbtn only-narrow" data-act="sel" data-p="" aria-label="Alle Patienten">${icon.back}</button>` : '';
  const sub = live ? esc([L.name, ex.title].filter(Boolean).join(' · ')) : esc(ex.title);
  let content;
  if (S.tab === 'ils') content = unitsTab(ex, sim);
  else if (S.tab === 'mat') content = materialTab(sim);
  else if (S.tab === 'lage') content = lageTab(ex, sim);
  else
    content = `<div class="run split ${sp ? 'has-sel' : ''}">
      <div class="list">${patientList(ex, sim, visible)}</div>
      <div class="detail">${sp ? patientDetail(ex, sim, sp) : `<div class="panel muted">Patient auswählen.</div>`}</div>
    </div>`;
  const msg = sim.messages.at(-1);
  return `${topbar({ title: sp ? `Patient ${sp.no}` : ex.title, sub: sp ? sub : live ? esc(L.name || '') : 'Training', left, right })}
  <main class="wrap runwrap ${sp ? 'has-sel' : ''}"><div class="stack">
    ${sim.ended ? endedBanner(live) : paused ? pausedBanner(live) : ''}
    ${msg && sim.t - msg.t < 90 ? `<div class="banner"><span class="label">Durchsage der Übungsleitung</span><b>${esc(msg.text)}</b></div>` : ''}
    ${live ? myStrip(sim) : helperStrip(sim)}
    ${content}
  </div></main>
  ${navBar(sim, visible)}`;
}

// Live mit Karten: Man sieht nur Patienten, zu denen man schon gegangen ist.
export function visiblePatients(ex, sim) {
  const here = sim.patients.filter((p) => p.status !== 'wartet');
  return isLive() && ex.karten ? here.filter((p) => S.found.includes(p.no)) : here;
}

function navBar(sim, visible) {
  const waiting = sim.units.filter((u) => u.free).length;
  const items = [
    ['pat', icon.people, 'Patienten', visible.length || ''],
    ['ils', icon.radio, 'Funk', waiting || ''],
    ['mat', icon.box, 'Material', ''],
    ['lage', icon.info, 'Lage', ''],
  ];
  return `<nav class="botnav" aria-label="Bereiche">${items
    .map(([id, ic, label, n]) => `<button data-act="tab" data-tab="${id}" aria-current="${S.tab === id ? 'page' : 'false'}">${ic}<span>${label}${n ? ` <b class="cnt">${n}</b>` : ''}</span></button>`)
    .join('')}</nav>`;
}

export const mePerson = (sim) => sim.people.find((p) => p.pid === L.pid);
const mates = (sim, p) => sim.people.filter((x) => x.pid !== p.pid && x.unit && x.unit === p.unit).map((x) => x.name);

// Mein Fahrzeug, meine Kolleg:innen, wann wir da sind
function myVehicle(ex, sim) {
  const p = mePerson(sim);
  if (!ex.units.some((u) => u.seats)) return '';
  const u = p && sim.units.find((x) => x.id === p.unit);
  if (!u) return `<section class="panel stack"><span class="label">Dein Fahrzeug</span><p>Noch nicht eingeteilt. Die Übungsleitung ordnet dich gleich einem Fahrzeug zu.</p></section>`;
  const ms = mates(sim, p);
  return `<section class="panel stack"><span class="label">Dein Fahrzeug</span><h2>${esc(u.name)}</h2><p>${ms.length ? `Mit ${ms.map(esc).join(', ')}` : 'Bisher ohne Kolleg:innen'}</p><p class="muted">${etaText(u, sim)}</p></section>`;
}

function signedOff(ex) {
  return `${topbar({ title: ex.title, sub: esc(L.name || '') })}
  <main class="wrap narrow stack-lg"><section class="panel stack center"><h2>Du bist abgemeldet.</h2><p class="muted">Die Übungsleitung hat dich aus der Übung genommen, zum Beispiel weil du doppelt angemeldet warst.</p><button class="btn primary big" data-act="rejoin">Neu anmelden</button><button class="btn ghost" data-act="home">Zur Startseite</button></section></main>`;
}

// Besatzung wartet, bis ihr Fahrzeug eintrifft
function onTheWay(ex, sim) {
  const p = mePerson(sim);
  const u = p && sim.units.find((x) => x.id === p.unit);
  const radio = feed(sim, { verdeckt: true }).slice(-5).reverse();
  const moving = u?.alarmT != null;
  return `${topbar({ title: u?.name || ex.title, sub: esc(L.name || ''), right: `${clockHtml(sim)}<button class="iconbtn" data-act="sheet" data-type="menu" aria-label="Menü">${icon.menu}</button>` })}
  <main class="wrap narrow stack-lg">
    ${ex.clock.pausedAt != null ? pausedBanner(true) : ''}
    <section class="panel stack center">${
      moving
        ? `<span class="label">Ihr seid auf Anfahrt – Eintreffen in</span><div class="countdown-big" data-until="${u.arriveT}">${fmtLeft(u.arriveT - sim.t)}</div>`
        : `<span class="label">Bereitschaft</span><h2>Ihr seid noch nicht alarmiert.</h2><p class="muted">${u?.trigger === 'pool' ? 'Euer Fahrzeug kommt, sobald die Kräfte vor Ort es nachfordern.' : 'Euer Fahrzeug wird alarmiert, sobald die erste Lagemeldung bei der Leitstelle eingeht.'}</p>`
    }</section>
    ${myVehicle(ex, sim)}
    <section class="panel stack"><span class="label">Im Funk mitgehört</span>${radio.length ? `<div class="log">${radio.map((x) => `<div class="li"><span class="t">${fmt(x.t)}</span><span>${esc(x.text)}</span></div>`).join('')}</div>` : '<p class="muted">Noch keine Meldungen.</p>'}</section>
    <section class="panel stack"><span class="label">Nutzt die Zeit</span><ul class="steps"><li>Wer übernimmt die Führung im Fahrzeug?</li><li>Wer meldet sich nach dem Eintreffen bei wem?</li><li>Wer nimmt welches Material mit?</li></ul></section>
  </main>`;
}

function lobby(ex, sim) {
  const counting = ex.clock.start != null;
  const n = sim.people.length;
  return `${topbar({ title: ex.title, sub: esc(L.name || ''), right: `<button class="iconbtn" data-act="sheet" data-type="menu" aria-label="Menü">${icon.menu}</button>` })}
  <main class="wrap narrow stack-lg">
    <section class="panel stack center">
      ${counting ? `<span class="label">Es geht los in</span><div class="countdown-big" data-until="0">${fmtLeft(-sim.t)}</div>` : `<span class="okmark">${icon.check}</span><h2>Du bist dabei, ${esc(L.name || '')}.</h2><p class="muted">Die Übungsleitung startet gleich. ${n === 1 ? 'Bisher bist du allein.' : `${n} Personen sind angemeldet.`}</p>`}
    </section>
    ${myVehicle(ex, sim)}
    ${ex.lage ? `<section class="panel stack"><span class="label">Eure Lage</span><p class="lead">${esc(ex.lage)}</p></section>` : ''}
    <section class="panel stack"><span class="label">So geht’s</span>${howTo(ex)}</section>
  </main>`;
}

export function howTo(ex) {
  const live = ex?.mode === 'live';
  return `<ol class="steps">
    <li>${live && ex.karten ? '<b>Geh zu einer Patientenkarte</b> und scanne sie oder tippe ihre Nummer ein.' : '<b>Tippe einen Patienten an.</b> Du siehst, was man vor Ort sehen würde.'}</li>
    <li><b>Wähle unten:</b> Untersuchen, Behandeln, Sichten oder Übergeben. Messwerte siehst du erst, wenn du gemessen hast.</li>
    <li><b>Jede Maßnahme dauert.</b> ${live ? 'So lange bist du gebunden und kannst nichts anderes tun.' : 'So lange ist eine Helfer:in gebunden.'}</li>
    <li><b>Unter „Funk“</b> gebt ihr die Lagemeldung ab. Ohne sie kommt keine Verstärkung.</li>
  </ol>`;
}

function pausedBanner(live) {
  return live
    ? `<div class="banner"><b>Die Übung ist unterbrochen.</b><p>Bitte warten, die Übungsleitung macht gleich weiter.</p></div>`
    : `<div class="banner"><b>Pause.</b><button class="btn primary" data-act="pause">${icon.play} Weiter</button></div>`;
}
function endedBanner(live) {
  const next = live && [...S.ex.events].reverse().find((e) => e.type === 'beam' && e.view === 'next');
  if (next) return `<div class="banner"><b>Es geht weiter mit einer neuen Übung.</b><button class="btn primary big" data-act="nextLive" data-code="${esc(next.to)}">Mitmachen</button></div>`;
  return live
    ? `<div class="banner"><b>Die Übung ist beendet.</b><p>Weiter geht es mit der Nachbesprechung. Unten kannst du deine Patienten noch ansehen.</p></div>`
    : `<div class="banner"><b>Die Übung ist beendet.</b><button class="btn primary" data-act="openDebrief">Auswertung ansehen</button></div>`;
}

function busyText(h) {
  return h.busy.m === 'ils' ? 'Funkspruch ILS' : `P${h.busy.p} · ${shortName(h.busy.m)}`;
}

function helperStrip(sim) {
  return `<div class="helpers" aria-label="Helfer:innen">${sim.helpers
    .map((h) => {
      if (!h.busy) return `<div class="helper"><b>${esc(h.name)}</b><span class="muted">frei</span></div>`;
      const t = isFinite(h.busy.to) ? cd(h.busy.to) : `läuft ${since(h.busy.from)}`;
      return `<button class="helper busy" ${h.busy.p ? `data-act="sel" data-p="${h.busy.p}"` : ''}><b>${esc(h.name)}</b><span>${esc(busyText(h))}</span><span>${t}</span></button>`;
    })
    .join('')}</div>`;
}

// Live: nur ich selbst, groß und eindeutig
function myStrip(sim) {
  const mine = sim.helpers.filter((h) => h.pid === L.pid);
  return `<div class="mine">${mine
    .map((h) => {
      const label = mine.length > 1 ? `Helfer:in ${h.slot + 1}: ` : 'Du bist ';
      if (!h.busy) return `<div class="me free"><span class="dot ok"></span><b>${label}frei</b></div>`;
      const open = !isFinite(h.busy.to);
      return `<div class="me busy"><div class="grow"><b>${mine.length > 1 ? label : 'Du bist gebunden: '}${esc(busyText(h))}</b><div class="small">${open ? `läuft seit ${since(h.busy.from)}` : `noch ${cd(h.busy.to)}`}</div></div>
        ${open && !isPending(h.busy.ref) ? `<button class="btn sm" data-act="stop" data-ref="${h.busy.ref}">Beenden</button>` : ''}</div>`;
    })
    .join('')}</div>`;
}

function patientList(ex, sim, visible) {
  const T = sim.t;
  const cards = visible
    .map((sp) => {
      const tri = sp.triage?.sk;
      const run = runningOn(sp, T);
      const status = sp.status === 'transportiert' ? `<span class="tag plain">abtransportiert</span>` : '';
      return `<button class="pcard sk ${tri ? `sk-${tri}` : ''} ${S.sel === sp.no ? 'sel' : ''} ${sp.status === 'transportiert' ? 'gone' : ''}" data-act="sel" data-p="${sp.no}">
        <span class="stripe"></span>
        <span class="body">
          <span class="spread"><span class="row"><span class="no">Patient ${sp.no}</span>${S.seen[sp.no] ? '' : '<span class="newdot" title="neu"></span>'}</span>${status || skTag(tri)}</span>
          <span class="bild">${esc(sp.findings.bild)}</span>
          ${run.length ? `<span class="mini">${run.map((i) => `<span class="run-chip ${i.done <= T ? 'on' : ''}">${esc(shortName(i.m))} ${i.done > T ? cd(i.done) : ''}</span>`).join('')}</span>` : ''}
        </span>
      </button>`;
    })
    .join('');
  const finder =
    isLive() && ex.karten && !sim.ended
      ? `<section class="finder">
        <button class="btn primary block big" data-act="scan">${icon.qr} Patientenkarte scannen</button>
        <form class="row nowrap" data-form="find"><input id="findno" type="number" name="no" min="1" max="99" inputmode="numeric" placeholder="oder Nummer eintippen" aria-label="Nummer der Patientenkarte"><button class="btn" type="submit">Öffnen</button></form>
      </section>`
      : '';
  const pending = sim.patients.length - sim.patients.filter((p) => p.status !== 'wartet').length;
  const hint = isLive() && ex.karten ? (visible.length ? '' : '<p class="muted center">Hier erscheinen die Patienten, bei denen du warst.</p>') : pending ? `<p class="muted small">Weitere Patienten können im Verlauf eintreffen.</p>` : '';
  return `<div class="plist">${finder}${cards}${hint}</div>`;
}

const SHORT = { erstcheck: '1. Minute', eigenschutz: 'Gefahr beseitigt', hws: 'HWS von Hand', rueckatmung: 'Rückatmung', beinhoch: 'Bein/Arm hoch', beintief: 'Bein/Arm tief', kompression: 'Abdrücken', hlw: 'HLW', o2: 'O₂', aed: 'AED', beatmung: 'Beatmung', mstart: 'mSTaRT', triage: 'Sichtung', transport: 'Übergabe', wundversorgung: 'Wundverband', eigenmed: 'Eigenmedikation', betreuung: 'Betreuung' };
export const shortName = (m) => SHORT[m] || MEASURE[m]?.name.split(/[ ,]\(|, /)[0] || m;

// ───────────── Patientenkarte ─────────────

function patientDetail(ex, sim, sp) {
  const T = sim.t;
  const tri = sp.triage?.sk;
  const f = sp.findings;
  const phase = sp.status === 'aktiv' && !sim.ended && !sp.finished ? `Phase ${sp.phase} von ${PHASES} · noch ${cd(sp.phaseEnd)}` : '';
  const can = sp.status !== 'transportiert' && !sim.ended;
  return `<article class="pat" aria-label="Patient ${sp.no}">
    <section class="pat-head">
      <div class="band sk ${tri ? `sk-${tri}` : 'none'}">
        <h2>Patient ${sp.no}</h2>
        <span class="small strong">${tri ? `${esc(SK[tri].name)} · ${esc(SK[tri].color)}` : 'nicht gesichtet'}</span>
      </div>
      <div class="scene">
        ${phase ? `<span class="label">${phase}</span>` : ''}
        <p class="bild">${esc(f.bild)}</p>
        ${speech(f.aeusserung)}
        ${sp.visible.length ? `<div class="mini"><span class="muted small">Versorgt mit:</span>${sp.visible.map((v) => `<span class="run-chip on">${esc(v)}</span>`).join('')}</div>` : ''}
        ${sp.status === 'transportiert' ? `<div class="notice">Übergeben an ${esc(sim.units.find((u) => u.id === sp.transport?.ev.u)?.name || 'Rettungsmittel')} bei ${fmt(sp.leftT)}.</div>` : ''}
      </div>
    </section>
    ${runningBlock(sim, sp)}
    ${findingsBlock(sp)}
    ${historyBlock(sim, sp, T)}
    ${can ? actBar(sp) : ''}
  </article>`;
}

function actBar(sp) {
  const b = (g, ic, label) => `<button data-act="act" data-g="${g}" data-p="${sp.no}">${ic}<span>${label}</span></button>`;
  return `<div class="actbar" role="toolbar" aria-label="Maßnahmen für Patient ${sp.no}">
    ${b('diag', icon.search, 'Untersuchen')}${b('treat', icon.hand, 'Behandeln')}${b('sicht', icon.tag, 'Sichten')}${b('trans', icon.van, 'Übergeben')}
  </div>`;
}

export function runningBlock(sim, sp, { control = true } = {}) {
  const T = sim.t;
  const run = runningOn(sp, T);
  if (!run.length) return '';
  const items = run
    .map((i) => {
      const who = (i.ev.h || []).map((h) => helperName(sim, h)).filter(Boolean).join(', ');
      const active = i.done <= T;
      const extra = i.m === 'triage' ? ` → ${SK[i.ev.sk].name}` : i.m === 'transport' && i.ev.u ? ` → ${esc(sim.units.find((u) => u.id === i.ev.u)?.name || '')}` : '';
      const mayStop = control && !isPending(i.id) && (active || T - i.start < 5);
      return `<div class="runitem ${active ? 'on' : ''}">
        <div class="grow"><b>${esc(MEASURE[i.m].name)}</b>${extra}<div class="muted small">${active ? 'läuft seit ' + since(i.done) : 'in Arbeit'}${who ? ` · ${esc(who)}` : ''}</div></div>
        ${active ? '' : cd(i.done)}
        ${mayStop ? `<button class="btn sm ${active ? '' : 'ghost'}" data-act="stop" data-ref="${i.id}">${active ? 'Beenden' : 'Rückgängig'}</button>` : ''}
      </div>`;
    })
    .join('');
  return `<section class="stack"><span class="label">Laufende Maßnahmen</span><div class="running">${items}</div></section>`;
}

function mstartList(m, t) {
  const yn = (b) => (b ? '<span class="yes">ja</span>' : 'nein');
  return `<div class="mstart"><div class="spread"><b>Vorsichtung mSTaRT</b><span class="age small muted">vor ${since(t)}</span></div>
    <ol>
      <li>Gehfähig: ${yn(m.gehfaehig)}</li>
      <li>Spritzende / starke Blutung: ${yn(m.blutung)}</li>
      <li>Atmung vorhanden: ${yn(m.atmung)}</li>
      <li>Atemfrequenz über 30/min: ${yn(m.af30)}</li>
      <li>Radialispuls tastbar: ${yn(m.radialis)}</li>
      <li>Befolgt Aufforderungen: ${yn(m.befehle)}</li>
    </ol></div>`;
}

function findingsBlock(sp) {
  const r = sp.revealed;
  const parts = [];
  if (r.mstart) parts.push(mstartList(r.mstart.v, r.mstart.t));
  for (const def of FINDINGS) {
    const x = r[def.k];
    if (!x) continue;
    parts.push(`<div class="finding ${def.long ? 'long' : ''}"><span class="label">${esc(def.label)}</span><span class="v">${esc(formatFinding(def.k, x.v))}</span><span class="age">vor ${since(x.t)}</span></div>`);
  }
  if (!parts.length) return `<section class="stack"><span class="label">Befunde</span><p class="muted small">Noch nichts gemessen. Tippe unten auf „Untersuchen“ oder „Sichten“.</p></section>`;
  return `<section class="stack"><span class="label">Befunde – Stand der letzten Messung</span><div class="findings">${parts.join('')}</div></section>`;
}

function historyBlock(sim, sp, T) {
  const items = sp.measures
    .filter((i) => i.cancelled || i.done <= T)
    .sort((a, b) => a.start - b.start)
    .map((i) => `<div class="li ${i.cancelled ? 'x' : ''}"><span class="t">${fmt(i.start - sp.arrival)}</span><span>${esc(MEASURE[i.m].name)}${i.m === 'triage' ? ` → ${SK[i.ev.sk].color}` : ''}</span></div>`)
    .join('');
  if (!items) return '';
  return `<details class="more"><summary>Bisherige Maßnahmen</summary><div class="log">${items}</div></details>`;
}

// ───────────── Funk, Material, Lage ─────────────

const UNIT_STATUS = { bereit: 'nicht alarmiert', anfahrt: 'auf Anfahrt', vorort: 'vor Ort', beladen: 'übernimmt Patient', abtransport: 'abgefahren' };

export function unitRows(sim, units, extra = () => '') {
  return units
    .map((u) => {
      let st = UNIT_STATUS[u.status];
      if (u.status === 'anfahrt') st += ` · Eintreffen in ${cd(u.arriveT)}`;
      if (u.patients.length) st += ` · Patient ${u.patients.join(', ')}`;
      return `<div class="unit"><span class="type">${esc(u.type)}</span><div><b>${esc(u.name)}</b><div class="muted small">${st}</div></div>${extra(u) || (u.free ? '<span class="tag ok">frei</span>' : '')}</div>`;
    })
    .join('');
}

export function ilsText(e) {
  if (e.req) return `Nachforderung: ${Object.entries(e.req).map(([k, n]) => `${n}× ${k}`).join(', ')}`;
  return `Lagemeldung: ${['I', 'II', 'III', 'ex'].map((k) => `${e.counts?.[k] ?? 0} ${SK[k].color}`).join(', ')}`;
}

function unitsTab(ex, sim) {
  const T = sim.t;
  const chk = canIls(ex, sim, me());
  const done = sim.ils.filter((e) => e.t + ILS_DUR <= T);
  const run = sim.ils.find((e) => e.t + ILS_DUR > T);
  const pool = ex.ils === 'pool';
  const units = sim.units.filter((u) => u.alarmT != null);
  return `<div class="stack-lg">
    <section class="panel stack">
      <h2>${pool ? 'Rettungsmittel nachfordern' : 'Lagemeldung an die Leitstelle'}</h2>
      <p class="muted">${pool ? 'Ohne Nachforderung kommt kein Rettungswagen. Der Funkspruch dauert eine Minute.' : 'Erst die Lagemeldung löst weitere Kräfte aus. Der Funkspruch dauert eine Minute.'}</p>
      ${run ? `<div class="runitem"><div class="grow"><b>Funkspruch läuft</b></div>${cd(run.t + ILS_DUR)}</div>` : ''}
      <button class="btn primary block big" data-act="sheet" data-type="ils" ${chk.ok && !run ? '' : 'disabled'}>${icon.radio} ${pool ? 'Nachfordern' : done.length ? 'Weitere Lagemeldung' : 'Lagemeldung absetzen'}</button>
      ${!chk.ok && !sim.ended ? `<span class="muted small">${esc(chk.reason)}</span>` : ''}
      ${done.length ? `<div class="log">${done.map((e) => `<div class="li"><span class="t">${fmt(e.t)}</span><span>${esc(ilsText(e))}</span></div>`).join('')}</div>` : ''}
    </section>
    <section class="stack"><span class="label">Fahrzeuge und Einheiten</span><div class="units">${unitRows(sim, units) || '<p class="muted">Noch keine Einheiten alarmiert.</p>'}</div></section>
  </div>`;
}

function materialTab(sim) {
  const inv = sim.inventory;
  const rows = Object.entries(ITEMS)
    .filter(([k]) => inv[k] != null)
    .map(([k, it]) => `<div class="${inv[k] <= 0 ? 'empty' : ''}"><span>${esc(it.name)}</span><b>${inv[k]}</b></div>`)
    .join('');
  return `<div class="stack"><h2>Material vor Ort</h2><p class="muted">Gilt für alle gemeinsam. Verbrauchtes ist weg. Sauerstoffflasche, AED und Beatmungsbeutel sind belegt, solange sie benutzt werden. Abfahrende Fahrzeuge lassen ihr Material hier.</p><div class="inv">${rows}</div></div>`;
}

function lageTab(ex, sim) {
  const msgs = sim.messages;
  return `<div class="stack-lg">
    <section class="panel stack"><span class="label">Eure Lage</span><p class="lead">${esc(ex.lage || 'Keine Lagebeschreibung.')}</p>${ex.lernziele?.length ? `<p class="muted small">Lernziele: ${ex.lernziele.map(esc).join(' · ')}</p>` : ''}</section>
    ${msgs.length ? `<section class="panel stack"><span class="label">Durchsagen</span><div class="log">${msgs.map((e) => `<div class="li"><span class="t">${fmt(e.t)}</span><span>${esc(e.text)}</span></div>`).join('')}</div></section>` : ''}
    <section class="panel stack"><span class="label">So geht’s</span>${howTo(ex)}</section>
    <section class="row"><button class="btn" data-act="sheet" data-type="mstart">mSTaRT-Lernhilfe</button><button class="btn" data-act="sheet" data-type="rules">Spielregeln</button></section>
  </div>`;
}

// ───────────── Dialoge der Übung ─────────────

function measureBtn(ex, sim, p, m) {
  const chk = canStart(ex, sim, p, m.id, { me: me() });
  const mat = m.material ? Object.keys(m.material).map((k) => ITEMS[k].name).join(', ') : '';
  const info = !chk.ok ? chk.reason : [chk.by, m.helpers > 1 ? `${m.helpers} Helfer` : '', mat, m.ongoing ? 'läuft weiter' : ''].filter(Boolean).join(' · ');
  return `<button class="mbtn ${chk.ok ? '' : 'no'}" data-act="measure" data-m="${m.id}" data-p="${p}">
    <span class="n">${esc(m.name)}</span><span class="d">${esc(fmtDur(m.dur))}</span>${info ? `<span class="x">${esc(info)}</span>` : ''}</button>`;
}

function maxLevel(ex, sim) {
  const mine = me() ? sim.helpers.filter((h) => h.pid === me() || h.unit) : sim.helpers;
  return Math.max(...mine.map((h) => levelRank(h.level)), me() ? 0 : levelRank(ex.level));
}

function actSheet(ex, sim, s) {
  const sp = sim.patients.find((p) => p.no === s.p);
  const ml = maxLevel(ex, sim);
  if (s.g === 'diag' || s.g === 'treat') {
    const diag = s.g === 'diag';
    const list = MEASURES.filter((m) => m.abc && (m.cat === 'diag') === diag && levelRank(m.level) <= ml).sort((a, b) => a.rank - b.rank);
    const pro = !diag && sim.helpers.some((h) => h.level === 'na') ? MEASURE.na_therapie : null;
    const parts = ABCDE.map((x) => ({ ...x, ms: list.filter((m) => m.abc === x.id) })).filter((x) => x.ms.length || (diag && x.hint));
    return `<div class="sheet-head"><h2>Patient ${s.p} ${diag ? 'untersuchen' : 'behandeln'}</h2>
        <div class="abc" role="group" aria-label="Schnellauswahl: 1. Minute und ABCDE">${parts.map((x) => `<button data-act="abc" data-f="${x.id}" aria-label="${x.id}: ${esc(x.name)}" aria-pressed="${s.f === x.id}"><b>${x.id}</b><span>${x.short}</span></button>`).join('')}</div></div>
      ${pro && !s.f ? `<section class="cat"><h3>Notärztin vor Ort</h3><div class="mgrid">${measureBtn(ex, sim, s.p, pro)}</div></section>` : ''}
      ${parts
        .filter((x) => !s.f || s.f === x.id)
        .map((x) => `<section class="cat"><h3><b class="letter">${x.id}</b> ${esc(x.name)}</h3>${diag && x.hint ? `<p class="muted small">${esc(x.hint)}</p>` : ''}<div class="mgrid">${x.ms.map((m) => measureBtn(ex, sim, s.p, m)).join('')}</div></section>`)
        .join('')}
      ${s.f ? `<button class="btn block" data-act="abc" data-f="">Alle anzeigen</button>` : '<p class="muted small">Nach E beginnt ihr wieder bei A.</p>'}`;
  }
  if (s.g === 'sicht') {
    const chk = canStart(ex, sim, s.p, 'triage', { me: me() });
    const opts = ['I', 'II', 'III', 'ex'].concat(ml >= levelRank('na') ? ['IV'] : []);
    return `<h2>Patient ${s.p} sichten</h2>
      ${sp?.revealed.mstart ? mstartList(sp.revealed.mstart.v, sp.revealed.mstart.t) : ''}
      <div class="mgrid one">${measureBtn(ex, sim, s.p, MEASURE.mstart)}</div>
      <span class="label">Anhängekarte ausfüllen (30 s)</span>
      ${chk.ok ? '' : `<p class="small bad">${esc(chk.reason)}</p>`}
      <div class="skpick">${opts.map((k) => `<button class="sk sk-${k}" data-act="triage" data-p="${s.p}" data-sk="${k}">${esc(SK[k].label)}</button>`).join('')}</div>`;
  }
  const free = sim.units.filter((u) => u.free);
  const coming = sim.units.filter((u) => u.status === 'anfahrt' && u.transport);
  return `<h2>Patient ${s.p} übergeben</h2><p class="muted">Die Übergabe dauert 2 Minuten, danach fährt das Fahrzeug mit dem Patienten ab.</p>
    <div class="units">${free.map((u) => `<button class="unit" data-act="transport" data-p="${s.p}" data-u="${u.id}"><span class="type">${esc(u.type)}</span><div><b>${esc(u.name)}</b><div class="muted small">${esc(UNIT_TYPES[u.type] || '')}</div></div><span></span></button>`).join('') || `<p><b>Gerade ist kein Fahrzeug vor Ort.</b> ${coming.length ? `Das nächste kommt in ${cd(Math.min(...coming.map((u) => u.arriveT)))}.` : 'Fordert über „Funk“ Verstärkung an.'}</p>`}</div>`;
}

export function runSheet(s) {
  const { ex, sim } = S;
  if (s.type === 'act') return actSheet(ex, sim, s);
  if (s.type === 'mates') {
    const free = sim.helpers.filter((h) => h.pid && h.pid !== L.pid && !h.busy);
    return `<h2>Wer hilft mit?</h2><p class="muted">„${esc(MEASURE[s.m].name)}“ braucht zwei Personen. Sprecht euch kurz ab.</p>
      <div class="units">${free.map((h) => `<button class="unit" data-act="mate" data-id="${esc(h.id)}"><span class="type">${esc(h.trupp || '–')}</span><b>${esc(h.name)}</b><span></span></button>`).join('') || '<p>Gerade ist niemand frei.</p>'}</div>`;
  }
  if (s.type === 'ils') {
    const btn = `<button class="btn primary block big" type="submit">${icon.radio} Funkspruch absetzen</button></form>`;
    const field = (k, label, v, max) => `<label class="field inline"><span>${esc(label)}</span><span class="stepper"><button type="button" class="btn" data-act="step" data-d="-1" aria-label="weniger">−</button><input type="number" name="${k}" min="0" max="${max}" value="${v}" inputmode="numeric"><button type="button" class="btn" data-act="step" data-d="1" aria-label="mehr">+</button></span></label>`;
    if (ex.ils === 'pool')
      return `<h2>Rettungsmittel nachfordern</h2><form class="stack" data-form="ils">${field('RTW', 'Rettungswagen (RTW)', 1, 4)}${field('NEF', 'Notarzt (NEF)', 0, 2)}${field('KTW', 'Krankentransport (KTW)', 0, 2)}${btn}`;
    const own = { I: 0, II: 0, III: 0, ex: 0 };
    for (const p of visiblePatients(ex, sim)) if (p.triage) own[p.triage.sk === 'IV' ? 'I' : p.triage.sk]++;
    return `<h2>Lagemeldung</h2><p class="muted">Wie viele Patienten habt ihr? Vorausgefüllt ist, was ${isLive() ? 'du selbst gesehen hast – frag die anderen' : 'ihr gesichtet habt'}.</p>
      <form class="stack" data-form="ils">${field('I', 'Rot', own.I, 99)}${field('II', 'Gelb', own.II, 99)}${field('III', 'Grün', own.III, 99)}${field('ex', 'Tot', own.ex, 99)}${btn}`;
  }
  if (s.type === 'briefing')
    return `<span class="label">Eure Lage</span><h2>${esc(ex.title)}</h2><p class="lead">${esc(ex.lage)}</p>${howTo(ex)}<button class="btn primary block big" data-act="begin">${icon.play} Los geht’s</button>`;
  if (s.type === 'menu') {
    const live = isLive();
    return `<h2>Menü</h2><div class="stack">
      <button class="btn block" data-act="mute">${isMuted() ? `${icon.mute} Ton einschalten` : `${icon.sound} Ton ausschalten`}</button>
      <button class="btn block" data-act="sheet" data-type="mstart">mSTaRT-Lernhilfe</button>
      <button class="btn block" data-act="sheet" data-type="rules">Spielregeln</button>
      ${live ? '' : `<button class="btn block" data-act="confirm" data-what="end">Übung beenden und auswerten</button>`}
      <button class="btn block ghost" data-act="home">${live ? 'Zur Startseite (du bleibst angemeldet)' : 'Zur Startseite (Übung wird angehalten)'}</button>
    </div>`;
  }
  return '';
}

export function mstartHelp() {
  return `<h2>Vorsichtung nach mSTaRT</h2>
  <p class="muted small">Modifiziertes Simple Triage and Rapid Treatment. Erste Einteilung durch Einsatzkräfte; die ärztliche Sichtung folgt.</p>
  <ol class="prose">
    <li><b>Gehfähig?</b> Ja → <span class="tag sk sk-III">grün</span></li>
    <li><b>Spritzende / starke Blutung?</b> Ja → sofort stillen → <span class="tag sk sk-I">rot</span></li>
    <li><b>Atmung vorhanden</b> (nach Freimachen der Atemwege)? Nein → <span class="tag sk sk-ex">tot</span></li>
    <li><b>Atemfrequenz über 30/min?</b> Ja → <span class="tag sk sk-I">rot</span></li>
    <li><b>Radialispuls tastbar?</b> Nein → <span class="tag sk sk-I">rot</span></li>
    <li><b>Befolgt Aufforderungen?</b> Nein → <span class="tag sk sk-I">rot</span></li>
    <li>Sonst → <span class="tag sk sk-II">gelb</span></li>
  </ol>
  <p class="muted small">Regionale Vorgaben beachten. Blau (SK IV) vergibt nur die Ärztin oder der Arzt.</p>`;
}

export function schemeHelp() {
  return `<h2>So geht ihr am Patienten vor</h2><ol class="prose">
    <li><b>Lage und Sicherheit.</b> Gibt es eine Gefahr, beseitigt sie zuerst.</li>
    <li><b>1. Minute mit x.</b> Ansprechen, bedrohliche Blutung sofort stillen, Atmung, Haut, Puls und Rekap-Zeit prüfen. Bei Trauma die HWS von Hand halten und den Trauma-Check machen.</li>
    <li><b>10 für 10.</b> 10 Sekunden innehalten und die nächsten 10 Minuten planen: Was ist das Hauptproblem, was tun wir, wen brauchen wir? Dann die Rückmeldung über „Funk“.</li>
    <li><b>ABCDE.</b> Atemweg, Belüftung, Kreislauf, neurologischer Zustand, Umgebung. Ein Problem behandelt ihr, sobald ihr es findet.</li>
    <li><b>Wieder bei A beginnen.</b> Hat sich etwas verändert? Haben die Maßnahmen gewirkt?</li>
  </ol>`;
}

export function rulesHelp() {
  return `<h2>Spielregeln</h2><ul class="prose">
    <li>Jede Maßnahme dauert so lange, wie die Uhr läuft. Wer sie ausführt, ist so lange gebunden. In den ersten 5 Sekunden lässt sie sich rückgängig machen.</li>
    <li>Werte siehst du erst nach der Messung. Sie zeigen den Stand der letzten Messung; der Patient kann sich seitdem verändert haben.</li>
    <li>Am Ende jeder Phase entscheidet sich, ob ein Patient besser wird, gleich bleibt oder schlechter wird.</li>
    <li>Sauerstoff, Abdrücken und HLW wirken nur, solange sie laufen.</li>
    <li>Material ist begrenzt und gilt für alle. Was verbraucht ist, ist weg.</li>
    <li>Jeder Funkspruch beginnt mit „Übung, Übung, Übung“.</li>
    <li>Ein echter Notfall beendet die Übung sofort.</li>
  </ul>`;
}
