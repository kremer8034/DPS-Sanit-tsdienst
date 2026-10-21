// Startseite, Übung einrichten, Patientengerät verbinden.
import { S } from './state.js';
import { esc, icon, fmt } from './h.js';
import { topbar } from './views-run.js';
import { SCENARIOS } from '../data/scenarios.js';
import { LEVELS } from '../data/measures.js';
import { listExercises } from '../store.js';

const back = `<button class="iconbtn" data-act="home" aria-label="Zurück">${icon.back}</button>`;

export function viewHome() {
  const recent = listExercises().slice(0, 5);
  const modeLabel = { solo: 'Training', trainer: 'Übungsleitung', device: 'Patientengerät' };
  return `${topbar({ title: 'DPS Sanitätsdienst', sub: 'Dynamische Patientensimulation', right: `<button class="btn ghost sm" data-act="go" data-view="help">Anleitung</button>` })}
  <main class="wrap narrow stack-lg">
    ${window.DPS_PREVIEW ? `<div class="notice"><b>Vorschau.</b> Das Training auf einem Gerät funktioniert hier vollständig. Für Gruppenübungen mit QR-Links, Offline-Betrieb und Drucken die App über GitHub Pages öffnen (siehe README im Repository).</div>` : ''}
    <section class="hero">
      <span class="label">Training für Sanitätskräfte</span>
      <h1>Patienten, die sich verändern.</h1>
      <p class="muted">Jede Maßnahme kostet Zeit, Material ist knapp, und am Ende jeder Phase wird jeder Patient besser oder schlechter – je nachdem, was ihr getan habt.</p>
    </section>
    <section class="choices">
      <button class="choice" data-act="go" data-view="solo-setup">
        <strong>Training auf einem Gerät</strong>
        <span class="muted">Ihr führt eine ganze Lage auf einem Smartphone oder Tablet: Helfer:innen einteilen, sichten, versorgen, nachfordern. Für Selbstlernen oder kleine Gruppen.</span>
      </button>
      <button class="choice alt" data-act="go" data-view="trainer-setup">
        <strong>Gruppenübung leiten</strong>
        <span class="muted">Jeder Patient liegt als eigenes Gerät auf dem Boden. Ihr erzeugt Übungscode und QR-Codes und wertet die Übung danach aus.</span>
      </button>
      <button class="choice alt2" data-act="go" data-view="join">
        <strong>Als Patientengerät beitreten</strong>
        <span class="muted">Dieses Gerät wird zu einem (oder mehreren) Patienten einer Gruppenübung. QR-Code der Übungsleitung scannen oder Code einfügen.</span>
      </button>
    </section>
    ${
      recent.length
        ? `<section class="stack"><span class="label">Gespeicherte Übungen</span>
      ${recent
        .map(
          (r) => `<div class="unit"><span class="type">${esc(modeLabel[r.mode] || r.mode)}</span>
          <div><b>${esc(r.title)}</b><div class="muted small">${new Date(r.created).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}${r.ended ? ' · beendet' : ''}</div></div>
          <div class="row"><button class="btn sm" data-act="resume" data-id="${esc(r.id)}" data-mode="${esc(r.mode)}">Öffnen</button><button class="iconbtn" data-act="confirm" data-what="del" data-id="${esc(r.id)}" data-mode="${esc(r.mode)}" aria-label="Löschen">${icon.close}</button></div></div>`,
        )
        .join('')}</section>`
        : ''
    }
    <section class="row">
      <button class="btn" data-act="go" data-view="library">Fallbibliothek</button>
      <button class="btn" data-act="go" data-view="help">Anleitung & Regeln</button>
    </section>
    <p class="muted small">Alle Fälle sind Übungsfälle. Inhalte vor dem Einsatz von der Ausbildungsleitung bzw. ärztlich prüfen lassen und an örtliche Vorgaben anpassen. Die App arbeitet ohne Server; Daten bleiben auf dem Gerät.</p>
  </main>`;
}

