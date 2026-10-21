// Übungsleitung: Codes und QR-Codes verteilen, Schiedsrichterbogen, Ergebnisse einsammeln, Druckvorlagen.
import { S, baseUrl } from './state.js';
import { esc, fmt, fmtLeft, icon, qrSvg, skTag } from './h.js';
import { topbar } from './views-run.js';
import { encodeExercise, encodeResult } from '../exercise.js';
import { MEASURE, KITS, ITEMS } from '../data/measures.js';
import { PHASES } from '../engine.js';
import { CASE } from '../data/cases.js';

export const joinUrl = (ex, p) => `${baseUrl()}#j=${encodeExercise(ex)}${p ? `&p=${p}` : ''}`;

export function viewTrainer() {
  const ex = S.ex;
  const sim = S.sim;
  const startStr = new Date(ex.clock.start).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const status = !sim.started
    ? `<div class="panel stack" style="text-align:center"><span class="label">Start um ${startStr} Uhr – noch</span><div class="countdown-big" data-until="0">${fmtLeft(-sim.t)}</div></div>`
    : sim.ended
      ? `<div class="banner"><b>Übung beendet.</b> Lest die Ergebnisse der Patientengeräte ein und öffnet die Auswertung.</div>`
      : `<div class="panel spread"><div><span class="label">Übungszeit</span><div class="clock" data-clock>${fmt(sim.t)}</div></div><div class="muted small">Ende spätestens nach ${fmt(sim.end)}</div><button class="btn" data-act="confirm" data-what="endTrainer">Übung beenden</button></div>`;
  const imported = Object.keys(ex.imported || {}).length;
  return `${topbar({ title: ex.title, sub: 'Übungsleitung', left: `<button class="iconbtn" data-act="home" aria-label="Zur Startseite">${icon.back}</button>`, right: `<span class="clock" data-clock>${fmt(Math.max(0, sim.t))}</span>` })}
  <main class="wrap stack-lg">
    ${status}
    <section class="stack">
      <div class="spread"><h2>1 · Patientengeräte verbinden</h2><button class="btn sm" data-act="go" data-view="print">Drucken</button></div>
      <p class="muted">Jedes Gerät scannt den QR-Code „seines“ Patienten mit der Kamera-App. Der Link enthält die ganze Übung; die Geräte brauchen danach kein Netz. Alternativ den allgemeinen Code teilen und am Gerät die Patienten wählen.</p>
      <div class="qrgrid">
        ${ex.patients.map((p) => `<div class="qrcard">${qrSvg(joinUrl(ex, p.no), 'L')}<b>Patient ${p.no}</b><span class="small">${esc(ex.title)}</span></div>`).join('')}
      </div>
      <details class="pe"><summary><span></span><b>Allgemeiner Übungscode</b><span class="muted small">teilen / kopieren</span></summary>
        <div class="in"><div class="qrbig">${qrSvg(joinUrl(ex), 'L')}</div><div class="code" id="joincode">${esc(joinUrl(ex))}</div>
        <div class="row"><button class="btn" data-act="copy" data-target="joincode">Link kopieren</button>${navigator.share ? `<button class="btn" data-act="shareJoin">${icon.share} Teilen</button>` : ''}</div></div></details>
    </section>
    <section class="stack">
      <h2>2 · Schiedsrichterbogen</h2>
      <p class="muted">Nur für die Übungsleitung: Diagnosen, Soll-Sichtung und was bis wann passieren muss.</p>
      ${refereeTable(ex)}
    </section>
    <section class="stack">
      <h2>3 · Ergebnisse einsammeln</h2>
      <p class="muted">Nach Übungsende zeigt jedes Patientengerät einen QR-Code. Scannt ihn mit der Kamera-App dieses Geräts oder fügt den Code hier ein. ${imported} von ${ex.patients.length} Patienten eingelesen.</p>
      <div class="row">${ex.patients.map((p) => `<span class="tag ${ex.imported?.[p.no] ? 'ok' : 'plain'}">P${p.no}</span>`).join('')}</div>
      <form class="stack" data-form="importResult">
        <label class="field"><span>Ergebniscode</span><textarea name="code" placeholder="R1…" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea></label>
        <div class="row"><button class="btn" type="submit">Einlesen</button>${'BarcodeDetector' in window ? `<button class="btn" type="button" data-act="scan" data-for="result">${icon.qr} Scannen</button>` : ''}</div>
      </form>
      <button class="btn primary" data-act="trainerDebrief" ${imported ? '' : 'disabled'}>Auswertung öffnen</button>
    </section>
  </main>`;
}

