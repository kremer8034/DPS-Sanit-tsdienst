# DPS Sanitätsdienst

Eine Web-App für die **Dynamische Patientensimulation** im Sanitätsdienst. Sie läuft im Browser auf Smartphone und Tablet, auch offline, und braucht keinen Server.

Das Prinzip stammt von den DPS-Papierkarten. Jeder Patient durchläuft fünf Phasen. Am Ende jeder Phase prüft die App, ob die nötigen Maßnahmen erfolgt sind. Danach wird der Patient besser, bleibt gleich oder wird schlechter. Jede Maßnahme bindet eine Helfer:in für eine feste Zeit. Material ist begrenzt, und Messwerte erscheinen erst, wenn sie gemessen wurden.

Was die App gegenüber den Papierkarten verbessert:

| Problem der Papier-DPS | Lösung in der App |
|---|---|
| Aufkleber präparieren ist aufwendig | Fälle und Material sind digital, eine neue Runde startet sofort |
| Für den Phasenwechsel muss die Übung pausieren | Phasen wechseln automatisch, auf allen Geräten zur selben Uhrzeit |
| Alle sehen alles auf der Karte | Diagnose und Soll-Sichtung sieht nur die Übungsleitung, Werte erst nach der Messung |
| Auswertung braucht Beobachter:innen | Jede Maßnahme wird mit Uhrzeit protokolliert, die Auswertung entsteht automatisch |

## Drei Arten zu üben

1. **Training auf einem Gerät.** Ein Smartphone hält die ganze Lage mit Helfer:innen, Patienten, Material, Fahrzeugen und der Leitstelle (ILS). Gedacht zum Selbstlernen, zur Vorbereitung auf den Sanitätsdienst oder für eine Kleingruppe am Tablet. Eintreffende Einheiten bringen Personal, Material und Transportkapazität mit, aber erst nach einer Lagemeldung bzw. Nachforderung.
2. **Gruppenübung mit Patientengeräten.** Die Übungsleitung erstellt eine Übung. Jeder Patient ist ein eigenes Gerät, etwa ein altes Smartphone oder ein Tablet, und liegt am Ablageplatz. Das Gerät scannt mit der Kamera-App den QR-Code seines Patienten. Der Link enthält die ganze Übung, deshalb brauchen die Geräte danach kein Netz. Die Teilnehmenden arbeiten mit echtem Funk, echten Rollen und Materialkarten auf Papier.
3. **Auswertung.** Nach dem Ende zeigt jedes Patientengerät einen Ergebnis-QR-Code. Die Übungsleitung liest alle Codes ein. Die Auswertung zeigt die Sichtungsgenauigkeit (richtig, Unter-, Übertriage), zeitkritische Maßnahmen und was am Ende jeder Phase gefehlt hat. Dazu kommen Gesprächsimpulse für ein Debriefing nach PEARLS.

**Gerätewahl:** Das Smartphone reicht für alle drei Arten. Ein Tablet ist bequemer, wenn eine Kleingruppe gemeinsam auf eine Lage schaut oder ein Gerät mehrere Patienten einer Ablage zeigt. Ab etwa 920 px Breite stehen Patientenliste und Patientenkarte nebeneinander.

## Inhalt

- **28 Fälle:** 8 rot, 9 gelb, 10 grün, 1 tot. Dazu gehören Trauma, internistische Notfälle, ein Kind, eine Schwangere sowie Fälle aus dem Sanitätsdienst wie Hitze, Unterzuckerung, Krampfanfall und Reanimation mit AED. Bei manchen Fällen wird der Patient trotz guter Erstversorgung später schlechter, z. B. bei einer Epiduralblutung oder einem grünen alkoholisierten Patienten, der unbemerkt eintrübt.
- **6 Szenarien:** vom Einstieg mit 3 Patienten bis zum Busunfall mit 16 Patienten. Im Sanitätsdienst-Szenario kommen die Patienten nacheinander. Zusätzlich gibt es Zufallslagen mit der Verteilung 15/20/60/5 % aus der Sichtungs-Konsensus-Konferenz.
- **49 Maßnahmen** mit Dauer, Qualifikationsstufe (Sanitätshelfer:in, Sanitäter:in, RS/NotSan nach Freigabe) und Materialverbrauch. Laufende Maßnahmen wie Sauerstoff, Abdrücken oder HLW zählen nur, solange sie laufen, und binden so lange Helfer und Gerät.
- **Lernhilfen:** mSTaRT-Algorithmus, Spielregeln, Ablauf einer Übung, Zeitwerte.
- **Druckvorlagen:** Schiedsrichterbogen, QR-Karten je Patient, Spielregeln und Materialkarten.

