"""Voix de synthèse du jeu (demande de Rémi, 01/01/2027) : public/voix/<id>.mp3, une par ligne de
packages/client/src/audio/lines.json.

Deux voix françaises de Piper, retenues par Rémi :
  siwis (femme) : base SIWIS, Université d'Édimbourg, CC BY 4.0, à citer (écran Crédits) ;
  gilles (homme) : French Single Speaker Speech Dataset, CC0.
Chaque personnage a sa hauteur et son débit. Plusieurs prises par ligne : une reconnaissance vocale
(whisper) réécoute chacune, et l'on garde celle qu'elle comprend le mieux.

  pip install piper-tts sherpa-onnx
  python3 tools/assets/voix.py DOSSIER_DES_VOIX [id…]
Le dossier contient vits-piper-fr_FR-{siwis-medium,gilles-low} et w/sherpa-onnx-whisper-small, pris dans
les publications de github.com/k2-fsa/sherpa-onnx (tts-models, asr-models).
"""

import difflib
import json
import re
import subprocess
import sys
import tempfile
import unicodedata
import wave
from pathlib import Path

import numpy as np
import sherpa_onnx
from piper import PiperVoice, SynthesisConfig

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "packages/client/public/voix"
LINES = json.loads((ROOT / "packages/client/src/audio/lines.json").read_text())
HOME = Path(sys.argv[1])
TAKES = 9

# La voix d'homme manque de souffle : peu de variété, sinon elle mâche ses mots. Orme et Valère sont la
# voix de femme, descendue : plus nette, et deux timbres d'homme de plus.
# voix, hauteur, débit (plus grand : plus lent), variété du ton, effets
MASK = "aecho=0.8:0.55:41|67:0.3|0.2,equalizer=f=1900:t=q:w=1.4:g=5"
CAST = {
    "tropiqueur": ("m", 0.93, 0.94, 0.55, "volume=2dB"),
    "garance": ("f", 0.95, 0.92, 0.75, ""),
    "lucien": ("m", 1.05, 1.04, 0.5, ""),
    "ysolde": ("f", 0.92, 1.16, 0.6, "aecho=0.9:0.5:60:0.12"),
    "orme": ("f", 0.72, 1.02, 0.6, ""),
    "valere": ("f", 0.79, 0.92, 0.8, ""),
    "zelie": ("f", 1.1, 0.84, 0.9, ""),
    "maelys": ("f", 1.02, 0.95, 0.65, ""),
    "homme": ("m", 0.97, 0.98, 0.5, ""),
    "femme": ("f", 1.0, 0.9, 0.8, ""),
    "midi": ("m", 0.86, 1.16, 0.45, MASK),
    "chef-m": ("m", 0.9, 1.02, 0.5, "aecho=0.9:0.4:45:0.15"),
    "chef-f": ("f", 0.94, 0.95, 0.85, "aecho=0.9:0.4:45:0.15"),
}


def ff(*args: str) -> bytes:
    return subprocess.run(
        ["ffmpeg", "-v", "error", "-y", *args], check=True, stdout=subprocess.PIPE
    ).stdout


def plain(t: str) -> str:
    t = unicodedata.normalize("NFD", t.lower())
    return re.sub(r"[^a-z]", "", "".join(c for c in t if not unicodedata.combining(c)))


def main() -> None:
    voices = {
        "f": PiperVoice.load(HOME / "vits-piper-fr_FR-siwis-medium/fr_FR-siwis-medium.onnx"),
        "m": PiperVoice.load(HOME / "vits-piper-fr_FR-gilles-low/fr_FR-gilles-low.onnx"),
    }
    w = str(HOME / "w/sherpa-onnx-whisper-small/small")
    ear = sherpa_onnx.OfflineRecognizer.from_whisper(
        encoder=w + "-encoder.int8.onnx",
        decoder=w + "-decoder.int8.onnx",
        tokens=w + "-tokens.txt",
        language="fr",
    )

    def hear(path: Path) -> str:
        # Un peu de silence après : la reconnaissance ne coupe pas la fin.
        raw = ff(
            "-i", str(path), "-af", "apad=pad_dur=2", "-ar", "16000", "-ac", "1", "-f", "f32le", "-"
        )
        s = ear.create_stream()
        s.accept_waveform(16000, np.frombuffer(raw, np.float32))
        ear.decode_stream(s)
        return s.result.text.strip()

    OUT.mkdir(exist_ok=True)
    only = set(sys.argv[2:])
    tmp = Path(tempfile.mkdtemp())
    for line in LINES:
        if only and line["id"] not in only:
            continue
        voice, pitch, slow, noise, fx = CAST[line["cast"]]
        rate = voices[voice].config.sample_rate
        best = (-1.0, "", tmp)
        for k in range(TAKES):
            a, b = tmp / f"a{k}.wav", tmp / f"b{k}.wav"
            with wave.open(str(a), "wb") as f:
                voices[voice].synthesize_wav(
                    line["text"],
                    f,
                    syn_config=SynthesisConfig(
                        length_scale=slow * pitch, noise_scale=noise, noise_w_scale=0.8
                    ),
                )
            # Hauteur et timbre ensemble : plus grave, plus grand.
            chain = [
                f"asetrate={int(rate * pitch)}",
                "aresample=44100",
                "silenceremove=start_periods=1:start_threshold=-45dB",
                "areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse",
                "highpass=f=70",
            ]
            if fx:
                chain.append(fx)
            chain += ["loudnorm=I=-17:TP=-2", "aresample=44100", "afade=t=in:d=0.01"]
            ff("-i", str(a), "-af", ",".join(chain), "-ac", "1", str(b))
            said = hear(b)
            score = difflib.SequenceMatcher(None, plain(line["text"]), plain(said)).ratio()
            if score > best[0]:
                best = (score, said, b)
            if score > 0.985 and k >= 1:
                break
        ff("-i", str(best[2]), "-c:a", "libmp3lame", "-q:a", "6", str(OUT / f"{line['id']}.mp3"))
        flag = "" if best[0] > 0.93 else "   <<< à revoir"
        print(f"{line['id']:22} {best[0]:.2f}  {best[1]}{flag}", flush=True)


if __name__ == "__main__":
    main()