function refereeTable(ex) {
  const rows = ex.patients
    .map((p) => {
      const c = CASE[p.caseId];
      const krit = c.kritisch.map((k) => `${esc(k.label)} (${k.within != null ? `${fmt(k.within)} min` : `bis Ende Phase ${k.phase}`})`).join('<br>');
      return `<tr><td><b>${p.no}</b>${p.arrival ? `<div class="muted small">ab ${fmt(p.arrival)}</div>` : ''}</td><td>${skTag(c.sk)}</td><td><b>${esc(c.titel)}</b><div class="muted small">${esc(c.hinweis)}</div></td><td class="small">${krit || '–'}</td></tr>`;
    })
    .join('');
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Nr.</th><th>Soll</th><th>Fall und Verlauf</th><th>Zeitkritisch</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

export function viewPrint() {
  const ex = S.ex;
  const o = S.printOpts;
  const kit = KITS[o.kit];
  const cards = [];
  for (let c = 0; c < o.copies; c++)
    for (const [item, n] of Object.entries(kit.items)) for (let i = 0; i < n; i++) cards.push(`<div class="matcard"><span class="k">${esc(kit.name)}</span><b>${esc(ITEMS[item].name)}</b>${MEASURES_FOR[item] ? `<span class="small">für: ${esc(MEASURES_FOR[item])}</span>` : ''}</div>`);
  return `${topbar({ title: 'Druckvorlagen', left: `<button class="iconbtn" data-act="go" data-view="trainer" aria-label="Zurück">${icon.back}</button>`, right: `<button class="btn primary sm" data-act="print">Drucken</button>` })}
  <main class="wrap stack-lg">
    <div class="no-print notice">Enthält: Schiedsrichterbogen, QR-Karten je Patient, Spielregeln und Materialkarten. Im Druckdialog „Hintergrundgrafiken“ aktivieren, damit die Farben erscheinen.</div>
    <section class="stack"><h1>${esc(ex.title)}</h1><p>Start ${new Date(ex.clock.start).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })} · ${ex.patients.length} Patienten · ${PHASES} Phasen à ${ex.phaseSec / 60} min</p>${ex.lage ? `<p>${esc(ex.lage)}</p>` : ''}
    <h2>Schiedsrichterbogen</h2>${refereeTable(ex)}</section>
    <section class="stack pbreak"><h2>Patienten-QR-Codes</h2><p class="small">Ausschneiden und an die Ablageplätze legen. Das Gerät scannt den Code mit der Kamera-App.</p>
      <div class="qrgrid">${ex.patients.map((p) => `<div class="qrcard">${qrSvg(joinUrl(ex, p.no), 'L')}<b>Patient ${p.no}</b><span class="small">${esc(ex.title)}</span></div>`).join('')}</div></section>
    <section class="stack pbreak"><h2>Spielregeln für die Teilnehmenden</h2>
      <ul class="prose">
        <li>Das Gerät ist der Patient. Lagebild und Äußerungen sind sofort sichtbar, alle Messwerte erst nach der passenden Maßnahme.</li>
        <li>Wer eine Maßnahme startet, bleibt beim Patienten, bis die Uhr abgelaufen ist. „1 Helfer = 2 Helfer“: höchstens zwei Maßnahmen gleichzeitig pro Person.</li>
        <li>Am Ende jeder Phase verändert sich der Patient – je nachdem, was getan wurde. Werte zeigen immer den Stand der letzten Messung.</li>
        <li>Material: Für jede Maßnahme mit Material die passende Materialkarte beim Patienten ablegen. Ohne Karte keine Maßnahme.</li>
        <li>Abtransport nur nach Zuweisung eines Transportmittels durch die Übungsleitung bzw. Transportorganisation.</li>
        <li>Nachforderungen und Meldungen nur über Funk oder Melder. Jeder Funkspruch beginnt mit „Übung, Übung, Übung“.</li>
        <li>Ein echter Notfall beendet die Übung sofort.</li>
      </ul></section>
    <section class="stack pbreak">
      <div class="no-print row">
        <label class="field"><span>Materialsatz</span><select data-change="printKit">${Object.entries(KITS).map(([k, v]) => `<option value="${k}" ${k === o.kit ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>
        <label class="field"><span>Anzahl Sätze</span><input type="number" min="1" max="10" value="${o.copies}" data-change="printCopies" inputmode="numeric"></label>
      </div>
      <h2>Materialkarten: ${esc(kit.name)} (${o.copies}×)</h2>
      <div class="matgrid">${cards.join('')}</div>
    </section>
  </main>`;
}

const MEASURES_FOR = {};
for (const m of Object.values(MEASURE)) for (const it of Object.keys(m.material || {})) MEASURES_FOR[it] = MEASURES_FOR[it] ? `${MEASURES_FOR[it]}, ${m.name}` : m.name;

export function viewResult() {
  const ex = S.ex;
  const url = `${baseUrl()}#r=${encodeResult(ex)}`;
  const n = ex.events.filter((e) => e.type === 'm').length;
  return `${topbar({ title: 'Ergebnis an die Übungsleitung', left: `<button class="iconbtn" data-act="go" data-view="run" aria-label="Zurück">${icon.back}</button>` })}
  <main class="wrap narrow stack-lg">
    <p>Die Übungsleitung scannt diesen QR-Code mit der Kamera-App ihres Geräts oder fügt den Code in der App ein. Er enthält ${n} protokollierte Maßnahmen für Patient ${(ex.hosted || []).join(', ')}.</p>
    <div class="qrbig">${qrSvg(url, 'L')}</div>
    <div class="code" id="rescode">${esc(url)}</div>
    <div class="row"><button class="btn" data-act="copy" data-target="rescode">Code kopieren</button>${navigator.share ? `<button class="btn" data-act="shareResult">${icon.share} Teilen</button>` : ''}</div>
    <div class="notice">Die Diagnose und die Soll-Sichtung sieht nur die Übungsleitung. So bleibt das Gerät für einen zweiten Durchgang unverändert nutzbar.</div>
  </main>`;
}

