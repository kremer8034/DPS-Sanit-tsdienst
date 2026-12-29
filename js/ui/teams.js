// Fahrzeuge und ihre Besatzungen: Einteilung (Leitung) und Auswertung.
import { S } from './state.js';
import { esc, fmt } from './h.js';
import { LEVELS } from '../data/measures.js';
import { cd, shortName } from './views-run.js';

const LV = { sanh: 'SanH', san: 'San', rs: 'RS', na: 'NA' };
export const levelShort = (l) => LV[l] || '';
export const levelName = (l) => LEVELS.find((x) => x.id === l)?.name.split(' /')[0] || '';

export function etaText(u, sim) {
  const min = Math.round(u.delay / 60);
  if (u.alarmT != null && sim.started) return u.arriveT <= sim.t ? 'vor Ort' : `Eintreffen in ${cd(u.arriveT)}`;
  if (u.trigger === 'start') return u.delay ? `${min} min nach Beginn` : 'von Beginn an vor Ort';
  return u.trigger === 'ils' ? `${min} min nach der Lagemeldung` : `${min} min nach Nachforderung`;
}

function chip(p, sim) {
  const hs = sim.helpers.filter((h) => h.pid === p.pid);
  const busy = hs.filter((h) => h.busy);
  const doing = busy.map((h) => (h.busy.m === 'ils' ? 'Funk' : `P${h.busy.p} ${shortName(h.busy.m)}`)).join(', ');
  return `<button class="crewchip ${S.move === p.pid ? 'sel' : ''}" draggable="true" data-act="pick" data-pid="${p.pid}" aria-pressed="${S.move === p.pid}">
    <b>${esc(p.name)}</b><span class="muted small">${levelShort(p.level)}</span>${sim.started && hs.length ? `<span class="small ${busy.length ? '' : 'good'}">${busy.length ? esc(doing) : 'frei'}</span>` : ''}</button>`;
}

// Einteilung: Person antippen, dann Fahrzeug antippen – oder mit der Maus ziehen.
export function crewBoard(ex, sim) {
  const people = sim.people;
  const moving = people.find((p) => p.pid === S.move);
  const lane = (id, title, sub, list, seats, cls = '') => `<section class="lane ${cls} ${moving && (moving.unit || 'none') !== id ? 'target' : ''}" data-lane="${id}">
      <div class="spread"><b>${title}</b>${seats != null ? `<span class="tag ${list.length > seats ? 'warn' : list.length === seats && seats ? 'ok' : 'plain'}">${list.length} von ${seats}</span>` : `<span class="tag ${list.length ? 'warn' : 'plain'}">${list.length}</span>`}</div>
      ${sub ? `<span class="muted small">${sub}</span>` : ''}
      <div class="chips">${list.map((p) => chip(p, sim)).join('') || '<span class="muted small">niemand</span>'}</div>
      ${moving && (moving.unit || 'none') !== id ? `<button class="btn sm primary" data-act="assign" data-u="${id}">${esc(moving.name)} ${id === 'none' ? 'herausnehmen' : 'hierher'}</button>` : ''}
    </section>`;
  // Abmelden nur, solange die Person noch nichts getan hat – sonst fehlte sie in der Auswertung
  const idle = moving && !ex.events.some((e) => (e.h || []).some((h) => h.split('~')[0] === moving.pid));
  const crews = sim.units.filter((u) => u.seats > 0 || people.some((p) => p.unit === u.id) || (S.allUnits && u.type !== 'NEF'));
  const hidden = sim.units.filter((u) => !crews.includes(u) && u.type !== 'NEF');
  const open = people.filter((p) => !p.unit);
  return `<div class="stack">
    <p class="muted small">${moving ? `<b>${esc(moving.name)}</b> ausgewählt – jetzt ein Fahrzeug wählen.` : 'Person antippen, dann Fahrzeug wählen. Mit der Maus kannst du auch ziehen.'}</p>
    <div class="lanes">
      ${open.length || !crews.length || moving?.unit ? lane('none', 'Noch nicht eingeteilt', 'Ohne Fahrzeug sind sie von Beginn an vor Ort.', open, null, 'open') : ''}
      ${crews.map((u) => lane(u.id, esc(u.name), `${esc(u.type)} · ${etaText(u, sim)}`, people.filter((p) => p.unit === u.id), u.seats)).join('')}
    </div>
    <div class="row">${open.length ? `<button class="btn" data-act="autoAssign">Freie Plätze automatisch füllen</button>` : ''}${hidden.length ? `<button class="btn ghost" data-act="showUnits">Auch ${hidden.map((u) => esc(u.name)).join(', ')} besetzen</button>` : ''}${idle ? `<button class="btn ghost" data-act="signOff" data-pid="${moving.pid}">${esc(moving.name)} abmelden (doppelt oder nicht da)</button>` : ''}</div>
  </div>`;
}

