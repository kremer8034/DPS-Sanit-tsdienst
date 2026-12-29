// Startseite, Training einrichten, Live-Übung einrichten, Beitreten.
import { S, PDF_KARTEN, VIDEO } from './state.js';
import { esc, icon } from './h.js';
import { demoHtml } from './demo.js';
import { topbar, backBtn } from './views-run.js';
import { SCENARIOS } from '../data/scenarios.js';
import { LEVELS } from '../data/measures.js';
import { listExercises, load } from '../store.js';
import { sessions } from '../live.js';
import { simulate } from '../engine.js';

const ROLE = { player: 'Mitmachen', trainer: 'Leitung' };
const when = (t) => new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });

export function viewHome() {
  const live = sessions();
  const solo = listExercises().slice(0, 4);
  const preview = window.DPS_PREVIEW;
  const zeile = (attr, ic, titel, text, tag = 'button') =>
    `<${tag} class="hilfe" ${attr}><span class="hilfe-icon">${ic}</span><span class="grow"><b>${titel}</b><span class="muted small">${text}</span></span>${icon.next}</${tag}>`;
  const weg = (view, ic, titel, text, schritte) =>
    `<button class="weg" data-act="go" data-view="${view}"><span class="weg-icon">${ic}</span><strong>${titel}</strong><span class="muted">${text}</span><span class="weg-schritte">${schritte.map((x) => `<span>${x}</span>`).join('')}</span><span class="weg-los">${icon.next}</span></button>`;
  // Heute noch dabei gewesen: ganz oben zurück in die Übung
  const [eben] = live.filter((r) => Date.now() - r.at < 12 * 3600e3);
  const zurueck = eben
    ? `<button class="zurueck" data-act="reconnect" data-code="${esc(eben.code)}" data-role="${eben.role}"><span class="grow"><b>Zurück zur Übung</b><span class="small">${esc(eben.title || 'Übung')} · Code ${esc(eben.code)} · ${ROLE[eben.role]}</span></span>${icon.next}</button>`
    : '';
  const laufend = live.length
    ? `<section class="stack"><h2>Deine letzten Gruppenübungen</h2><div class="units">${live.map((r) => `<div class="unit"><span class="type">${ROLE[r.role]}</span><div><b>${esc(r.title || 'Übung')}</b><div class="muted small">Code ${esc(r.code)} · ${when(r.at)}</div></div><span class="row nowrap"><button class="btn sm" data-act="reconnect" data-code="${esc(r.code)}" data-role="${r.role}">Öffnen</button><button class="iconbtn" data-act="forget" data-code="${esc(r.code)}" data-role="${r.role}" aria-label="Aus der Liste entfernen">${icon.close}</button></span></div>`).join('')}</div></section>`
    : '';
  const allein = solo.length
    ? `<section class="stack"><h2>Deine letzten Trainings</h2><div class="units">${solo.map((r) => `<div class="unit"><span class="type">Allein</span><div><b>${esc(r.title)}</b><div class="muted small">${when(r.created)}${r.ended ? ' · beendet' : ' · angehalten'}</div></div><span class="row nowrap"><button class="btn sm" data-act="resume" data-id="${esc(r.id)}" data-mode="${esc(r.mode)}">Öffnen</button><button class="iconbtn" data-act="confirm" data-what="del" data-id="${esc(r.id)}" data-mode="${esc(r.mode)}" aria-label="Löschen">${icon.close}</button></span></div>`).join('')}</div></section>`
    : '';
  return `${topbar({ title: 'DPS Sanitätsdienst', sub: 'Dynamische Patientensimulation', left: '<img class="logo" src="icons/icon.svg" alt="" width="36" height="36">' })}
  <main class="start">
    <div class="buehne"><div class="buehne-in">
      <section class="hero"><h1>Patienten, die sich verändern.</h1>
        <p class="muted">Jede Maßnahme kostet Zeit, Material ist knapp. Was ihr tut oder lasst, entscheidet, wie es weitergeht.</p></section>
      ${zurueck}
      ${
        preview
          ? ''
          : `<section class="mitmachen stack"><h2>Bei einer Übung mitmachen</h2>
        <form class="row nowrap" data-form="code"><input id="codein" class="codein" type="text" name="code" maxlength="5" placeholder="CODE" autocapitalize="characters" autocomplete="off" spellcheck="false" aria-label="Code der Übung"><button class="btn primary big" type="submit">Weiter</button></form>
        <div class="mitmachen-fuss"><p class="muted small">Den Code zeigt die Übungsleitung, meist am Beamer.</p><button class="btn sm" data-act="scan">${icon.qr} QR-Code scannen</button></div></section>`
      }
      ${demoHtml()}
    </div></div>
    <div class="wrap start-in">
      ${laufend}
      <section class="stack"><h2>${preview ? 'Ausprobieren' : 'Oder selbst eine Übung starten'}</h2><div class="wege">
        ${weg('solo', icon.person, 'Allein trainieren', 'Eine ganze Lage auf diesem Gerät. Geht auch ohne Internet.', ['Lage wählen', 'Versorgen', 'Auswerten'])}
        ${preview ? '' : weg('lead-setup', icon.people, 'Übung leiten', 'Für die Gruppe. Alle machen mit dem eigenen Handy mit.', ['Anlegen', 'Beamer zeigen', 'Auswerten'])}
      </div></section>
      ${allein}
      <div class="hilfen">
        <section class="stack"><h2>Zum ersten Mal dabei?</h2>
          <div class="hilfe-liste">
          ${preview ? '' : `<a class="film" href="${VIDEO}"><span class="film-bild"><img src="${VIDEO}titelbild.jpg" alt="" width="1280" height="720" loading="lazy"><span class="film-play">${icon.play}</span></span><span class="film-text"><b>Einführungsvideo</b><span class="muted small">4 Minuten: anmelden, versorgen, funken</span></span></a>`}
          ${zeile('data-act="go" data-view="help"', icon.info, 'Anleitung', 'Ablauf und Regeln zum Nachlesen')}</div></section>
        ${
          preview
            ? ''
            : `<section class="stack"><h2>Für die Übungsleitung</h2><div class="hilfe-liste">
          ${zeile(`href="${PDF_KARTEN}" target="_blank" rel="noopener"`, icon.qr, 'Patientenkarten drucken', 'PDF mit den QR-Codes zum Auslegen', 'a')}
          ${zeile('data-act="sheet" data-type="beamer"', icon.screen, 'Beamer-Ansicht öffnen', 'Beitritts-Code, Übungsuhr und Nachbesprechung')}
          ${zeile('data-act="library"', icon.search, 'Fallbibliothek', 'Alle Fälle mit Lösungen, nur mit Leitungscode')}</div></section>`
        }
      </div>
      <p class="muted small"><b>Nur für den Dienstgebrauch.</b> Alle Fälle sind Übungsfälle. Vor dem Einsatz von der Ausbildungsleitung bzw. ärztlich prüfen lassen.</p>
    </div>
  </main>`;
}

