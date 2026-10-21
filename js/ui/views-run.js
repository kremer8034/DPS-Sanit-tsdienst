// Übungsansicht: Patientenliste, Patientenkarte, Helfer, Fahrzeuge, Material.
import { S } from './state.js';
import { esc, fmt, fmtLeft, fmtDur, skTag, icon } from './h.js';
import { MEASURES, MEASURE, CATEGORIES, FINDINGS, formatFinding, ITEMS, SK, levelRank, LEVELS } from '../data/measures.js';
import { UNIT_TYPES } from '../data/scenarios.js';
import { canStart, canIls, runningOn, ILS_DUR, PHASES } from '../engine.js';
import { isMuted } from '../sound.js';


function helperName(sim, id) {
  return sim.helpers.find((h) => h.id === id)?.name || id;
}

function cd(until, cls = '') {
  return `<span class="cd ${cls}" data-until="${until}">${fmtLeft(until - S.sim.t)}</span>`;
}
function since(from) {
  return `<span class="cd" data-since="${from}">${fmt(S.sim.t - from)}</span>`;
}

export function topbar({ title, sub, left = '', right = '' }) {
  return `<header class="topbar"><div class="topbar-in">
    ${left}
    <div class="grow"><div class="title">${esc(title)}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>
    ${right}
  </div></header>`;
}

function clockHtml(sim) {
  return `<span class="clock" data-clock>${fmt(Math.max(0, sim.t))}</span>`;
}

export function viewRun() {
  const ex = S.ex;
  const sim = S.sim;
  const solo = ex.mode === 'solo';
  const paused = ex.clock.pausedAt != null;
  const right = `
    ${clockHtml(sim)}
    ${solo && !sim.ended ? `<button class="iconbtn" data-act="pause" aria-label="${paused ? 'Fortsetzen' : 'Pause'}">${paused ? icon.play : icon.pause}</button>` : ''}
    <button class="iconbtn" data-act="mute" aria-label="Ton ${isMuted() ? 'an' : 'aus'}">${isMuted() ? icon.mute : icon.sound}</button>
    <button class="iconbtn" data-act="sheet" data-type="menu" aria-label="Menü">${icon.menu}</button>`;
  const sub = solo ? `${esc(ex.title)}${paused ? ' · <b>pausiert</b>' : ''}` : `Patientengerät · ${esc(ex.title)}`;
  let body;
  if (!sim.started) body = waiting(ex, sim);
  else if (solo) body = soloBody(ex, sim);
  else body = deviceBody(ex, sim);
  return `${topbar({ title: solo ? 'Übung läuft' : hostedTitle(ex), sub, right })}<main class="wrap">${body}</main>`;
}

function hostedTitle(ex) {
  const h = ex.hosted || [];
  return h.length === 1 ? `Patient ${h[0]}` : `Patienten ${h.join(', ')}`;
}

function waiting(ex, sim) {
  return `<div class="stack-lg narrow" style="margin:0 auto">
    <div class="panel stack" style="text-align:center">
      <span class="label">Übung beginnt in</span>
      <div class="countdown-big" data-until="0">${fmtLeft(-sim.t)}</div>
      <p class="muted">${esc(ex.title)} · Start um ${new Date(ex.clock.start).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr</p>
    </div>
    ${ex.lage ? `<div class="panel stack"><span class="label">Lage</span><p>${esc(ex.lage)}</p></div>` : ''}
    <div class="notice">Legt das Gerät an den Platz des Patienten. Ab Übungsbeginn zeigt es das Lagebild; Befunde erscheinen erst nach der passenden Maßnahme.</div>
  </div>`;
}

function endedBanner(ex) {
  if (ex.mode === 'solo')
    return `<div class="banner"><b>Die Übung ist beendet.</b><div class="row"><button class="btn primary" data-act="openDebrief">Auswertung ansehen</button></div></div>`;
  return `<div class="banner"><b>Die Übung ist beendet.</b><p>Zeigt der Übungsleitung den Ergebniscode, damit sie die Auswertung erstellen kann.</p><div class="row"><button class="btn primary" data-act="showResult">Ergebnis an die Übungsleitung</button></div></div>`;
}

// ───────────── Ein Gerät, ganze Lage ─────────────

