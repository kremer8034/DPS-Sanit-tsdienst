// Maßnahmen, Material und Ausstattung.
// Zeiten in Sekunden. Außer „Blutdruck = 60 s“ (Originalsystem) sind alle Zeiten
// Richtwerte und mit der Ausbildungsleitung bzw. ÄLRD-konformen Standards abzustimmen.

// Qualifikationsstufen, aufsteigend. Eine Maßnahme ist ab ihrer Stufe sichtbar.
export const LEVELS = [
  { id: 'sanh', name: 'Sanitätshelfer:in / Erste Hilfe+' },
  { id: 'san', name: 'Sanitäter:in' },
  { id: 'rs', name: 'Rettungssanitäter:in / NotSan (nach Freigabe)' },
  { id: 'na', name: 'Notärztliche Maßnahmen' },
];
export const levelRank = (id) => LEVELS.findIndex((l) => l.id === id);

export const CATEGORIES = [
  { id: 'sicht', name: 'Sichtung & Organisation' },
  { id: 'erst', name: 'Sicherheit' },
  { id: 'diag', name: 'Untersuchen' },
  { id: 'atem', name: 'Atemweg & Atmung' },
  { id: 'kreis', name: 'Blutung & Kreislauf' },
  { id: 'lage', name: 'Lagerung & Ruhigstellung' },
  { id: 'wund', name: 'Wunden, Betreuung, Sonstiges' },
  { id: 'erw', name: 'Erweiterte Maßnahmen' },
];

// Ordnung der Maßnahmen am Patienten: 1. Minute mit x (bedrohliche Blutung), dann ABCDE.
// hint: worauf man achtet, auch wenn es dafür keine eigene Maßnahme gibt.
export const ABCDE = [
  { id: 'x', name: '1. Minute: x und Überblick', short: '1. Min.', hint: 'Sicherheit und Lage klar? Starke Blutung sofort stillen. Bewusstlos: Atemwege frei, höchstens 10 s Atemkontrolle, dann HLW oder Seitenlage. Trauma: HWS von Hand halten.' },
  { id: 'A', name: 'Atemweg', short: 'Atemweg', hint: 'Den Atemweg beurteilst du am Lagebild: Spricht der Patient? Schnarcht oder brodelt er?' },
  { id: 'B', name: 'Atmung und Beatmung', short: 'Atmung' },
  { id: 'C', name: 'Kreislauf', short: 'Kreislauf' },
  { id: 'D', name: 'Bewusstsein und Neurologie', short: 'Neuro' },
  { id: 'E', name: 'Ganzer Körper, Wunden, Wärme, Lagerung', short: 'Weiteres' },
];
const ABC_OF = {
  x: ['eigenschutz', 'erstcheck', 'kompression', 'druckverband', 'tourniquet', 'atemwege', 'ssl', 'hlw', 'aed', 'hws'],
  A: ['absaugen', 'guedel', 'bolus', 'stifneck'],
  B: ['atmung', 'spo2', 'auskultation', 'okh', 'seite', 'atemanweisung', 'rueckatmung', 'o2', 'beatmung', 'eigenmed'],
  C: ['puls', 'rekap', 'rr', 'ekg', 'schocklage', 'flachlage', 'schonhaltung', 'beinhoch', 'beintief', 'beckenschlinge', 'ivzugang', 'infusion'],
  D: ['bewusstsein', 'pupillen', 'bz', 'befast', 'glukose', 'betreuung'],
  E: ['bodycheck', 'schmerz', 'temp', 'anamnese', 'wundversorgung', 'brandwunde', 'wasserkuehlung', 'waerme', 'schiene', 'vakuum', 'lagerung', 'kuehlen', 'hitzekuehlung', 'trinken'],
};

