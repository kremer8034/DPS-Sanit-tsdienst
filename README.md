# DPS Sanitätsdienst

Eine Web-App für die **Dynamische Patientensimulation** im Sanitätsdienst: <https://dps.alexkremer.click>

**Nur für den Dienstgebrauch** in der Ausbildung. Suchmaschinen sind ausgesperrt (`robots.txt`, `X-Robots-Tag`).

Jeder Patient durchläuft fünf Phasen. Am Ende jeder Phase zählt, welche Maßnahmen erfolgt sind: Der Patient wird besser, bleibt gleich oder wird schlechter. Jede Maßnahme bindet eine Person für eine feste Zeit, Material ist begrenzt, Messwerte erscheinen erst nach der Messung.

## Zwei Arten zu üben

**Gruppenübung (live).** Alle machen mit dem eigenen Handy mit.

1. Die Übungsleitung legt die Übung in vier Schritten an: Szenario, Ablauf, Fahrzeuge, Prüfen. Die App schlägt passend zur Teilnehmerzahl vor, welche Fahrzeuge besetzt sind und wann sie eintreffen. Zum Anlegen braucht sie den Leitungscode.
2. Der Beamer zeigt einen QR-Code. Die Teilnehmenden scannen ihn und tragen Vorname und Qualifikation ein. Die Leitung teilt sie auf die Fahrzeuge ein (antippen, ziehen oder automatisch) oder lässt sie selbst wählen.
3. Jede Besatzung ist erst mit ihrem Fahrzeug vor Ort und bringt dessen Material mit. Bis dahin sieht sie Anfahrt und Funkmeldungen.
4. Nummerierte Patientenkarten liegen im Raum. Wer zu einer Karte geht, scannt sie oder tippt die Nummer ein. Alternativ zeigt das Handy alle Patienten als Liste.
5. Die Leitung sieht live, wem es bald schlechter geht und was fehlt. Sie kann unterbrechen, Durchsagen machen, Fahrzeuge schicken, Patienten nachlegen und Zustände ändern. Doppelt angemeldete Personen meldet sie wieder ab.
6. Nach dem Ende steuert sie am Beamer die Nachbesprechung: Zeitraffer, Ergebnis, Zusammenarbeit der Besatzungen, einzelne Patienten, Gesprächsimpulse nach PEARLS.

**Allein trainieren.** Eine ganze Lage auf einem Gerät, auch ohne Internet. Die Uhr hält an, wenn man die App verlässt.

### Vor der Übung