## Fachlicher Hinweis

Alle Fälle sind Eigenentwicklungen für die Ausbildung. Sie sind keine Kopien der geschützten Originalkarten. Vor dem Einsatz müssen sie von Praxisanleitung, Ausbildungsleitung oder ärztlich geprüft und an örtliche Vorgaben angepasst werden. Im Originalsystem belegt ist nur der Zeitwert „Blutdruck messen = 1 Minute“. Alle anderen Zeiten sind Richtwerte. Die App trainiert Entscheidungen unter Zeitdruck. Handgriffe wie Verbände, Lagerung und Immobilisation trainiert sie nicht.

Ein automatischer Test prüft jeden Zustand jedes Falls: Die hinterlegte Sichtungskategorie muss zu dem Ergebnis passen, das mSTaRT aus den Befunden ergibt. So bewertet die Auswertung die Sichtung nach denselben Kriterien, die die Teilnehmenden anwenden.

## Betrieb

Die App besteht nur aus statischen Dateien (HTML, CSS, JavaScript-Module). Es gibt keinen Build-Schritt und keine Abhängigkeiten zur Laufzeit. Die QR-Bibliothek liegt in `js/vendor/`.

**GitHub Pages:** Das Repository enthält einen Workflow, der bei jedem Push auf `main` die Tests ausführt und die App veröffentlicht. Dazu einmalig unter *Settings → Pages → Source* den Eintrag **GitHub Actions** wählen. Die App ist danach unter `https://<benutzer>.github.io/<repository>/` erreichbar. Auf dem Smartphone lässt sie sich über „Zum Startbildschirm hinzufügen“ wie eine App installieren und funktioniert dann auch ohne Netz.

**Eigener Webspace (z. B. Hostinger):** `index.html`, `manifest.webmanifest`, `sw.js`, `.htaccess` sowie die Ordner `js/`, `css/` und `icons/` in das Verzeichnis der Domain legen. So läuft die App unter <https://dps.alexkremer.click>. Bei jeder Aktualisierung `VERSION` in `sw.js` erhöhen.

**Lokal testen:**

```bash
npm start      # startet einen einfachen Webserver auf http://localhost:8080
npm test       # Engine-, Fall- und Dateitests (Node 20+)
```

Für den Offline-Betrieb und die Kamera braucht die App HTTPS oder `localhost`.

## Aufbau

```text
index.html, css/app.css      Oberfläche
js/engine.js                 Simulation: Zustand = f(Übung, Ereignisprotokoll, Zeit), deterministisch
js/evaluate.js               Auswertung und PEARLS-Impulse
js/exercise.js               Übung anlegen, Übungscode und Ergebniscode (Base64url-JSON)
js/data/cases.js             Fallbibliothek (Format: docs/FALLFORMAT.md)
js/data/measures.js          Maßnahmen, Material, Ausstattungssätze, Befunde
js/data/scenarios.js         Szenarien mit Einheiten und Eintreffzeiten
js/ui/                       Ansichten
sw.js                        Offline-Zwischenspeicher
tests/                       node --test
```

Die Engine speichert keinen Zustand, sondern nur das Protokoll der Maßnahmen. Daraus berechnet sie zu jedem Zeitpunkt exakt denselben Zustand. Deshalb übersteht eine Übung ein Neuladen, und die Übungsleitung kann aus den Protokollen der Geräte die ganze Lage nachrechnen.

## Eigene Fälle

Fälle sind kleine Zustandsgraphen in `js/data/cases.js`. Das Format ist in [docs/FALLFORMAT.md](docs/FALLFORMAT.md) beschrieben. Nach jeder Änderung `npm test` ausführen. Der Test findet unbekannte Maßnahmen, unerreichbare Zustände und Sichtungskategorien, die nicht zu den Befunden passen.

## Quellen und Vorbilder

- Hintergrundbericht „Dynamische Patientensimulation (DPS) im Sanitätsdienst – Praxisleitfaden“ (DPS nach Pohlheim/Sensen, BBK/AKNZ; HPI-Projekt digitale dPS; DRK-Handlungsempfehlungen; PEARLS nach Eppich & Cheng 2015)
- [hakimarun/dps-app](https://github.com/hakimarun/dps-app) (Ideenquelle für das Zustandsmodell; Inhalte wurden nicht übernommen)

Lizenz: MIT (siehe `LICENSE`). Die QR-Bibliothek `qrcode-generator` von Kazuhiko Arase steht ebenfalls unter MIT.
