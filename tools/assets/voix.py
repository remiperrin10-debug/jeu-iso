"""Voix du jeu (demandes de Rémi, 01/01/2027) : public/voix/<id>.mp3, une par ligne de
packages/client/src/audio/lines.json.

Jouées par Google AI Studio (Gemini 3.8 Flash TTS) : un enregistrement par paire de personnages, dans
tools/assets/sources/voix, une réplique par ligne. Ce script les découpe : il coupe aux silences, fait
réécouter chaque morceau par une reconnaissance vocale (whisper), et rend à chaque réplique les morceaux
qui lui ressemblent le plus, dans l'ordre.

  pip install sherpa-onnx
  python3 tools/assets/voix.py DOSSIER_WHISPER [bande…]
DOSSIER_WHISPER contient sherpa-onnx-whisper-small (github.com/k2-fsa/sherpa-onnx, asr-models).
"""

import difflib
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

import numpy as np
import sherpa_onnx

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "tools/assets/sources/voix"
OUT = ROOT / "packages/client/public/voix"
LINES = json.loads((ROOT / "packages/client/src/audio/lines.json").read_text())
TAPES = json.loads((SRC / "bandes.json").read_text())
# Répliques trop courtes ou trop hachées pour l'alignement : leurs bornes, en secondes, à la main.
CUTS = json.loads((SRC / "coupes.json").read_text())
RATE = 24000
HOP = 240  # 10 ms

# Effets par personnage, après la mise à niveau : le masque de Midi, l'écho des chefs.
FX = {
    "midi": "aecho=0.8:0.5:41|67:0.25|0.15,equalizer=f=1900:t=q:w=1.4:g=4",
    "chef-m": "aecho=0.9:0.4:45:0.15",
    "chef-f": "aecho=0.9:0.4:45:0.15",
}


def ff(*args: str, data: bytes | None = None) -> bytes:
    return subprocess.run(
        ["ffmpeg", "-v", "error", "-y", *args], check=True, stdout=subprocess.PIPE, input=data
    ).stdout


def plain(t: str) -> str:
    t = unicodedata.normalize("NFD", t.lower())
    return re.sub(r"[^a-z]", "", "".join(c for c in t if not unicodedata.combining(c)))


def pieces(x: np.ndarray) -> list[tuple[int, int]]:
    """Ce qui s'entend entre deux silences d'au moins 0,13 s."""
    n = len(x) // HOP
    level = np.sqrt((x[: n * HOP].reshape(n, HOP) ** 2).mean(axis=1))
    loud = level > max(0.006, 0.03 * np.percentile(level, 95))
    out: list[list[int]] = []
    for i in np.flatnonzero(loud):
        if out and i - out[-1][1] <= 13:
            out[-1][1] = int(i)
        else:
            out.append([int(i), int(i)])
    return [(a * HOP, (b + 1) * HOP) for a, b in out if b - a >= 4]


def main() -> None:
    w = str(Path(sys.argv[1]) / "sherpa-onnx-whisper-small/small")
    ear = sherpa_onnx.OfflineRecognizer.from_whisper(
        encoder=w + "-encoder.int8.onnx",
        decoder=w + "-decoder.int8.onnx",
        tokens=w + "-tokens.txt",
        language="fr",
    )

    def hear(x: np.ndarray) -> str:
        # Un peu de silence après : la reconnaissance ne coupe pas la fin.
        s = ear.create_stream()
        s.accept_waveform(RATE, np.concatenate([x, np.zeros(RATE, np.float32)]))
        ear.decode_stream(s)
        return s.result.text.strip()

    by_id = {line["id"]: line for line in LINES}
    only = set(sys.argv[2:])
    OUT.mkdir(exist_ok=True)
    for tape, ids in TAPES.items():
        if only and tape not in only:
            continue
        raw = ff("-i", str(SRC / tape), "-ar", str(RATE), "-ac", "1", "-f", "f32le", "-")
        x = np.frombuffer(raw, np.float32).copy()
        cuts = pieces(x)
        said = [plain(hear(x[a:b])) for a, b in cuts]
        names = [i.lstrip("~") for i in ids]
        want = [plain(by_id[i]["text"]) if i in by_id else "" for i in names]
        # Meilleur partage des morceaux entre les répliques, dans l'ordre ; neuf morceaux au plus.
        score = np.full((len(ids) + 1, len(cuts) + 1), -1e9)
        back = np.zeros((len(ids) + 1, len(cuts) + 1), int)
        score[0, 0] = 0
        for i, t in enumerate(want, 1):
            for j in range(1, len(cuts) + 1):
                for k in range(max(0, j - 9), j):
                    got = "".join(said[k:j])
                    like = difflib.SequenceMatcher(None, t, got, autojunk=False).ratio()
                    gap = cuts[k][0] - (cuts[k - 1][1] if k else 0)
                    v = score[i - 1, k] + like * (3 + len(t) ** 0.5) + min(gap / RATE, 1) * 0.3
                    if v > score[i, j]:
                        score[i, j], back[i, j] = v, k
        j = len(cuts)
        spans = []
        for i in range(len(ids), 0, -1):
            k = back[i, j]
            spans.append((k, j))
            j = k
        for line_id, (k, j) in zip(ids, reversed(spans), strict=True):
            # « ~ » : refaite depuis sur une autre bande.
            if line_id not in by_id:
                continue
            line = by_id[line_id]
            a, b = max(0, cuts[k][0] - 720), min(len(x), cuts[j - 1][1] + 2400)
            if line_id in CUTS:
                a, b = (int(v * RATE) for v in CUTS[line_id])
            bit = x[a:b]
            got = hear(bit)
            like = difflib.SequenceMatcher(None, plain(line["text"]), plain(got)).ratio()
            chain = ["highpass=f=60", "afade=t=in:d=0.01"]
            if line["cast"] in FX:
                chain.append(FX[line["cast"]])
            chain += ["loudnorm=I=-17:TP=-2", "aresample=44100"]
            ff(
                *("-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-"),
                *("-af", ",".join(chain), "-c:a", "libmp3lame", "-q:a", "5"),
                str(OUT / f"{line_id}.mp3"),
                data=bit.tobytes(),
            )
            flag = "" if like > 0.85 else "   <<< à revoir"
            print(f"{line_id:24} {(b - a) / RATE:5.1f} s  {like:.2f}  {got}{flag}", flush=True)


if __name__ == "__main__":
    main()
