// Übung anlegen in vier Schritten: Szenario, Ablauf, Fahrzeuge, Prüfen.
import { S, PDF_KARTEN } from './state.js';
import { esc, icon } from './h.js';
import { topbar, backBtn } from './views-run.js';
import { SCENARIO } from '../data/scenarios.js';
import { LEVELS, SK } from '../data/measures.js';
import { CASE } from '../data/cases.js';
import { load } from '../store.js';
import { TYPES, MAX_SEATS, MAX_UNITS, suggestPlan, fillSeats, seatsOf, whenText } from '../plan.js';
import { scenarioPicker, seg } from './views-setup.js';

const STEPS = ['Szenario', 'Ablauf', 'Fahrzeuge', 'Prüfen'];

export const leadForm = () =>
  (S.form.lead ||= { step: 1, scenario: 'kleinbus', count: '10', kontext: 'manv', title: '', lage: null, phase: '10', people: '8', karten: 'ja', wahl: 'leitung', hands: '1', level: 'san', plan: null, basis: null });

export const isPool = (f) => (SCENARIO[f.scenario]?.ils || (f.kontext === 'sandienst' ? 'pool' : 'manv')) === 'pool';
export const lageOf = (f) => f.lage ?? SCENARIO[f.scenario]?.lage ?? (f.kontext === 'sandienst' ? 'Sanitätsdienst bei einer Großveranstaltung. Patienten kommen nacheinander zur Unfallhilfsstelle.' : 'Unklare Lage mit mehreren Verletzten. Ihr seid als Erste vor Ort.');
const titleOf = (f) => f.title || SCENARIO[f.scenario]?.name || (f.kontext === 'sandienst' ? 'Zufallslage Sanitätsdienst' : 'Zufallslage MANV');

// Plan an geänderte Angaben anpassen, ohne eigene Eingaben zu verlieren.
export function ensurePlan(f) {
  const now = { scenario: `${f.scenario}|${f.scenario === 'zufall' ? `${f.count}|${f.kontext}` : ''}`, phase: +f.phase, people: +f.people };
  const old = f.basis;
  if (!f.plan || !old || old.scenario !== now.scenario) f.plan = suggestPlan({ scenario: f.scenario, count: +f.count, kontext: f.kontext, phase: now.phase, people: now.people });
  else {
    if (old.phase !== now.phase) for (const u of f.plan) if (u.min) u.min = Math.max(1, Math.round((u.min * now.phase) / old.phase));
    if (old.people !== now.people) f.plan = isPool(f) ? suggestPlan({ scenario: f.scenario, count: +f.count, kontext: f.kontext, phase: now.phase, people: now.people }) : fillSeats(f.plan, now.people);
  }
  f.basis = now;
  return f.plan;
}

export function viewLeadSetup() {
  const f = leadForm();
  const body = [step1, step2, step3, step4][f.step - 1](f);
  return `${topbar({ title: 'Übung anlegen', sub: `Schritt ${f.step} von 4 · ${STEPS[f.step - 1]}`, left: f.step > 1 ? `<button class="iconbtn" data-act="leadStep" data-n="${f.step - 1}" aria-label="Zurück">${icon.back}</button>` : backBtn() })}
  <main class="wrap ${f.step === 3 ? '' : 'narrow'} withbar">
    <ol class="stepper-bar">${STEPS.map((s, i) => `<li class="${i + 1 === f.step ? 'now' : i + 1 < f.step ? 'done' : ''}">${i + 1 < f.step ? `<button type="button" data-act="leadStep" data-n="${i + 1}">${icon.check}<span>${s}</span></button>` : `<span class="n">${i + 1}</span><span>${s}</span>`}</li>`).join('')}</ol>
    ${f.step === 1 ? `<nav class="werkzeug" aria-label="Für die Übungsleitung"><button class="btn sm" data-act="sheet" data-type="beamer">${icon.screen} Beamer öffnen</button><a class="btn sm" href="${PDF_KARTEN}" target="_blank" rel="noopener">${icon.qr} Karten drucken</a><button class="btn sm" data-act="library">${icon.search} Fallbibliothek</button></nav>` : ''}
    <form class="stack-lg" data-form="leadNext" data-key="lead">${body}
      <div class="startbar"><div class="row nowrap">${f.step > 1 ? `<button type="button" class="btn big" data-act="leadStep" data-n="${f.step - 1}">Zurück</button>` : ''}<button class="btn primary big grow" type="submit" ${S.busy ? 'disabled' : ''}>${f.step < 4 ? `Weiter: ${STEPS[f.step]}` : 'Übung anlegen'}</button></div></div>
    </form>
  </main>`;
}