function soloBody(ex, sim) {
  const visible = sim.patients.filter((p) => p.status !== 'wartet');
  const pending = sim.patients.length - visible.length;
  const tabs = `<div class="tabs" role="tablist">
    ${tabBtn('pat', `Patienten (${visible.length})`)}
    ${tabBtn('ils', ex.ils === 'pool' ? 'ILS & Fahrzeuge' : 'Lagemeldung & Fahrzeuge')}
    ${tabBtn('mat', 'Material')}
  </div>`;
  let content = '';
  if (S.tab === 'ils') content = unitsTab(ex, sim);
  else if (S.tab === 'mat') content = materialTab(sim);
  else {
    const sp = sim.patients.find((p) => p.no === S.sel && p.status !== 'wartet');
    content = `<div class="run split ${sp ? 'has-sel' : ''}">
      <div class="list">${patientList(sim, visible, pending)}</div>
      <div class="detail">${sp ? patientDetail(ex, sim, sp) : `<div class="panel muted">Patient auswählen.</div>`}</div>
    </div>`;
  }
  return `<div class="stack">
    ${sim.ended ? endedBanner(ex) : ''}
    ${helperStrip(sim)}
    ${tabs}
    ${content}
  </div>`;
}

function tabBtn(id, label) {
  return `<button role="tab" aria-selected="${S.tab === id}" data-act="tab" data-tab="${id}">${esc(label)}</button>`;
}

function helperStrip(sim) {
  return `<div class="helpers" aria-label="Helfer:innen">${sim.helpers
    .map((h) => {
      if (!h.busy) return `<div class="helper"><b>${esc(h.name)}</b><span class="muted">frei</span></div>`;
      const what = h.busy.m === 'ils' ? 'Funkspruch ILS' : `P${h.busy.p} · ${MEASURE[h.busy.m].name}`;
      const t = isFinite(h.busy.to) ? cd(h.busy.to) : `läuft ${since(h.busy.from)}`;
      return `<div class="helper busy"><b>${esc(h.name)}</b><span>${esc(what)}</span><span>${t}</span></div>`;
    })
    .join('')}</div>`;
}

function patientList(sim, visible, pending) {
  const T = sim.t;
  const cards = visible
    .map((sp) => {
      const tri = sp.triage?.sk;
      const run = runningOn(sp, T);
      const isNew = !S.seenPatients[sp.no];
      const status = sp.status === 'transportiert' ? `<span class="tag plain">abtransportiert</span>` : '';
      return `<button class="pcard sk ${tri ? `sk-${tri}` : ''} ${S.sel === sp.no ? 'sel' : ''} ${sp.status === 'transportiert' ? 'gone' : ''}" data-act="sel" data-p="${sp.no}">
        <span class="stripe"></span>
        <span class="body">
          <span class="spread"><span class="row"><span class="no">Patient ${sp.no}</span>${isNew ? '<span class="newdot" title="neu"></span>' : ''}</span>${status || skTag(tri)}</span>
          <span class="bild">${esc(sp.findings.bild)}</span>
          ${run.length ? `<span class="mini">${run.map((i) => `<span class="run-chip ${i.done <= T ? 'on' : ''}">${esc(shortName(i.m))} ${i.done > T ? cd(i.done) : ''}</span>`).join('')}</span>` : ''}
        </span>
      </button>`;
    })
    .join('');
  return `<div class="plist">${cards}${pending ? `<p class="muted small">Weitere Patienten können im Verlauf eintreffen.</p>` : ''}</div>`;
}

const SHORT = { kompression: 'Abdrücken', hlw: 'HLW', o2: 'O₂', aed: 'AED', beatmung: 'Beatmung', mstart: 'mSTaRT', triage: 'Sichtung', transport: 'Übergabe' };
const shortName = (m) => SHORT[m] || MEASURE[m].name.split(' (')[0];

// ───────────── Patientengerät ─────────────

