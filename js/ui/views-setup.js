// Startseite, Training einrichten, Live-Übung einrichten, Beitreten.
import { S, VIDEO } from './state.js';
import { esc, icon } from './h.js';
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
  // Heute noch dabei gewesen: ganz oben zurück in die Übung
  const [eben] = live.filter((r) => Date.now() - r.at < 12 * 3600e3);
  const offen = (r) => `<button class="btn sm" data-act="reconnect" data-code="${esc(r.code)}" data-role="${r.role}">Öffnen</button>`;
  const weg = (view, ic, titel, text) =>
    `<button class="weg" data-act="go" data-view="${view}"><span class="weg-icon">${ic}</span><span class="grow"><strong>${titel}</strong><span class="muted">${text}</span></span>${icon.next}</button>`;
  const frueher = [
    ...live.map((r) => `<div class="unit"><span class="type">${ROLE[r.role]}</span><div><b>${esc(r.title || 'Übung')}</b><div class="muted small">Code ${esc(r.code)} · ${when(r.at)}</div></div><span class="row nowrap">${offen(r)}<button class="iconbtn" data-act="forget" data-code="${esc(r.code)}" data-role="${r.role}" aria-label="Aus der Liste entfernen">${icon.close}</button></span></div>`),
    ...solo.map((r) => `<div class="unit"><span class="type">Allein</span><div><b>${esc(r.title)}</b><div class="muted small">${when(r.created)}${r.ended ? ' · beendet' : ' · angehalten'}</div></div><span class="row nowrap"><button class="btn sm" data-act="resume" data-id="${esc(r.id)}" data-mode="${esc(r.mode)}">Öffnen</button><button class="iconbtn" data-act="confirm" data-what="del" data-id="${esc(r.id)}" data-mode="${esc(r.mode)}" aria-label="Löschen">${icon.close}</button></span></div>`),
  ];
  return `${topbar({ title: 'DPS Sanitätsdienst', sub: 'Dynamische Patientensimulation', left: '<img class="logo" src="icons/icon.svg" alt="" width="36" height="36">' })}
  <main class="wrap start">
    <h1>Was möchtest du tun?</h1>
    ${eben ? `<button class="weg zurueck" data-act="reconnect" data-code="${esc(eben.code)}" data-role="${eben.role}"><span class="grow"><strong>Zurück zur Übung</strong><span>${esc(eben.title || 'Übung')} · Code ${esc(eben.code)}</span></span>${icon.next}</button>` : ''}
    ${
      preview
        ? ''
        : `<section class="weg mitmachen"><span class="weg-icon">${icon.qr}</span><span class="grow"><h2>Mitmachen</h2><span class="muted">Den Code zeigt der Beamer</span></span>
      <form class="row nowrap" data-form="code"><input id="codein" class="codein" type="text" name="code" maxlength="5" placeholder="CODE" autocapitalize="characters" autocomplete="off" spellcheck="false" aria-label="Code der Übung"><button class="btn primary big" type="submit">Weiter</button></form>
      <button class="btn block" data-act="scan">Oder QR-Code scannen</button></section>`
    }
    ${weg('solo', icon.person, 'Allein trainieren', 'Geht auch ohne Internet')}
    ${preview ? '' : weg('lead-setup', icon.people, 'Übung leiten', 'Planen, Beamer, Karten')}
    <div class="neu-hier">
      ${
        preview
          ? ''
          : `<section class="film" aria-label="Einführungsvideo"><video id="film" playsinline preload="none" poster="icons/video-startbild.jpg" src="${VIDEO}einfuehrung.mp4"><track kind="captions" src="${VIDEO}einfuehrung.vtt" srclang="de" label="Untertitel"></video>
        <button class="film-start" data-act="film" aria-label="Einführungsvideo abspielen, 4 Minuten"><span>${icon.play} Abspielen · 4 min</span></button></section>`
      }
      <button class="btn" data-act="go" data-view="help">${icon.info} Anleitung zum Nachlesen</button></div>
    ${frueher.length ? `<details class="more"><summary>Frühere Übungen (${frueher.length})</summary><div class="units in">${frueher.join('')}</div></details>` : ''}
    <p class="muted small"><b>Nur für den Dienstgebrauch.</b> Alle Fälle sind Übungsfälle. Vor dem Einsatz von der Ausbildungsleitung bzw. ärztlich prüfen lassen.</p>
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
