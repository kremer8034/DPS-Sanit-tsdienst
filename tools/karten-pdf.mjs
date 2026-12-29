// Erzeugt druck/patientenkarten.pdf: Karten 1 bis 30, zwei je A4-Seite.
// Aufruf: node tools/karten-pdf.mjs   (braucht Playwright mit Chromium)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import qrcode from '../js/vendor/qrcode.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const URL_APP = 'https://dps.alexkremer.click/';
const ANZAHL = 30;
const out = fileURLToPath(new URL('../druck/patientenkarten.pdf', import.meta.url));

// Fehlerkorrektur Q: auch mit Knick, Fleck oder Spiegelung auf der Folie noch lesbar
const qr = (text) => {
  const q = qrcode(0, 'Q');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return `<svg viewBox="-4 -4 ${n + 8} ${n + 8}" shape-rendering="crispEdges"><path d="${d}"/></svg>`;
};
const karte = (no) => `<div class="karte"><div class="l"><span class="k">Patient</span><span class="nr">${no}</span></div>
  <div class="r">${qr(`${URL_APP}#p=${no}`)}<p><b>In der App scannen</b><br>oder Nummer ${no} eintippen</p></div><span class="f">DPS Sanitätsdienst · Nur für den Dienstgebrauch</span></div>`;
const seiten = [];
for (let i = 1; i <= ANZAHL; i += 2) seiten.push(`<section class="seite">${karte(i)}${i < ANZAHL ? karte(i + 1) : ''}</section>`);

const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Patientenkarten 1 bis ${ANZAHL}</title><style>
@page { size: A4; margin: 0 }
* { box-sizing: border-box; margin: 0 }
body { font: 13pt/1.5 'Liberation Sans', Arial, sans-serif; color: #111 }
.seite { width: 210mm; height: 297mm; break-after: page; position: relative; overflow: hidden }
.seite:last-child { break-after: auto }
.karte { height: 148.5mm; padding: 14mm; display: grid; grid-template-columns: 1fr 88mm; gap: 8mm; align-items: center; position: relative }
.karte + .karte { border-top: 0.3mm dashed #999 }
.l { display: grid; justify-items: center }
.k { font-size: 26pt; font-weight: 700; letter-spacing: .06em; text-transform: uppercase }
.nr { font-size: 210pt; font-weight: 800; line-height: 1; letter-spacing: -.04em; font-variant-numeric: tabular-nums }
.r { text-align: center }
.r svg { width: 88mm; height: 88mm; display: block }
.f { position: absolute; left: 14mm; bottom: 8mm; font-size: 9pt; color: #555 }
.info { padding: 24mm 22mm }
h1 { font-size: 26pt; line-height: 1.2; margin-bottom: 6mm }
h2 { font-size: 15pt; margin: 8mm 0 2mm }
li { margin-bottom: 2mm }
</style></head><body>
<section class="seite info"><h1>Patientenkarten 1 bis ${ANZAHL}</h1>
<p>Die Karten passen zu jeder Übung. Welcher Fall hinter einer Nummer steckt, legt die App bei jeder Übung neu fest. Einmal drucken reicht.</p>
<h2>Drucken und vorbereiten</h2><ol>
<li>Diese Seite nicht mitdrucken, sie ist nur für die Übungsleitung.</li>
<li>A4, einseitig, 100 % bzw. „Tatsächliche Größe“. Schwarz-weiß genügt.</li>
<li>So viele Karten drucken, wie die Übung Patienten hat, plus zwei zum Nachlegen. Auf jeder Seite sind zwei Karten: Karte 1 und 2 stehen auf Seite 2, Karte 3 und 4 auf Seite 3 und so weiter.</li>
<li>An der gestrichelten Linie teilen. Wer die Karten laminiert, nimmt am besten matte Folie, sie spiegelt beim Scannen weniger.</li></ol>
<h2>Vor der Übung auslegen</h2><ol>
<li>Übung in der App anlegen. Unter „Karten und Ablageplan“ steht, welcher Fall zu welcher Nummer gehört.</li>
<li>Karten 1 bis zur Patientenzahl im Raum verteilen, mit Abstand, damit mehrere Leute an einer Karte arbeiten können.</li>
<li>Karten für Patienten, die erst später eintreffen, zurückhalten. Die App sagt, wann sie ausgelegt werden.</li>
<li>Den Ablageplan nicht offen liegen lassen: Er enthält die Lösungen.</li></ol></section>
${seiten.join('')}</body></html>`;

mkdirSync(fileURLToPath(new URL('../druck', import.meta.url)), { recursive: true });
const b = await chromium.launch();
const p = await b.newPage();
await p.setContent(html);
await p.evaluate(() => document.fonts.ready);
await p.pdf({ path: out, preferCSSPageSize: true, printBackground: true });
await b.close();
console.log(out);
