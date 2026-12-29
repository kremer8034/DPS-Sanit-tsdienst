// Fallbibliothek und Anleitung.
import { S, VIDEO } from './state.js';
import { esc, fmtDur, skTag, icon } from './h.js';
import { topbar, mstartHelp, rulesHelp, schemeHelp } from './views-run.js';
import { ILS_DUR } from '../engine.js';
import { CASES, CASE } from '../data/cases.js';
import { MEASURES, MEASURE, CATEGORIES, LEVELS, FINDING, formatFinding, DEFAULT_FINDINGS } from '../data/measures.js';
import { missingText } from '../evaluate.js';

const back = `<button class="iconbtn" data-act="home" aria-label="Zurück">${icon.back}</button>`;

export function viewLibrary() {
  const f = S.form.lib || { sk: 'alle', kontext: 'alle', quelle: 'alle' };
  const list = CASES.filter((c) => (f.sk === 'alle' || c.sk === f.sk) && (f.kontext === 'alle' || c.kontext.includes(f.kontext)) && (f.quelle === 'alle' || (f.quelle === 'leitfaden') === (c.quelle === 'leitfaden')));
  const seg = (name, opts, v) =>
    `<div class="seg">${opts.map(([k, l]) => `<label><input type="radio" name="${name}" value="${k}" data-change="lib" ${v === k ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div>`;
  return `${topbar({ title: 'Fallbibliothek', sub: list.length === CASES.length ? `${CASES.length} Fälle` : `${list.length} von ${CASES.length} Fällen`, left: back })}
  <main class="wrap stack-lg">
    <div class="banner"><b>Enthält Lösungen.</b> Diagnosen, Soll-Sichtung und Verläufe nicht vor der Übung den Teilnehmenden zeigen.</div>
    <div class="stack">${seg('sk', [['alle', 'Alle'], ['I', 'Rot'], ['II', 'Gelb'], ['III', 'Grün'], ['ex', 'Tot']], f.sk)}
      ${seg('kontext', [['alle', 'Alle Lagen'], ['manv', 'MANV'], ['sandienst', 'Sanitätsdienst']], f.kontext)}
      ${seg('quelle', [['alle', 'Alle Fälle'], ['leitfaden', 'Praxisfälle'], ['eigen', 'Eigene']], f.quelle)}
      <p class="muted small">Praxisfälle folgen den Fallbeispielen der Sanitätsausbildung und tragen dieselbe Nummer (z. B. B-3).</p></div>
    <div class="plist">${list
      .map(
        (c) => `<button class="pcard sk sk-${c.sk}" data-act="libCase" data-id="${c.id}"><span class="stripe"></span><span class="body">
        <span class="spread"><span class="no">${esc(c.id)} · ${esc(c.titel)}</span>${skTag(c.sk)}</span>
        <span class="bild">${esc(c.befund.bild)}</span>
        <span class="muted small">${esc(c.kategorie)} · ${c.kontext.map((k) => (k === 'manv' ? 'MANV' : 'Sanitätsdienst')).join(', ')}${c.quelle === 'leitfaden' ? ' · Praxisfall' : ''}</span></span></button>`,
      )
      .join('')}</div>
  </main>`;
}

export function caseDetailHtml(id) {
  const c = CASE[id];
  const base = { ...DEFAULT_FINDINGS, ...c.befund };
  const fl = (b) =>
    Object.entries(b)
      .filter(([k, v]) => FINDING[k] && (k !== 'orient' || v))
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
    <div class="row">${skTag(c.sk)}<span class="tag plain">${esc(c.kategorie)}</span>${c.quelle === 'leitfaden' ? `<span class="tag plain">Praxisfall ${esc(c.id)}</span>` : ''}</div>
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
      <h2>Worum geht es?</h2>
      <p>Patienten verändern sich in fünf Phasen. Am Ende jeder Phase zählt, was ihr getan habt: Der Patient wird besser, bleibt gleich oder wird schlechter. Jede Maßnahme kostet Zeit, Material ist begrenzt. Das Prinzip stammt von der Dynamischen Patientensimulation (DPS) auf Papierkarten.</p>
    </section>
    <section class="prose">
      <h2>Mitmachen</h2>
      <p><a href="${VIDEO}">Einführungsvideo ansehen</a> – vier Minuten, auch zum Verschicken.</p>
      <ol><li>QR-Code am Beamer mit der Handykamera scannen, Vornamen und Qualifikation eintragen. Dein Fahrzeug teilt dir die Leitung zu, oder du wählst es selbst.</li><li>Warten, bis dein Fahrzeug eintrifft. Den Funk hörst du schon mit.</li><li>Zu einer Patientenkarte gehen, scannen oder Nummer eintippen.</li><li>Untersuchen, behandeln, sichten, übergeben. Untersuchungen und Maßnahmen sind nach 1. Minute und ABCDE geordnet; ein Tipp auf den Buchstaben zeigt nur diesen Bereich. Solange deine Uhr läuft, bist du gebunden.</li><li>Unter „Funk“ die Lagemeldung absetzen – sonst kommt keine Verstärkung. Der Funkspruch dauert ${ILS_DUR} Sekunden.</li></ol>
    </section>
    <section class="prose">
      <h2>Eine Übung leiten</h2>
      <ol><li>„Übung leiten“ führt dich durch vier Schritte: Szenario, Ablauf, Fahrzeuge, Prüfen. Am Ende brauchst du den Leitungscode.</li><li>Beamer-Fenster öffnen. Es zeigt den QR-Code zum Mitmachen.</li><li>Angemeldete auf die Fahrzeuge verteilen: Person antippen, dann Fahrzeug – oder automatisch auffüllen lassen.</li><li>Patientenkarten nach Ablageplan verteilen. Die Karten druckst du nur einmal, die Druckdatei findest du auf der Startseite.</li><li>Starten. Auf deinem Gerät siehst du, wem es bald schlechter geht und was fehlt. Du kannst unterbrechen, Durchsagen machen, Fahrzeuge schicken oder Patienten nachlegen.</li><li>Beenden und mit dem Beamer nachbesprechen: Zeitraffer, Ergebnis, Besatzungen, einzelne Patienten, Gesprächsimpulse nach PEARLS.</li></ol>
      <p>Bewährt: der erste Durchgang als Testspiel, danach ein zweiter mit demselben Szenario. Je 4 bis 6 Teilnehmende eine Person zur Begleitung.</p>
    </section>
    <section class="prose">
      <h2>Allein trainieren</h2>
      <p>Du führst alle Helfer:innen selbst. Die App teilt für jede Maßnahme jemanden ein, der frei und ausreichend qualifiziert ist. Das geht auch ohne Internet.</p>
    </section>
    <section class="prose">${schemeHelp()}</section>
    <section class="prose">${rulesHelp()}</section>
    <section class="prose">${mstartHelp()}</section>
    <section class="stack">
      <h2>Maßnahmen und Zeiten</h2>
      <p class="muted small">Belegt ist im Originalsystem nur „Blutdruck = 1 Minute“. Alle anderen Zeiten sind realitätsnahe Richtwerte und mit der Ausbildungsleitung bzw. ÄLRD-konformen Standards abzustimmen.</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Maßnahme</th><th>Dauer</th><th>ab</th></tr></thead><tbody>${rows}</tbody></table></div>
    </section>
    <section class="prose">
      <h2>Fachlicher Hinweis</h2>
      <p><b>Nur für den Dienstgebrauch</b> in der Ausbildung.</p>
      <p>Die Praxisfälle folgen in Situation, Messwerten und Versorgung den Fallbeispielen der DRK-Sanitätsausbildung (Stand 5/2023); die übrigen Fälle sind Eigenentwicklungen. Zeitlicher Verlauf und Zwischenwerte sind für die App ergänzt. Die Fälle ersetzen keine Leitlinie und sind vor dem Einsatz von Praxisanleitung, Ausbildungsleitung oder ärztlich zu prüfen. Die App trainiert Entscheidungen unter Zeitdruck, nicht die Handgriffe – Verbände, Lagerung und Immobilisation gehören weiter in die praktische Ausbildung.</p>
    </section>
  </main>`;
}