function step1(f) {
  const last = load('leadLast');
  return `${last && !f.plan ? `<div class="notice spread"><span>Zuletzt: <b>${esc(last.title || SCENARIO[last.scenario]?.name || 'Zufallslage')}</b> mit ${last.plan.length} Fahrzeugen</span><button type="button" class="btn sm" data-act="leadLast">Übernehmen</button></div>` : ''}
    ${scenarioPicker(f, 'Welche Lage wollt ihr üben?')}
    <details class="more"><summary>Titel und Lagebeschreibung anpassen</summary><div class="stack in">
      <label class="field"><span>Titel</span><input id="ltitle" type="text" name="title" maxlength="60" value="${esc(f.title)}" placeholder="${esc(titleOf({ ...f, title: '' }))}" data-change="form"></label>
      <label class="field"><span>Lage, wie die Teilnehmenden sie lesen</span><textarea id="llage" class="plain" name="lage" maxlength="700" rows="5" data-change="form">${esc(lageOf(f))}</textarea></label>
      <p class="muted small">Zum Beispiel mit eurem Ort oder eurer Veranstaltung.</p></div></details>`;
}

function step2(f) {
  return `<section class="stack"><h2>Wie viele machen mit?</h2>
      <span class="stepper wide"><button type="button" class="btn" data-act="step" data-d="-1" aria-label="weniger">−</button><input id="lpeople" type="number" name="people" min="1" max="80" value="${esc(f.people)}" inputmode="numeric" aria-label="Anzahl Teilnehmende" data-change="form"><button type="button" class="btn" data-act="step" data-d="1" aria-label="mehr">+</button></span>
      <p class="muted small">Eine Schätzung genügt. Danach schlägt die App vor, welche Fahrzeuge ihr besetzt.</p></section>
    <section class="stack"><h2>Wie schnell soll es gehen?</h2>${seg('phase', [['5', '5 min'], ['10', '10 min'], ['15', '15 min'], ['20', '20 min']], f.phase)}
      <p class="muted small">Dauer einer Phase. Jeder Patient durchläuft fünf Phasen, die Übung dauert also höchstens etwa <b>${+f.phase * 5} Minuten</b>. Früher beenden geht immer.</p></section>
    <section class="stack"><h2>Wo sind die Patienten?</h2>${seg('karten', [['ja', 'Als Karten im Raum'], ['nein', 'Als Liste auf dem Handy']], f.karten)}
      <p class="muted small">${f.karten === 'ja' ? 'Nummerierte Karten liegen im Raum und werden gescannt. Realistischer, weil man hingehen muss.' : 'Alle sehen alle Patienten sofort. Ohne Vorbereitung, gut für kleine Gruppen.'}</p></section>
    <section class="stack"><h2>Wer teilt auf die Fahrzeuge ein?</h2>${seg('wahl', [['leitung', 'Ich als Leitung'], ['selbst', 'Jede Person wählt selbst']], f.wahl)}
      <p class="muted small">${f.wahl === 'leitung' ? 'Die Angemeldeten erscheinen bei dir. Du schiebst sie auf die Fahrzeuge oder lässt automatisch auffüllen.' : 'Beim Mitmachen wählt jede Person ein Fahrzeug mit freiem Platz. Du kannst danach noch umsetzen.'}</p></section>
    <details class="more"><summary>Weitere Einstellungen</summary><div class="stack-lg in">
      <section class="stack"><h3>Jede Person spielt</h3>${seg('hands', [['1', 'eine Helfer:in'], ['2', 'zwei Helfer:innen']], f.hands)}<p class="muted small">Zwei ist sinnvoll, wenn ihr weniger Personen als Patienten seid.</p></section>
      <section class="stack"><h3>Übliche Qualifikation</h3>${seg('level', LEVELS.filter((l) => l.id !== 'na').map((l) => [l.id, l.name]), f.level)}<p class="muted small">Nur Vorauswahl. Jede Person gibt beim Mitmachen ihre eigene an.</p></section>
    </div></details>`;
}

