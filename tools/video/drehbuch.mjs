// Drehbuch des Einführungsvideos. Jede Szene besteht aus Sätzen; jeder Satz steuert das Bild:
//   s     gesprochener Text (auch Untertitel)
//   bild  Aufnahme aus aufnahme.mjs, gilt bis zur nächsten Angabe
//   zeig  hervorgehobener Bereich der Aufnahme (Name aus marken.json)
//   tipp  Fingertipp auf diesen Bereich am Ende des Satzes
//   p     Stichpunkt, der mit dem Satz erscheint
// art: handy | beamer | karten | zehn | schluss
export const SZENEN = [
  {
    art: 'karten', gross: true, titel: 'So läuft die Übung', unter: 'Einführung für alle, die mitmachen',
    saetze: [
      { s: 'Willkommen zur Übung!' },
      { s: 'In den nächsten Minuten seht ihr, wie alles funktioniert und was ihr tun müsst.' },
    ],
  },
  {
    art: 'karten', titel: 'Worum geht es?',
    saetze: [
      { s: 'Ihr versorgt digitale Patienten. Sie liegen als nummerierte Karten im Raum.', p: 'Patienten liegen als Karten im Raum' },
      { s: 'Untersucht und behandelt wird mit dem Handy.', p: 'Ihr versorgt sie mit dem Handy' },
      { s: 'Das Besondere ist: Die Patienten verändern sich. Je nachdem, was ihr tut, werden sie besser oder schlechter.', p: 'Sie werden besser oder schlechter, je nachdem, was ihr tut' },
    ],
  },
  {
    art: 'handy', titel: 'Das braucht ihr',
    saetze: [
      { s: 'Ihr braucht nur euer Handy, mit Internet und genug Akku.', bild: 'dabei', p: 'Handy mit Internet und genug Akku' },
      { s: 'Installieren müsst ihr nichts. Alles läuft im Browser.', p: 'Nichts installieren' },
      { s: 'Schaltet den Ton ein, und erlaubt später den Zugriff auf die Kamera.', p: 'Ton an, Kamera erlauben' },
    ],
  },
  {
    art: 'beamer', titel: '1. Anmelden',
    saetze: [
      { s: 'Vor dem Start zeigt der Beamer einen QR-Code.', bild: 'beamer-qr', p: 'QR-Code am Beamer' },
      { s: 'Scannt ihn mit der Kamera eures Handys.', zeig: 'qr', p: 'Mit der Handykamera scannen' },
    ],
  },
  {
    art: 'handy', titel: '1. Anmelden',
    saetze: [
      { s: 'Tragt euren Vornamen ein, und wählt eure Qualifikation.', bild: 'anmelden', zeig: 'name', p: 'Vorname und Qualifikation' },
      { s: 'Sie bestimmt, welche Maßnahmen ihr durchführen dürft.', zeig: 'level', p: 'Die Qualifikation bestimmt, was ihr dürft' },
      { s: 'Dann tippt ihr auf „Mitmachen“.', tipp: 'go', p: '„Mitmachen“ antippen' },
    ],
  },
  {
    art: 'handy', titel: '2. Euer Fahrzeug',
    saetze: [
      { s: 'Ihr arbeitet als Besatzung zusammen. Die Übungsleitung teilt euch ein, oder ihr wählt euer Fahrzeug selbst.', bild: 'fahrzeug', zeig: 'box', p: 'Ihr gehört zu einer Besatzung' },
      { s: 'Nicht alle sind von Anfang an vor Ort. Ist euer Fahrzeug noch unterwegs, läuft auf dem Handy die Zeit bis zum Eintreffen.', bild: 'anfahrt', zeig: 'uhr', p: 'Manche treffen später ein' },
      { s: 'Den Funk hört ihr schon mit. Nutzt die Zeit, um euch abzusprechen.', zeig: 'funk', p: 'Funk mithören, Aufgaben absprechen' },
    ],
  },
  {
    art: 'handy', titel: '3. Zum Patienten gehen',
    saetze: [
      { s: 'Seid ihr vor Ort, geht ihr zu einer Patientenkarte im Raum.', bild: 'karte-suchen', p: 'Zur Karte hingehen' },
      { s: 'Tippt auf „Patientenkarte scannen“, oder gebt die Nummer der Karte ein.', zeig: 'scan', tipp: 'scan', p: 'Karte scannen oder Nummer eintippen' },
      { s: 'Jetzt seht ihr, was ihr auch in echt sehen würdet: das Lagebild, und was der Patient sagt.', bild: 'patient', zeig: 'bild', p: 'Ihr seht das Lagebild' },
      { s: 'Alles andere müsst ihr selbst herausfinden.', zeig: 'bar', p: 'Den Rest findet ihr selbst heraus' },
    ],
  },
  {
    art: 'handy', titel: '4. Untersuchen',
    saetze: [
      { s: 'Tippt auf „Untersuchen“.', bild: 'patient', tipp: 'diag' },
      { s: 'Die Auswahl folgt eurem Schema. Zuerst kommt die erste Minute mit x, der bedrohlichen Blutung. Danach A, B, C, D, E.', bild: 'untersuchen', zeig: 'abc', p: 'Erst 1. Minute mit x, dann ABCDE' },
      { s: 'Ein Tipp auf einen Buchstaben zeigt nur diesen Bereich.', tipp: 'c', p: 'Buchstabe antippen = nur dieser Bereich' },
      { s: 'Zum Beispiel den Blutdruck, unter C.', bild: 'untersuchen-c', zeig: 'rr', tipp: 'rr' },
    ],
  },
  {
    art: 'handy', titel: 'Alles braucht Zeit',
    saetze: [
      { s: 'Jede Maßnahme dauert. Blutdruck messen zum Beispiel eine Minute.', bild: 'messen-0', zeig: 'run', p: 'Jede Maßnahme dauert' },
      { s: 'So lange seid ihr gebunden, und könnt nichts anderes tun.', bild: 'messen-1', zeig: 'me', p: 'So lange seid ihr gebunden' },
      { s: 'Den Wert seht ihr erst nach der Messung. Er gilt für diesen Moment. Später müsst ihr neu messen.', bild: 'messwert', zeig: 'wert', p: 'Werte gelten für den Moment der Messung' },
    ],
  },
  {
    art: 'handy', titel: '5. Behandeln',
    saetze: [
      { s: 'Unter „Behandeln“ findet ihr die Maßnahmen, in derselben Reihenfolge.', bild: 'behandeln', zeig: 'abc', p: 'Gleiche Reihenfolge wie beim Untersuchen' },
      { s: 'Manches wirkt nur, solange jemand dabei bleibt, zum Beispiel das Abdrücken einer Blutung.', zeig: 'druck', p: 'Abdrücken, HLW und Sauerstoff wirken nur, solange sie laufen' },
      { s: 'Das Material ist begrenzt und gilt für alle. Was verbraucht ist, ist weg.', bild: 'material', p: 'Material ist begrenzt' },
    ],
  },
  {
    art: 'handy', titel: 'Patienten verändern sich', phasen: true,
    saetze: [
      { s: 'Für jeden Patienten gibt es fünf Phasen. Wie viel Zeit noch bleibt, steht oben beim Patienten.', bild: 'patient', zeig: 'bild', p: 'Fünf Phasen pro Patient' },
      { s: 'Am Ende jeder Phase zählt, was ihr bis dahin erledigt habt. Dann geht es dem Patienten besser, gleich, oder schlechter.', bild: 'besser', zeig: 'bild', p: 'Am Phasenende zählt, was erledigt ist' },
      { s: 'Schaut deshalb immer wieder nach, auch bei den Leichtverletzten. Nach E beginnt ihr wieder bei A.', p: 'Immer wieder nachschauen' },
    ],
  },
  {
    art: 'handy', titel: '6. Sichten',
    saetze: [
      { s: 'Unter „Sichten“ legt ihr fest, wie dringend ein Patient ist: rot, gelb, grün oder schwarz.', bild: 'sichten', zeig: 'farben', p: 'Rot, gelb, grün oder schwarz' },
      { s: 'Die Vorsichtung nach mSTaRT hilft euch dabei.', zeig: 'start', p: 'Vorsichtung nach mSTaRT hilft' },
    ],
  },
  {
    art: 'handy', titel: '7. Funken',
    saetze: [
      { s: 'Verstärkung kommt nicht von allein.', bild: 'funk', p: 'Verstärkung kommt nicht von allein' },
      { s: 'Gebt früh eine Lagemeldung an die Leitstelle. Das geht unter „Funk“.', zeig: 'go', tipp: 'go', p: 'Früh eine Lagemeldung absetzen' },
      { s: 'Zählt dafür die Patienten nach Farben, und fragt auch die anderen.', bild: 'lagemeldung', zeig: 'form' },
      { s: 'Sprecht ihr die Meldung laut, beginnt sie immer mit: Übung, Übung, Übung.', p: '„Übung, Übung, Übung“' },
    ],
  },
  {
    art: 'handy', titel: '8. Übergeben',
    saetze: [
      { s: 'Ist ein Rettungswagen oder ein Krankentransportwagen vor Ort, könnt ihr ihm einen Patienten übergeben.', bild: 'uebergeben', zeig: 'u', p: 'Fahrzeug auswählen' },
      { s: 'Das dauert zwei Minuten. Danach fährt das Fahrzeug mit dem Patienten ab.', p: 'Dauert 2 Minuten, dann fährt es ab' },
    ],
  },
  {
    art: 'zehn', titel: 'Redet miteinander',
    saetze: [
      { s: 'Das Handy ersetzt nicht die Absprache. Sagt laut, was ihr tut und was ihr findet.', p: 'Laut sagen, was ihr tut und findet' },
      { s: 'Macht nach der ersten Minute zehn für zehn: Haltet zehn Sekunden inne, und plant die nächsten zehn Minuten.', p: 'Nach der 1. Minute: 10 für 10' },
      { s: 'Wer macht was, und was brauchen wir noch?', p: 'Wer macht was? Was brauchen wir?' },
    ],
  },
  {
    art: 'handy', titel: 'Gut zu wissen',
    saetze: [
      { s: 'Die Übungsleitung kann unterbrechen. Dann stehen alle Uhren still.', bild: 'pause', zeig: 'box', p: 'Bei Unterbrechung stehen alle Uhren still' },
      { s: 'Habt ihr die Seite geschlossen, öffnet sie einfach wieder. Ihr seid dann zurück in der Übung.', bild: 'karte-suchen', p: 'Seite zu? Einfach wieder öffnen' },
      { s: 'Und ganz wichtig: Bei einem echten Notfall ist die Übung sofort beendet.', p: 'Echter Notfall: Übung sofort beendet', wichtig: true },
    ],
  },
  {
    art: 'beamer', titel: 'Danach',
    saetze: [
      { s: 'Am Ende besprechen wir alles gemeinsam am Beamer.', bild: 'beamer-ergebnis', p: 'Gemeinsame Nachbesprechung' },
      { s: 'Eure Namen stehen dort nicht. Fehler sind erlaubt, dafür üben wir.', p: 'Ohne Namen, Fehler sind erlaubt' },
    ],
  },
  {
    art: 'schluss', titel: 'Das Wichtigste',
    saetze: [
      { s: 'Noch einmal kurz: Anmelden und das Fahrzeug abwarten.', p: 'Anmelden, Fahrzeug abwarten' },
      { s: 'Zur Karte gehen und scannen.', p: 'Zur Karte gehen und scannen' },
      { s: 'Erste Minute, zehn für zehn, dann A, B, C, D, E.', p: '1. Minute, 10 für 10, ABCDE' },
      { s: 'Früh funken, sichten und übergeben.', p: 'Früh funken, sichten, übergeben' },
      { s: 'Und immer wieder nachschauen.', p: 'Immer wieder nachschauen' },
      { s: 'Viel Erfolg!' },
    ],
  },
];

// Aussprache: Schreibweise → was die Stimme lesen soll ([[…]] ist Lautschrift)
export const AUSSPRACHE = [
  [/QR-Code/g, 'Ku-Err-Kohd'],
  [/mSTaRT/g, '[[ˈɛm stˈaːɾt]]'],
  [/A, B, C, D, E/g, '[[ˈaː]], [[bˈeː]], [[tsˈeː]], [[dˈeː]], [[ˈeː]]'],
  [/mit x,/g, 'mit Icks,'],
  [/unter C\./g, 'unter [[tsˈeː]].'],
  [/Nach E beginnt ihr wieder bei A/g, 'Nach [[ˈeː]] beginnt ihr wieder bei [[ˈaː]]'],
  [/Browser/g, 'Brauser'],
  [/Beamer/g, 'Biemer'],
  [/scannen/g, '[[skˈɛnən]]'],
  [/Scannt/g, '[[skˈɛnt]]'],
  [/[„“]/g, ''],
];