function deviceBody(ex, sim) {
  const hosted = sim.patients.filter((p) => (ex.hosted || []).includes(p.no));
  if (!hosted.some((p) => p.no === S.sel)) S.sel = hosted[0]?.no;
  const sp = hosted.find((p) => p.no === S.sel);
  const tabs =
    hosted.length > 1
      ? `<div class="tabs" role="tablist">${hosted.map((p) => `<button role="tab" aria-selected="${p.no === S.sel}" data-act="sel" data-p="${p.no}">Patient ${p.no}${p.triage ? ` · ${SK[p.triage.sk].color}` : ''}</button>`).join('')}</div>`
      : '';
  const trupps = ex.trupps?.length
    ? `<div class="stack"><span class="label">Wer arbeitet gerade am Patienten?</span><div class="seg">${ex.trupps
        .map((t) => `<label><input type="radio" name="trupp" data-change="trupp" value="${esc(t)}" ${S.trupp === t ? 'checked' : ''}><span>${esc(t)}</span></label>`)
        .join('')}</div></div>`
    : '';
  let content;
  if (!sp) content = '<p class="muted">Kein Patient.</p>';
  else if (sp.status === 'wartet')
    content = `<div class="panel stack" style="text-align:center"><span class="label">Patient ${sp.no} wird aufgefunden in</span><div class="countdown-big" data-until="${sp.arrival}">${fmtLeft(sp.arrival - sim.t)}</div><p class="muted">Bis dahin ist hier noch niemand.</p></div>`;
  else content = patientDetail(ex, sim, sp, { device: true });
  return `<div class="stack">${sim.ended ? endedBanner(ex) : ''}${tabs}${trupps}${content}</div>`;
}

// ───────────── Patientenkarte ─────────────

export function patientDetail(ex, sim, sp, { device = false } = {}) {
  const T = sim.t;
  const tri = sp.triage?.sk;
  const f = sp.findings;
  const showPhase = ex.showPhase !== false;
  const phaseInfo =
    sp.status === 'aktiv' && !sim.ended && showPhase
      ? sp.finished
        ? 'Alle Phasen abgelaufen'
        : `Phase ${sp.phase} von ${PHASES} · noch ${cd(sp.phaseEnd)}`
      : '';
  const back = device ? '' : `<button class="btn ghost sm only-narrow" data-act="sel" data-p="">${icon.back} Alle Patienten</button>`;
  const statusNote =
    sp.status === 'transportiert'
      ? `<div class="notice">An ${esc(sim.units.find((u) => u.id === sp.transport?.ev.u)?.name || 'Rettungsmittel')} übergeben bei ${fmt(sp.leftT)}.</div>`
      : '';
  return `<article class="pat" aria-label="Patient ${sp.no}">
    ${back}
    <section class="pat-head">
      <div class="band sk ${tri ? `sk-${tri}` : 'none'}">
        <h2>Patient ${sp.no}</h2>
        <span class="small" style="font-weight:700">${tri ? `${esc(SK[tri].name)} · ${esc(SK[tri].color)}` : 'nicht gesichtet'}</span>
      </div>
      <div class="scene">
        ${phaseInfo ? `<span class="label">${phaseInfo}</span>` : ''}
        <p class="bild">${esc(f.bild)}</p>
        ${f.aeusserung ? `<p class="speech">„${esc(f.aeusserung)}“</p>` : ''}
        ${statusNote}
      </div>
    </section>
    ${runningBlock(ex, sim, sp)}
    ${findingsBlock(sp)}
    ${sp.status === 'aktiv' && !sim.ended ? measuresBlock(ex, sim, sp) : ''}
    ${historyBlock(sim, sp)}
  </article>`;
}

function runningBlock(ex, sim, sp) {
  const T = sim.t;
  const run = runningOn(sp, T);
  if (!run.length) return '';
  const items = run
    .map((i) => {
      const who = (i.ev.h || []).map((h) => helperName(sim, h)).join(', ') || i.ev.by || '';
      const active = i.done <= T;
      const canUndo = !active && T - i.start < 5;
      const extra = i.m === 'triage' ? ` → ${SK[i.ev.sk].name}` : i.m === 'transport' && i.ev.u ? ` → ${esc(sim.units.find((u) => u.id === i.ev.u)?.name || '')}` : '';
      const btn = active
        ? `<button class="btn sm" data-act="stop" data-ref="${i.id}">Beenden</button>`
        : canUndo
          ? `<button class="btn sm ghost" data-act="stop" data-ref="${i.id}">Rückgängig</button>`
          : '';
      return `<div class="runitem ${active ? 'on' : ''}">
        <div class="grow"><b>${esc(MEASURE[i.m].name)}</b>${extra}<div class="muted small">${active ? 'läuft seit ' + since(i.done) : 'in Arbeit'}${who ? ` · ${esc(who)}` : ''}</div></div>
        ${active ? '' : cd(i.done)}
        ${btn}
      </div>`;
    })
    .join('');
  return `<section class="stack"><span class="label">Laufende Maßnahmen</span><div class="running">${items}</div></section>`;
}

