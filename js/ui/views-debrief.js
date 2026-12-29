// Auswertung und Debriefing nach PEARLS.
import { S } from './state.js';
import { esc, fmt, skTag, icon } from './h.js';
import { topbar } from './views-run.js';
import { evaluate, OUTCOME_LABEL } from '../evaluate.js';
import { timeline } from './timeline.js';
import { notes } from './views-lead.js';
import { teamCards, teamMatrix } from './teams.js';
import { SK, ITEMS } from '../data/measures.js';

const VERDICT = { richtig: ['ok', 'richtig'], unter: ['bad', 'zu niedrig (Untertriage)'], ueber: ['warn', 'zu hoch (Übertriage)'] };
const KSTAT = { ok: ['ok', 'rechtzeitig'], spaet: ['warn', 'verspätet'], fehlt: ['bad', 'nicht erfolgt'], abtransport: ['', 'vorher abtransportiert'], offen: ['', 'noch offen'] };

export function viewDebrief() {
  const { ex, sim } = S.debrief;
  const ev = evaluate(ex, sim);
  const s = ev.summary;
  const tile = (big, label, cls = '') => `<div class="tile ${cls}"><span class="big">${big}</span><span class="muted small">${label}</span></div>`;
  const lm = s.lagemeldung;
  const lmText = lm
    ? `${fmt(lm.t)}${lm.counts ? ` · gemeldet ${['I', 'II', 'III', 'ex'].map((k) => `${lm.counts[k] ?? 0} ${SK[k].color}`).join(' / ')} · tatsächlich ${['I', 'II', 'III', 'ex'].map((k) => `${lm.truth[k] ?? 0} ${SK[k].color}`).join(' / ')}` : ''}`
    : 'keine';
  const live = ex.mode === 'live';
  return `${topbar({ title: 'Auswertung', sub: esc(ex.title), left: `<button class="iconbtn" ${live ? 'data-act="go" data-view="lead"' : 'data-act="home"'} aria-label="Zurück">${icon.back}</button>`, right: window.DPS_PREVIEW ? '' : `<button class="btn sm" data-act="print">Drucken</button>` })}
  <main class="wrap stack-lg">
    <section class="tiles">
      ${tile(s.patients, 'Patienten')}
      ${tile(s.tot, 'verstorben', s.tot ? 'bad' : 'ok')}
      ${tile(s.schlechter, 'verschlechtert', s.schlechter ? 'bad' : '')}
      ${tile(s.besser, 'gebessert', s.besser ? 'ok' : '')}
      ${tile(`${s.richtig}/${s.patients - s.ungesichtet}`, 'richtig gesichtet')}
      ${tile(s.unter, 'Untertriage', s.unter ? 'bad' : 'ok')}
      ${tile(s.allTriagedAt != null ? fmt(s.allTriagedAt) : '–', 'alle gesichtet nach')}
      ${tile(`${s.kritischOk}/${s.kritischAll}`, 'zeitkritische Maßnahmen rechtzeitig')}
    </section>
    <section class="panel stack">
      <div class="checks">
        <div><span class="dot ${lm ? 'ok' : 'bad'}"></span><span><b>${ex.ils === 'pool' ? 'Erste Nachforderung' : 'Lagemeldung'}:</b> ${lmText}</span></div>
        <div><span class="dot ${s.ungesichtet ? 'bad' : 'ok'}"></span><span><b>Ungesichtet geblieben:</b> ${s.ungesichtet}</span></div>
        <div><span class="dot ${s.schaedlich ? 'bad' : 'ok'}"></span><span><b>Problematische Maßnahmen:</b> ${s.schaedlich}</span></div>
        <div><span class="dot"></span><span><b>Abtransportiert:</b> ${s.transportiert} von ${s.patients}</span></div>
      </div>
      ${ev.helpers.length ? `<div class="stack"><span class="label">Auslastung der Helfer:innen</span><div class="inv">${ev.helpers.map((h) => `<div><span>${esc(h.name)}</span><b>${Math.round(h.share * 100)} %</b></div>`).join('')}</div></div>` : ''}
      ${Object.keys(ev.used).length ? `<div class="stack"><span class="label">Verbrauchtes Material</span><div class="inv">${Object.entries(ev.used).map(([k, n]) => `<div><span>${esc(ITEMS[k].name)}</span><b>${n}</b></div>`).join('')}</div></div>` : ''}
    </section>
    <section class="panel stack"><h2>Verlauf</h2>${timeline(sim)}</section>
    ${live && notes(ex) ? `<section class="panel stack"><h2>Notizen aus der Übung</h2>${notes(ex)}</section>` : ''}
    ${live && ev.teams.length ? `<section class="stack"><h2>Besatzungen</h2>${teamCards(ev.teams)}<div class="panel stack"><h3>Wer war wo?</h3>${teamMatrix(ev.teams, ev.patients)}</div></section>` : ''}
    <section class="stack"><h2>Patienten</h2>${ev.patients.map(patientCard).join('')}</section>
    <section class="panel pearls">
      <h2>Debriefing nach PEARLS</h2>
      <div><b>1 · Reaktion</b><ul>${ev.pearls.reaktion.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <div><b>2 · Beschreibung</b><ul>${ev.pearls.beschreibung.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <div><b>3 · Analyse</b><ul>${ev.pearls.analyse.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <div><b>4 · Zusammenfassung</b><ul>${ev.pearls.zusammenfassung.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
    </section>
    <section class="row no-print">
      ${live ? `<button class="btn primary" data-act="go" data-view="lead">Beamer für die Nachbesprechung steuern</button>` : `<button class="btn primary" data-act="again">Gleiche Übung noch einmal</button>`}
      ${window.DPS_PREVIEW ? '' : `<button class="btn" data-act="exportJson">Daten exportieren (JSON)</button>`}
      ${live ? `<button class="btn" data-act="againLive">Neue Übung mit demselben Szenario</button><button class="btn danger" data-act="confirm" data-what="delLive">Übung vom Server löschen</button>` : ''}
      <button class="btn ghost" data-act="home">Zur Startseite</button>
    </section>
  </main>`;
}