export function seg(name, options, value) {
  return `<div class="seg" role="radiogroup">${options
    .map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" data-change="form" ${String(value) === String(v) ? 'checked' : ''}><span>${esc(l)}</span></label>`)
    .join('')}</div>`;
}

export function scenarioPicker(f, heading) {
  const cards = SCENARIOS.map(
    (s) => `<label><input type="radio" name="scenario" value="${s.id}" data-change="form" ${f.scenario === s.id ? 'checked' : ''}><span class="card"><strong>${esc(s.name)}</strong><span class="muted small">${esc(s.kurz)}</span></span></label>`,
  ).join('');
  const s = SCENARIOS.find((x) => x.id === f.scenario);
  const detail = s
    ? `<div class="notice stack"><p>${esc(s.lage)}</p><p class="small muted">Lernziele: ${s.lernziele.map(esc).join(' · ')}</p></div>`
    : `<div class="panel stack">
        <label class="field"><span>Anzahl Patienten</span><input type="number" name="count" min="2" max="30" value="${esc(f.count)}" data-change="form" inputmode="numeric"></label>
        <div class="field"><span>Art der Lage</span>${seg('kontext', [['manv', 'Alle gleichzeitig (MANV)'], ['sandienst', 'Nacheinander (Sanitätsdienst)']], f.kontext)}</div></div>`;
  return `<section class="stack"><h2>${heading}</h2><div class="scen" role="radiogroup" aria-label="Szenario">${cards}
    <label><input type="radio" name="scenario" value="zufall" data-change="form" ${f.scenario === 'zufall' ? 'checked' : ''}><span class="card"><strong>Zufällige Lage</strong><span class="muted small">Jedes Mal andere Patienten</span></span></label></div>${detail}</section>`;
}

const levelSeg = (f, name = 'level') => seg(name, LEVELS.filter((l) => l.id !== 'na').map((l) => [l.id, l.name]), f[name]);

export const soloForm = () => (S.form.solo ||= { scenario: 'einstieg', level: 'san', phase: '5', helpers: 'auto', count: '6', kontext: 'manv' });

export function viewSolo() {
  const f = soloForm();
  return `${topbar({ title: 'Allein trainieren', left: backBtn() })}
  <main class="wrap narrow withbar">
    <form class="stack-lg" data-form="startSolo" data-key="solo">
      ${scenarioPicker(f, 'Szenario wählen')}
      <details class="more"><summary>Anpassen <span class="muted">– Qualifikation, Tempo, Helfer:innen</span></summary><div class="stack-lg in">
        <section class="stack"><h3>Eure Qualifikation</h3>${levelSeg(f)}</section>
        <section class="stack"><h3>Tempo: Dauer einer Phase</h3>${seg('phase', [['3', '3 min'], ['5', '5 min'], ['10', '10 min'], ['15', '15 min']], f.phase)}<p class="muted small">Jeder Patient durchläuft fünf Phasen.</p></section>
        <section class="stack"><h3>Helfer:innen zu Beginn</h3>${seg('helpers', [['auto', 'wie Szenario'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['6', '6']], f.helpers)}</section>
      </div></details>
      <div class="startbar"><button class="btn primary block big" type="submit">${icon.play} Starten</button></div>
    </form>
  </main>`;
}

// Fahrzeugwahl nur, wenn die Leitung sie den Teilnehmenden überlässt
function vehicleChoice(j, f) {
  if (j.cfg.wahl !== 'selbst') return '';
  const sim = simulate({ ...j.cfg, mode: 'live', events: j.events, clock: { start: null }, endedAt: null }, -1);
  const us = sim.units.filter((u) => u.seats);
  return `<section class="stack"><h3>Dein Fahrzeug</h3><div class="scen" role="radiogroup" aria-label="Fahrzeug">${us
    .map((u) => {
      const on = sim.people.filter((p) => p.unit === u.id);
      const full = on.length >= u.seats;
      return `<label><input type="radio" name="unit" value="${u.id}" data-change="form" ${f.unit === u.id && !full ? 'checked' : ''} ${full ? 'disabled' : ''}><span class="card ${full ? 'full' : ''}"><strong>${esc(u.name)}</strong><span class="muted small">${full ? 'voll besetzt' : `${u.seats - on.length} ${u.seats - on.length === 1 ? 'Platz' : 'Plätze'} frei`}${on.length ? ` · ${on.map((p) => esc(p.name)).join(', ')}` : ''}</span></span></label>`;
    })
    .join('')}</div></section>`;
}

export function viewJoin() {
  const j = S.join;
  const f = (S.form.join ||= { name: load('name', ''), unit: '', level: load('level') || j.cfg.level });
  return `${topbar({ title: 'Mitmachen', left: backBtn() })}
  <main class="wrap narrow withbar">
    <form class="stack-lg" data-form="join" data-key="join">
      <section class="panel stack"><span class="label">Übung ${esc(j.code)}</span><h2>${esc(j.cfg.title)}</h2></section>
      <label class="field"><span>Dein Vorname oder Rufname</span><input id="joinname" type="text" name="name" maxlength="24" value="${esc(f.name)}" autocomplete="given-name" required data-change="form"></label>
      ${vehicleChoice(j, f)}
      <section class="stack"><h3>Deine Qualifikation</h3>${levelSeg(f)}<p class="muted small">Bestimmt, welche Maßnahmen du durchführen darfst.</p></section>
      ${j.cfg.wahl === 'selbst' || !j.cfg.units?.some((u) => u.seats) ? '' : '<p class="notice">Auf welches Fahrzeug du kommst, legt die Übungsleitung fest.</p>'}
      <p class="muted small">Dein Name ist für Mitspielende und Übungsleitung sichtbar und wird nach rund 30 Tagen gelöscht.</p>
      <div class="startbar"><button class="btn primary block big" type="submit" ${S.busy ? 'disabled' : ''}>Mitmachen</button></div>
    </form>
  </main>`;
}