function findingsBlock(sp) {
  const r = sp.revealed;
  const parts = [];
  if (r.mstart) {
    const m = r.mstart.v;
    const yn = (b) => (b ? '<span class="yes">ja</span>' : 'nein');
    parts.push(`<div class="mstart"><div class="spread"><b>Vorsichtung mSTaRT</b><span class="age small muted">vor ${since(r.mstart.t)}</span></div>
      <ol>
        <li>Gehfähig: ${yn(m.gehfaehig)}</li>
        <li>Spritzende / starke Blutung: ${yn(m.blutung)}</li>
        <li>Atmung vorhanden: ${yn(m.atmung)}</li>
        <li>Atemfrequenz über 30/min: ${yn(m.af30)}</li>
        <li>Radialispuls tastbar: ${yn(m.radialis)}</li>
        <li>Befolgt Aufforderungen: ${yn(m.befehle)}</li>
      </ol></div>`);
  }
  for (const def of FINDINGS) {
    const x = r[def.k];
    if (!x) continue;
    parts.push(`<div class="finding ${def.long ? 'long' : ''}"><span class="label">${esc(def.label)}</span><span class="v">${esc(formatFinding(def.k, x.v))}</span><span class="age">vor ${since(x.t)}</span></div>`);
  }
  if (!parts.length) return `<section class="stack"><span class="label">Befunde</span><p class="muted small">Noch keine Befunde erhoben. Werte erscheinen nach der jeweiligen Untersuchung.</p></section>`;
  return `<section class="stack"><span class="label">Befunde (Stand der letzten Messung)</span><div class="findings">${parts.join('')}</div></section>`;
}

function maxLevel(ex, sim) {
  if (ex.mode !== 'solo') return levelRank(ex.level);
  return Math.max(...sim.helpers.map((h) => levelRank(h.level)), levelRank(ex.level));
}

function measuresBlock(ex, sim, sp) {
  const ml = maxLevel(ex, sim);
  const cat = S.mcat || 'sicht';
  const chips = CATEGORIES.filter((c) => MEASURES.some((m) => m.cat === c.id && levelRank(m.level) <= ml))
    .map((c) => `<label><input type="radio" name="mcat" data-change="mcat" value="${c.id}" ${c.id === cat ? 'checked' : ''}><span>${esc(c.name)}</span></label>`)
    .join('');
  const btns = MEASURES.filter((m) => m.cat === cat && levelRank(m.level) <= ml)
    .map((m) => {
      const chk = canStart(ex, sim, sp.no, m.id, { unit: m.special === 'transport' ? sim.units.find((u) => u.free)?.id : undefined });
      const mat = m.material && ex.material !== 'aus' ? Object.keys(m.material).map((k) => ITEMS[k].name).join(', ') : '';
      const info = !chk.ok ? chk.reason : [m.helpers > 1 ? `${m.helpers} Helfer` : '', mat, m.ongoing ? 'läuft weiter' : ''].filter(Boolean).join(' · ');
      return `<button class="mbtn ${chk.ok ? '' : 'no'}" data-act="measure" data-m="${m.id}" data-p="${sp.no}">
        <span class="n">${esc(m.name)}</span><span class="d">${esc(fmtDur(m.dur))}</span>
        ${info ? `<span class="x">${esc(info)}</span>` : ''}
      </button>`;
    })
    .join('');
  return `<section class="stack"><span class="label">Maßnahmen</span>
    <div class="seg scroll" role="radiogroup" aria-label="Bereich">${chips}</div>
    <div class="mgrid">${btns}</div>
  </section>`;
}

function historyBlock(sim, sp) {
  const T = sim.t;
  const items = sp.measures
    .filter((i) => i.cancelled || i.done <= T)
    .sort((a, b) => a.start - b.start)
    .map((i) => {
      const extra = i.m === 'triage' ? ` → ${SK[i.ev.sk].name} (${SK[i.ev.sk].color})` : '';
      return `<div class="li ${i.cancelled ? 'x' : ''}"><span class="t">${fmt(i.start - sp.arrival)}</span><span>${esc(MEASURE[i.m].name)}${extra}${i.ev.by ? ` · ${esc(i.ev.by)}` : ''}</span></div>`;
    })
    .join('');
  if (!items) return '';
  return `<section class="stack"><span class="label">Verlauf (Zeit ab Auffinden)</span><div class="log">${items}</div></section>`;
}

