// Fahrzeugplan der Live-Übung: Welche Fahrzeuge kommen wann, und wie viele
// Mitspielende sitzen darauf? Zeiten in Minuten, damit die Leitung sie direkt liest.
//
//  seats 0   Fahrzeug kommt ohne Mitspielende (nur als Transportmittel bzw. Notärztin)
//  when      'start' = Minuten nach Übungsbeginn, 'ils' = nach der ersten Lagemeldung,
//            'pool' = nachdem ein Fahrzeug dieses Typs nachgefordert wurde
import { SCENARIO } from './data/scenarios.js';
import { randomSetup } from './exercise.js';

export const TYPES = {
  TRUPP: { name: 'Trupp / Team', seats: 2, transport: 0, kits: ['sanrucksack', 'o2einheit'] },
  KTW: { name: 'Krankentransportwagen', seats: 2, transport: 1, kits: ['sanrucksack', 'ktw'] },
  RTW: { name: 'Rettungswagen', seats: 2, transport: 1, kits: ['rtw'] },
  NEF: { name: 'Notarzt-Einsatzfahrzeug', seats: 0, transport: 0, kits: [] },
  SEG: { name: 'Schnelleinsatzgruppe', seats: 4, transport: 0, kits: ['segsan'] },
};
export const MAX_SEATS = 8;
export const MAX_UNITS = 20;

const trupp = (id, name, kits, seats = 2) => ({ id, name, type: 'TRUPP', kits, seats });

// Wer ist von Anfang an vor Ort? (Im Training allein sind das die Helfer:innen des Szenarios.)
const FIRST = {
  einstieg: [trupp('s1', 'Sanitätstrupp', ['sanrucksack', 'o2einheit'])],
  kleinbus: [{ id: 'ktw1', name: 'KTW 1 (erstes Fahrzeug)', type: 'KTW', kits: ['sanrucksack', 'o2einheit', 'ktw'], seats: 2, transport: 1 }],
  festzelt: [trupp('s1', 'Sanitätswache Trupp 1', ['sanrucksack', 'o2einheit', 'aed', 'getraenke']), trupp('s2', 'Sanitätswache Trupp 2', ['sanrucksack'])],
  openair: [trupp('s1', 'UHS-Team 1', ['sanrucksack', 'o2einheit', 'aed', 'getraenke'])],
  tanzabend: [trupp('s1', 'Sanitätsdienst Team 1', ['sanrucksack', 'o2einheit', 'aed'])],
  busunfall: [trupp('s1', 'Sanitätsgruppe 1', ['segsan'], 3), trupp('s2', 'Sanitätsgruppe 2', ['o2einheit', 'aed'], 3)],
};

// Vorschlag für Szenario, Tempo und erwartete Teilnehmerzahl.
export function suggestPlan({ scenario, count, kontext, phase, people }) {
  const sc = SCENARIO[scenario];
  const rnd = sc ? null : randomSetup(count, kontext, () => 0.5);
  const pool = (sc?.ils || rnd.ils) === 'pool';
  const first = (
    FIRST[scenario] ||
    (pool ? [trupp('s1', 'UHS-Team 1', ['sanrucksack', 'o2einheit', 'aed', 'getraenke'])] : [{ id: 's1', name: 'KTW 1 (erstes Fahrzeug)', type: 'KTW', kits: ['ktw', ...rnd.kits], seats: 2, transport: 1 }])
  ).map((u) => ({ transport: 0, ...u, when: 'start', min: 0 }));
  const ids = new Set(first.map((u) => u.id));
  const later = (sc?.units || rnd.units)
    .filter((u) => u.trigger !== 'start')
    .map((u) => ({ id: ids.has(u.id) ? `${u.id}b` : u.id, name: u.name, type: u.type, when: u.trigger, min: Math.max(1, Math.round(u.delay * phase)), seats: 0, transport: u.transport }));
  if (pool) {
    // Sanitätsdienst: Alle arbeiten in der Unfallhilfsstelle, Fahrzeuge kommen nur auf Nachforderung
    const teams = Math.max(1, Math.ceil(people / 4));
    while (first.length < teams) first.push({ ...first[0], id: `s${first.length + 1}`, name: first[0].name.replace(/1$/, first.length + 1), kits: ['sanrucksack'] });
  }
  return fillSeats([...first, ...later], people, pool);
}