function step3(f) {
  const plan = ensurePlan(f);
  const seats = seatsOf(plan);
  const pool = isPool(f);
  const people = +f.people;
  const order = [...plan].sort((a, b) => (a.when === 'start' ? 0 : 1) - (b.when === 'start' ? 0 : 1) || a.min - b.min);
  const group = (title, hint, us) =>
    us.length ? `<section class="stack"><div><h2>${title}</h2><p class="muted small">${hint}</p></div><div class="vehicles">${us.map((u) => vehicle(u, pool)).join('')}</div></section>` : '';
  const rest = people - seats;
  return `<div class="notice spread"><span><b>${seats} Plätze</b> für ${people} Teilnehmende${rest > 0 ? ` – <b class="bad">${rest} ohne Platz</b>` : rest < 0 ? ` – ${-rest} mehr als nötig` : ' – passt genau'}</span><button type="button" class="btn sm" data-act="planReset">Neu vorschlagen</button></div>
    ${group('Von Beginn an vor Ort', 'Diese Besatzungen legen sofort los.', order.filter((u) => u.when === 'start' && !u.min))}
    ${group('Kommen später', pool ? 'Diese Fahrzeuge kommen erst, wenn die Teilnehmenden sie über Funk nachfordern.' : 'Ihre Besatzungen warten, bis das Fahrzeug eintrifft. Ohne Lagemeldung kommt keine Verstärkung.', order.filter((u) => u.when !== 'start' || u.min))}
    <section class="stack"><h3>Fahrzeug hinzufügen</h3><div class="row">${Object.entries(TYPES).map(([k, t]) => `<button type="button" class="btn sm" data-act="planAdd" data-type="${k}" title="${esc(t.name)}" ${plan.length >= MAX_UNITS ? 'disabled' : ''}>+ ${k === 'TRUPP' ? 'Trupp' : k}</button>`).join('')}</div>
      <p class="muted small">Gut zu wissen: Auf dem NEF kommt immer eine simulierte Notärztin mit. Fährt ein Fahrzeug mit einem Patienten ab, spielt seine Besatzung weiter mit.</p></section>`;
}

function vehicle(u, pool) {
  const late = pool ? ['pool', 'nach Nachforderung'] : ['ils', 'nach der Lagemeldung'];
  return `<article class="vehicle">
    <div class="row nowrap"><span class="type">${esc(u.type)}</span><input id="u.name.${u.id}" type="text" value="${esc(u.name)}" maxlength="30" data-change="unit" data-id="${u.id}" data-k="name" aria-label="Name des Fahrzeugs"><button type="button" class="iconbtn" data-act="planDel" data-id="${u.id}" aria-label="${esc(u.name)} entfernen">${icon.close}</button></div>
    <div class="spread"><span class="small strong">Mitspielende</span><span class="seats"><button type="button" class="btn sm" data-act="seat" data-id="${u.id}" data-d="-1" aria-label="weniger" ${u.seats ? '' : 'disabled'}>−</button><b>${u.seats || 'keine'}</b><button type="button" class="btn sm" data-act="seat" data-id="${u.id}" data-d="1" aria-label="mehr" ${u.seats < MAX_SEATS ? '' : 'disabled'}>+</button></span></div>
    <div class="row nowrap when"><input id="u.min.${u.id}" type="number" min="0" max="180" value="${u.min}" inputmode="numeric" data-change="unit" data-id="${u.id}" data-k="min" aria-label="Minuten"><span class="small">min</span><select id="u.when.${u.id}" data-change="unit" data-id="${u.id}" data-k="when" aria-label="Zeitpunkt"><option value="start" ${u.when === 'start' ? 'selected' : ''}>nach Beginn</option><option value="${late[0]}" ${u.when !== 'start' ? 'selected' : ''}>${late[1]}</option></select></div>
  </article>`;
}