// type 'material' wird verbraucht, 'equip' ist wiederverwendbar und bleibt
// an einer laufenden Maßnahme gebunden (z. B. O₂-Flasche), bis sie beendet wird.
export const ITEMS = {
  druckverband: { name: 'Druckverband', type: 'material' },
  tourniquet: { name: 'Tourniquet', type: 'material' },
  wundauflage: { name: 'Wundauflage / Verbandpäckchen', type: 'material' },
  rettungsdecke: { name: 'Rettungsdecke', type: 'material' },
  brandtuch: { name: 'Brandwundenverbandtuch', type: 'material' },
  kaeltepack: { name: 'Kältesofortkompresse', type: 'material' },
  stifneck: { name: 'HWS-Stützkragen', type: 'material' },
  schiene: { name: 'Schiene (SAM / Vakuum)', type: 'material' },
  vakuummatratze: { name: 'Vakuummatratze', type: 'material' },
  beckenschlinge: { name: 'Beckenschlinge', type: 'material' },
  bzstreifen: { name: 'BZ-Teststreifen', type: 'material' },
  o2maske: { name: 'O₂-Maske', type: 'material' },
  guedel: { name: 'Guedel-Tubus', type: 'material' },
  glukose: { name: 'Glukose (Gel / Getränk)', type: 'material' },
  wasser: { name: 'Getränk (Wasser / Elektrolyt)', type: 'material' },
  anhaengekarte: { name: 'Patientenanhängekarte', type: 'material' },
  viggo: { name: 'Venenverweilkanüle', type: 'material' },
  infusion: { name: 'Infusion (VEL 500 ml)', type: 'material' },
  o2flasche: { name: 'Sauerstoffflasche', type: 'equip' },
  beutel: { name: 'Beatmungsbeutel', type: 'equip' },
  aed: { name: 'AED', type: 'equip' },
};

// Ausstattungssätze. Angelehnt an übliche Beladung, an die örtliche Ausstattung anpassen.
export const KITS = {
  sanrucksack: {
    name: 'Sanitätsrucksack',
    items: { druckverband: 4, tourniquet: 1, wundauflage: 6, rettungsdecke: 4, brandtuch: 1, kaeltepack: 2, stifneck: 1, schiene: 1, bzstreifen: 5, guedel: 2, glukose: 2, anhaengekarte: 10, beutel: 1 },
  },
  o2einheit: { name: 'Sauerstoffeinheit', items: { o2flasche: 1, o2maske: 3 } },
  aed: { name: 'AED', items: { aed: 1 } },
  getraenke: { name: 'Getränkekiste', items: { wasser: 12 } },
  ktw: {
    name: 'KTW-Beladung',
    items: { druckverband: 4, wundauflage: 6, rettungsdecke: 4, stifneck: 2, schiene: 2, vakuummatratze: 1, beckenschlinge: 1, o2flasche: 1, o2maske: 2, beutel: 1, bzstreifen: 5, anhaengekarte: 5 },
  },
  rtw: {
    name: 'RTW-Beladung',
    items: { druckverband: 4, tourniquet: 2, wundauflage: 6, rettungsdecke: 4, brandtuch: 2, stifneck: 2, schiene: 2, vakuummatratze: 1, beckenschlinge: 1, o2flasche: 1, o2maske: 3, guedel: 2, beutel: 1, aed: 1, bzstreifen: 10, glukose: 2, viggo: 4, infusion: 4, anhaengekarte: 5 },
  },
  segsan: {
    name: 'SEG / UG-San-Material',
    items: { druckverband: 10, tourniquet: 4, wundauflage: 20, rettungsdecke: 15, brandtuch: 3, kaeltepack: 6, stifneck: 3, schiene: 4, vakuummatratze: 2, beckenschlinge: 2, bzstreifen: 10, o2flasche: 2, o2maske: 6, guedel: 4, beutel: 2, glukose: 4, wasser: 20, anhaengekarte: 25, aed: 1 },
  },
};

