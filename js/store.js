// Lokale Speicherung. Jeder Zugriff ist abgesichert: In privaten Fenstern
// oder bei gesperrtem Speicher läuft die App ohne Speicherung weiter.
const P = 'dps.';

export function load(key, fallback = null) {
  try {
    const v = localStorage.getItem(P + key);
    return v == null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(P + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function remove(key) {
  try {
    localStorage.removeItem(P + key);
  } catch {
    /* ohne Speicher nichts zu tun */
  }
}

// Übungen: aktuelle Übung + Liste der letzten Übungen (für Fortsetzen und Auswertung).
export function saveExercise(ex) {
  save(`ex.${ex.id}.${ex.mode}`, ex);
  const list = load('list', []).filter((x) => !(x.id === ex.id && x.mode === ex.mode));
  list.unshift({ id: ex.id, mode: ex.mode, title: ex.title, created: ex.created, ended: ex.endedAt != null });
  for (const old of list.splice(12)) remove(`ex.${old.id}.${old.mode}`);
  save('list', list);
}

export function loadExercise(id, mode) {
  return load(`ex.${id}.${mode}`);
}

export function listExercises() {
  return load('list', []).filter((x) => x.mode === 'solo');
}

export function deleteExercise(id, mode) {
  remove(`ex.${id}.${mode}`);
  save('list', load('list', []).filter((x) => !(x.id === id && x.mode === mode)));
}
