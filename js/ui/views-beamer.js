// Beamer-Ansicht: vor der Übung Beitritt, während der Übung nur Funk-Wissen, danach Nachbesprechung.
import { S, baseUrl } from './state.js';
import { esc, fmt, fmtLeft, icon, qrSvg, skTag } from './h.js';
import { cd } from './views-run.js';
import { joinUrl } from './views-lead.js';
import { timeline, feed } from './timeline.js';
import { evaluate, OUTCOME_LABEL } from '../evaluate.js';
import { teamMatrix, etaText } from './teams.js';
import { MEASURE, SK } from '../data/measures.js';
import { L } from '../live.js';

const REPLAY = 45000; // Zeitraffer: ganze Übung in 45 Sekunden

const beamEvent = () => [...S.ex.events].reverse().find((e) => e.type === 'beam') || { id: 0, view: 'zeitraffer' };

export function viewBeamer() {
  const { ex, sim } = S;
  let body;
  if (!sim.started) body = before(ex, sim);
  else if (!sim.ended) body = during(ex, sim);
  else body = after(ex, sim);
  return `<main class="beamer">${L.online ? '' : '<div class="offline">Keine Verbindung</div>'}${body}<button class="btn sm fs" data-act="fullscreen">${icon.screen} Vollbild</button></main>`;
}

function before(ex, sim) {
  const ps = sim.people;
  const crews = sim.units.filter((u) => ps.some((p) => p.unit === u.id));
  const open = ps.filter((p) => !p.unit);
  const persons = (xs) => `<div class="people">${xs.map((p) => `<span class="person">${esc(p.name)}</span>`).join('')}</div>`;
  const counting = ex.clock.start != null;
  return `<header class="b-head"><h1>${esc(ex.title)}</h1></header>
  ${counting ? `<div class="b-count"><span class="label">Die Übung beginnt in</span><div class="countdown-big" data-until="0">${fmtLeft(-sim.t)}</div><p class="lead">${esc(ex.lage)}</p></div>` : `<div class="b-join">
    <section class="center"><div class="qrbig">${qrSvg(joinUrl(L.code), 'M')}</div><p class="b-code">${esc(L.code)}</p><p class="muted">Mit der Handykamera scannen<br>oder ${esc(baseUrl().replace(/^https?:\/\/|\/$/g, ''))} öffnen</p></section>
    <section class="stack"><span class="label">Eure Lage</span><p class="lead">${esc(ex.lage)}</p><span class="label">Dabei sind ${ps.length}</span>${crews.length ? `<div class="b-crews ${crews.length > 6 ? 'many' : ''}">${crews.map((u) => `<div><b>${esc(u.name)}</b><span class="muted small">${etaText(u, sim)}</span>${persons(ps.filter((p) => p.unit === u.id))}</div>`).join('')}</div>` : ''}${open.length ? `${crews.length ? '<span class="muted small">Noch ohne Fahrzeug</span>' : ''}${persons(open)}` : ''}</section></div>`}`;
}

function during(ex, sim) {
  const paused = ex.clock.pausedAt != null;
  const items = feed(sim, { verdeckt: true }).slice(-7).reverse();
  const units = sim.units.filter((u) => u.alarmT != null && u.status !== 'abtransport');
  return `<header class="b-head"><h1>${esc(ex.title)}</h1><span class="clock b-clock" data-clock>${fmt(sim.t)}</span></header>
  ${paused ? '<div class="b-pause">Übung unterbrochen</div>' : ''}
  <div class="b-cols">
    <section class="stack"><span class="label">Funk und Ereignisse</span>${items.length ? items.map((x, i) => `<div class="b-feed ${x.kind} ${i ? '' : 'new'}"><span class="mono">${fmt(x.t)}</span><span>${esc(x.text)}</span></div>`).join('') : `<p class="lead">${esc(ex.lage)}</p>`}</section>
    <section class="stack"><span class="label">Fahrzeuge</span>${units.length ? `<div class="b-units ${units.length > (paused ? 5 : 6) ? 'many' : ''}">${units.map((u) => `<div class="b-unit ${u.status}"><b>${esc(u.name.replace(/ \(.*\)$/, ''))}</b><span>${u.status === 'anfahrt' ? cd(u.arriveT) : u.status === 'beladen' ? 'übernimmt Patient' : u.transport ? 'bereit' : 'vor Ort'}</span></div>`).join('')}</div>` : `<p class="lead muted">Noch keine Kräfte alarmiert.</p>`}</section>
  </div>`;
}

