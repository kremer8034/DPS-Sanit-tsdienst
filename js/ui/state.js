// Gemeinsamer Oberflächenzustand.
export const S = {
  view: 'home', // home | solo | lead-setup | join | run | lead | beamer | debrief | library | help | karten
  ex: null, // aktuelle Übung
  sim: null, // letzte Simulation
  sel: null, // gewählter Patient
  tab: 'pat', // run: pat | ils | mat | lage   lead: pat | funk | team | beamer
  sheet: null, // offener Dialog
  toasts: [],
  form: {}, // Formularzustände
  join: null, // Übung, der gerade beigetreten wird
  found: [], // live mit Karten: schon aufgesuchte Patienten
  seen: {}, // Patient bereits angesehen
  debrief: null, // Übung, deren Auswertung angezeigt wird
  cards: 16, // Anzahl zu druckender Patientenkarten
};

let renderFn = () => {};
let toastFn = () => {};
export const onRender = (f, t) => ((renderFn = f), (toastFn = t));
export const render = () => renderFn();

let toastId = 0;
export function toast(text, kind = '') {
  const id = ++toastId;
  S.toasts.push({ id, text, kind });
  if (S.toasts.length > 2) S.toasts.shift();
  toastFn();
  setTimeout(() => {
    S.toasts = S.toasts.filter((t) => t.id !== id);
    toastFn();
  }, 3500);
}

export const PDF_KARTEN = 'druck/patientenkarten.pdf';
export const VIDEO = 'einfuehrung/';

export function baseUrl() {
  return location.href.replace(/[#?].*$/, '').replace(/index\.html$/, '');
}