function step4(f) {
  const plan = ensurePlan(f);
  const sc = SCENARIO[f.scenario];
  const crewed = plan.filter((u) => u.seats);
  const n = sc ? sc.patients.length : +f.count;
  const mix = {};
  if (sc) for (const p of sc.patients) mix[CASE[p.case].sk] = (mix[CASE[p.case].sk] || 0) + 1;
  const row = (k, v, step) => `<div class="sumrow"><span class="muted">${k}</span><span>${v}</span><button type="button" class="btn sm ghost" data-act="leadStep" data-n="${step}">Ändern</button></div>`;
  const rest = +f.people - seatsOf(plan);
  return `<section class="panel stack"><h2>${esc(titleOf(f))}</h2><p>${esc(lageOf(f))}</p>
      ${row('Patienten', `${n}${sc ? ` (${['I', 'II', 'III', 'ex'].filter((k) => mix[k]).map((k) => `${mix[k]} ${SK[k].color}`).join(', ')})` : ', zufällig gemischt'}, ${f.karten === 'ja' ? 'als Karten im Raum' : 'als Liste auf dem Handy'}`, 1)}
      ${row('Dauer', `5 Phasen à ${f.phase} min, höchstens etwa ${+f.phase * 5} min`, 2)}
      ${row('Teilnehmende', `${f.people}, ${f.wahl === 'leitung' ? 'Einteilung durch dich' : 'wählen ihr Fahrzeug selbst'}`, 2)}
      ${row('Besetzte Fahrzeuge', crewed.map((u) => `<span class="sumunit"><b>${esc(u.name)}</b> – ${u.seats} ${u.seats === 1 ? 'Person' : 'Personen'}, ${whenText(u)}</span>`).join('') || 'keine', 3)}
      ${row('Weitere Fahrzeuge', plan.filter((u) => !u.seats).map((u) => esc(u.name)).join(', ') || 'keine', 3)}
      ${rest > 0 ? `<p class="bad small"><b>${rest} Teilnehmende haben noch keinen Platz.</b> Sie starten ohne Fahrzeug direkt vor Ort.</p>` : ''}
      ${!plan.some((u) => u.when === 'start' && !u.min && u.seats) ? '<p class="bad small"><b>Kein besetztes Fahrzeug ist von Beginn an vor Ort.</b> Dann kann zu Beginn niemand etwas tun.</p>' : ''}
    </section>
    <section class="panel stack"><h2>Das brauchst du am Übungstag</h2><ul class="steps">
      ${f.karten === 'ja' ? `<li>Patientenkarten 1 bis ${n}. Falls noch nicht gedruckt: <a href="${PDF_KARTEN}" target="_blank" rel="noopener">Druckdatei öffnen (PDF)</a>.</li>` : ''}
      <li>Beamer mit einem Computer, der ins Internet kommt</li><li>Ein Gerät für dich, am besten Tablet oder Laptop</li><li>Pro Person ein geladenes Handy</li>
      <li>Falls vorhanden: Funkgeräte auf dem Übungskanal und Westen für Führungsfunktionen</li></ul></section>
    ${load('pin') ? '' : `<section class="stack"><h2>Leitungscode</h2><label class="field"><span>Schützt Übungen und Lösungen</span><input id="pin" type="password" name="pin" autocomplete="current-password" required></label><p class="muted small">Wird auf diesem Gerät gemerkt.</p></section>`}`;
}

