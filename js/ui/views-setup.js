// Startseite, Training einrichten, Live-Übung einrichten, Beitreten.
import { S } from './state.js';
import { esc, icon } from './h.js';
import { topbar, backBtn } from './views-run.js';
import { SCENARIOS } from '../data/scenarios.js';
import { LEVELS } from '../data/measures.js';
import { listExercises, load } from '../store.js';
import { sessions } from '../live.js';

const ROLE = { player: 'Mitmachen', trainer: 'Leitung' };
const when = (t) => new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });

export function viewHome() {
  const live = sessions();
  const solo = listExercises().slice(0, 4);
  const preview = window.DPS_PREVIEW;
  return `${topbar({ title: 'DPS Sanitätsdienst', sub: 'Dynamische Patientensimulation' })}
  <main class="wrap narrow stack-lg">
    <section class="hero"><h1>Patienten, die sich verändern.</h1>
      <p class="muted">Jede Maßnahme kostet Zeit, Material ist knapp. Was ihr tut – oder lasst –, entscheidet, wie es weitergeht.</p></section>
    ${
      preview
        ? ''
        : `<section class="panel stack joinbox"><h2>Bei einer Übung mitmachen</h2>
      <form class="row nowrap" data-form="code"><input id="codein" class="codein" type="text" name="code" maxlength="5" placeholder="CODE" autocapitalize="characters" autocomplete="off" spellcheck="false" aria-label="Code der Übung"><button class="btn primary big" type="submit">Weiter</button></form>
      <p class="muted small">Den Code oder QR-Code zeigt die Übungsleitung, meist am Beamer.</p></section>`
    }
    <section class="choices">
      <button class="choice alt2" data-act="go" data-view="solo"><strong>Allein trainieren</strong><span class="muted">Eine ganze Lage auf diesem Gerät. Geht auch ohne Internet.</span></button>
      ${preview ? '' : `<button class="choice alt" data-act="go" data-view="lead-setup"><strong>Übung leiten</strong><span class="muted">Gruppenübung starten: Alle machen mit dem eigenen Handy mit.</span></button>`}
    </section>
    ${
      live.length || solo.length
        ? `<section class="stack"><span class="label">Weitermachen</span><div class="units">
      ${live.map((r) => `<div class="unit"><span class="type">${ROLE[r.role]}</span><div><b>${esc(r.title || 'Übung')}</b><div class="muted small">Code ${esc(r.code)} · ${when(r.at)}</div></div><span class="row nowrap"><button class="btn sm" data-act="reconnect" data-code="${esc(r.code)}" data-role="${r.role}">Öffnen</button><button class="iconbtn" data-act="forget" data-code="${esc(r.code)}" data-role="${r.role}" aria-label="Aus der Liste entfernen">${icon.close}</button></span></div>`).join('')}
      ${solo.map((r) => `<div class="unit"><span class="type">Allein</span><div><b>${esc(r.title)}</b><div class="muted small">${when(r.created)}${r.ended ? ' · beendet' : ' · angehalten'}</div></div><span class="row nowrap"><button class="btn sm" data-act="resume" data-id="${esc(r.id)}" data-mode="${esc(r.mode)}">Öffnen</button><button class="iconbtn" data-act="confirm" data-what="del" data-id="${esc(r.id)}" data-mode="${esc(r.mode)}" aria-label="Löschen">${icon.close}</button></span></div>`).join('')}
      </div></section>`
        : ''
    }
    <section class="row"><button class="btn" data-act="go" data-view="help">Anleitung</button>${preview ? '' : `<button class="btn" data-act="sheet" data-type="beamer">${icon.screen} Beamer-Ansicht öffnen</button><button class="btn" data-act="library">Fallbibliothek</button>`}</section>
    <p class="muted small">Alle Fälle sind Übungsfälle. Vor dem Einsatz von der Ausbildungsleitung bzw. ärztlich prüfen lassen.</p>
  </main>`;
}

