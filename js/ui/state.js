// Gemeinsamer Oberflächenzustand.
export const S = {
  view: 'home', // home | solo-setup | trainer-setup | join | run | trainer | debrief | library | help | print | result
  ex: null, // aktuelle Übung
  sim: null, // letzte Simulation
  sel: null, // gewählter Patient
  tab: 'pat', // run: pat | ils | mat
  sheet: null, // offener Dialog
  toasts: [],
  form: {}, // Formularzustände
  join: null, // decodierter Übungscode beim Beitreten
  trupp: null, // gewählter Trupp (Patientengerät)
  seenPatients: {}, // Patient bereits angesehen
  debrief: null, // Übung, deren Auswertung angezeigt wird
  libSel: null,
  printOpts: { kit: 'sanrucksack', copies: 1 },
};

let renderFn = () => {};
let toastFn = () => {};
export const onRender = (f, t) => ((renderFn = f), (toastFn = t));
export const render = () => renderFn();

let toastId = 0;
export function toast(text, kind = '') {
  const id = ++toastId;
  S.toasts.push({ id, text, kind });
  if (S.toasts.length > 3) S.toasts.shift();
  toastFn();
  setTimeout(() => {
    S.toasts = S.toasts.filter((t) => t.id !== id);
    toastFn();
  }, 3200);
}

export function baseUrl() {
  return location.href.replace(/[#?].*$/, '');
}