function scenarioPicker(selected, { allowRandom = true } = {}) {
  const cards = SCENARIOS.map(
    (s) => `<label><input type="radio" name="scenario" value="${s.id}" data-change="form" ${selected === s.id ? 'checked' : ''}>
      <span class="card"><strong>${esc(s.name)}</strong><span class="muted small">${esc(s.kurz)}</span></span></label>`,
  ).join('');
  const rnd = allowRandom
    ? `<label><input type="radio" name="scenario" value="zufall" data-change="form" ${selected === 'zufall' ? 'checked' : ''}>
      <span class="card"><strong>Zufällige Lage</strong><span class="muted small">Patienten nach Sichtungsverteilung 15/20/60/5 %</span></span></label>`
    : '';
  return `<div class="scen" role="radiogroup" aria-label="Szenario">${cards}${rnd}</div>`;
}

function seg(name, options, value) {
  return `<div class="seg" role="radiogroup">${options
    .map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" data-change="form" ${String(value) === String(v) ? 'checked' : ''}><span>${esc(l)}</span></label>`)
    .join('')}</div>`;
}

function scenarioInfo(id) {
  const s = SCENARIOS.find((x) => x.id === id);
  if (!s) return '';
  return `<div class="notice stack"><b>${esc(s.name)}</b><p>${esc(s.lage)}</p><p class="small muted">Lernziele: ${s.lernziele.map(esc).join(' · ')}</p></div>`;
}

export function viewSoloSetup() {
  const f = (S.form.solo ||= { scenario: 'einstieg', level: 'san', phase: '5', helpers: 'auto', count: '6', kontext: 'manv' });
  return `${topbar({ title: 'Training auf einem Gerät', left: back })}
  <main class="wrap narrow">
    <form class="stack-lg" data-form="startSolo" data-key="solo">
      <section class="stack"><h2>Szenario</h2>${scenarioPicker(f.scenario)}${f.scenario === 'zufall' ? randomFields(f) : scenarioInfo(f.scenario)}</section>
      <section class="stack"><h2>Qualifikation</h2>${seg('level', LEVELS.filter((l) => l.id !== 'na').map((l) => [l.id, l.name]), f.level)}
        <p class="muted small">Bestimmt, welche Maßnahmen eure Helfer:innen durchführen dürfen.</p></section>
      <section class="stack"><h2>Phasendauer</h2>${seg('phase', [['3', '3 min'], ['5', '5 min'], ['10', '10 min'], ['15', '15 min']], f.phase)}
        <p class="muted small">Fünf Phasen pro Patient. Im Original 15–20 min; für das Training allein sind 5 min ein guter Start.</p></section>
      <section class="stack"><h2>Helfer:innen zu Beginn</h2>${seg('helpers', [['auto', 'wie Szenario'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['6', '6']], f.helpers)}</section>
      <button class="btn primary block" type="submit">${icon.play} Übung starten</button>
    </form>
  </main>`;
}

function randomFields(f) {
  return `<div class="panel stack">
    <label class="field"><span>Anzahl Patienten</span><input type="number" name="count" min="2" max="20" value="${esc(f.count)}" data-change="form" inputmode="numeric"></label>
    <div class="field"><span>Art der Lage</span>${seg('kontext', [['manv', 'MANV (alle gleichzeitig)'], ['sandienst', 'Sanitätsdienst (nacheinander)']], f.kontext)}</div>
  </div>`;
}

export function viewTrainerSetup() {
  const f = (S.form.trainer ||= { scenario: 'kleinbus', level: 'san', phase: '15', startIn: '5', parallel: '2', material: 'karten', trupps: '', signal: 'on', count: '10', kontext: 'manv' });
  return `${topbar({ title: 'Gruppenübung einrichten', left: back })}
  <main class="wrap narrow">
    <form class="stack-lg" data-form="startTrainer" data-key="trainer">
      <div class="notice">So funktioniert es: Jeder Patient ist ein eigenes Gerät (Smartphone oder Tablet), das am Ablageplatz liegt. Die Geräte treten per QR-Code bei und laufen danach ohne Netz. Alle Geräte starten zur selben Uhrzeit.</div>
      <section class="stack"><h2>Szenario</h2>${scenarioPicker(f.scenario)}${f.scenario === 'zufall' ? randomFields(f) : scenarioInfo(f.scenario)}</section>
      <section class="stack"><h2>Qualifikation der Teilnehmenden</h2>${seg('level', LEVELS.filter((l) => l.id !== 'na').map((l) => [l.id, l.name]), f.level)}</section>
      <section class="stack"><h2>Phasendauer</h2>${seg('phase', [['10', '10 min'], ['15', '15 min'], ['20', '20 min']], f.phase)}</section>
      <section class="stack"><h2>Start in</h2>${seg('startIn', [['2', '2 min'], ['5', '5 min'], ['10', '10 min'], ['15', '15 min']], f.startIn)}
        <p class="muted small">Zeit, um die Patientengeräte zu verbinden und auszulegen.</p></section>
      <section class="stack"><h2>Helfer:innen gleichzeitig an einem Patienten</h2>${seg('parallel', [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']], f.parallel)}
        <p class="muted small">Regel „1 Helfer = 2 Helfer“: Jede Person darf zwei Maßnahmen gleichzeitig laufen lassen.</p></section>
      <section class="stack"><h2>Material</h2>${seg('material', [['karten', 'Materialkarten auf Papier'], ['aus', 'ohne Material']], f.material)}
        <p class="muted small">Materialkarten druckt ihr unter „Drucken“. Wer eine Maßnahme mit Material startet, legt die Karte beim Patienten ab.</p></section>
      <section class="stack"><h2>Trupps (optional)</h2>
        <label class="field"><span>Namen, mit Komma getrennt</span><input type="text" name="trupps" value="${esc(f.trupps)}" placeholder="z. B. Trupp 1, Trupp 2, Trupp 3" data-change="form"></label>
        <p class="muted small">Dann wählen die Teilnehmenden am Patientengerät, wer gerade arbeitet. Das hilft bei der Auswertung.</p></section>
      <section class="stack"><h2>Signal bei Phasenwechsel</h2>${seg('signal', [['on', 'Ton und Vibration'], ['off', 'still']], f.signal)}</section>
      <button class="btn primary block" type="submit">Übung erstellen</button>
    </form>
  </main>`;
}

export function viewJoin() {
  const j = S.join;
  if (!j) {
    return `${topbar({ title: 'Patientengerät verbinden', left: back })}
    <main class="wrap narrow stack-lg">
      <div class="notice">Scannt den QR-Code der Übungsleitung mit der Kamera-App dieses Geräts – dann öffnet sich die Übung direkt. Alternativ den Übungscode bzw. Link hier einfügen.</div>
      <form class="stack" data-form="joinCode">
        <label class="field"><span>Übungscode oder Link</span><textarea name="code" placeholder="D1…" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea></label>
        <div class="row"><button class="btn primary" type="submit">Weiter</button>${'BarcodeDetector' in window ? `<button class="btn" type="button" data-act="scan" data-for="join">${icon.qr} QR-Code scannen</button>` : ''}</div>
      </form>
    </main>`;
  }
  const sel = new Set(S.form.joinSel || []);
  const startAt = new Date(j.st * 1000);
  const left = (j.st * 1000 - Date.now()) / 1000;
  return `${topbar({ title: 'Patientengerät verbinden', left: back })}
  <main class="wrap narrow stack-lg">
    <section class="panel stack">
      <span class="label">Übung</span><h2>${esc(j.n)}</h2>
      <p class="muted">${j.p.length} Patienten · Phasen à ${j.ph / 60} min · Start ${startAt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr ${left > 0 ? `(in ${fmt(left)})` : '(läuft bereits)'}</p>
    </section>
    <section class="stack">
      <h2>Welche Patienten zeigt dieses Gerät?</h2>
      <p class="muted small">Meist ein Patient pro Gerät. Ein Tablet kann auch mehrere Patienten einer Ablage zeigen.</p>
      <div class="seg">${j.p
        .map((_, i) => `<label><input type="checkbox" data-change="joinSel" value="${i + 1}" ${sel.has(i + 1) ? 'checked' : ''}><span>Patient ${i + 1}</span></label>`)
        .join('')}</div>
    </section>
    <button class="btn primary block" data-act="joinStart" ${sel.size ? '' : 'disabled'}>Als Patientengerät starten</button>
    <p class="muted small">Tipp: Bildschirmsperre verlängern und Gerät ans Ladekabel. Die App hält den Bildschirm während der Übung an, wenn das Gerät es erlaubt.</p>
  </main>`;
}