// ───────────── Auswertung ─────────────

const pct = (x) => (x == null ? '–' : `${Math.round(x * 100)} %`);

export function teamCards(teams, { names = true } = {}) {
  return `<div class="teamgrid">${teams
    .map((t) => {
      const ps = Object.entries(t.patients).sort((a, b) => b[1] - a[1]);
      return `<article class="panel stack"><div class="spread"><h3>${esc(t.name)}</h3><span class="muted small">${t.people.length} ${t.people.length === 1 ? 'Person' : 'Personen'}</span></div>
      ${names ? `<p class="small">${t.people.map(esc).join(', ')}</p>` : ''}
      ${
        t.arriveT == null
          ? '<p><b>Nicht eingetroffen.</b></p>'
          : `<dl class="facts"><dt>Eingetroffen</dt><dd>${t.arriveT < 5 ? 'von Beginn an' : `bei ${fmt(t.arriveT)}`}</dd><dt>Erste Handlung</dt><dd>${t.firstAfter == null ? 'keine' : `nach ${fmt(t.firstAfter)}`}</dd><dt>Beschäftigt</dt><dd>${pct(t.share)} der Zeit</dd><dt>Gemeinsam am selben Patienten</dt><dd>${t.together == null ? '–' : `${pct(t.together)} der Arbeitszeit`}</dd><dt>Patienten</dt><dd>${ps.length ? ps.map(([p, n]) => `${p} (${n})`).join(', ') : 'keine'}</dd>${t.ils ? `<dt>Funksprüche</dt><dd>${t.ils}</dd>` : ''}</dl>`
      }</article>`;
    })
    .join('')}</div>`;
}

// Wer hat an welchem Patienten gearbeitet? Zahl = Maßnahmen, Tönung = Schwerpunkt der Besatzung.
export function teamMatrix(teams, patients, { facts = false } = {}) {
  const act = teams.filter((t) => t.arriveT != null);
  if (!act.length) return '';
  const max = Math.max(1, ...act.flatMap((t) => Object.values(t.patients)));
  return `<div class="tbl-wrap"><table class="tbl matrix"><thead><tr><th>Besatzung</th>${facts ? '<th>eingetroffen</th><th>erste Handlung</th><th>beschäftigt</th>' : ''}${patients.map((p) => `<th class="num">P${p.no}</th>`).join('')}</tr></thead><tbody>${act
    .map((t) => `<tr><th scope="row">${esc(t.name)}</th>${facts ? `<td>${t.arriveT < 5 ? 'zu Beginn' : fmt(t.arriveT)}</td><td>${t.firstAfter == null ? '–' : `nach ${fmt(t.firstAfter)}`}</td><td>${pct(t.share)}</td>` : ''}${patients.map((p) => { const n = t.patients[p.no] || 0; return `<td class="num" ${n ? `style="--w:${Math.round(18 + (62 * n) / max)}%"` : ''}>${n || '·'}</td>`; }).join('')}</tr>`)
    .join('')}</tbody></table></div><p class="muted small">Zahl = Maßnahmen dieser Besatzung am Patienten. Steht in einer Spalte mehr als eine Zahl, haben mehrere Besatzungen dort gearbeitet.</p>`;
}