// Plätze nach Eintreffen vergeben: zuerst das erste Fahrzeug, dann die folgenden.
export function fillSeats(units, people, onlyFirst = false) {
  const out = units.map((u) => ({ ...u, seats: 0 }));
  const order = out
    .filter((u) => u.type !== 'NEF' && (!onlyFirst || u.when === 'start'))
    .sort((a, b) => (a.when === 'start' ? 0 : 1) - (b.when === 'start' ? 0 : 1) || a.min - b.min);
  if (!order.length) return out;
  let left = people;
  if (onlyFirst) for (let i = 0; left > 0 && order[i % order.length].seats < MAX_SEATS; i++, left--) order[i % order.length].seats++;
  for (const u of order) {
    const want = Math.max(TYPES[u.type].seats, units.find((x) => x.id === u.id).seats || 0);
    const n = Math.min(want, left);
    // Niemand soll allein auf einem Fahrzeug sitzen, wenn es sich vermeiden lässt
    if (n === 1 && u !== order[0]) break;
    if (!onlyFirst) u.seats = n;
    left -= n;
    if (left <= 0) break;
  }
  for (let i = 0, full = 0; left > 0 && full < order.length; i++) {
    const u = order[i % order.length];
    if (u.seats && u.seats < MAX_SEATS) {
      u.seats++;
      left--;
      full = 0;
    } else full++;
  }
  return out;
}

export const seatsOf = (units) => units.reduce((n, u) => n + u.seats, 0);

export function whenText(u) {
  if (u.when === 'start') return u.min ? `trifft ${u.min} min nach Beginn ein` : 'von Beginn an vor Ort';
  return u.when === 'ils' ? `${u.min} min nach der ersten Lagemeldung` : `${u.min} min nach einer Nachforderung`;
}

// Plan → Einheiten der Engine (delay in Phasenlängen).
export function planToUnits(plan, phaseMin) {
  return plan.map((u) => ({
    id: u.id,
    name: u.name.trim().slice(0, 30) || TYPES[u.type].name,
    type: u.type,
    trigger: u.when,
    delay: u.min / phaseMin,
    transport: u.transport ?? TYPES[u.type].transport,
    seats: u.seats,
    helpers: u.type === 'NEF' ? [{ name: `Notärztin ${u.name}`.slice(0, 40), level: 'na' }] : [],
    kits: u.kits?.length ? u.kits : u.seats || u.type === 'SEG' ? TYPES[u.type].kits : [],
  }));
}

// Personen auf freie Plätze verteilen: erste Fahrzeuge zuerst, Qualifikationen gemischt.
// people: [{ pid, level, unit }], liefert [{ pid, unit }] nur für noch nicht Eingeteilte.
export function autoAssign(people, units) {
  const rank = { sanh: 0, san: 1, rs: 2, na: 3 };
  const late = (u) => (u.trigger && u.trigger !== 'start' ? 1e6 : 0) + (u.delay || 0);
  const crews = units.filter((u) => u.seats > 0).sort((a, b) => late(a) - late(b));
  const on = Object.fromEntries(crews.map((u) => [u.id, people.filter((p) => p.unit === u.id)]));
  const open = people.filter((p) => !on[p.unit]).sort((a, b) => rank[b.level] - rank[a.level]);
  // Zielbesetzung: frühe Fahrzeuge zuerst voll, niemand allein, wenn es sich vermeiden lässt
  const goal = Object.fromEntries(crews.map((u) => [u.id, on[u.id].length]));
  let left = open.length;
  for (const u of crews) {
    const add = Math.max(0, Math.min(u.seats - goal[u.id], left));
    goal[u.id] += add;
    left -= add;
  }
  const last = crews.filter((u) => goal[u.id]).at(-1);
  if (last && goal[last.id] === 1 && !on[last.id].length) {
    const from = crews.find((u) => u !== last && goal[u.id] > 2 && goal[u.id] > on[u.id].length);
    if (from) goal[from.id]--, goal[last.id]++;
  }
  const out = [];
  for (const p of open) {
    const free = crews.filter((u) => on[u.id].length < goal[u.id]);
    if (!free.length) break;
    // Erfahrene verteilen: dorthin, wo bisher am wenigsten Können sitzt
    const skill = (u) => on[u.id].reduce((s, x) => s + 1 + rank[x.level], 0);
    const u = free.reduce((a, b) => (skill(b) < skill(a) ? b : a));
    on[u.id].push(p);
    out.push({ pid: p.pid, unit: u.id });
  }
  return out;
}
