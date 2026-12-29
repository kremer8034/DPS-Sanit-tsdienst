# Fallformat

Ein Fall ist ein Objekt in `js/data/cases.js`. Die Praxisfälle nach der Ausbildungsunterlage stehen im selben Format in `js/data/cases-leitfaden.js`; ihre `id` ist die Nummer der Vorlage (`B-3`), und sie bekommen automatisch `quelle: 'leitfaden'`. Beispiel (gekürzt):

```js
{
  id: 'T01',                        // eindeutig
  titel: 'Arterielle Blutung am Unterschenkel',   // nur für die Übungsleitung sichtbar
  kategorie: 'Trauma',
  sk: 'I',                          // Sichtungskategorie zu Beginn: I, II, III, IV, ex
  kontext: ['manv', 'sandienst'],   // in welchen Lagen der Fall vorkommt
  lernziel: '…',
  hinweis: '…',                     // Verlauf in einem Satz, für den Schiedsrichterbogen
  befund: {                         // Ausgangsbefunde; alles andere: gesunder Erwachsener
    bild: 'Mann, ca. 35 Jahre, liegt am Boden …',   // immer sichtbar
    aeusserung: 'Hilfe! Mein Bein …',               // immer sichtbar
    gehfaehig: false, blutungStark: true, af: 24, puls: 118, rr: '110/80', …
  },
  start: 'a',
  zustaende: {
    a: {
      sk: 'I',
      rules: [{ when: ['tourniquet|druckverband|kompression'], then: 'b_gestillt' }],
      else: 'b_schock',
    },
    b_gestillt: { sk: 'II', befund: { blutungStark: false, puls: 112 }, … },
    tot: { dead: true, sk: 'ex', befund: { bild: '…' } },
  },
  effekte: { tourniquet: { blutungStark: false } },   // sofortige Änderung nach einer Maßnahme
  kritisch: [{ any: ['tourniquet', 'druckverband'], within: 120, label: 'Blutstillung' }],
  schaedlich: [{ m: 'schocklage', hint: '…', states: ['b_schock'] }],
}
```

## Regeln am Phasenende

Am Ende jeder Phase prüft die Engine die `rules` des aktuellen Zustands der Reihe nach. Die erste erfüllte Regel bestimmt den Folgezustand. Ist keine erfüllt, gilt `else`. Fehlt auch `else`, bleibt der Zustand.

| Schreibweise in `when` | Bedeutung |
|---|---|
| `'o2'` | Maßnahme vor Phasenende abgeschlossen |
| `'ssl\|guedel'` | eine der Maßnahmen |
| `'!glukose'` | Maßnahme **nicht** erfolgt |

Alle Einträge einer Regel müssen erfüllt sein. Laufende Maßnahmen (`ongoing` in `measures.js`, z. B. `o2`, `kompression`, `hlw`) zählen nur, wenn sie am Phasenende noch laufen.

Eine Regel mit `bad: true` bildet einen Fehler ab, etwa eine schädliche Maßnahme, die zum schlechteren Zustand führt. Sie steht vor den guten Regeln. Für die Auswertung („was fehlte“) nimmt die Engine die erste Regel ohne `bad`.

## Befunde

Erlaubte Schlüssel stehen in `DEFAULT_FINDINGS` in `js/data/measures.js`. Für die Vorsichtung zählen `gehfaehig`, `blutungStark`, `af`, `radialis` und `befehle`. Die hinterlegte `sk` jedes Zustands muss zum mSTaRT-Ergebnis dieser Befunde passen; das prüft `npm test`. `traumacheck` ist das Ergebnis des Trauma-Checks in der 1. Minute (Bauch, Becken, Oberschenkel), `bodycheck` das der Ganzkörperuntersuchung. `orient` (vierfach orientiert) ergibt sich ohne Angabe aus `avpu` und `gcs`. Intern heißen die Bewusstseinsstufen `A`, `V`, `P`, `U`; angezeigt werden sie als WASB. Ein Zustand mit `dead: true` übernimmt automatisch die Befunde für „tot“.

`befund` in einem Zustand enthält nur die Abweichungen vom **Ausgangsbefund**, nicht vom vorherigen Zustand.

## Sofort sichtbare Wirkung

Der Zustand wechselt erst am Phasenende. Damit das Lagebild vorher nicht widersprüchlich ist (Tourniquet angelegt, Blut spritzt weiter), beschreibt `sofort`, was man direkt nach einer Maßnahme sieht:

```js
a: {
  sk: 'I',
  sofort: { 'tourniquet|druckverband': { bild: '… Die Blutung steht.' } },
  rules: [ … ],
}
```

`sofort` gilt nur in diesem Zustand. `effekte` am Fall gilt danach in jedem Zustand. Angelegtes Material und die Lagerung zeigt die App zusätzlich von selbst an (`sicht` in `measures.js`).

## Auswertung

- `kritisch`: Maßnahmen mit Frist. `within` gibt Sekunden ab dem Auffinden an, `phase: n` bedeutet „bis Ende Phase n“. `transport` ist als Maßnahme erlaubt.
- `schaedlich`: Maßnahmen, die als Fehler markiert werden. Mit `states` gilt das nur, wenn die Maßnahme in diesen Zuständen begonnen wurde.

## Szenarien

Szenarien stehen in `js/data/scenarios.js`. Ankunftszeiten der Patienten (`arrival`) und Eintreffzeiten der Einheiten (`delay`) werden in Phasenlängen angegeben, damit sie zu jeder Phasendauer passen.
