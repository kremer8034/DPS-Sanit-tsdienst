// Kleine Helfer für die Oberfläche.
import qrcode from '../vendor/qrcode.js';
import { SK } from '../data/measures.js';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Was der Patient sagt; Beschreibungen wie „(stöhnt)“ stehen ohne Anführungszeichen
export const speech = (s) => (!s ? '' : `<p class="speech">${/^\([^)]*\)$/.test(s) ? esc(s.slice(1, -1)) : `„${esc(s)}“`}</p>`);

// Sekunden → m:ss bzw. h:mm:ss
export function fmt(sec) {
  if (sec == null || !isFinite(sec)) return '–';
  const neg = sec < 0;
  let s = Math.floor(Math.abs(sec));
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  s -= m * 60;
  const out = h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  return neg ? `−${out}` : out;
}
// Restzeit aufrunden (Timer zeigt 0:01 bis zum Ende, nicht 0:00)
export const fmtLeft = (sec) => fmt(Math.max(0, Math.ceil(sec)));
export const fmtDur = (sec) => (sec < 60 ? `${sec} s` : sec % 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} min` : `${sec / 60} min`);

export function skTag(sk, extra = '') {
  if (!sk) return `<span class="tag none ${extra}">nicht gesichtet</span>`;
  const d = SK[sk];
  return `<span class="tag sk sk-${sk} ${extra}">${esc(d.name)} · ${esc(d.color)}</span>`;
}

export function qrSvg(text, ecc = 'M') {
  const q = qrcode(0, ecc);
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  const m = 2;
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" shape-rendering="crispEdges" role="img" aria-label="QR-Code"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

const I = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
export const icon = {
  back: I('<path d="M15 18l-6-6 6-6"/>'),
  next: I('<path d="M9 6l6 6-6 6"/>'),
  person: I('<circle cx="12" cy="8" r="3.6"/><path d="M5 20.5c0-3.9 3-6.5 7-6.5s7 2.6 7 6.5"/>'),
  menu: I('<circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/>'),
  pause: I('<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>'),
  play: I('<path d="M7 5l12 7-12 7z"/>'),
  radio: I('<rect x="6" y="8" width="12" height="13" rx="2"/><path d="M9 8l6-5M10 13h4M10 17h4"/>'),
  close: I('<path d="M6 6l12 12M18 6L6 18"/>'),
  sound: I('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 010 6"/>'),
  mute: I('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l4 6M21 9l-4 6"/>'),
  share: I('<path d="M4 12v7a1 1 0 001 1h14a1 1 0 001-1v-7"/><path d="M12 3v12M7 8l5-5 5 5"/>'),
  people: I('<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><path d="M16 5.2a3 3 0 010 5.6M18 14.4c1.9.8 3 2.8 3 5.6"/>'),
  box: I('<path d="M4 8l8-4 8 4v9l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v9"/>'),
  info: I('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>'),
  screen: I('<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M12 16v4M8 20h8"/>'),
  search: I('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>'),
  hand: I('<path d="M4 12h4l2-6 4 12 2-6h4"/>'),
  tag: I('<path d="M4 4h8l8 8-8 8-8-8z"/><path d="M8.5 8.5v.01"/>'),
  van: I('<path d="M3 17V7h11v10M14 10h4l3 4v3h-7"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>'),
  check: I('<path d="M5 13l4 4 10-10"/>'),
  qr: I('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>'),
};