function after(ex, sim) {
  const b = beamEvent();
  const ev = evaluate(ex, sim);
  const head = (t) => `<header class="b-head"><h1>${esc(t)}</h1><span class="clock b-clock" ${b.view === 'zeitraffer' ? 'data-replayclock' : ''}>${fmt(sim.t)}</span></header>`;
  if (b.view === 'patient') return patient(ex, sim, ev, b, head);
  if (b.view === 'fragen') {
    const g = [['Reaktion', ev.pearls.reaktion], ['Beschreibung', ev.pearls.beschreibung], ['Analyse', ev.pearls.analyse], ['Mitnehmen', ev.pearls.zusammenfassung]];
    return `${head('Nachbesprechung')}<div class="b-quest">${g.map(([t, xs]) => `<section class="stack"><h2>${t}</h2><ul>${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>`).join('')}</div>`;
  }
  if (b.view === 'teams') return `${head('So habt ihr zusammengearbeitet')}${teamMatrix(ev.teams, ev.patients, { facts: true })}`;
  const s = ev.summary;
  const tile = (n, l) => `<div class="tile"><span class="big">${n}</span><span class="muted">${l}</span></div>`;
  const replay = b.view === 'zeitraffer';
  return `${head(replay ? 'So ist es gelaufen' : 'Ergebnis')}
  ${replay ? '' : `<div class="tiles">${tile(s.patients, 'Patienten')}${tile(s.besser, 'gebessert')}${tile(s.schlechter, 'verschlechtert')}${tile(s.tot, 'verstorben')}${tile(`${s.richtig}/${s.patients}`, 'richtig gesichtet')}${tile(s.lagemeldung ? fmt(s.lagemeldung.t) : '–', ex.ils === 'pool' ? 'erste Nachforderung' : 'erste Lagemeldung')}</div>`}
  ${timeline(sim, { playhead: replay })}
  ${replay ? '<div class="b-caption" data-caption></div>' : ''}`;
}

function patient(ex, sim, ev, b, head) {
  const p = ev.patients.find((x) => x.no === b.p);
  const sp = sim.patients.find((x) => x.no === b.p);
  if (!p || !sp) return head('Patient');
  const acts = p.timeline.filter((x) => !x.cancelled);
  return `${head(`Patient ${p.no}: ${p.titel}`)}
  <div class="b-cols">
    <section class="stack"><p class="lead">${esc(sp.case.befund.bild)}</p>
      <div class="row b-path">${skTag(p.startSk)}${p.phases.map((x) => `<span class="${x.trend > 0 ? 'bad' : x.trend < 0 ? 'good' : ''}">${x.trend > 0 ? '▼' : x.trend < 0 ? '▲' : '→'}</span>${x.dead ? '<span class="tag sk sk-ex">tot</span>' : skTag(x.to)}<span class="muted small mono">${fmt(x.t)}</span>`).join('')}${p.transport ? '<span>→</span><b>abtransportiert</b>' : ''}</div>
      <p><b>Ergebnis:</b> ${OUTCOME_LABEL[p.outcome]} · <b>Sichtung:</b> ${p.triage ? `${esc(SK[p.triage.sk].color)} nach ${fmt(p.triage.t)} (richtig: ${esc(SK[p.triage.truth].color)})` : 'keine'}</p>
      ${p.verpasst.length ? `<div class="panel stack"><b>Was gefehlt hat</b><ul>${p.verpasst.slice(0, 3).map((v) => `<li>bis Ende Phase ${v.phase}: ${esc(v.text)}</li>`).join('')}</ul></div>` : ''}
      ${p.schaedlich.map((h) => `<div class="panel">${esc(h.hint)}</div>`).join('')}
      <div class="panel"><b>Merksatz:</b> ${esc(p.lernziel)}</div></section>
    <section class="stack"><span class="label">Maßnahmen</span>${acts.length ? acts.slice(0, 14).map((x) => `<div class="b-feed"><span class="mono">${fmt(x.t)}</span><span>${esc(MEASURE[x.m].name)}${x.sk ? ` → ${esc(SK[x.sk].color)}` : ''}</span></div>`).join('') : '<p class="lead muted">Keine Maßnahmen.</p>'}${acts.length > 14 ? `<p class="muted">und ${acts.length - 14} weitere</p>` : ''}</section>
  </div>`;
}

// ───────────── Zeitraffer ─────────────

let run = null; // { id, at }
export function tickReplay(root) {
  const cover = root.querySelector('[data-cover]');
  if (!cover) return;
  const b = beamEvent();
  const id = `${L.code}:${b.id}`;
  if (!run || run.id !== id) run = { id, at: Date.now() + 1200, feed: feed(S.sim), n: -1 };
  const f = Math.max(0, Math.min(1, (Date.now() - run.at) / REPLAY));
  const t = f * S.sim.t;
  cover.style.left = `${100 * f}%`;
  const clock = root.querySelector('[data-replayclock]');
  if (clock) clock.textContent = fmt(t);
  const seen = run.feed.filter((x) => x.t <= t);
  const cap = root.querySelector('[data-caption]');
  if (cap && (seen.length !== run.n || !cap.childElementCount)) {
    run.n = seen.length;
    cap.innerHTML = seen.slice(-3).map((x) => `<div class="b-feed ${x.kind}"><span class="mono">${fmt(x.t)}</span><span>${esc(x.text)}</span></div>`).join('') || '<span class="muted">Die Übung beginnt …</span>';
  }
}
