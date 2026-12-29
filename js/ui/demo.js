// Beispielpatient auf der Startseite: verschlechtert sich im Zeitraffer, bis jemand die Blutung stoppt.
import { fmt, fmtLeft, skTag, icon } from './h.js';

const TEMPO = 16; // Sekunden im Beispiel je echter Sekunde
const DAUER = 75; // Druckverband, wie in der App
const VON_SELBST = 215; // greift niemand ein, kommt jetzt Hilfe
const ERHOLT = 160;

const klemme = (x) => Math.min(1, Math.max(0, x));
const ruhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Zustand zur Zeit t; tat = Beginn der Maßnahme, null = noch keine. */
export function demoZustand(t, tat) {
  const fertig = tat == null ? Infinity : tat + DAUER;
  // Abdrücken wirkt schon, bevor der Verband sitzt
  const schwere = klemme(Math.min(t, tat == null ? t : tat + 20) / 210) * (1 - 0.65 * klemme((t - fertig) / 140));
  const sk = schwere >= 0.62 ? 'I' : 'II';
  let bild;
  if (t >= fertig) bild = sk === 'I' ? 'Die Blutung steht. Er ist noch blass und zittrig.' : tat < 110 ? 'Die Blutung steht. Er bleibt wach und ansprechbar.' : 'Die Blutung steht. Er wird langsam ruhiger.';
  else if (tat != null) bild = 'Jemand drückt die Blutung ab und legt den Verband an.';
  else bild = schwere < 0.32 ? 'Schnittwunde am Unterarm. Blut tropft durch den Ärmel.' : sk === 'II' ? 'Er wird blass. Der Ärmel ist durchgeblutet.' : 'Kaltschweißig und verwirrt. Er blutet weiter.';
  const fuenf = (x) => Math.round(x / 5) * 5;
  return {
    sk,
    bild,
    schwere,
    puls: Math.round(92 + 42 * schwere),
    rr: `${fuenf(128 - 44 * schwere)}/${fuenf(80 - 24 * schwere)}`,
    af: Math.round(16 + 12 * schwere),
    phase: tat == null ? 'offen' : t < fertig ? 'laeuft' : 'fertig',
    rest: fertig - t,
    ende: t >= fertig + ERHOLT,
  };
}

const D = { t: 0, tat: null, selbst: false, halt: null, neu: true, welle: [], takt: 0, letzte: 0, laeuft: 0 };

const handeln = (z) => {
  if (z.phase === 'offen') return '<button class="btn primary block" data-act="demoTat" id="demotat">Blutung stoppen</button>';
  if (z.phase === 'laeuft') return `<div class="demo-balken"><i style="width:${(100 * (1 - z.rest / DAUER)).toFixed(1)}%"></i><b>Druckverband</b><span class="num" data-d="rest">${fmtLeft(z.rest)}</span></div>`;
  return `<div class="demo-fazit"><p>${D.tat < 110 ? '<b>Früh geholfen:</b> Er wurde nie kritisch.' : '<b>Spät geholfen:</b> Er war schon kritisch.'}</p><button class="btn sm" data-act="demoNeu" id="demotat">Noch einmal</button></div>`;
};
const pauseKnopf = () => `<button class="iconbtn" data-act="demoHalt" id="demohalt" aria-label="${D.halt ? 'Beispiel abspielen' : 'Beispiel anhalten'}">${D.halt ? icon.play : icon.pause}</button>`;

export function demoHtml() {
  if (D.halt == null) {
    D.halt = ruhig();
    if (D.halt) D.t = 90;
  }
  const z = demoZustand(D.t, D.tat);
  const neu = D.neu && !ruhig() ? ' neu' : '';
  D.neu = false;
  return `<section class="demo${neu}" aria-label="Beispiel: So verändert sich ein Patient">
    <div class="demo-karte sk sk-${z.sk}" id="demo"><i class="demo-loch"></i>
      <div class="demo-kopf"><div class="grow"><b>Beispielpatient</b><span class="muted small">Zeitraffer</span></div><span class="clock" data-d="uhr">${fmt(D.t)}</span><span data-d="halt">${pauseKnopf()}</span></div>
      <div class="demo-streifen"><span data-d="sk">${skTag(z.sk)}</span></div>
      <p class="demo-bild" data-d="bild">${z.bild}</p>
      <canvas class="demo-welle" id="demowelle" aria-hidden="true"></canvas>
      <dl class="demo-werte"><div><dt>Puls</dt><dd class="num" data-d="puls">${z.puls}</dd></div><div><dt>Blutdruck</dt><dd class="num" data-d="rr">${z.rr}</dd></div><div><dt>Atmung</dt><dd class="num" data-d="af">${z.af}</dd></div></dl>
      <div class="demo-tun" data-d="tun" data-phase="${z.phase}">${handeln(z)}</div>
    </div></section>`;
}