// Maßnahmenkatalog.
//  dur       Dauer in Sekunden (Helfer ist so lange gebunden)
//  helpers   benötigte Helfer:innen
//  level     ab welcher Qualifikation verfügbar
//  material  verbrauchtes Material / gebundene Ausstattung
//  reveals   welche Befunde danach sichtbar sind
//  ongoing   läuft nach Ablauf weiter, bis sie beendet wird (bindet ggf. Helfer und Ausstattung)
//  bindsHelper  laufende Maßnahme bindet die Helfer dauerhaft
//  endedBy   laufende Maßnahme endet automatisch, wenn eine dieser Maßnahmen abgeschlossen ist
//  sicht     am Patienten für alle sichtbar, sobald erledigt (lage: ersetzt die vorige Lagerung)
//  requires  diese Maßnahme muss vorher abgeschlossen sein
export const MEASURES = [
  // Sichtung & Organisation
  { id: 'mstart', cat: 'sicht', name: 'Vorsichtung nach mSTaRT', dur: 45, level: 'sanh', reveals: ['mstart'] },
  { id: 'triage', cat: 'sicht', name: 'Sichtungskategorie festlegen (Anhängekarte)', dur: 30, level: 'sanh', material: { anhaengekarte: 1 }, special: 'triage' },
  { id: 'transport', cat: 'sicht', name: 'Übergabe an Rettungsmittel (Abtransport)', dur: 120, level: 'sanh', special: 'transport' },

  // Sicherheit
  { id: 'eigenschutz', cat: 'erst', name: 'Gefahr beseitigen (Strom aus, Abstand, Polizei)', dur: 20, level: 'sanh' },

  // Untersuchen
  { id: 'erstcheck', cat: 'diag', name: '1. Minute: Ansprache, Atmung, Haut, Puls, Rekap, Trauma-Check', dur: 60, level: 'sanh', reveals: ['avpu', 'atmung', 'haut', 'radialis', 'rekap', 'traumacheck'] },
  { id: 'bewusstsein', cat: 'diag', name: 'Bewusstsein prüfen (WASB, GCS, orientiert?)', dur: 20, level: 'sanh', reveals: ['avpu', 'orient', 'gcs', 'befehle'] },
  { id: 'atmung', cat: 'diag', name: 'Atmung prüfen, AF zählen', dur: 30, level: 'sanh', reveals: ['atmung', 'af'] },
  { id: 'puls', cat: 'diag', name: 'Puls tasten', dur: 30, level: 'sanh', reveals: ['puls', 'radialis'] },
  { id: 'rekap', cat: 'diag', name: 'Rekapillarisierungszeit', dur: 10, level: 'sanh', reveals: ['rekap'] },
  { id: 'spo2', cat: 'diag', name: 'Pulsoxymetrie (SpO₂)', dur: 30, level: 'sanh', reveals: ['spo2', 'puls'] },
  { id: 'rr', cat: 'diag', name: 'Blutdruck messen', dur: 60, level: 'san', reveals: ['rr'] },
  { id: 'bz', cat: 'diag', name: 'Blutzucker messen', dur: 60, level: 'san', material: { bzstreifen: 1 }, reveals: ['bz'] },
  { id: 'temp', cat: 'diag', name: 'Temperatur messen', dur: 30, level: 'san', reveals: ['temp'] },
  { id: 'pupillen', cat: 'diag', name: 'Pupillen prüfen', dur: 15, level: 'san', reveals: ['pupillen'] },
  { id: 'bodycheck', cat: 'diag', name: 'Ganzkörperuntersuchung (Kopf bis Fuß, DMS)', dur: 90, level: 'sanh', reveals: ['bodycheck', 'haut'] },
  { id: 'schmerz', cat: 'diag', name: 'Schmerzstärke erfragen (NRS)', dur: 15, level: 'sanh', reveals: ['schmerz'] },
  { id: 'anamnese', cat: 'diag', name: 'Anamnese (SAMPLE)', dur: 90, level: 'sanh', reveals: ['anamnese'] },
  { id: 'befast', cat: 'diag', name: 'Schlaganfall-Test (FAST)', dur: 45, level: 'san', reveals: ['befast'] },
  { id: 'ekg', cat: 'diag', name: 'EKG ableiten', dur: 90, level: 'rs', reveals: ['ekg'] },
  { id: 'auskultation', cat: 'diag', name: 'Lunge abhören', dur: 30, level: 'rs', reveals: ['auskultation'] },

  // Atemweg & Atmung
  { id: 'atemwege', cat: 'atem', name: 'Atemwege freimachen (Kopf überstrecken / Esmarch)', dur: 15, level: 'sanh' },
  { id: 'bolus', cat: 'atem', name: 'Fremdkörper lösen (5 Rückenschläge, 5 Oberbauchkompressionen)', dur: 30, level: 'sanh' },
  { id: 'atemanweisung', cat: 'atem', name: 'Atemanweisungen (ruhig ausatmen, Lippenbremse)', dur: 60, level: 'sanh' },
  { id: 'rueckatmung', cat: 'atem', name: 'Rückatmung bei Hyperventilation (mit Erklärung)', dur: 60, level: 'sanh' },
  { id: 'ssl', cat: 'atem', name: 'Stabile Seitenlage', dur: 45, level: 'sanh', sicht: 'stabile Seitenlage', lage: true },
  { id: 'absaugen', cat: 'atem', name: 'Absaugen', dur: 30, level: 'san' },
  { id: 'guedel', cat: 'atem', name: 'Guedel-Tubus einlegen', dur: 30, level: 'san', material: { guedel: 1 }, sicht: 'Guedel-Tubus' },
  { id: 'o2', cat: 'atem', name: 'Sauerstoffgabe über Maske', dur: 30, level: 'san', material: { o2maske: 1, o2flasche: 1 }, ongoing: true, sicht: 'Sauerstoffmaske' },
  { id: 'beatmung', cat: 'atem', name: 'Beutel-Masken-Beatmung', dur: 20, level: 'san', material: { beutel: 1 }, ongoing: true, bindsHelper: true, sicht: 'wird beatmet' },
  { id: 'hlw', cat: 'atem', name: 'Herz-Lungen-Wiederbelebung (drücken)', dur: 10, level: 'sanh', ongoing: true, bindsHelper: true, sicht: 'Herzdruckmassage läuft' },
  { id: 'aed', cat: 'atem', name: 'AED anlegen und Analyse', dur: 60, level: 'sanh', material: { aed: 1 }, ongoing: true, sicht: 'AED' },

  // Blutung & Kreislauf
  { id: 'kompression', cat: 'kreis', name: 'Blutung abdrücken (manuelle Kompression)', dur: 10, level: 'sanh', ongoing: true, bindsHelper: true, endedBy: ['druckverband', 'tourniquet'], sicht: 'jemand drückt die Blutung ab' },
  { id: 'druckverband', cat: 'kreis', name: 'Druckverband', dur: 75, level: 'sanh', material: { druckverband: 1 }, sicht: 'Druckverband' },
  { id: 'tourniquet', cat: 'kreis', name: 'Tourniquet anlegen', dur: 45, level: 'sanh', material: { tourniquet: 1 }, sicht: 'Tourniquet' },
  { id: 'schocklage', cat: 'kreis', name: 'Schocklagerung (Beine hoch)', dur: 30, level: 'sanh', sicht: 'Beine hochgelagert', lage: true },
  { id: 'waerme', cat: 'kreis', name: 'Wärmeerhalt (Rettungsdecke)', dur: 30, level: 'sanh', material: { rettungsdecke: 1 }, sicht: 'Rettungsdecke' },
  { id: 'beckenschlinge', cat: 'kreis', name: 'Beckenschlinge anlegen', dur: 90, helpers: 2, level: 'san', material: { beckenschlinge: 1 }, sicht: 'Beckenschlinge' },

  // Lagerung & Ruhigstellung
  { id: 'okh', cat: 'lage', name: 'Oberkörperhochlagerung', dur: 30, level: 'sanh', sicht: 'Oberkörper hochgelagert', lage: true },
  { id: 'seite', cat: 'lage', name: 'Auf die verletzte Seite lagern (Brustkorb)', dur: 30, level: 'sanh', sicht: 'liegt auf der verletzten Seite', lage: true },
  { id: 'flachlage', cat: 'lage', name: 'Flach lagern, möglichst nicht bewegen', dur: 20, level: 'sanh', sicht: 'flach gelagert', lage: true },
  { id: 'schonhaltung', cat: 'lage', name: 'Schonhaltung mit angezogenen Beinen (Knierolle)', dur: 30, level: 'sanh', sicht: 'Schonhaltung, Beine angezogen', lage: true },
  { id: 'beinhoch', cat: 'lage', name: 'Bein oder Arm hoch lagern und polstern', dur: 30, level: 'sanh', sicht: 'Bein/Arm hoch gelagert', lage: true },
  { id: 'beintief', cat: 'lage', name: 'Bein oder Arm tief lagern und polstern', dur: 30, level: 'sanh', sicht: 'Bein/Arm tief gelagert', lage: true },
  { id: 'lagerung', cat: 'lage', name: 'Andere passende Lagerung (Linksseitenlage, Kopf nach vorn, nach Wunsch)', dur: 30, level: 'sanh', sicht: 'nach Zustand gelagert', lage: true },
  { id: 'hws', cat: 'lage', name: 'HWS von Hand halten, Atmung überwachen', dur: 10, level: 'sanh', ongoing: true, bindsHelper: true, endedBy: ['stifneck'], sicht: 'jemand hält den Kopf' },
  { id: 'stifneck', cat: 'lage', name: 'HWS-Stützkragen anlegen', dur: 60, helpers: 2, level: 'san', material: { stifneck: 1 }, sicht: 'HWS-Stützkragen' },
  { id: 'schiene', cat: 'lage', name: 'Extremität schienen', dur: 120, level: 'sanh', material: { schiene: 1 }, sicht: 'Schiene' },
  { id: 'vakuum', cat: 'lage', name: 'Vakuummatratze', dur: 270, helpers: 2, level: 'san', material: { vakuummatratze: 1 }, sicht: 'Vakuummatratze' },
  { id: 'kuehlen', cat: 'lage', name: 'Kühlen (Kältekompresse)', dur: 30, level: 'sanh', material: { kaeltepack: 1 }, sicht: 'Kältekompresse' },

  // Wunden, Betreuung, Sonstiges
  { id: 'wundversorgung', cat: 'wund', name: 'Wunde steril abdecken / verbinden', dur: 60, level: 'sanh', material: { wundauflage: 1 }, sicht: 'Wundverband' },
  { id: 'wasserkuehlung', cat: 'wund', name: 'Mit Wasser kühlen (nur unter 5 %, ca. 20 °C)', dur: 60, level: 'sanh' },
  { id: 'brandwunde', cat: 'wund', name: 'Brandwunde locker keimfrei abdecken', dur: 60, level: 'sanh', material: { brandtuch: 1 }, sicht: 'Brandwundenverband' },
  { id: 'betreuung', cat: 'wund', name: 'Betreuen und beruhigen', dur: 60, level: 'sanh' },
  { id: 'hitzekuehlung', cat: 'wund', name: 'In den Schatten, Kleidung öffnen, kühlen (feuchte Tücher)', dur: 60, level: 'sanh' },
  { id: 'trinken', cat: 'wund', name: 'Zu trinken geben', dur: 30, level: 'sanh', material: { wasser: 1 } },
  { id: 'glukose', cat: 'wund', name: 'Glukose oral geben', dur: 30, level: 'san', material: { glukose: 1 } },
  { id: 'eigenmed', cat: 'wund', name: 'Bei Eigenmedikation unterstützen (Spray, Autoinjektor)', dur: 45, level: 'sanh' },

  // Erweiterte Maßnahmen
  { id: 'ivzugang', cat: 'erw', name: 'Venenzugang legen', dur: 150, level: 'rs', material: { viggo: 1 }, sicht: 'Venenzugang' },
  { id: 'infusion', cat: 'erw', name: 'Infusion anschließen', dur: 60, level: 'rs', material: { infusion: 1 }, requires: ['ivzugang'], sicht: 'Infusion' },
  { id: 'na_therapie', cat: 'erw', name: 'Notärztliche Therapie (Analgesie, Medikamente)', dur: 180, level: 'na' },
];

