// Verbindung zum Übungsserver (api/index.php).
//
// Jedes Gerät hält dieselbe Konfiguration und dasselbe Protokoll und berechnet
// daraus den Zustand. Eigene Handlungen erscheinen sofort (vorläufig) und werden
// im Hintergrund gesendet. Hat sich inzwischen etwas geändert, prüft das Gerät
// die Handlung gegen den neuen Stand und sendet erneut oder verwirft sie.
import { S, render, toast } from './ui/state.js';
import { load, save } from './store.js';
import { simulate, simTime } from './engine.js';

export const L = { code: null, role: null, token: null, pid: null, online: true, joined: false };

let confirmed = []; // vom Server bestätigte Ereignisse
let pending = []; // eigene, noch nicht bestätigte Handlungen
let timer = null;
let sending = false;
let bestRtt = Infinity;
let failures = 0;
let generation = 0; // verwirft Antworten einer bereits verlassenen Übung

const API = 'api/index.php';
const POLL = { player: 2000, trainer: 1500, beamer: 1500 };
const GIVE_UP = 45000; // so lange versucht eine Handlung, ein Funkloch zu überbrücken

export class ApiError extends Error {
  constructor(msg, status, data) {
    super(msg);
    this.status = status;
    this.data = data;
  }
}

async function request(query, body) {
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), 8000);
  try {
    const t0 = Date.now();
    const res = await fetch(`${API}?${query}`, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal: ctl.signal,
    });
    let data;
    try {
      data = await res.json();
    } catch {
      // Keine Antwort unseres Servers, z. B. Prüfseite des Webhosters
      throw new ApiError('Server nicht erreichbar', 0, { html: true });
    }
    if (data.now) data.sync = { offset: data.now - (t0 + Date.now()) / 2, rtt: Date.now() - t0 };
    if (!res.ok) throw new ApiError(data.error || 'Fehler', res.status, data);
    return data;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError('Keine Verbindung', 0);
  } finally {
    clearTimeout(to);
  }
}

// ───────────── Aufrufe ─────────────

export const checkPin = (pin, neu) => request('a=pin', neu ? { pin, new: neu } : { pin });
export const peek = (code) => request(`a=poll&code=${code}&after=0&full=1`);

export async function createLive(cfg, pin) {
  const r = await request('a=create', { cfg, pin });
  remember({ code: r.code, role: 'trainer', token: r.token, title: cfg.title });
  return r.code;
}

export async function joinLive(code, { name, unit, level, title }) {
  const r = await request(`a=join&code=${code}`, { name, level, ...(unit ? { unit } : {}) });
  remember({ code, role: 'player', token: r.token, pid: r.pid, name, title });
}

export async function control(op) {
  const g = generation;
  const r = await request(`a=control&code=${L.code}`, { token: L.token, op, after: lastSeq() });
  if (g !== generation) return;
  if (r.deleted) {
    forget(L.code, 'trainer');
    disconnect();
  } else apply(r);
}

// ───────────── Gemerkte Übungen ─────────────

export const sessions = () => load('live', []);
function remember(s) {
  save('live', [{ ...s, at: Date.now() }, ...sessions().filter((x) => !(x.code === s.code && x.role === s.role))].slice(0, 8));
}
export function forget(code, role) {
  save('live', sessions().filter((x) => !(x.code === code && x.role === role)));
}

// ───────────── Verbinden und abgleichen ─────────────

const lastSeq = () => confirmed.at(-1)?.id || 0;

export async function connect({ code, role, token = null, pid = null, name = '' }) {
  disconnect();
  const g = generation;
  const r = await peek(code);
  if (g !== generation) return;
  Object.assign(L, { code, role, token, pid, name, online: true });
  S.ex = { ...r.cfg, mode: 'live', id: code, events: [], clock: { start: null, pausedAt: null, pausedMs: 0 }, endedAt: null };
  apply(r);
  schedule();
}

export function disconnect() {
  generation++;
  clearTimeout(timer);
  confirmed = [];
  pending = [];
  sending = false;
  bestRtt = Infinity;
  failures = 0;
  if (S.ex?.mode === 'live') S.ex = S.sim = null;
  Object.assign(L, { code: null, role: null, token: null, pid: null, online: true });
}