// Nur anfassen, was sich geändert hat
function zeige(z) {
  const karte = document.getElementById('demo');
  if (!karte) return;
  const feld = (n) => karte.querySelector(`[data-d="${n}"]`);
  const setze = (n, v) => {
    const el = feld(n);
    if (el && el.textContent !== String(v)) el.textContent = v;
  };
  setze('uhr', fmt(D.t));
  setze('bild', z.bild);
  setze('puls', z.puls);
  setze('rr', z.rr);
  setze('af', z.af);
  if (!karte.classList.contains(`sk-${z.sk}`)) {
    karte.className = `demo-karte sk sk-${z.sk}`;
    feld('sk').innerHTML = skTag(z.sk);
  }
  const tun = feld('tun');
  if (tun.dataset.phase !== z.phase) {
    const dabei = tun.contains(document.activeElement);
    tun.dataset.phase = z.phase;
    tun.innerHTML = handeln(z);
    if (dabei) document.getElementById('demotat')?.focus({ preventScroll: true });
  } else if (z.phase === 'laeuft') {
    setze('rest', fmtLeft(z.rest));
    tun.querySelector('i').style.width = `${(100 * (1 - z.rest / DAUER)).toFixed(1)}%`;
  }
}

// Pulskurve wie am Fingersensor: schneller und flacher, je schlechter es geht
const schlag = (p) => Math.exp(-((p - 0.18) ** 2) / 0.007) + 0.42 * Math.exp(-((p - 0.46) ** 2) / 0.012);
const JE_SEKUNDE = 60;
function weiter(z, punkte) {
  for (let i = 0; i < punkte; i++) {
    D.takt = (D.takt + z.puls / 60 / JE_SEKUNDE) % 1;
    D.welle.push(schlag(D.takt) * (1 - 0.6 * z.schwere));
  }
  if (D.welle.length > 600) D.welle.splice(0, D.welle.length - 600);
}
function male() {
  const c = document.getElementById('demowelle');
  if (!c?.clientWidth) return;
  const k = Math.min(3, devicePixelRatio || 1);
  const [b, h] = [c.clientWidth, c.clientHeight];
  if (c.width !== Math.round(b * k)) (c.width = Math.round(b * k)), (c.height = Math.round(h * k));
  const g = c.getContext('2d');
  g.setTransform(k, 0, 0, k, 0, 0);
  g.clearRect(0, 0, b, h);
  const stil = getComputedStyle(c);
  const y = (v) => h - 5 - v * (h - 12);
  const n = D.welle.length;
  const rechts = b - 8;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const x = rechts - (n - 1 - i);
    if (x >= -1) g.lineTo(x, y(D.welle[i]));
  }
  g.strokeStyle = stil.color;
  g.lineWidth = 2;
  g.lineJoin = 'round';
  g.stroke();
  g.fillStyle = stil.accentColor === 'auto' ? stil.color : stil.accentColor;
  g.beginPath();
  g.arc(rechts, y(D.welle[n - 1] || 0), 4, 0, 7);
  g.fill();
}

let rest = 0;
function bild(jetzt) {
  D.laeuft = 0;
  const karte = document.getElementById('demo');
  if (!karte || D.halt) return;
  const dt = Math.min(0.1, Math.max(0, (jetzt - D.letzte) / 1000));
  D.letzte = jetzt;
  D.laeuft = requestAnimationFrame(bild);
  // Außer Sicht oder hinter einem Dialog: stehen lassen
  const r = karte.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight || document.querySelector('.scrim')) return;
  let z = demoZustand(D.t, D.tat);
  if (!z.ende) D.t += dt * TEMPO;
  else if (!D.selbst && (D.pause = (D.pause || 0) + dt) > 3) neustart();
  if (D.tat == null && D.t >= VON_SELBST) D.tat = D.t;
  z = demoZustand(D.t, D.tat);
  rest += dt * JE_SEKUNDE;
  weiter(z, Math.floor(rest));
  rest %= 1;
  zeige(z);
  male();
}
function neustart() {
  Object.assign(D, { t: 0, tat: null, selbst: false, pause: 0 });
}

/** Nach jedem Zeichnen der Startseite aufrufen. */
export function demoStart() {
  if (!document.getElementById('demo')) return;
  if (!D.welle.length) weiter(demoZustand(D.t, D.tat), 600);
  male();
  if (D.laeuft || D.halt) return;
  D.letzte = performance.now();
  D.laeuft = requestAnimationFrame(bild);
}
const auffrischen = () => {
  const z = demoZustand(D.t, D.tat);
  zeige(z);
  document.querySelector('#demo [data-d="halt"]').innerHTML = pauseKnopf();
  demoStart();
};

export const demoActions = {
  demoTat: () => {
    if (D.tat != null) return;
    D.tat = D.t;
    D.selbst = true;
    // Ohne Bewegung gleich das Ergebnis zeigen
    if (D.halt && ruhig()) {
      D.t += DAUER + ERHOLT;
      D.welle = [];
    } else D.halt = false;
    auffrischen();
  },
  demoNeu: () => {
    neustart();
    if (ruhig()) (D.t = 90), (D.welle = []);
    else D.halt = false;
    auffrischen();
  },
  demoHalt: () => {
    D.halt = !D.halt;
    auffrischen();
    document.getElementById('demohalt')?.focus({ preventScroll: true });
  },
};