// ───────────── ILS & Fahrzeuge ─────────────

const UNIT_STATUS = { bereit: 'nicht alarmiert', anfahrt: 'auf Anfahrt', vorort: 'vor Ort', beladen: 'übernimmt Patient', abtransport: 'abgefahren' };

function unitsTab(ex, sim) {
  const T = sim.t;
  const chk = canIls(ex, sim);
  const ilsDone = sim.ils.filter((e) => e.t + ILS_DUR <= T);
  const ilsRun = sim.ils.find((e) => e.t + ILS_DUR > T);
  const intro =
    ex.ils === 'pool'
      ? 'Fordert Rettungsmittel bei der Integrierten Leitstelle an. Jede Nachforderung bindet eine Helfer:in für den Funkspruch.'
      : 'Die erste Lagemeldung an die Integrierte Leitstelle löst die Alarmierung weiterer Kräfte aus. Ohne Lagemeldung kommt keine Verstärkung.';
  const units = sim.units
    .filter((u) => ex.ils !== 'pool' || u.alarmT != null || u.trigger === 'start')
    .map((u) => {
      let st = UNIT_STATUS[u.status];
      if (u.status === 'anfahrt') st += ` · Eintreffen in ${cd(u.arriveT)}`;
      if (u.patients.length) st += ` · Patient ${u.patients.join(', ')}`;
      return `<div class="unit"><span class="type">${esc(u.type)}</span><div><b>${esc(u.name)}</b><div class="muted small">${st}</div></div>${u.free ? '<span class="tag ok">frei</span>' : ''}</div>`;
    })
    .join('');
  const log = ilsDone
    .map((e) => `<div class="li"><span class="t">${fmt(e.t)}</span><span>${e.req ? `Nachforderung: ${Object.entries(e.req).map(([k, n]) => `${n}× ${k}`).join(', ')}` : `Lagemeldung: ${['I', 'II', 'III', 'ex'].map((k) => `${e.counts?.[k] ?? 0} ${SK[k].color}`).join(', ')}`}</span></div>`)
    .join('');
  return `<div class="stack-lg">
    <section class="panel stack">
      <h2>${ex.ils === 'pool' ? 'Nachforderung an die ILS' : 'Lagemeldung an die ILS'}</h2>
      <p class="muted">${intro}</p>
      ${ilsRun ? `<div class="runitem"><div class="grow"><b>Funkspruch läuft</b></div>${cd(ilsRun.t + ILS_DUR)}</div>` : ''}
      <div class="row"><button class="btn primary" data-act="sheet" data-type="ils" ${chk.ok && !ilsRun ? '' : 'disabled'}>${icon.radio} ${ex.ils === 'pool' ? 'Rettungsmittel nachfordern' : ilsDone.length ? 'Weitere Lagemeldung' : 'Lagemeldung absetzen'}</button>
      ${!chk.ok ? `<span class="muted small">${esc(chk.reason)}</span>` : ''}</div>
      ${log ? `<div class="log">${log}</div>` : ''}
    </section>
    <section class="stack"><span class="label">Fahrzeuge und Einheiten</span><div class="units">${units || '<p class="muted">Noch keine Einheiten alarmiert.</p>'}</div></section>
  </div>`;
}

function materialTab(sim) {
  const inv = sim.inventory || {};
  const rows = Object.entries(ITEMS)
    .filter(([k]) => inv[k] != null)
    .map(([k, it]) => `<div class="${inv[k] <= 0 ? 'empty' : ''}"><span>${esc(it.name)}${it.type === 'equip' ? ' <span class="muted small">(Gerät)</span>' : ''}</span><b>${inv[k]}</b></div>`)
    .join('');
  return `<div class="stack"><p class="muted">Was verbraucht ist, ist weg. Geräte (Sauerstoffflasche, AED, Beatmungsbeutel) sind belegt, solange die Maßnahme läuft. Eintreffende Einheiten bringen Material mit.</p><div class="inv">${rows}</div></div>`;
}

// ───────────── Dialoge ─────────────