export const MEASURE = Object.fromEntries(MEASURES.map((m) => [m.id, m]));
for (const [k, ids] of Object.entries(ABC_OF)) ids.forEach((id, i) => Object.assign(MEASURE[id], { abc: k, rank: i }));

// Sichtungskategorien. 'ex' = tot (keine Atmung nach Freimachen der Atemwege).
export const SK = {
  I: { id: 'I', name: 'SK I', color: 'rot', label: 'Rot – sofortige Behandlung' },
  II: { id: 'II', name: 'SK II', color: 'gelb', label: 'Gelb – dringliche Behandlung' },
  III: { id: 'III', name: 'SK III', color: 'grün', label: 'Grün – nicht dringlich' },
  IV: { id: 'IV', name: 'SK IV', color: 'blau', label: 'Blau – ohne Überlebenschance (nur ärztlich)' },
  ex: { id: 'ex', name: 'Tot', color: 'schwarz', label: 'Schwarz – tot' },
};
// Dringlichkeit zum Vergleich von Über-/Untertriage (höher = dringlicher).
export const SK_RANK = { III: 1, II: 2, I: 3, IV: 0, ex: -1 };

// Befunde: Reihenfolge und Darstellung.
export const FINDINGS = [
  { k: 'avpu', label: 'Bewusstsein', fmt: (v) => ({ A: 'W – wach', V: 'A – reagiert auf Ansprache', P: 'S – reagiert auf Schmerzreiz', U: 'B – bewusstlos' })[v] || v },
  { k: 'orient', label: 'Vierfach orientiert' },
  { k: 'gcs', label: 'GCS' },
  { k: 'befehle', label: 'Befolgt Aufforderungen', fmt: (v) => (v ? 'ja' : 'nein') },
  { k: 'atmung', label: 'Atmung' },
  { k: 'af', label: 'Atemfrequenz', unit: '/min' },
  { k: 'spo2', label: 'SpO₂', unit: '%', fmt: (v) => (v == null ? 'kein Signal' : v) },
  { k: 'puls', label: 'Puls', unit: '/min', fmt: (v) => (v === 0 ? 'nicht tastbar' : v) },
  { k: 'radialis', label: 'Radialispuls', fmt: (v) => (v ? 'tastbar' : 'nicht tastbar') },
  { k: 'rekap', label: 'Rekap-Zeit', fmt: (v) => (v <= 2 ? '< 2 s' : `${String(v).replace('.', ',')} s`) },
  { k: 'rr', label: 'Blutdruck', unit: 'mmHg' },
  { k: 'bz', label: 'Blutzucker', unit: 'mg/dl' },
  { k: 'temp', label: 'Temperatur', unit: '°C', fmt: (v) => String(v).replace('.', ',') },
  { k: 'pupillen', label: 'Pupillen' },
  { k: 'schmerz', label: 'Schmerz (NRS)', unit: '/10' },
  { k: 'haut', label: 'Haut' },
  { k: 'traumacheck', label: 'Trauma-Check', long: true },
  { k: 'bodycheck', label: 'Ganzkörperuntersuchung', long: true },
  { k: 'anamnese', label: 'Anamnese', long: true },
  { k: 'befast', label: 'FAST', long: true },
  { k: 'ekg', label: 'EKG', long: true },
  { k: 'auskultation', label: 'Lunge', long: true },
];
export const FINDING = Object.fromEntries(FINDINGS.map((f) => [f.k, f]));

