// Zeitverlauf aller Patienten: eine Zeile je Patient, Farbe = richtige Sichtungskategorie.
import { esc, fmt } from './h.js';
import { MEASURE, SK } from '../data/measures.js';
import { ILS_DUR, trend } from '../engine.js';
import { ilsText } from './views-run.js';

const pct = (t, end) => `${((100 * t) / end).toFixed(2)}%`;

// Abschnitte gleicher Kategorie zusammenfassen
function segments(sp, end) {
  const z = sp.case.zustaende;
  const out = [{ from: sp.arrival, sk: z[sp.case.start].dead ? 'ex' : z[sp.case.start].sk }];
  for (const tr of sp.transitions) {
    const sk = z[tr.to].dead ? 'ex' : z[tr.to].sk;
    if (sk !== out.at(-1).sk) out.push({ from: tr.t, sk });
  }
  const stop = sp.leftT ?? end;
  return out.map((s, i) => ({ ...s, to: out[i + 1]?.from ?? stop })).filter((s) => s.to > s.from);
}

export function timeline(sim, { titles = true, playhead = false } = {}) {
  const end = Math.max(60, sim.t);
  const step = [60, 120, 300, 600, 900, 1800].find((s) => end / s <= 8) || 3600;
  const ticks = [];
  for (let t = 0; t <= end; t += step) ticks.push(t);
  const rows = sim.patients
    .filter((p) => p.arrival < end)
    .map((sp) => {
      const segs = segments(sp, end)
        .map((s) => `<span class="seg sk sk-${s.sk}" style="left:${pct(s.from, end)};width:${pct(s.to - s.from, end)}" title="${fmt(s.from)}–${fmt(s.to)}: ${esc(SK[s.sk].name)}">${s.to - s.from > end * 0.05 ? (s.sk === 'ex' ? 'tot' : s.sk) : ''}</span>`)
        .join('');
      const tri = sp.triages.map((x) => `<span class="tri sk sk-${x.sk}" style="left:${pct(x.t, end)}" title="${fmt(x.t)}: gesichtet als ${esc(SK[x.sk].color)}"></span>`).join('');
      const acts = sp.measures.filter((i) => !i.cancelled && i.m !== 'triage' && i.m !== 'transport').map((i) => `<i style="left:${pct(i.start, end)}" title="${fmt(i.start)}: ${esc(MEASURE[i.m].name)}"></i>`).join('');
      const chg = sp.transitions.map((tr) => [tr, trend(sp.case, tr.from, tr.to)]).filter(([, d]) => d).map(([tr, d]) => `<span class="chg ${d > 0 ? 'bad' : 'good'}" style="left:${pct(tr.t, end)}" title="${fmt(tr.t)}: ${d > 0 ? 'schlechter' : 'besser'}">${d > 0 ? '▼' : '▲'}</span>`).join('');
      const left = sp.leftT != null ? `<span class="gone" style="left:${pct(sp.leftT, end)}">Transport</span>` : '';
      return `<div class="tl-row"><span class="tl-name"><b>${sp.no}</b>${titles ? ` ${esc(sp.case.titel)}` : ''}</span><span class="tl-track">${segs}${acts}${chg}${tri}${left}</span></div>`;
    })
    .join('');
  return `<div class="tl ${titles ? '' : 'short'}" role="img" aria-label="Zeitverlauf aller Patienten; die Einzelwerte stehen in der Patientenliste">
    <div class="tl-legend"><span><span class="sw sk sk-I"></span>I rot</span><span><span class="sw sk sk-II"></span>II gelb</span><span><span class="sw sk sk-III"></span>III grün</span><span><span class="sw sk sk-ex"></span>tot</span><span><span class="tri still sk"></span>Raute: gesichtet (Farbe der Karte)</span><span><i class="still"></i>Maßnahme</span><span><b class="bad">▼</b>schlechter</span><span><b class="good">▲</b>besser</span></div>
    <div class="tl-body">${rows}${playhead ? '<div class="tl-row over"><span class="tl-name"></span><span class="tl-track"><span class="cover" data-cover></span></span></div>' : ''}</div>
    <div class="tl-row axis"><span class="tl-name">Minuten</span><span class="tl-track">${ticks.map((t) => `<span style="left:${pct(t, end)}">${Math.round(t / 60)}</span>`).join('')}</span></div>
  </div>`;
}

// Ereignisse in Alltagssprache, ohne Namen von Personen.
//  verdeckt: nur, was auch die Teilnehmenden über Funk wissen (Beamer während der Übung)
export function feed(sim, { verdeckt = false } = {}) {
  const out = [];
  const T = sim.t;
  const add = (t, text, kind = '') => t <= T && out.push({ t, text, kind });
  for (const e of sim.ils) add(e.t + ILS_DUR, ilsText(e), 'ils');
  for (const e of sim.messages) add(e.t, e.text, 'msg');
  for (const u of sim.units) if (u.arriveT > 0) add(u.arriveT, `${u.name} ist eingetroffen`, 'unit');
  for (const sp of sim.patients) {
    if (sp.arrival > 0) add(sp.arrival, `Neuer Patient: Nummer ${sp.no}`, 'pat');
    if (sp.leftT != null) add(sp.leftT, `Patient ${sp.no} ist abtransportiert`, 'unit');
    if (verdeckt) continue;
    const z = sp.case.zustaende;
    for (const x of sp.triages) add(x.t, `Patient ${sp.no} gesichtet: ${SK[x.sk].color}`);
    for (const tr of sp.transitions) {
      const d = trend(sp.case, tr.from, tr.to);
      if (z[tr.to].dead && !z[tr.from].dead) add(tr.t, `Patient ${sp.no} (${sp.case.titel}) verstirbt`, 'bad');
      else if (d > 0) add(tr.t, `Patient ${sp.no} (${sp.case.titel}) wird schlechter`, 'bad');
      else if (d < 0) add(tr.t, `Patient ${sp.no} (${sp.case.titel}) erholt sich`, 'good');
    }
  }
  return out.sort((a, b) => a.t - b.t);
}
