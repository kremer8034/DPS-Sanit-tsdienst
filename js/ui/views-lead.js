// Übungsleitung: Lobby, Live-Übersicht, Eingriffe, Beamer-Steuerung, Druckvorlagen.
import { S, baseUrl, PDF_KARTEN } from './state.js';
import { esc, fmt, fmtLeft, icon, qrSvg, skTag } from './h.js';
import { topbar, backBtn, clockHtml, cd, unitRows, ilsText, runningBlock, shortName, helperName } from './views-run.js';
import { runningOn, allPatients, trend } from '../engine.js';
import { missingText } from '../evaluate.js';
import { CASE, CASES } from '../data/cases.js';
import { FINDINGS, formatFinding, SK } from '../data/measures.js';
import { L } from '../live.js';
import { crewBoard } from './teams.js';

export const joinUrl = (code) => `${baseUrl()}#k=${code}`;
export const beamerUrl = (code) => `${baseUrl()}#b=${code}`;

export function viewLead() {
  const { ex, sim } = S;
  if (!sim.started) return lobby(ex, sim);
  const paused = ex.clock.pausedAt != null;
  const tab = S.tab;
  const right = `${clockHtml(sim)}${sim.ended ? '' : `<button class="iconbtn" data-act="ctl" data-op="${paused ? 'resume' : 'pause'}" aria-label="${paused ? 'Fortsetzen' : 'Unterbrechen'}">${paused ? icon.play : icon.pause}</button>`}`;
  let body;
  if (tab === 'funk') body = funkTab(ex, sim);
  else if (tab === 'team') body = teamTab(ex, sim);
  else if (tab === 'beamer') body = beamerTab(ex, sim);
  else body = patientsTab(ex, sim);
  const nav = [
    ['pat', icon.people, 'Patienten'],
    ['funk', icon.radio, 'Eingreifen'],
    ['team', icon.van, 'Besatzungen'],
    ['beamer', icon.screen, 'Beamer'],
  ];
  return `${topbar({ title: ex.title, sub: `Leitung · Code ${esc(L.code)}`, left: backBtn('home', 'Zur Startseite'), right })}
  <main class="wrap runwrap stack">
    ${paused && !sim.ended ? `<div class="banner"><b>Unterbrochen.</b> Auf allen Geräten steht die Uhr.<button class="btn primary" data-act="ctl" data-op="resume">${icon.play} Weiter</button></div>` : ''}
    ${sim.ended ? `<div class="banner"><b>Die Übung ist beendet.</b><div class="row"><button class="btn primary" data-act="openDebrief">Auswertung öffnen</button><button class="btn" data-act="tab" data-tab="beamer">Beamer steuern</button></div></div>` : ''}
    ${body}
    ${sim.ended ? '' : `<button class="btn danger block" data-act="confirm" data-what="endLive">Übung beenden</button>`}
  </main>
  <nav class="botnav" aria-label="Bereiche">${nav.map(([id, ic, label]) => `<button data-act="tab" data-tab="${id}" aria-current="${tab === id ? 'page' : 'false'}">${ic}<span>${label}</span></button>`).join('')}</nav>`;
}