function patientCard(p) {
  const tri = p.triage;
  const ver = tri ? VERDICT[tri.verdict] : null;
  const outcomeCls = { tot: 'bad', schlechter: 'bad', besser: 'ok', gleich: 'plain', tot_initial: 'plain' }[p.outcome];
  const head = `<summary class="sk sk-${p.startSk}"><span class="stripe"></span>
    <span><b>Patient ${p.no}: ${esc(p.titel)}</b><span class="muted small" style="display:block">${tri ? `gesichtet ${SK[tri.sk].color} nach ${fmt(tri.t)}` : 'nicht gesichtet'} · ${p.transport ? `abtransportiert nach ${fmt(p.transport.t)}` : p.status === 'tot' ? 'tot' : 'vor Ort'}</span></span>
    <span class="tag ${outcomeCls}">${OUTCOME_LABEL[p.outcome]}</span></summary>`;
  const checks = [];
  if (tri) checks.push(`<div><span class="dot ${ver[0]}"></span><span>Sichtung ${skTag(tri.sk)} – Soll ${skTag(tri.truth)}: ${ver[1]}</span></div>`);
  else checks.push(`<div><span class="dot bad"></span><span>Nicht gesichtet (Soll zuletzt ${skTag(p.endSk)})</span></div>`);
  if (p.retriage) checks.push(`<div><span class="dot ${VERDICT[p.retriage.verdict][0]}"></span><span>Nachsichtung ${skTag(p.retriage.sk)} – Soll ${skTag(p.retriage.truth)}</span></div>`);
  for (const k of p.kritisch) {
    const [cls, txt] = KSTAT[k.status];
    checks.push(`<div><span class="dot ${cls}"></span><span>${esc(k.label)}: ${txt}${k.t != null ? ` (${fmt(k.t)}, Ziel ${fmt(k.deadline)})` : ` (Ziel ${fmt(k.deadline)})`}</span></div>`);
  }
  for (const h of p.schaedlich) checks.push(`<div><span class="dot bad"></span><span>Bei ${fmt(h.t)}: ${esc(h.hint)}</span></div>`);
  if (p.transport?.unpassend) checks.push(`<div><span class="dot warn"></span><span>Kritischer Patient (rot) mit einem KTW transportiert.</span></div>`);
  const verlauf = p.phases.length
    ? `<div class="row">${skTag(p.startSk)}${p.phases.map((x) => `<span class="muted">→</span>${x.dead ? '<span class="tag sk sk-ex">tot</span>' : skTag(x.to)}`).join('')}</div>`
    : '';
  const verpasst = p.verpasst.length
    ? `<div class="stack"><span class="label">Was am Phasenende fehlte</span><ul class="prose small">${p.verpasst.map((v) => `<li>Ende Phase ${v.phase}: ${esc(v.text)}${v.bad ? ' (zusätzlich ungünstige Maßnahme)' : ''}</li>`).join('')}</ul></div>`
    : '';
  const tl = p.timeline.length
    ? `<div class="stack"><span class="label">Maßnahmen (Zeit ab Auffinden)</span><div class="log">${p.timeline.map((x) => `<div class="li ${x.cancelled ? 'x' : ''}"><span class="t">${fmt(x.t)}</span><span>${esc(x.name)}${x.sk ? ` → ${SK[x.sk].color}` : ''}${x.who ? ` · ${esc(x.who)}` : ''}</span></div>`).join('')}</div></div>`
    : '<p class="muted small">Keine Maßnahmen.</p>';
  return `<details class="pe">${head}<div class="in">
    <p class="small"><b>Lernziel:</b> ${esc(p.lernziel)}</p>
    ${p.crews.length ? `<p class="small"><b>Versorgt durch:</b> ${p.crews.map(esc).join(', ')}</p>` : ''}
    ${verlauf}
    <div class="checks">${checks.join('')}</div>
    ${verpasst}
    ${tl}
  </div></details>`;
}