function apply(r) {
  const ex = S.ex;
  // Uhrenabgleich: Messung mit der kürzesten Laufzeit zählt; langsam altern lassen
  if (r.sync && (r.sync.rtt <= bestRtt * 1.3 || ex.offset == null)) {
    bestRtt = Math.min(bestRtt, r.sync.rtt);
    ex.offset = r.sync.offset;
  }
  bestRtt *= 1.01;
  for (const e of r.events || []) if (e.id > lastSeq()) confirmed.push(e);
  const c = r.clock;
  ex.clock = { start: c.start, pausedAt: c.pausedAt, pausedMs: c.pausedMs };
  ex.endedAt = c.ended;
  merge();
}

function merge() {
  S.ex.events = pending.length ? confirmed.concat(pending.map((p) => ({ ...p.ev, id: p.id, t: p.t }))) : confirmed.slice();
}

function schedule(ms = POLL[L.role] || 2000) {
  clearTimeout(timer);
  if (!L.code) return;
  timer = setTimeout(poll, document.visibilityState === 'hidden' ? Math.max(ms, 15000) : ms);
}

export async function poll() {
  clearTimeout(timer);
  const g = generation;
  try {
    // Bei mehr als 2000 Ereignissen kommt der Rest mit der nächsten Abfrage
    const r = await request(`a=poll&code=${L.code}&after=${lastSeq()}`);
    if (g !== generation) return;
    const was = L.online;
    failures = 0;
    L.online = true;
    apply(r);
    if (!was) render();
    schedule(lastSeq() < r.seq ? 50 : undefined);
  } catch (e) {
    if (g !== generation) return;
    if (e.status === 404) {
      toast('Die Übung wurde gelöscht.');
      forget(L.code, L.role);
      disconnect();
      S.view = 'home';
      render();
      return;
    }
    noteFailure(e);
    schedule(Math.min(10000, 2000 * failures));
  }
}

function noteFailure(e) {
  failures++;
  if (failures >= 2 && L.online) {
    L.online = false;
    render();
  }
  // Prüfseite des Webhosters: einmal neu laden, damit der Browser sie durchlaufen kann
  if (e.data?.html && failures >= 3 && Date.now() - load('reload', 0) > 120000) {
    save('reload', Date.now());
    location.reload();
  }
}

// ───────────── Handlungen senden ─────────────

let tmp = 0;

// make(ex, sim) prüft die Handlung gegen den aktuellen Stand und liefert das
// Ereignis oder { error }. Wird bei jedem Sendeversuch erneut aufgerufen.
export function act(make) {
  const sim = simulate(S.ex, simTime(S.ex));
  const ev = make(S.ex, sim);
  if (ev.error) return ev;
  pending.push({ id: `tmp${++tmp}`, ev, make, t: Math.round(sim.t * 10) / 10, since: Date.now() });
  merge();
  flush();
  return ev;
}

export const isPending = (id) => typeof id === 'string';

function drop(p, reason) {
  pending = pending.filter((x) => x !== p);
  merge();
  if (reason) toast(reason);
  render();
}

async function flush() {
  if (sending) return;
  sending = true;
  const g = generation;
  while (pending.length && g === generation) {
    const p = pending[0];
    try {
      const r = await request(`a=event&code=${L.code}`, { token: L.token, after: lastSeq(), t: p.t, ev: p.ev });
      if (g !== generation) return;
      failures = 0;
      L.online = true;
      pending.shift();
      apply(r);
      render();
    } catch (e) {
      if (g !== generation) return;
      if (e.data?.retry) {
        apply(e.data);
        const ex = { ...S.ex, events: confirmed };
        const again = p.make(ex, simulate(ex, simTime(ex)));
        if (again.error) drop(p, `Nicht möglich: ${again.error}`);
        else p.ev = again;
      } else if (e.status === 0) {
        noteFailure(e);
        if (Date.now() - p.since > GIVE_UP) drop(p, 'Keine Verbindung – die letzte Handlung wurde nicht übernommen.');
        else await new Promise((ok) => setTimeout(ok, 1500));
      } else drop(p, e.message);
    }
  }
  if (g === generation) sending = false;
}
