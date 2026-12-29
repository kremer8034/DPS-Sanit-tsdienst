"""Spricht das Drehbuch mit Piper (Stimme: Thorsten, CC0). Aufruf: sprechen.py saetze.json stimme.onnx ordner"""
import json, sys, wave
from piper_tts import PiperVoice, SynthesisConfig

saetze, stimme, ordner = json.load(open(sys.argv[1])), PiperVoice.load(sys.argv[2]), sys.argv[3]
dauer = []
for i, text in enumerate(saetze):
    pfad = f"{ordner}/{i:03d}.wav"
    with wave.open(pfad, "wb") as w:
        stimme.synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=1.06, noise_scale=0.5, noise_w_scale=0.6))
    with wave.open(pfad) as w:
        dauer.append(w.getnframes() / w.getframerate())
json.dump(dauer, open(f"{ordner}/dauer.json", "w"))
print(len(dauer), "Sätze,", round(sum(dauer)), "Sekunden")