function lobby(ex, sim) {
  const ps = sim.people;
  const open = ps.filter((p) => !p.unit).length;
  const firstEmpty = sim.units.filter((u) => u.seats && u.trigger === 'start' && !u.delay && !ps.some((p) => p.unit === u.id));
  const counting = ex.clock.start != null;
  const url = joinUrl(L.code);
  return `${topbar({ title: ex.title, sub: 'Leitung · Vorbereitung', left: backBtn('home', 'Zur Startseite') })}
  <main class="wrap withbar stack-lg">
    <div class="leadgrid">
      <section class="panel stack center"><span class="label">Zum Mitmachen scannen</span><div class="qrbig">${qrSvg(url, 'M')}</div>
        <div class="bigcode">${esc(L.code)}</div><p class="muted small">oder ${esc(baseUrl().replace(/^https?:\/\/|\/$/g, ''))} öffnen und den Code eingeben</p>
        <div class="row center"><a class="btn" href="${esc(beamerUrl(L.code))}" target="_blank" rel="noopener">${icon.screen} Beamer-Fenster öffnen</a>${navigator.share ? `<button class="btn" data-act="shareJoin">${icon.share} Link teilen</button>` : ''}</div></section>
      <section class="stack"><h2>Angemeldet: ${ps.length}</h2>
        ${ps.length ? crewBoard(ex, sim) : '<p class="muted">Noch niemand. Zeige den QR-Code am Beamer oder auf diesem Gerät. Wer sich anmeldet, erscheint hier und du teilst ein Fahrzeug zu.</p>'}
        <div class="panel stack"><h3>Vor dem Start</h3><ol class="steps">
          <li>Beamer-Fenster auf den großen Bildschirm ziehen (oder am Beamer-PC öffnen).</li>
          ${ex.karten ? `<li>Patientenkarten 1 bis ${ex.patients.length} im Raum verteilen${ex.patients.some((p) => p.arrival) ? ' – Karten für später eintreffende Patienten behältst du, die App sagt dir, wann' : ''}. <button class="btn sm" data-act="go" data-view="karten">Karten und Ablageplan</button></li>` : ''}
          <li>Lage vorlesen und Regeln erklären. Den ersten Durchgang als Testspiel nutzen.</li></ol></div>
      </section>
    </div>
    <div class="startbar">${counting ? `<div class="panel center"><span class="label">Start in</span> <b class="clock" data-until="0">${fmtLeft(-sim.t)}</b></div>` : `<div class="stack">${ps.length && (open || firstEmpty.length) ? `<span class="small center">${[open ? `<b>${open} noch nicht eingeteilt</b> (starten ohne Fahrzeug vor Ort)` : '', firstEmpty.length ? `<b>${firstEmpty.map((u) => esc(u.name)).join(', ')}</b> hat noch keine Besatzung` : ''].filter(Boolean).join(' · ')}</span>` : ''}<button class="btn primary block big" data-act="ctl" data-op="start" ${ps.length ? '' : 'disabled'}>${icon.play} Übung starten</button></div>`}</div>
  </main>`;
}

// Dringendstes zuerst: Wer wird am Phasenende schlechter, wenn nichts passiert?
function risk(sp) {
  const f = sp.forecast;
  if (!f || sp.status !== 'aktiv') return 0;
  if (trend(sp.case, sp.stateId, f.to) > 0) return sp.case.zustaende[f.to].dead ? 2 : 1;
  return 0;
}