function seg(name, options, value) {
  return `<div class="seg" role="radiogroup">${options
    .map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" data-change="form" ${String(value) === String(v) ? 'checked' : ''}><span>${esc(l)}</span></label>`)
    .join('')}</div>`;
}

function scenarioPicker(f, live) {
  const cards = SCENARIOS.map(
    (s) => `<label><input type="radio" name="scenario" value="${s.id}" data-change="form" ${f.scenario === s.id ? 'checked' : ''}><span class="card"><strong>${esc(s.name)}</strong><span class="muted small">${esc(s.kurz)}</span></span></label>`,
  ).join('');
  const s = SCENARIOS.find((x) => x.id === f.scenario);
  const detail = s
    ? `<div class="notice stack"><p>${esc(s.lage)}</p><p class="small muted">Lernziele: ${s.lernziele.map(esc).join(' · ')}</p></div>`
    : `<div class="panel stack">
        <label class="field"><span>Anzahl Patienten</span><input type="number" name="count" min="2" max="30" value="${esc(f.count)}" data-change="form" inputmode="numeric"></label>
        <div class="field"><span>Art der Lage</span>${seg('kontext', [['manv', 'Alle gleichzeitig (MANV)'], ['sandienst', 'Nacheinander (Sanitätsdienst)']], f.kontext)}</div></div>`;
  return `<section class="stack"><h2>${live ? '1 · Szenario wählen' : 'Szenario wählen'}</h2><div class="scen" role="radiogroup" aria-label="Szenario">${cards}
    <label><input type="radio" name="scenario" value="zufall" data-change="form" ${f.scenario === 'zufall' ? 'checked' : ''}><span class="card"><strong>Zufällige Lage</strong><span class="muted small">Jedes Mal andere Patienten</span></span></label></div>${detail}</section>`;
}

const levelSeg = (f, name = 'level') => seg(name, LEVELS.filter((l) => l.id !== 'na').map((l) => [l.id, l.name]), f[name]);

export const soloForm = () => (S.form.solo ||= { scenario: 'einstieg', level: 'san', phase: '5', helpers: 'auto', count: '6', kontext: 'manv' });
export const leadForm = () => (S.form.lead ||= { scenario: 'kleinbus', level: 'san', phase: '10', hands: '1', karten: 'ja', trupps: '', count: '10', kontext: 'manv' });

export function viewSolo() {
  const f = soloForm();
  return `${topbar({ title: 'Allein trainieren', left: backBtn() })}
  <main class="wrap narrow withbar">
    <form class="stack-lg" data-form="startSolo" data-key="solo">
      ${scenarioPicker(f, false)}
      <details class="more"><summary>Anpassen <span class="muted">– Qualifikation, Tempo, Helfer:innen</span></summary><div class="stack-lg in">
        <section class="stack"><h3>Eure Qualifikation</h3>${levelSeg(f)}</section>
        <section class="stack"><h3>Tempo: Dauer einer Phase</h3>${seg('phase', [['3', '3 min'], ['5', '5 min'], ['10', '10 min'], ['15', '15 min']], f.phase)}<p class="muted small">Jeder Patient durchläuft fünf Phasen.</p></section>
        <section class="stack"><h3>Helfer:innen zu Beginn</h3>${seg('helpers', [['auto', 'wie Szenario'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['6', '6']], f.helpers)}</section>
      </div></details>
      <div class="startbar"><button class="btn primary block big" type="submit">${icon.play} Starten</button></div>
    </form>
  </main>`;
}

export function viewLeadSetup() {
  const f = leadForm();
  return `${topbar({ title: 'Übung leiten', left: backBtn() })}
  <main class="wrap narrow withbar">
    <form class="stack-lg" data-form="startLead" data-key="lead">
      ${scenarioPicker(f, true)}
      <section class="stack"><h2>2 · Wo sind die Patienten?</h2>${seg('karten', [['ja', 'Als Karten im Raum'], ['nein', 'Als Liste auf dem Handy']], f.karten)}
        <p class="muted small">${f.karten === 'ja' ? 'Nummerierte Papierkarten liegen im Raum. Die Teilnehmenden gehen hin und scannen sie. Die Karten druckst du einmal und verwendest sie immer wieder.' : 'Ohne Vorbereitung: Alle sehen alle Patienten sofort auf dem Handy. Gut für kleine Gruppen oder einen schnellen Einstieg.'}</p></section>
      <details class="more"><summary>Anpassen <span class="muted">– Tempo, Trupps, Besetzung</span></summary><div class="stack-lg in">
        <section class="stack"><h3>Tempo: Dauer einer Phase</h3>${seg('phase', [['5', '5 min'], ['10', '10 min'], ['15', '15 min'], ['20', '20 min']], f.phase)}<p class="muted small">Fünf Phasen pro Patient. Du kannst jederzeit unterbrechen oder früher beenden.</p></section>
        <section class="stack"><h3>Jede Person spielt</h3>${seg('hands', [['1', 'eine Helfer:in'], ['2', 'zwei Helfer:innen']], f.hands)}<p class="muted small">Zwei ist sinnvoll, wenn ihr weniger Personen als Patienten seid.</p></section>
        <section class="stack"><h3>Trupps</h3><label class="field"><span>Namen, mit Komma getrennt</span><input type="text" name="trupps" value="${esc(f.trupps)}" placeholder="z. B. Trupp 1, Trupp 2" data-change="form"></label><p class="muted small">Leer lassen, wenn alle ihren Trupp selbst eintragen sollen.</p></section>
        <section class="stack"><h3>Übliche Qualifikation</h3>${levelSeg(f)}<p class="muted small">Vorauswahl beim Beitritt. Jede Person kann ihre eigene angeben.</p></section>
      </div></details>
      ${load('pin') ? '' : `<section class="stack"><h2>3 · Leitungscode</h2><label class="field"><span>Schützt Übungen und Lösungen</span><input id="pin" type="password" name="pin" autocomplete="current-password" required></label><p class="muted small">Wird auf diesem Gerät gemerkt.</p></section>`}
      <div class="startbar"><button class="btn primary block big" type="submit" ${S.busy ? 'disabled' : ''}>Übung anlegen</button></div>
    </form>
  </main>`;
}

export function viewJoin() {
  const j = S.join;
  const f = (S.form.join ||= { name: load('name', ''), trupp: '', level: load('level') || j.cfg.level });
  return `${topbar({ title: 'Mitmachen', left: backBtn() })}
  <main class="wrap narrow withbar">
    <form class="stack-lg" data-form="join" data-key="join">
      <section class="panel stack"><span class="label">Übung ${esc(j.code)}</span><h2>${esc(j.cfg.title)}</h2></section>
      <label class="field"><span>Dein Vorname oder Rufname</span><input id="joinname" type="text" name="name" maxlength="24" value="${esc(f.name)}" autocomplete="given-name" required data-change="form"></label>
      <section class="stack"><h3>Dein Trupp</h3>${
        j.cfg.trupps?.length
          ? seg('trupp', j.cfg.trupps.map((t) => [t, t]), f.trupp)
          : `<input id="jointrupp" type="text" name="trupp" maxlength="24" value="${esc(f.trupp)}" placeholder="z. B. Trupp 1 (kann leer bleiben)" aria-label="Trupp" data-change="form">`
      }</section>
      <section class="stack"><h3>Deine Qualifikation</h3>${levelSeg(f)}<p class="muted small">Bestimmt, welche Maßnahmen du durchführen darfst.</p></section>
      <p class="muted small">Dein Name ist für Mitspielende und Übungsleitung sichtbar und wird nach rund 30 Tagen gelöscht.</p>
      <div class="startbar"><button class="btn primary block big" type="submit" ${S.busy ? 'disabled' : ''}>Mitmachen</button></div>
    </form>
  </main>`;
}
