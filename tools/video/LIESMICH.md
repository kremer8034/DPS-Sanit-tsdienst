# Einführungsvideo neu bauen

Nötig, wenn sich die Oberfläche der App oder der Text ändert. Der Text steht in `drehbuch.mjs`.

Voraussetzungen: Node mit Playwright, PHP, ffmpeg mit x264, Python mit `piper-tts` und die Stimme [Thorsten](https://github.com/thorstenMueller/Thorsten-Voice) (CC0, Datei `de_DE-thorsten-high.onnx` aus `rhasspy/piper-voices`).

```bash
mkdir -p tmp/daten tmp/ton tmp/film && echo test-code-1 > tmp/daten/leitungscode.txt
DPS_DATA=$PWD/tmp/daten PHP_CLI_SERVER_WORKERS=6 php -S 127.0.0.1:8084 -t . &

# 1. App-Ansichten aufnehmen (Beispielübung mit erfundenen Namen)
node tools/video/aufnahme.mjs http://127.0.0.1:8084/ $PWD/tmp/daten/dps.sqlite $PWD/tmp/bilder

# 2. Text sprechen
node tools/video/saetze.mjs > tmp/saetze.json
python3 tools/video/sprechen.py tmp/saetze.json de_DE-thorsten-high.onnx tmp/ton

# 3. Vorschau (ein Bild je Satz), dann der ganze Film
node tools/video/bauen.mjs $PWD/tmp/bilder $PWD/tmp/ton $PWD/tmp/film vorschau
node tools/video/bauen.mjs $PWD/tmp/bilder $PWD/tmp/ton $PWD/tmp/film
cp tmp/film/{einfuehrung.mp4,einfuehrung.vtt,titelbild.jpg} einfuehrung/
```

Die Patientenkarten erzeugt `node tools/karten-pdf.mjs`.