function patientsTab(ex, sim) {
  const T = sim.t;
  const rows = sim.patients
    .map((sp) => {
      const r = risk(sp);
      const run = runningOn(sp, T);
      const fc = sp.forecast;
      const to = fc && sp.case.zustaende[fc.to];
      const line =
        sp.status === 'wartet'
          ? `kommt in ${cd(sp.arrival)}${ex.karten ? ` – Karte ${sp.no} bereitlegen` : ''}`
          : sp.status === 'transportiert'
            ? 'abtransportiert'
            : sp.status === 'tot'
              ? sp.triage?.sk === 'ex' ? 'tot, als tot gesichtet' : 'tot'
              : r >= 1
                ? `<b class="bad">Wird in ${cd(fc.t)} schlechter${to.dead ? ' (stirbt)' : ''}.</b> Es fehlt: ${esc(missingText(fc.missing) || 'Abtransport')}`
                : fc
                  ? `bleibt vorerst stabil (nächste Phase in ${cd(fc.t)})${fc.missing.length ? ` · besser mit: ${esc(missingText(fc.missing))}` : ''}`
                  : 'Verlauf abgeschlossen';
      return `<button class="pcard sk sk-${sp.sk} ${sp.status === 'transportiert' || sp.status === 'wartet' ? 'gone' : ''}" data-act="leadPat" data-p="${sp.no}"><span class="stripe"></span><span class="body">
        <span class="spread"><span class="no">${sp.no} · ${esc(sp.case.titel)}</span></span>
        <span class="mini"><span class="muted small">Soll</span> ${skTag(sp.sk)} <span class="muted small">gesichtet</span> ${skTag(sp.triage?.sk)}</span>
        <span class="small">${line}</span>
        ${run.length ? `<span class="mini">${run.map((i) => `<span class="run-chip ${i.done <= T ? 'on' : ''}">${esc(shortName(i.m))}${(i.ev.h || []).length ? ` · ${esc(i.ev.h.map((h) => helperName(sim, h)).join(', '))}` : ''}</span>`).join('')}</span>` : ''}
      </span></button>`;
    })
    .join('');
  const active = sim.patients.filter((p) => p.status === 'aktiv' || p.status === 'tot');
  const open = active.filter((p) => !p.triage).length;
  const danger = sim.patients.filter((p) => risk(p) >= 1).length;
  return `<div class="tiles">
      <div class="tile ${danger ? 'bad' : 'ok'}"><span class="big">${danger}</span><span class="muted small">${danger === 1 ? 'wird' : 'werden'} ohne Hilfe schlechter</span></div>
      <div class="tile"><span class="big">${open}</span><span class="muted small">noch nicht gesichtet</span></div>
      <div class="tile"><span class="big">${sim.helpers.filter((h) => h.pid && !h.busy).length}</span><span class="muted small">Helfer:innen frei</span></div>
      <div class="tile"><span class="big">${sim.ils.length}</span><span class="muted small">Funksprüche an die ILS</span></div>
    </div><div class="plist cols">${rows}</div>`;
}

function funkTab(ex, sim) {
  if (sim.ended) return '<p class="muted">Nach dem Ende sind keine Eingriffe mehr möglich.</p>';
  const quick = ['Achtung, Gefahr im Verzug – Eigenschutz beachten!', 'Die Einsatzleitung bittet um eine aktuelle Lagemeldung.', 'Ein weiterer Patient wurde gefunden.'];
  return `<div class="leadgrid">
    <section class="panel stack"><h2>Durchsage an alle</h2><form class="stack" data-form="msg"><input id="msgtext" type="text" name="text" maxlength="200" placeholder="Text der Durchsage" aria-label="Text der Durchsage" required><button class="btn primary" type="submit">Senden</button></form>
      <div class="row">${quick.map((q) => `<button class="btn sm" data-act="msgQuick" data-text="${esc(q)}">${esc(q)}</button>`).join('')}</div><p class="muted small">Erscheint auf allen Handys und am Beamer.</p></section>
    <section class="panel stack"><h2>Patient nachlegen</h2><form class="stack" data-form="addPatient"><select name="caseId" aria-label="Fall">${CASES.filter((c) => c.kontext.includes(ex.art)).map((c) => `<option value="${c.id}">${esc(SK[c.sk].color)} – ${esc(c.titel)} (${esc(c.id)})</option>`).join('')}</select><button class="btn" type="submit">Als Patient ${allPatients(ex).length + 1} hinzufügen</button></form>${ex.karten ? `<p class="muted small">Danach Karte ${allPatients(ex).length + 1} auslegen.</p>` : ''}</section>
    <section class="stack"><h2>Fahrzeuge und Einheiten</h2><div class="units">${unitRows(sim, sim.units, (u) => (['bereit', 'anfahrt'].includes(u.status) ? `<button class="btn sm" data-act="sendUnit" data-u="${u.id}">sofort da</button>` : ''))}</div></section>
    <section class="stack"><h2>Notiz für die Nachbesprechung</h2><form class="stack" data-form="note"><input id="notetext" type="text" name="text" maxlength="300" placeholder="z. B. Gute Übergabe an RTW 1" aria-label="Notiz" required><button class="btn" type="submit">Merken</button></form>
      ${notes(ex)}
      <h3>Funkprotokoll</h3><div class="log">${sim.ils.map((e) => `<div class="li"><span class="t">${fmt(e.t)}</span><span>${esc(ilsText(e))}</span></div>`).join('') || '<p class="muted">Noch keine Meldung an die ILS.</p>'}</div></section>
  </div>`;
}
export function notes(ex) {
  const ns = ex.events.filter((e) => e.type === 'note');
  return ns.length ? `<div class="log">${ns.map((e) => `<div class="li"><span class="t">${fmt(e.t)}</span><span>${esc(e.text)}</span></div>`).join('')}</div>` : '';
}

