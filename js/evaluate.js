// Auswertung einer Übung: quantitative Indikatoren (Zeitpunkte, Zeitspannen,
// Sichtungsgenauigkeit, verpasste Bedingungen) als Grundlage für das Debriefing.
import { MEASURE, ITEMS, SK_RANK, levelRank } from './data/measures.js';
import { trueCounts, trend } from './engine.js';

function skAt(sp, x) {
  let s = sp.case.start;
  for (const tr of sp.transitions) if (tr.t <= x) s = tr.to;
  return sp.case.zustaende[s].sk;
}

// Zusammenarbeit der Fahrzeugbesatzungen (nur Live-Übung).
//  patients   je Patient: Anzahl abgeschlossener oder laufender Maßnahmen dieser Besatzung
//  together   Anteil der Arbeitszeit am Patienten, in der mindestens zwei Leute
//             der Besatzung gleichzeitig am selben Patienten waren
//  firstAfter Sekunden vom Eintreffen bis zur ersten Handlung
const STEP = 5;
export function evaluateTeams(sim) {
  const groups = new Map();
  for (const p of sim.people || []) {
    const key = p.unit || p.trupp || '';
    if (!groups.has(key)) groups.set(key, { id: key, name: p.crew || 'ohne Fahrzeug', people: [], arriveT: null });
    const g = groups.get(key);
    g.people.push(p);
    if (p.arriveT != null && p.arriveT <= sim.t) g.arriveT = Math.min(g.arriveT ?? Infinity, p.arriveT);
  }
  const teams = [...groups.values()].map((g) => {
    const pids = new Set(g.people.map((p) => p.pid));
    const hs = sim.helpers.filter((h) => pids.has(h.pid));
    const iv = hs.flatMap((h) => h.intervals.map((x) => ({ ...x, pid: h.pid, to: Math.min(x.to, sim.t) }))).filter((x) => x.to > x.from);
    const refs = new Set(iv.map((x) => x.ref));
    const patients = {};
    for (const i of sim.instances) if (!i.cancelled && refs.has(i.id)) patients[i.p] = (patients[i.p] || 0) + 1;
    let active = 0;
    let joint = 0;
    for (let t = Math.max(0, g.arriveT ?? sim.t); t < sim.t; t += STEP) {
      const at = {};
      for (const x of iv) if (x.p && x.from <= t && t < x.to) (at[x.p] ||= new Set()).add(x.pid);
      const sizes = Object.values(at).map((s) => s.size);
      if (sizes.length) active++;
      if (sizes.some((n) => n > 1)) joint++;
    }
    const avail = hs.reduce((s, h) => s + Math.max(0, sim.t - h.arriveT), 0);
    const busy = iv.reduce((s, x) => s + x.to - x.from, 0);
    const first = iv.length ? Math.min(...iv.map((x) => x.from)) : null;
    return {
      id: g.id,
      name: g.name,
      people: g.people.map((p) => p.name),
      arriveT: g.arriveT,
      patients,
      measures: Object.values(patients).reduce((a, b) => a + b, 0),
      ils: iv.filter((x) => x.m === 'ils').length,
      share: avail ? Math.min(1, busy / avail) : 0,
      together: active && g.people.length > 1 ? joint / active : null,
      firstAfter: first == null || g.arriveT == null ? null : Math.max(0, first - g.arriveT),
    };
  });
  return teams.sort((a, b) => (a.arriveT ?? Infinity) - (b.arriveT ?? Infinity) || a.name.localeCompare(b.name, 'de'));
}

export function triageVerdict(assigned, truth) {
  if (assigned === truth) return 'richtig';
  return SK_RANK[assigned] < SK_RANK[truth] ? 'unter' : 'ueber';
}

export function missingText(tokens) {
  return tokens
    .map((tok) =>
      tok.startsWith('!')
        ? `kein(e) ${MEASURE[tok.slice(1)]?.name || tok}`
        : tok
            .split('|')
            .map((m) => MEASURE[m]?.name || m)
            .join(' oder '),
    )
    .join(' · ');
}