- **Patientenkarten:** [druck/patientenkarten.pdf](https://dps.alexkremer.click/druck/patientenkarten.pdf), Karten 1 bis 30 mit QR-Code, zwei je A4-Seite. Einmal drucken, für jede Übung verwendbar.
- **Einführungsvideo:** <https://dps.alexkremer.click/einfuehrung/>, rund vier Minuten, für den Beamer oder zum Verschicken.

### Was der Beamer zeigt

Während der Übung nur, was über Funk bekannt ist: Uhr, Durchsagen, Lagemeldungen, Fahrzeuge. Der Zustand der Patienten bleibt bewusst verborgen, denn den Überblick sollen sich die Teilnehmenden selbst erarbeiten. In der Nachbesprechung erscheinen keine Namen.

## Vorgehen am Patienten

Untersuchungen und Maßnahmen folgen dem Ausbildungsschema: Lage und Sicherheit → 1. Minute mit x (bedrohliche Blutung) → 10 für 10 und Rückmeldung → ABCDE → wieder bei A beginnen.

## Inhalt

63 Fälle (19 rot, 29 gelb, 14 grün, 1 tot), davon 35 Praxisfälle, 8 Szenarien, Zufallslagen, 60 Maßnahmen, mSTaRT-Lernhilfe, Patientenkarten und Ablageplan zum Ausdrucken.

**Fachlicher Hinweis:** Die 35 Praxisfälle (`js/data/cases-leitfaden.js`) folgen in Situation, Messwerten und erwarteter Versorgung den Fallbeispielen der DRK-Sanitätsausbildung und tragen deren Nummern. Der Text ist eigenständig formuliert, ohne Namen; die Unterlage selbst liegt nicht im Repository. Die übrigen 28 Fälle sind Eigenentwicklungen, abgeglichen mit derselben Unterlage. Zeitlicher Verlauf und Zwischenwerte sind für die App ergänzt. Alle Fälle sind vor dem Einsatz von Ausbildungsleitung oder Arzt zu prüfen. Belegt ist im Originalsystem nur „Blutdruck = 1 Minute“, alle anderen Zeiten sind Richtwerte.

## Technik

Statische Dateien ohne Build-Schritt plus eine PHP-Datei als Übungsserver (PHP 8.1+ mit SQLite).

Der Server führt nur Protokoll: Er nummeriert Ereignisse und stempelt sie mit der Übungszeit. Den Zustand berechnet jedes Gerät selbst mit derselben Engine, alle kommen auf dasselbe Ergebnis. Damit nicht zwei Personen gleichzeitig das letzte Tourniquet nehmen, schickt jedes Gerät den Stand mit, den es kennt. Ist er veraltet, prüft das Gerät die Handlung gegen den neuen Stand und versucht es erneut. Kurze Funklöcher überbrückt die App.

```text
api/index.php          Übungsserver (Ereignisprotokoll, Zugänge)
js/engine.js           Simulation: Zustand = f(Übung, Protokoll, Zeit)
js/live.js             Verbindung zum Server
js/plan.js             Fahrzeugplan und Einteilung der Besatzungen
js/evaluate.js         Auswertung und PEARLS-Impulse
js/data/               Fälle, Maßnahmen, Szenarien
js/ui/                 Ansichten (run = Teilnehmende und Training, lead = Leitung, beamer)
sw.js                  Offline-Zwischenspeicher
druck/                 Patientenkarten als PDF
einfuehrung/           Einführungsvideo mit eigener Seite
tools/                 erzeugt Druckdatei und Video neu
tests/                 npm test
```

### Installieren und aktualisieren

`index.html`, `manifest.webmanifest`, `sw.js`, `.htaccess`, `robots.txt`, `api/`, `css/`, `druck/`, `einfuehrung/`, `icons/` und `js/` in das Verzeichnis der Domain legen. Bei jeder Aktualisierung `VERSION` in `sw.js` erhöhen.

Die Datenbank liegt in `dps-data/` im Heimatverzeichnis, also außerhalb des Webverzeichnisses, und bleibt bei Aktualisierungen erhalten. **Leitungscode setzen oder zurücksetzen:** Datei `dps-data/leitungscode.txt` mit dem Code anlegen. Der Server übernimmt ihn beim nächsten Zugriff, speichert nur einen Hash und löscht die Datei.

### Datenschutz

Gespeichert werden Vor- oder Rufname, Fahrzeug, Qualifikation und das Übungsprotokoll. Übungen werden rund 30 Tage nach dem Anlegen gelöscht (beim nächsten Betrieb der App); die Leitung kann sie sofort löschen. Es gibt keine Cookies und keine Dienste Dritter.

Der Leitungscode schützt das Anlegen von Übungen und die Fallbibliothek vor neugierigen Blicken. Die Falldaten selbst stecken in der App, damit sie ohne Internet läuft. Wer technisch versiert ist, kann sie dort finden.

### Sicherheit

`.htaccess` erlaubt dem Browser nur Skripte und Verbindungen der eigenen Domain (Content-Security-Policy). Skripte gehören deshalb in eigene Dateien, nicht in die HTML-Seite. Fremde Module liegen in `js/vendor/`, die Version steht jeweils in der ersten Zeile.

### Entwickeln

```bash
npm start   # http://localhost:8080 (braucht PHP); Leitungscode vorher ablegen, Ordner per DPS_DATA wählbar
npm test    # Engine, Fälle, Übungsserver
```

Eigene Fälle: [docs/FALLFORMAT.md](docs/FALLFORMAT.md).

## Quellen

- DRK-Lehrunterlage Sanitätsausbildung, Stand 31.05.2023 (fachliche Grundlage; geschützt, nicht enthalten)
- Praxisleitfaden „Dynamische Patientensimulation (DPS) im Sanitätsdienst“ (DPS nach Pohlheim/Sensen, BBK/AKNZ; digitale dPS des HPI; DRK-Handlungsempfehlungen; PEARLS nach Eppich & Cheng 2015)
- [hakimarun/dps-app](https://github.com/hakimarun/dps-app) als Ideenquelle für das Zustandsmodell; Inhalte wurden nicht übernommen

Lizenz: MIT. Enthalten: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT) und [jsQR](https://github.com/cozmo/jsQR) (Apache 2.0).