function teamTab(ex, sim) {
  return `<p class="muted">Nachzügler:innen treten mit dem Code <b>${esc(L.code)}</b> bei. Wer schon vor Ort ist, bleibt es auch nach dem Umsetzen.</p>${crewBoard(ex, sim)}`;
}

function beamerTab(ex, sim) {
  const now = [...ex.events].reverse().find((e) => e.type === 'beam')?.view || 'zeitraffer';
  const cur = [...ex.events].reverse().find((e) => e.type === 'beam');
  const b = (v, label) => `<button class="btn ${now === v ? 'primary' : ''}" data-act="beam" data-v="${v}">${label}</button>`;
  return `<section class="panel stack"><h2>Beamer-Fenster</h2><p class="muted">Am Beamer-PC <b>${esc(baseUrl().replace(/^https?:\/\/|\/$/g, ''))}</b> öffnen, „Beamer-Ansicht“ wählen und Code <b>${esc(L.code)}</b> eingeben – oder hier:</p><a class="btn" href="${esc(beamerUrl(L.code))}" target="_blank" rel="noopener">${icon.screen} Beamer-Fenster öffnen</a></section>
  ${
    sim.ended
      ? `<section class="panel stack"><h2>Nachbesprechung steuern</h2><p class="muted">Der Beamer folgt deiner Auswahl.</p>
      <div class="row">${b('zeitraffer', `${icon.play} Zeitraffer abspielen`)}${b('uebersicht', 'Ergebnis')}${sim.people.some((p) => p.unit) ? b('teams', 'Besatzungen') : ''}${b('fragen', 'Gesprächsimpulse')}</div>
      <span class="label">Einzelner Patient</span><div class="row">${sim.patients.filter((p) => p.status !== 'wartet').map((p) => `<button class="btn sm ${now === 'patient' && cur?.p === p.no ? 'primary' : ''}" data-act="beam" data-v="patient" data-p="${p.no}">${p.no}</button>`).join('')}</div></section>`
      : `<section class="panel stack"><p>Während der Übung zeigt der Beamer Uhr, Durchsagen, Funkmeldungen und Fahrzeuge – bewusst nicht den Zustand der Patienten. Die Übersicht sollen sich die Teilnehmenden selbst erarbeiten.</p><p class="muted">Nach dem Ende steuerst du hier Zeitraffer und Nachbesprechung.</p></section>`
  }`;
}