export function evaluate(ex, sim) {
  // Gewertet wird nur, was mit den Qualifikationen vor Ort überhaupt möglich war
  const best = Math.max(levelRank(ex.level), ...sim.helpers.map((h) => levelRank(h.level)));
  const possible = (m) => levelRank(MEASURE[m].level) <= best;
  const nameOf = Object.fromEntries(sim.helpers.map((h) => [h.id, h.name]));
  const teams = evaluateTeams(sim);
  // Wer beim Ende der Übung noch gar nicht da war, zählt nicht mit
  const patients = sim.patients.filter((sp) => sp.status !== 'wartet').map((sp) => {
    const c = sp.case;
    const startSk = c.zustaende[c.start].sk;
    const endSk = sp.sk;
    let outcome = 'gleich';
    if (sp.state.dead && startSk !== 'ex') outcome = 'tot';
    else if (startSk === 'ex') outcome = 'tot_initial';
    else outcome = { 1: 'schlechter', 0: 'gleich', [-1]: 'besser' }[trend(c, c.start, sp.stateId)];

    const first = sp.triages[0] || null;
    const triage = first
      ? { sk: first.sk, t: first.t - sp.arrival, truth: skAt(sp, first.t), verdict: triageVerdict(first.sk, skAt(sp, first.t)) }
      : null;
    const last = sp.triage;
    const lastTruth = last ? skAt(sp, sim.t) : null;

    const done = sp.measures.filter((i) => !i.cancelled && i.done <= sim.t);
    const kritisch = (c.kritisch || []).filter((k) => k.any.some(possible)).map((k) => {
      const deadline = sp.arrival + (k.within != null ? k.within : k.phase * ex.phaseSec);
      const hit = done.filter((i) => k.any.includes(i.m)).sort((a, b) => a.done - b.done)[0];
      let status = 'fehlt';
      if (hit) status = hit.done <= deadline ? 'ok' : 'spaet';
      else if (sp.leftT != null && sp.leftT <= deadline && !k.any.includes('transport')) status = 'abtransport';
      else if (sim.t < deadline && sp.status === 'aktiv') status = 'offen';
      return { label: k.label, status, t: hit ? hit.done - sp.arrival : null, deadline: deadline - sp.arrival };
    });

    const schaedlich = [];
    for (const s of c.schaedlich || []) {
      for (const i of done.filter((x) => x.m === s.m)) {
        let st = c.start;
        for (const tr of sp.transitions) if (tr.t <= i.start) st = tr.to;
        if (!s.states || s.states.includes(st)) {
          schaedlich.push({ m: s.m, t: i.start - sp.arrival, hint: s.hint });
          break;
        }
      }
    }

    const verpasst = sp.transitions
      .map((tr) => ({ phase: tr.phase, bad: tr.bad, tokens: tr.missing.filter((tok) => tok.startsWith('!') || tok.split('|').some(possible)) }))
      .filter((x) => x.tokens.length)
      .map((x) => ({ phase: x.phase, bad: x.bad, text: missingText(x.tokens) }));

    const unit = sp.transport ? sim.units.find((u) => u.id === sp.transport.ev.u) : null;
    const crews = teams.filter((t) => t.patients[sp.no]).map((t) => t.name);
    const transport = sp.leftT != null
      ? { t: sp.leftT - sp.arrival, unit: unit?.name || null, sk: skAt(sp, sp.leftT), unpassend: unit?.type === 'KTW' && skAt(sp, sp.leftT) === 'I' }
      : null;

    return {
      no: sp.no,
      caseId: sp.caseId,
      titel: c.titel,
      crews,
      lernziel: c.lernziel,
      startSk,
      endSk,
      dead: !!sp.state.dead,
      status: sp.status,
      outcome,
      triage,
      retriage: last && sp.triages.length > 1 ? { sk: last.sk, truth: lastTruth, verdict: triageVerdict(last.sk, lastTruth) } : null,
      mstart: done.some((i) => i.m === 'mstart') ? done.find((i) => i.m === 'mstart').done - sp.arrival : null,
      kritisch,
      schaedlich,
      verpasst,
      transport,
      timeline: sp.measures
        .slice()
        .sort((a, b) => a.start - b.start)
        .map((i) => ({ t: i.start - sp.arrival, m: i.m, name: MEASURE[i.m].name, cancelled: i.cancelled, sk: i.ev.sk, who: (i.ev.h || []).map((h) => nameOf[h]).filter(Boolean).join(', ') })),
      phases: sp.transitions.map((tr) => ({ phase: tr.phase, t: tr.t, trend: trend(c, tr.from, tr.to), manual: !!tr.manual, from: c.zustaende[tr.from].sk, to: c.zustaende[tr.to].sk, dead: !!c.zustaende[tr.to].dead })),
    };
  });

  const triaged = patients.filter((p) => p.triage);
  const allTriagedAt = patients.length && triaged.length === patients.length
    ? Math.max(...patients.map((p) => sim.patients.find((s) => s.no === p.no).arrival + p.triage.t))
    : null;

  const firstIls = sim.ils.filter((e) => e.t + 60 <= sim.t).sort((a, b) => a.t - b.t)[0] || null;
  let lagemeldung = null;
  if (firstIls) {
    const at = firstIls.t + 60;
    const truth = { I: 0, II: 0, III: 0, ex: 0 };
    for (const sp of sim.patients) if (sp.arrival <= at) truth[skAt(sp, at)] = (truth[skAt(sp, at)] || 0) + 1;
    lagemeldung = { t: firstIls.t, counts: firstIls.counts || null, req: firstIls.req || null, truth };
  }

  const helpers = (sim.helpers || []).map((h) => {
    const avail = Math.max(1, sim.t - h.arriveT);
    const busy = h.intervals.reduce((s, x) => s + Math.max(0, Math.min(x.to, sim.t) - Math.max(x.from, h.arriveT)), 0);
    return { name: h.name, share: Math.min(1, busy / avail) };
  });

  const used = {};
  for (const i of sim.instances) {
    if (i.cancelled || !i.def.material) continue;
    for (const [item, n] of Object.entries(i.def.material)) if (ITEMS[item].type === 'material') used[item] = (used[item] || 0) + n;
  }

  const count = (f) => patients.filter(f).length;
  const summary = {
    patients: patients.length,
    tot: count((p) => p.outcome === 'tot'),
    schlechter: count((p) => p.outcome === 'schlechter'),
    besser: count((p) => p.outcome === 'besser'),
    gleich: count((p) => p.outcome === 'gleich'),
    transportiert: count((p) => p.transport),
    unter: count((p) => p.triage?.verdict === 'unter'),
    ueber: count((p) => p.triage?.verdict === 'ueber'),
    richtig: count((p) => p.triage?.verdict === 'richtig'),
    ungesichtet: patients.length - triaged.length,
    allTriagedAt,
    lagemeldung,
    schaedlich: patients.reduce((n, p) => n + p.schaedlich.length, 0),
    kritischOk: patients.reduce((n, p) => n + p.kritisch.filter((k) => k.status === 'ok').length, 0),
    // Vorher abtransportiert oder Frist noch nicht abgelaufen: weder Erfolg noch Versäumnis
    kritischAll: patients.reduce((n, p) => n + p.kritisch.filter((k) => ['ok', 'spaet', 'fehlt'].includes(k.status)).length, 0),
  };

  return { patients, summary, teams, helpers, used, truthNow: trueCounts(sim), pearls: pearls(summary, patients, teams, ex.ils === 'pool') };
}

