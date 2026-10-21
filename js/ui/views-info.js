// Fallbibliothek und Anleitung.
import { S } from './state.js';
import { esc, fmtDur, skTag, icon } from './h.js';
import { topbar, mstartHelp, rulesHelp } from './views-run.js';
import { CASES, CASE } from '../data/cases.js';
import { MEASURES, MEASURE, CATEGORIES, LEVELS, FINDING, formatFinding, DEFAULT_FINDINGS } from '../data/measures.js';
import { missingText } from '../evaluate.js';

const back = `<button class="iconbtn" data-act="home" aria-label="Zurück">${icon.back}</button>`;

export function viewLibrary() {
  const f = S.form.lib || { sk: 'alle', kontext: 'alle' };
  const list = CASES.filter((c) => (f.sk === 'alle' || c.sk === f.sk) && (f.kontext === 'alle' || c.kontext.includes(f.kontext)));
  const seg = (name, opts, v) =>
    `<div class="seg">${opts.map(([k, l]) => `<label><input type="radio" name="${name}" value="${k}" data-change="lib" ${v === k ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div>`;
  return `${topbar({ title: 'Fallbibliothek', sub: `${CASES.length} Fälle`, left: back })}
  <main class="wrap stack-lg">
    <div class="banner"><b>Enthält Lösungen.</b> Diagnosen, Soll-Sichtung und Verläufe nicht vor der Übung den Teilnehmenden zeigen.</div>
    <div class="stack">${seg('sk', [['alle', 'Alle'], ['I', 'Rot'], ['II', 'Gelb'], ['III', 'Grün'], ['ex', 'Tot']], f.sk)}
      ${seg('kontext', [['alle', 'Alle Lagen'], ['manv', 'MANV'], ['sandienst', 'Sanitätsdienst']], f.kontext)}</div>
    <div class="plist">${list
      .map(
        (c) => `<button class="pcard sk sk-${c.sk}" data-act="libCase" data-id="${c.id}"><span class="stripe"></span><span class="body">
        <span class="spread"><span class="no">${esc(c.id)} · ${esc(c.titel)}</span>${skTag(c.sk)}</span>
        <span class="bild">${esc(c.befund.bild)}</span>
        <span class="muted small">${esc(c.kategorie)} · ${c.kontext.map((k) => (k === 'manv' ? 'MANV' : 'Sanitätsdienst')).join(', ')} · ${Object.keys(c.zustaende).length} Zustände</span></span></button>`,
      )
      .join('')}</div>
  </main>`;
}

export function caseDetailHtml(id) {
  const c = CASE[id];
  const base = { ...DEFAULT_FINDINGS, ...c.befund };
  const fl = (b) =>
    Object.entries(b)
      .filter(([k]) => FINDING[k])
      .map(([k, v]) => `${esc(FINDING[k].label)}: ${esc(formatFinding(k, v))}`)
      .join(' · ');
  const states = Object.entries(c.zustaende)
    .map(([sid, st]) => {
      const rules = (st.rules || []).map((r) => `<li>wenn ${esc(missingText(r.when).replace(/ · /g, ' und '))} → <b>${esc(r.then)}</b>${r.bad ? ' (Fehler)' : ''}</li>`).join('');
      return `<div class="finding long"><span class="spread"><b>${esc(sid)}${sid === c.start ? ' (Start)' : ''}</b>${st.dead ? '<span class="tag sk sk-ex">tot</span>' : skTag(st.sk)}</span>
        ${st.befund?.bild ? `<span class="small">${esc(st.befund.bild)}</span>` : ''}
        ${st.befund && fl(st.befund) ? `<span class="small muted">${fl(st.befund)}</span>` : ''}
        <ul class="small" style="margin:4px 0 0;padding-left:1.2em">${rules}${st.else ? `<li>sonst → <b>${esc(st.else)}</b></li>` : !st.dead ? '<li>sonst: bleibt</li>' : ''}</ul></div>`;
    })
    .join('');
  return `<h2>${esc(c.id)} · ${esc(c.titel)}</h2>
    <div class="row">${skTag(c.sk)}<span class="tag plain">${esc(c.kategorie)}</span></div>
    <p><b>Lagebild:</b> ${esc(c.befund.bild)}</p>
    ${c.befund.aeusserung ? `<p class="speech">„${esc(c.befund.aeusserung)}“</p>` : ''}
    <p class="small"><b>Lernziel:</b> ${esc(c.lernziel)}</p>
    <p class="small"><b>Hinweis für die Übungsleitung:</b> ${esc(c.hinweis)}</p>
    <p class="small muted"><b>Ausgangsbefunde:</b> ${fl(base)}</p>
    ${c.kritisch.length ? `<p class="small"><b>Zeitkritisch:</b> ${c.kritisch.map((k) => `${esc(k.label)} (${k.within != null ? `${k.within} s` : `bis Ende Phase ${k.phase}`})`).join(' · ')}</p>` : ''}
    ${c.schaedlich.length ? `<p class="small"><b>Fehler:</b> ${c.schaedlich.map((s) => `${esc(MEASURE[s.m].name)} – ${esc(s.hint)}`).join(' · ')}</p>` : ''}
    <span class="label">Verlauf (Prüfung jeweils am Phasenende)</span>
    <div class="findings">${states}</div>`;
}

export function viewHelp() {
  const rows = CATEGORIES.map((cat) => {
    const ms = MEASURES.filter((m) => m.cat === cat.id);
    return `<tr><th colspan="3">${esc(cat.name)}</th></tr>${ms
      .map((m) => `<tr><td>${esc(m.name)}</td><td class="num">${esc(fmtDur(m.dur))}${m.helpers > 1 ? ` · ${m.helpers} Helfer` : ''}${m.ongoing ? ' · läuft weiter' : ''}</td><td>${esc(LEVELS.find((l) => l.id === m.level).name.split(' /')[0])}</td></tr>`)
      .join('')}`;
  }).join('');
  return `${topbar({ title: 'Anleitung & Regeln', left: back })}
  <main class="wrap narrow stack-lg">
    <section class="prose">
      <h2>Was ist die Dynamische Patientensimulation?</h2>
      <p>Die DPS ist ein Trainingssystem für Patientenablage und Behandlungsplatz. Patienten verändern sich in fünf Phasen: Am Ende jeder Phase wird geprüft, ob die nötigen Maßnahmen erfolgt sind. Danach wird der Patient besser, bleibt gleich oder wird schlechter. Jede Maßnahme kostet Zeit, Material ist begrenzt. Diese App überträgt das Prinzip der Papierkarten aufs Smartphone: Abgedeckte Felder werden erst nach der Maßnahme sichtbar, Phasenwechsel laufen ohne Pause, und die Auswertung entsteht automatisch.</p>
    </section>
    <section class="prose">
      <h2>Drei Arten zu üben</h2>
      <ol>
        <li><b>Training auf einem Gerät.</b> Ein Smartphone hält die ganze Lage: Helfer:innen, Patienten, Material, Fahrzeuge und Leitstelle. Tippt einen Patienten an, wählt eine Maßnahme – die App teilt automatisch eine freie, ausreichend qualifizierte Helfer:in ein. Ideal zum Selbstlernen, zur Vorbereitung auf den Sanitätsdienst oder für eine Kleingruppe am Tablet.</li>
        <li><b>Gruppenübung mit Patientengeräten.</b> Die Übungsleitung erstellt eine Übung und druckt bzw. zeigt QR-Codes. Jedes Gerät (alte Smartphones, Tablets) scannt den Code seines Patienten und liegt dann am Ablageplatz. Die Teilnehmenden arbeiten mit echtem Funk und echten Rollen; die Geräte laufen ohne Netz und wechseln die Phasen zur selben Uhrzeit.</li>
        <li><b>Auswertung.</b> Nach dem Ende zeigt jedes Patientengerät einen Ergebnis-QR-Code. Die Übungsleitung liest alle ein und bekommt eine Auswertung mit Sichtungsgenauigkeit, zeitkritischen Maßnahmen und Gesprächsimpulsen nach PEARLS.</li>
      </ol>
    </section>
    <section class="prose">
      <h2>Ablauf einer Gruppenübung</h2>
      <ol>
        <li>Lernziele festlegen (höchstens drei) und Szenario wählen.</li>
        <li>Übung in der App erstellen, Start in 5–10 Minuten. QR-Karten drucken oder vom Bildschirm scannen lassen.</li>
        <li>Patientengeräte verbinden und an die Ablageplätze legen. Einklemmungen z. B. durch die Lage unter einem Stuhl darstellen.</li>
        <li>Einweisung: Regeln erklären, erster Durchgang als Testspiel.</li>
        <li>Zweiter Durchgang mit demselben oder einem variierten Szenario (höchstens zwei Stunden).</li>
        <li>Ergebnisse einlesen und Debriefing nach PEARLS: Reaktion, Beschreibung, Analyse, Zusammenfassung.</li>
      </ol>
      <p>Faustregel für kleine Bereitschaftsübungen: eine Übungsleitung und eine Trainer:in bzw. Zeitwache je 4–6 Teilnehmende, optional Beobachter:innen je Abschnitt.</p>
    </section>
    <section class="prose">${rulesHelp()}</section>
    <section class="prose">${mstartHelp()}</section>
    <section class="stack">
      <h2>Maßnahmen und Zeiten</h2>
      <p class="muted small">Belegt ist im Originalsystem nur „Blutdruck = 1 Minute“. Alle anderen Zeiten sind realitätsnahe Richtwerte und mit der Ausbildungsleitung bzw. ÄLRD-konformen Standards abzustimmen.</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Maßnahme</th><th>Dauer</th><th>ab</th></tr></thead><tbody>${rows}</tbody></table></div>
    </section>
    <section class="prose">
      <h2>Fachlicher Hinweis</h2>
      <p>Die Fälle sind Eigenentwicklungen für die Ausbildung. Sie ersetzen keine Leitlinie und sind vor dem Einsatz von Praxisanleitung, Ausbildungsleitung oder ärztlich zu prüfen. Die App trainiert Entscheidungen unter Zeitdruck, nicht die Handgriffe – Verbände, Lagerung und Immobilisation gehören weiter in die praktische Ausbildung.</p>
    </section>
  </main>`;
}
