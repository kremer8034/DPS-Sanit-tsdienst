// Baut das Einführungsvideo aus Aufnahmen, Drehbuch und Sprechertext.
// Aufruf: node tools/video/bauen.mjs <Aufnahmen> <Ton> <Zielordner> [Vorschau]
//   Vorschau: nur ein Standbild je Satz statt des ganzen Films
// Ablauf und Voraussetzungen: tools/video/LIESMICH.md
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SZENEN } from './drehbuch.mjs';
import qrcode from '../../js/vendor/qrcode.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const [, , SHOTS, TON, ZIEL, VORSCHAU] = process.argv;
const FPS = 25;
const dauer = JSON.parse(readFileSync(`${TON}/dauer.json`));
const marken = JSON.parse(readFileSync(`${SHOTS}/marken.json`));

// Zeitachse: kurze Pause zwischen Sätzen, längere zwischen Szenen
let t = 0;
let n = 0;
let im = null;
const rund = (x) => Math.round(x * FPS) / FPS;
const szenen = SZENEN.map((z, i) => {
  const zt = t;
  t += i ? 0.55 : 0.9;
  const saetze = z.saetze.map((s, k) => {
    im = s.bild || (k ? im : null);
    const start = rund(k ? t : zt);
    const ton = rund(t);
    t = ton + dauer[n] + (s.tipp ? 0.75 : 0.3);
    return { ...s, im, t: start, ton, sprech: dauer[n++], e: rund(t) };
  });
  t = rund(t + (i === SZENEN.length - 1 ? 2.5 : 0.55));
  return { ...z, saetze, t: zt, e: t };
});
const ende = t;
if (n !== dauer.length) throw new Error('Drehbuch und Ton passen nicht zusammen – sprechen.py neu ausführen');

const q = qrcode(0, 'M');
q.addData('https://dps.alexkremer.click/');
q.make();
let d = '';
for (let r = 0; r < q.getModuleCount(); r++) for (let c = 0; c < q.getModuleCount(); c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
const qr = `<svg viewBox="0 0 ${q.getModuleCount()} ${q.getModuleCount()}"><path d="${d}"/></svg>`;
const bilder = Object.fromEntries(Object.keys(marken).map((k) => [k, pathToFileURL(`${SHOTS}/${k}.png`).href]));

const tmp = `${ZIEL}/bilder`;
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const browser = await chromium.launch();
const seite = async () => {
  const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto(pathToFileURL(fileURLToPath(new URL('./buehne.html', import.meta.url))).href);
  await p.evaluate((x) => vorbereiten(x), { szenen, marken, bilder, qr });
  return p;
};
const pages = await Promise.all([1, 2, 3, 4].map(seite));
const aufnehmen = async (liste) => {
  // Zusammenhängende Abschnitte je Seite, damit Szenen nicht ständig neu aufgebaut werden
  const teil = Math.ceil(liste.length / pages.length);
  await Promise.all(pages.map(async (p, i) => {
    for (const [name, zeit] of liste.slice(i * teil, (i + 1) * teil)) {
      await p.evaluate((x) => zeige(x), zeit);
      await p.screenshot({ path: `${tmp}/${name}.jpg`, type: 'jpeg', quality: 94 });
    }
  }));
};

if (VORSCHAU) {
  await aufnehmen(szenen.flatMap((z, i) => z.saetze.map((s, k) => [`${String(i + 1).padStart(2, '0')}-${k + 1}`, s.tipp ? s.e - 0.4 : s.e - 0.5])));
  await browser.close();
  console.log('Vorschau, Länge', Math.round(ende), 's');
  process.exit();
}

// Nur Bilder aufnehmen, in denen sich etwas bewegt; Standbilder werden gehalten
const bewegt = (x) => szenen.some((z) => x >= z.t && x < z.e && (x - z.t <= 0.45 || z.e - x <= 0.45 || (z.phasen) || z.saetze.some((s) => (x >= s.t && x <= s.t + 0.65) || (s.zeig && s.e - x <= 0.45 && s.e >= x) || (s.tipp && s.e - x <= 0.8 && s.e >= x))));
const frames = [];
for (let f = 0; f < Math.round(ende * FPS); f++) {
  const x = f / FPS;
  // Während sich nur der Phasenbalken füllt, reicht jedes fünfte Bild
  if (f === 0 || bewegt(x) || bewegt((f - 1) / FPS)) frames.push([String(f).padStart(5, '0'), x, f]);
}
console.log(frames.length, 'Bilder für', Math.round(ende), 's');
await aufnehmen(frames);
await browser.close();
const total = Math.round(ende * FPS);
writeFileSync(`${tmp}/liste.txt`, frames.map(([name, , f], i) => `file '${name}.jpg'\nduration ${(((frames[i + 1]?.[2] ?? total) - f) / FPS).toFixed(3)}`).join('\n') + `\nfile '${frames.at(-1)[0]}.jpg'\n`);

// Untertitel
const zeit = (x) => new Date(x * 1000).toISOString().slice(11, 23);
const alle = szenen.flatMap((z) => z.saetze);
writeFileSync(`${ZIEL}/einfuehrung.vtt`, `WEBVTT\n\n${alle.map((s) => `${zeit(s.ton)} --> ${zeit(s.ton + s.sprech + 0.2)}\n${s.s}\n`).join('\n')}`);

// Ton zusammensetzen, Lautheit angleichen, Film ausgeben
const ein = alle.flatMap((_, i) => ['-i', `${TON}/${String(i).padStart(3, '0')}.wav`]);
const filter = `${alle.map((s, i) => `[${i + 2}:a]adelay=${Math.round(s.ton * 1000)}[a${i}]`).join(';')};${alle.map((_, i) => `[a${i}]`).join('')}amix=inputs=${alle.length}:normalize=0,apad=whole_dur=${ende},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[ton]`;
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', `${tmp}/liste.txt`, '-i', `${ZIEL}/einfuehrung.vtt`, ...ein, '-filter_complex', filter, '-map', '0:v', '-map', '[ton]', '-map', '1:s', '-r', String(FPS), '-t', String(ende),
  '-c:v', 'libx264', '-preset', 'medium', '-tune', 'stillimage', '-crf', '25', '-pix_fmt', 'yuv420p', '-g', '250', '-c:a', 'aac', '-b:a', '128k', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=deu', '-metadata:s:a:0', 'language=deu', '-metadata', 'title=So läuft die Übung', '-movflags', '+faststart', `${ZIEL}/einfuehrung.mp4`], { stdio: 'inherit' });
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '5', '-i', `${ZIEL}/einfuehrung.mp4`, '-frames:v', '1', '-vf', 'scale=1280:-1', '-q:v', '4', `${ZIEL}/titelbild.jpg`]);
rmSync(tmp, { recursive: true, force: true });
console.log(`${ZIEL}/einfuehrung.mp4`, Math.floor(ende / 60), 'min', Math.round(ende % 60), 's');