// Gesprächsimpulse nach PEARLS (Reaktion, Beschreibung, Analyse, Zusammenfassung),
// gefüllt mit den Daten dieser Übung.
const pat = (n) => (n === 1 ? 'Ein Patient' : `${n} Patienten`);
const names = (list) => list.map((t) => t.name).join(', ').replace(/, ([^,]*)$/, ' und $1');

function pearls(s, patients, teams, pool) {
  const analyse = [];
  const worst = patients.filter((p) => p.outcome === 'tot' || p.outcome === 'schlechter');
  for (const p of worst.slice(0, 3)) {
    const v = p.verpasst[0];
    analyse.push(`Patient ${p.no} ${p.outcome === 'tot' ? 'ist verstorben' : 'hat sich verschlechtert'}${v ? ` (Ende Phase ${v.phase} fehlte: ${v.text})` : ''}. Was hat euch in dem Moment davon abgehalten?`);
  }
  if (s.unter) analyse.push(`${pat(s.unter)} ${s.unter === 1 ? 'wurde' : 'wurden'} zu niedrig gesichtet. Welche mSTaRT-Kriterien waren schwer zu erheben?`);
  if (s.ueber) analyse.push(`${pat(s.ueber)} ${s.ueber === 1 ? 'wurde' : 'wurden'} zu hoch gesichtet. Was hat die Übertriage ausgelöst, und was hat sie gekostet?`);
  if (s.ungesichtet) analyse.push(`${pat(s.ungesichtet)} ${s.ungesichtet === 1 ? 'blieb' : 'blieben'} ohne Sichtungskategorie. Wie habt ihr den Überblick organisiert?`);
  if (!s.lagemeldung) analyse.push(`Es gab keine ${pool ? 'Nachforderung bei der' : 'Lagemeldung an die'} ILS. Wann wäre der richtige Zeitpunkt gewesen?`);
  const many = patients.filter((p) => p.crews.length > 2);
  if (many.length) analyse.push(`Patient ${many[0].no} wurde von ${many[0].crews.length} Besatzungen versorgt (${many[0].crews.join(', ')}). Wie habt ihr euch übergeben?`);
  const late = teams.filter((t) => t.firstAfter != null && t.firstAfter > 120).sort((a, b) => b.firstAfter - a.firstAfter)[0];
  if (late) analyse.push(`${late.name} hatte nach dem Eintreffen erst nach ${Math.round(late.firstAfter / 60)} min eine Aufgabe. Wer hat eingewiesen?`);
  const idle = teams.filter((t) => t.arriveT != null && !t.measures && !t.ils);
  if (idle.length) analyse.push(`${names(idle)} ${idle.length === 1 ? 'kam' : 'kamen'} nicht zum Einsatz. Woran lag das?`);
  const never = teams.filter((t) => t.arriveT == null);
  if (never.length) analyse.push(`${names(never)} ${never.length === 1 ? 'ist' : 'sind'} nie eingetroffen. Wann hätte die Meldung an die ILS kommen müssen?`);
  if (s.schaedlich) analyse.push(`Es gab ${s.schaedlich === 1 ? 'eine problematische Maßnahme' : `${s.schaedlich} problematische Maßnahmen`}. Welche Information hätte geholfen?`);
  const greens = patients.filter((p) => p.startSk === 'III' && SK_RANK[p.endSk] > 1);
  if (greens.length) analyse.push(`Grün gestartete Patienten (${greens.map((p) => p.no).join(', ')}) wurden schlechter. Wie habt ihr nachgesichtet?`);
  if (!analyse.length) analyse.push('Was hat besonders gut funktioniert, und wie lässt es sich in den Einsatz übertragen?');
  return {
    reaktion: ['Wie geht es euch nach der Übung?', 'Was ist euch als Erstes durch den Kopf gegangen?'],
    beschreibung: ['Fasst kurz zusammen: Was war die Lage, was waren eure Prioritäten?', 'Welche Patienten hattet ihr als besonders kritisch eingeschätzt?'],
    analyse,
    zusammenfassung: ['Welche zwei Punkte nehmt ihr in den nächsten Einsatz mit?', 'Was macht ihr im zweiten Durchgang anders?'],
  };
}

export const OUTCOME_LABEL = {
  besser: 'gebessert',
  gleich: 'unverändert',
  schlechter: 'verschlechtert',
  tot: 'verstorben',
  tot_initial: 'tot aufgefunden',
};