export function leadPatientSheet(p) {
  const { ex, sim } = S;
  const sp = sim.patients.find((x) => x.no === p);
  if (!sp) return '';
  const c = sp.case;
  const vit = FINDINGS.filter((f) => !f.long).map((f) => `<div class="finding"><span class="label">${esc(f.label)}</span><span class="v">${esc(formatFinding(f.k, sp.findings[f.k]))}</span></div>`).join('');
  const states = Object.entries(c.zustaende).filter(([id]) => id !== sp.stateId);
  return `<h2>${sp.no} · ${esc(c.titel)}</h2><div class="row">${skTag(sp.sk)}${sp.triage ? `<span class="muted small">gesichtet als</span>${skTag(sp.triage.sk)}` : '<span class="tag none">nicht gesichtet</span>'}</div>
    <p>${esc(sp.findings.bild)}</p><p class="small muted">${esc(c.hinweis)}</p>
    ${runningBlock(sim, sp, { control: false })}
    <span class="label">Tatsächliche Werte</span><div class="findings">${vit}</div>
    ${sp.measures.length ? `<span class="label">Maßnahmen</span><div class="log">${sp.measures.map((i) => `<div class="li ${i.cancelled ? 'x' : ''}"><span class="t">${fmt(i.start - sp.arrival)}</span><span>${esc(shortName(i.m))}${i.m === 'triage' ? ` → ${SK[i.ev.sk].color}` : ''} · ${esc((i.ev.h || []).map((h) => helperName(sim, h)).join(', '))}</span></div>`).join('')}</div>` : ''}
    ${
      sp.status === 'aktiv' && !sim.ended
        ? `<details class="more"><summary>Zustand von Hand ändern</summary><div class="units in">${states.map(([id, z]) => `<button class="unit" data-act="setState" data-p="${sp.no}" data-to="${id}">${z.dead ? '<span class="tag sk sk-ex">tot</span>' : skTag(z.sk)}<span class="small">${esc(z.befund?.bild || z.befund?.aeusserung || 'wie zu Beginn')}</span><span></span></button>`).join('')}</div></details>`
        : ''
    }
    <p class="small muted">${ex.karten ? `Karte Nr. ${sp.no}` : ''}</p>`;
}

// ───────────── Drucken ─────────────

function placementTable(ex) {
  const rows = ex.patients
    .map((p) => {
      const c = CASE[p.caseId];
      const krit = c.kritisch.map((k) => `${esc(k.label)} (${k.within != null ? `${fmt(k.within)} min` : `bis Ende Phase ${k.phase}`})`).join('<br>');
      return `<tr><td><b>${p.no}</b>${p.arrival ? `<div class="muted small">erst nach ${fmt(p.arrival)}</div>` : ''}</td><td>${skTag(c.sk)}</td><td><b>${esc(c.titel)}</b><div class="muted small">${esc(c.hinweis)}</div></td><td class="small">${krit || '–'}</td></tr>`;
    })
    .join('');
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Karte</th><th>Soll</th><th>Fall und Verlauf</th><th>Zeitkritisch</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

export function viewKarten() {
  const ex = S.ex;
  const n = Math.max(S.cards, ex ? ex.patients.length : 0);
  const cards = Array.from({ length: n }, (_, i) => i + 1).map(
    (no) => `<div class="patcard"><span class="k">Patient</span><span class="nr">${no}</span><div class="q">${qrSvg(`${baseUrl()}#p=${no}`, 'M')}</div><span class="small">In der App scannen oder Nummer eintippen</span></div>`,
  );
  return `${topbar({ title: 'Karten und Ablageplan', left: ex ? `<button class="iconbtn" data-act="go" data-view="lead" aria-label="Zurück">${icon.back}</button>` : backBtn(), right: `<button class="btn primary sm" data-act="print">Drucken</button>` })}
  <main class="wrap stack-lg">
    <div class="no-print notice stack"><p><b>Fertige Druckdatei:</b> Karten 1 bis 30, zwei große Karten je A4-Seite. Sie passen zu jeder Übung: einmal drucken, laminieren, immer wieder verwenden. Für eine Einklemmung die Karte zum Beispiel unter einen Stuhl legen.</p><div class="row"><a class="btn primary" href="${PDF_KARTEN}" target="_blank" rel="noopener">${icon.qr} Patientenkarten öffnen (PDF)</a></div><p class="muted small">„Drucken“ oben rechts druckt ${ex ? 'den Ablageplan und ' : ''}kleine Karten, vier je Seite.</p></div>
    <label class="field no-print"><span>Anzahl Karten</span><input type="number" min="1" max="60" value="${n}" data-change="cards" inputmode="numeric"></label>
    ${ex ? `<section class="stack"><h2>Ablageplan: ${esc(ex.title)}</h2><p class="muted">Nur für die Übungsleitung.</p>${placementTable(ex)}</section>` : ''}
    <section class="patcards ${ex ? 'pbreak' : ''}">${cards.join('')}</section>
  </main>`;
}