export function sheetHtml() {
  const s = S.sheet;
  if (!s) return '';
  const ex = S.ex;
  const sim = S.sim;
  let inner = '';
  if (s.type === 'triage') {
    const opts = ['I', 'II', 'III', 'ex'].concat(levelRank(ex.level) >= levelRank('na') || sim?.helpers?.some((h) => h.level === 'na') ? ['IV'] : []);
    inner = `<h2>Patient ${s.p}: Sichtungskategorie</h2><p class="muted small">Die Anhängekarte auszufüllen dauert 30 Sekunden.</p>
      <div class="skpick">${opts.map((k) => `<button class="sk sk-${k}" data-act="triage" data-p="${s.p}" data-sk="${k}">${esc(SK[k].label)}</button>`).join('')}</div>`;
  } else if (s.type === 'transport') {
    if (ex.mode === 'solo') {
      const free = sim.units.filter((u) => u.free);
      inner = `<h2>Patient ${s.p} übergeben</h2><p class="muted small">Die Übergabe dauert 2 Minuten. Danach fährt das Fahrzeug mit dem Patienten ab.</p>
        <div class="units">${free.length ? free.map((u) => `<button class="unit" style="text-align:left" data-act="transport" data-p="${s.p}" data-u="${u.id}"><span class="type">${esc(u.type)}</span><div><b>${esc(u.name)}</b><div class="muted small">${esc(UNIT_TYPES[u.type] || '')}</div></div><span></span></button>`).join('') : '<p class="muted">Kein Fahrzeug vor Ort.</p>'}</div>`;
    } else {
      inner = `<h2>Patient ${s.p} übergeben?</h2><p>Die Übergabe an das Rettungsmittel dauert 2 Minuten. Danach gilt der Patient als abtransportiert. Nur starten, wenn die Übungsleitung ein Transportmittel zugewiesen hat.</p>
        <div class="row"><button class="btn primary" data-act="transport" data-p="${s.p}">Übergabe starten</button></div>`;
    }
  } else if (s.type === 'ils') {
    if (ex.ils === 'pool') {
      inner = `<h2>Rettungsmittel nachfordern</h2><form class="stack" data-form="ils">
        <div class="field"><span>Rettungswagen (RTW)</span><input type="number" name="RTW" min="0" max="4" value="1" inputmode="numeric"></div>
        <div class="field"><span>Notarzt (NEF)</span><input type="number" name="NEF" min="0" max="2" value="0" inputmode="numeric"></div>
        <div class="field"><span>Krankentransportwagen (KTW)</span><input type="number" name="KTW" min="0" max="2" value="0" inputmode="numeric"></div>
        <button class="btn primary" type="submit">${icon.radio} Funkspruch absetzen (${ILS_DUR} s)</button></form>`;
    } else {
      const own = { I: 0, II: 0, III: 0, ex: 0 };
      for (const p of sim.patients) if (p.triage) own[p.triage.sk === 'IV' ? 'I' : p.triage.sk]++;
      inner = `<h2>Lagemeldung an die ILS</h2><p class="muted small">Meldet, was ihr seht. Die Auswertung vergleicht eure Zahlen mit der tatsächlichen Lage zum Zeitpunkt der Meldung.</p>
        <form class="stack" data-form="ils">
        ${['I', 'II', 'III', 'ex'].map((k) => `<div class="field"><span>${esc(SK[k].label)}</span><input type="number" name="${k}" min="0" max="99" value="${own[k]}" inputmode="numeric"></div>`).join('')}
        <button class="btn primary" type="submit">${icon.radio} Funkspruch absetzen (${ILS_DUR} s)</button></form>`;
    }
  } else if (s.type === 'menu') {
    const solo = ex?.mode === 'solo';
    inner = `<h2>Menü</h2><div class="stack">
      <button class="btn block" data-act="sheet" data-type="mstart">mSTaRT-Lernhilfe</button>
      <button class="btn block" data-act="sheet" data-type="rules">Spielregeln</button>
      ${solo ? `<button class="btn block" data-act="togglePhase">${ex.showPhase === false ? 'Phasenanzeige einblenden' : 'Phasenanzeige ausblenden'}</button>` : ''}
      ${solo ? `<button class="btn block" data-act="confirm" data-what="end">Übung beenden und auswerten</button>` : `<button class="btn block" data-act="confirm" data-what="endDevice">Übung auf diesem Gerät beenden</button><button class="btn block" data-act="showResult">Ergebniscode anzeigen</button>`}
      <button class="btn block ghost" data-act="home">Zur Startseite (Übung bleibt gespeichert)</button>
    </div>`;
  } else if (s.type === 'confirm') {
    const texts = {
      end: ['Übung beenden?', 'Die Uhr wird angehalten und die Auswertung erstellt.', 'endSolo'],
      endDevice: ['Übung auf diesem Gerät beenden?', 'Danach sind keine Maßnahmen mehr möglich. Der Ergebniscode bleibt abrufbar.', 'endDevice'],
      endTrainer: ['Übung beenden?', 'Die Übungszeit wird angehalten. Ergebnisse könnt ihr weiterhin einlesen.', 'endTrainer'],
      del: ['Übung löschen?', 'Die gespeicherte Übung wird von diesem Gerät entfernt.', 'deleteEx'],
    }[s.what];
    inner = `<h2>${texts[0]}</h2><p>${texts[1]}</p><div class="row"><button class="btn primary" data-act="${texts[2]}" data-id="${esc(s.id || '')}" data-mode="${esc(s.mode || '')}">Ja</button><button class="btn" data-act="closeSheet">Abbrechen</button></div>`;
  } else if (s.type === 'mstart') {
    inner = mstartHelp();
  } else if (s.type === 'rules') {
    inner = rulesHelp();
  } else if (s.type === 'scan') {
    inner = `<h2>QR-Code scannen</h2><video id="scanvideo" playsinline muted style="width:100%;border-radius:12px;background:#000"></video><p class="muted small" id="scanmsg">Kamera wird gestartet …</p>`;
  } else if (s.type === 'case') {
    inner = s.html;
  }
  return `<div class="scrim" data-act="scrim"><div class="sheet" role="dialog" aria-modal="true">
    <div class="spread"><span></span><button class="iconbtn" data-act="closeSheet" aria-label="Schließen">${icon.close}</button></div>
    ${inner}
  </div></div>`;
}