export function formatFinding(k, v) {
  const f = FINDING[k];
  if (!f) return String(v);
  const s = f.fmt ? f.fmt(v) : v;
  return f.unit && /^\d/.test(String(s)) ? `${s} ${f.unit}` : String(s);
}

// Werte eines gesunden Erwachsenen; Fälle überschreiben nur, was abweicht.
export const DEFAULT_FINDINGS = {
  bild: '',
  aeusserung: '',
  gehfaehig: true,
  blutungStark: false,
  atmung: 'normal, regelmäßig',
  af: 14,
  spo2: 98,
  puls: 80,
  radialis: true,
  rekap: 1.5,
  rr: '125/80',
  avpu: 'A',
  orient: null, // ohne Angabe ergibt es sich aus avpu und gcs (engine.js)
  gcs: 15,
  befehle: true,
  bz: 105,
  temp: 36.8,
  pupillen: 'mittelweit, isokor, prompt lichtreagibel',
  schmerz: 0,
  haut: 'rosig, warm, trocken',
  traumacheck: 'Bauch, Becken und Oberschenkel unauffällig',
  bodycheck: 'keine weiteren Auffälligkeiten',
  anamnese: 'keine Vorerkrankungen, keine Medikamente, keine Allergien',
  befast: 'unauffällig',
  ekg: 'Sinusrhythmus',
  auskultation: 'beidseits belüftet, vesikuläres Atemgeräusch',
};

// Befunde bei Tod; ein Zustand mit dead: true erhält diese Werte.
export const DEAD_FINDINGS = {
  aeusserung: '',
  gehfaehig: false,
  blutungStark: false,
  atmung: 'keine Atmung, auch nach Freimachen der Atemwege',
  af: 0,
  spo2: null,
  puls: 0,
  radialis: false,
  rekap: 6,
  rr: 'nicht messbar',
  avpu: 'U',
  gcs: 3,
  befehle: false,
  pupillen: 'weit, lichtstarr',
  haut: 'grau, kalt',
  ekg: 'Asystolie',
  auskultation: 'kein Atemgeräusch',
};