export function mstartHelp() {
  return `<h2>Vorsichtung nach mSTaRT</h2>
  <p class="muted small">Modifiziertes Simple Triage and Rapid Treatment. Für Sanitätskräfte zur ersten Einteilung; die Sichtung durch die Ärztin / den Arzt folgt.</p>
  <ol class="prose">
    <li><b>Gehfähig?</b> Ja → <span class="tag sk sk-III">grün</span></li>
    <li><b>Spritzende / starke Blutung?</b> Ja → sofort stillen → <span class="tag sk sk-I">rot</span></li>
    <li><b>Atmung vorhanden</b> (nach Freimachen der Atemwege)? Nein → <span class="tag sk sk-ex">tot</span></li>
    <li><b>Atemfrequenz über 30/min?</b> Ja → <span class="tag sk sk-I">rot</span></li>
    <li><b>Radialispuls tastbar?</b> Nein → <span class="tag sk sk-I">rot</span></li>
    <li><b>Befolgt Aufforderungen?</b> Nein → <span class="tag sk sk-I">rot</span></li>
    <li>Sonst → <span class="tag sk sk-II">gelb</span></li>
  </ol>
  <p class="muted small">Regionale Vorgaben (z. B. Bayern) beachten. Sichtungskategorie IV (blau) vergibt nur die Ärztin / der Arzt.</p>`;
}

export function rulesHelp() {
  return `<h2>Spielregeln</h2><ul class="prose">
    <li>Jede Maßnahme dauert so lange, wie die Uhr läuft. Wer eine Maßnahme ausführt, ist so lange gebunden.</li>
    <li>Werte sind erst sichtbar, wenn sie gemessen wurden. Sie zeigen den Stand der letzten Messung – der Patient kann sich seitdem verändert haben.</li>
    <li>Am Ende jeder Phase prüft die App, ob die nötigen Maßnahmen erfolgt sind. Danach wird der Patient besser, bleibt gleich oder wird schlechter.</li>
    <li>Laufende Maßnahmen (Sauerstoff, Abdrücken, HLW) zählen nur, solange sie laufen.</li>
    <li>Nur mit dem eigenen Material arbeiten. Was verbraucht ist, ist weg.</li>
    <li>Nachforderungen und Meldungen nur über Funk bzw. die ILS-Funktion. Jeder Funkspruch beginnt mit „Übung, Übung, Übung“.</li>
    <li>Ein echter Notfall beendet die Übung sofort.</li>
  </ul>`;
}

export { LEVELS };
