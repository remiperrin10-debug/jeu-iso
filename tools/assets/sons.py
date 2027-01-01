"""Fabrique les bruitages et les musiques du jeu à partir de collections libres de droits.

python3 tools/assets/sons.py SOURCES [effets | musiques | nom nom …]
    SOURCES : dossier qui contient les collections suivantes (git clone) :
      lav     github.com/lavenderdotpet/CC0-Public-Domain-Sounds (rubberduck, CC0)
      k       github.com/KenneyNL : RPG Audio, Impact Sounds, Interface Sounds (Kenney, CC0)
      vsco    github.com/sgossner/VSCO-2-CE (orchestre échantillonné, CC0)
      cc0     github.com/SoundSafari/CC0-1.0-Music (miroir de freepd.com, CC0)
    Sorties : packages/client/public/sons/<nom>.mp3 et sons/musique/<nom>.mp3.

Chaque bruitage est un empilement de couches : c(source, dB, départ en s, vitesse, filtres…).
Demande ffmpeg (libmp3lame), numpy et scipy.
"""

import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
OUT = Path(__file__).resolve().parents[2] / "packages/client/public/sons"
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(".")
DIRS = {
    "rpg": "lav/80-CC0-RPG-SFX",
    "cre": "lav/80-CC0-creature-SFX",
    "cre2": "lav/80-CC0-creature-sfx-2",
    "bfh": "lav/75-cc0-breaking-falling-hit-sfx",
    "wm": "lav/100-CC0-wood-metal-SFX",
    "eau": "lav/40-cc0-water-splash-slime-sfx",
    "bang": "lav/25-CC0-bang-sfx",
    "boucle": "lav/30-cc0-sfx-loops",
    "sfx": "lav/100-CC0-SFX",
    "sfx2": "lav/100-cc0-sfx-2",
    "air": "lav/Micro Pack - Organic Wooshes",
    "lame": "lav/Micro Pack - Kitchen Knives",
    "bete": "lav/beast_or_animal",
    "metal": "lav/metal_interactions",
    "k": "kenney-rpg-audio-for-godot/addons/kenney rpg audio",
    "imp": "impact/Audio",
    "ui": "interface/Audio",
    "cor": "vsco/Brass/F Horn/sus",
    "tbn": "vsco/Brass/Tenor Trombone/sus",
    "harpe": "vsco/Strings/Harp",
    "glock": "vsco/Percussion/Glock",
    "perc": "vsco/Percussion",
    "timb": "vsco/Percussion/Timpani",
    "vlc": "vsco/Strings/Cello Section/susvib",
    "trem": "vsco/Strings/Cello Section/trem",
    "tam": "vsco/VSCO 1 Percussion/drums/other/ethnic/giant",
    "div": "vsco/Miscellania Raw/Misc 1",
    "cloches": "vsco/Miscellania Raw/Misc 2/NepaleseBells",
}
rng = np.random.default_rng(5)
_cache: dict[str, np.ndarray] = {}


# ----------------------------------------------------------------------------------------------
# Briques


def read(path: Path) -> np.ndarray:
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
        capture_output=True,
        check=True,
    ).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def sample(name: str) -> np.ndarray:
    """Échantillon ramené à une crête de 1, silence du début retiré."""
    if name not in _cache:
        d, f = name.split("/", 1)
        base = SRC / DIRS[d]
        found = next((p for e in (".ogg", ".wav", ".mp3") if (p := base / (f + e)).exists()), None)
        if found is None:
            raise FileNotFoundError(f"{base}/{f}")
        y = read(found)
        a = np.abs(y)
        start = int(np.argmax(a > a.max() * 0.015))
        _cache[name] = y[max(0, start - 40) :] / a.max()
    return _cache[name]


def filt(y: np.ndarray, kind: str, f: float) -> np.ndarray:
    return sosfilt(butter(3, min(f, SR * 0.45), kind, fs=SR, output="sos"), y)


def corde(f: float, s: float) -> np.ndarray:
    """Corde pincée (Karplus-Strong), vite étouffée : corde d'arc."""
    n = int(SR / f)
    buf = rng.uniform(-1, 1, n)
    out = np.empty(int(s * SR))
    for i in range(len(out)):
        out[i] = buf[i % n]
        buf[i % n] = 0.5 * (buf[i % n] + buf[(i + 1) % n]) * 0.996
    return out * np.exp(-np.arange(len(out)) / SR / (s * 0.3))


def souffle(s: float, f0: float, f1: float, q: float = 1.6, pic: float = 0.5) -> np.ndarray:
    """Souffle : bruit filtré dont la hauteur glisse de f0 à f1, le plus fort à `pic`."""
    n = int(s * SR)
    noise = rng.standard_normal(n)
    out = np.zeros(n)
    step = 512
    win = np.hanning(step * 2)
    for i in range(0, n - step * 2, step):
        f = f0 * (f1 / f0) ** (i / n)
        sos = butter(2, [f / q, min(f * q, SR * 0.45)], "band", fs=SR, output="sos")
        a = max(0, i - 2048)
        out[i : i + step * 2] += sosfilt(sos, noise[a : i + step * 2])[i - a :] * win
    t = np.arange(n) / n
    env = np.where(
        t < pic, np.sin(t / pic * np.pi / 2) ** 2, np.cos((t - pic) / (1 - pic) * np.pi / 2) ** 2
    )
    out *= env
    return out / np.abs(out).max()


def grave(s: float, f0: float, f1: float) -> np.ndarray:
    """Coup sourd : sinus qui descend."""
    t = np.arange(int(s * SR)) / SR
    f = f1 + (f0 - f1) * np.exp(-t / (s * 0.18))
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (s * 0.28))
    y[:80] *= np.linspace(0, 1, 80)
    return y


def scintille(s: float, lo: float, hi: float, n: int, monte: bool = True) -> np.ndarray:
    """Poussière de magie : petites notes cristallines (gamme de ré pentatonique)."""
    out = np.zeros(int((s + 0.9) * SR))
    scale = np.array([0, 2, 4, 7, 9])
    base = 73.42
    notes = np.array([base * 2 ** (o + k / 12) for o in range(9) for k in scale])
    notes = notes[(notes >= lo) & (notes <= hi)]
    for i in range(n):
        u = i / max(1, n - 1)
        at = u * s + rng.uniform(0, 0.03)
        k = u if monte else 1 - u
        f = notes[int(np.clip((k + rng.normal(0, 0.13)) * len(notes), 0, len(notes) - 1))]
        t = np.arange(int(rng.uniform(0.25, 0.7) * SR)) / SR
        ping = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 14)
        ping *= np.exp(-t * rng.uniform(7, 12)) * rng.uniform(0.3, 1)
        ping[:60] *= np.linspace(0, 1, 60)
        a = int(at * SR)
        out[a : a + len(ping)] += ping[: len(out) - a]
    return out / np.abs(out).max()


def crepite(s: float, densite: float) -> np.ndarray:
    """Crépitement électrique : salves d'impulsions, arc à 100 Hz."""
    n = int(s * SR)
    t = np.arange(n) / SR
    gate = (rng.random(n) < densite / SR).astype(float)
    burst = np.convolve(gate, np.exp(-np.arange(900) / 160.0), "same")
    arc = np.sign(np.sin(2 * np.pi * 100 * t + 2 * np.sin(2 * np.pi * 23 * t))) * 0.4 + 0.6
    y = rng.standard_normal(n) * burst * arc
    y = filt(filt(y, "highpass", 900), "lowpass", 9000)
    y *= np.exp(-t / (s * 0.5))
    return y / np.abs(y).max()


def c(
    src, db=0.0, t=0.0, v=1.0, *, lp=None, hp=None, inv=False, deb=0.0, dur=None, fin=0.02, att=0.0
):
    """Une couche : source (nom ou signal), volume, départ, vitesse (donc hauteur), filtres."""
    y = sample(src) if isinstance(src, str) else src
    y = y[int(deb * SR) :]
    if v != 1.0:
        y = np.interp(np.arange(0, len(y) - 1, v), np.arange(len(y)), y)
    if dur is not None:
        y = y[: int(dur * SR)]
    y = y.copy()
    n = min(len(y), int(fin * SR))
    if n:
        y[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    if inv:
        y = y[::-1].copy()
        m = min(len(y), int(0.02 * SR))
        y[-m:] *= np.linspace(1, 0, m)
    if att:
        m = min(len(y), int(att * SR))
        y[:m] *= np.linspace(0, 1, m) ** 1.5
    if lp:
        y = filt(y, "lowpass", lp)
    if hp:
        y = filt(y, "highpass", hp)
    peak = np.abs(y).max() or 1
    return np.concatenate([np.zeros(int(t * SR)), y / peak * 10 ** (db / 20)])


def salle(y: np.ndarray, mix: float, s: float) -> np.ndarray:
    """Réverbération stéréo : bruit qui décroît, aigus éteints plus vite."""
    n = int(s * SR)
    t = np.arange(n) / SR
    out = []
    for _ in range(2):
        ir = rng.standard_normal(n) * np.exp(-t * 6.9 / s)
        dark = filt(ir, "lowpass", 2200)
        k = np.exp(-t * 9 / s)
        ir = ir * k + dark * (1 - k)
        ir[: int(0.008 * SR)] = 0
        ir /= np.sqrt((ir**2).sum())
        out.append(fftconvolve(y, ir))
    wet = np.stack(out)
    dry = np.concatenate([y, np.zeros(wet.shape[1] - len(y))])
    k = np.abs(y).max() / (np.abs(wet).max() or 1)
    return dry + wet * k * mix


def mix(layers: list[np.ndarray], rev=None) -> np.ndarray:
    n = max(len(y) for y in layers)
    y = np.zeros(n)
    for a in layers:
        y[: len(a)] += a
    return salle(y, *rev) if rev else y


def finish(y: np.ndarray, level: float) -> np.ndarray:
    """Coupe la queue inaudible, règle le niveau de la partie la plus forte, arrondit les crêtes."""
    y = np.atleast_2d(y)
    y = np.stack([filt(ch, "highpass", 28) for ch in y])
    e = np.sqrt(np.convolve((y**2).mean(axis=0), np.ones(2205) / 2205, "same"))
    y = y * 10 ** (level / 20) / e.max()
    lim = 0.8
    over = np.abs(y) > 0.55
    y[over] = np.sign(y[over]) * (
        0.55 + (lim - 0.55) * np.tanh((np.abs(y[over]) - 0.55) / (lim - 0.55))
    )
    e = e * 10 ** (level / 20) / e.max()
    last = int(np.nonzero(e > 10 ** (-56 / 20))[0][-1])
    y = y[:, : last + 1]
    n = min(y.shape[1], int(0.03 * SR))
    y[:, -n:] *= np.linspace(1, 0, n)
    return y


def write(path: Path, y: np.ndarray, q: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-f",
            "f32le",
            "-ar",
            str(SR),
            "-ac",
            str(y.shape[0]),
            "-i",
            "-",
            "-c:a",
            "libmp3lame",
            "-q:a",
            str(q),
            "-map_metadata",
            "-1",
            str(path),
        ],
        input=y.T.astype(np.float32).tobytes(),
        check=True,
    )


# ----------------------------------------------------------------------------------------------
# Bruitages : nom -> (couches, réverbération, niveau en dB de la partie la plus forte)

POING, MOU = "imp/impactPunch_", "imp/impactSoft_"


def corps(t=0.0, db=0.0):
    """Un corps tombe."""
    return [
        c("imp/impactSoft_heavy_001", db, t),
        c("k/drop_leather", db - 7, t + 0.02),
        c("k/cloth_1", db - 9, t),
    ]


def arpege(notes, pas, db=0.0, t=0.0, dur=1.6):
    return [
        c(f"harpe/KSHarp_{n}_mf", db - (2 if i % 2 else 0), t + i * pas, dur=dur, fin=0.9)
        for i, n in enumerate(notes)
    ]


SONS = {
    # Armes
    "elan-1": lambda: ([c("air/Swish 1", 0, 0, 0.9), c(souffle(0.2, 500, 1700), -8)], None, -17),
    "elan-2": lambda: ([c("air/Swish 2", 0, 0, 0.95), c(souffle(0.22, 400, 1400), -9)], None, -17),
    "elan-3": lambda: ([c("air/Swish 4", 0, 0, 0.85), c(souffle(0.2, 600, 1500), -8)], None, -17),
    "elan-lourd-1": lambda: (
        [c("air/Swish 2", 0, 0, 0.6), c(souffle(0.34, 220, 900), -5)],
        None,
        -16,
    ),
    "elan-lourd-2": lambda: (
        [c("air/Swish 4", 0, 0, 0.55), c(souffle(0.32, 260, 800), -5)],
        None,
        -16,
    ),
    "arc-1": lambda: (
        [
            c(corde(98, 0.16), 0, hp=90),
            c("air/Swish 6", -4, 0.015, 1.1),
            c("imp/impactWood_light_000", -10),
        ],
        None,
        -16,
    ),
    "arc-2": lambda: (
        [
            c(corde(110, 0.15), 0, hp=90),
            c("air/Swish 1", -5, 0.015, 1.15),
            c("imp/impactWood_light_002", -10),
        ],
        None,
        -16,
    ),
    "lame-1": lambda: (
        [c(POING + "medium_000"), c("rpg/blade_01", -8, hp=1200), c("cre2/slime_03", -11, 0.02)],
        None,
        -12,
    ),
    "lame-2": lambda: (
        [c(POING + "medium_003"), c("rpg/blade_02", -9, hp=1200), c("cre2/slime_01", -12, 0.02)],
        None,
        -12,
    ),
    "lame-3": lambda: (
        [
            c(POING + "medium_001"),
            c("k/knife_slice", -8, deb=0.17),
            c("rpg/blade_03", -11, hp=1200),
        ],
        None,
        -12,
    ),
    "masse-1": lambda: ([c(POING + "heavy_000"), c("bfh/bfh1_hit_06", -8)], None, -11),
    "masse-2": lambda: ([c(POING + "heavy_002"), c("sfx2/sfx100v2_hit_01", -8)], None, -11),
    "masse-3": lambda: ([c(POING + "heavy_003"), c("bfh/bfh1_hit_08", -7)], None, -11),
    "perce-1": lambda: (
        [c(POING + "medium_004"), c("k/chop", -8), c("cre2/slime_07", -12, 0.02)],
        None,
        -12,
    ),
    "perce-2": lambda: (
        [c(MOU + "medium_001", -2), c("k/knife_slice_2", -7, deb=0.2), c("eau/slime_16", -8)],
        None,
        -12,
    ),
    "fleche-1": lambda: ([c("k/chop", -2, 0, 1.15), c(POING + "medium_002", -3)], None, -13),
    "fleche-2": lambda: (
        [c("bfh/bfh1_wood_hit_03", -4, 0, 1.1), c(MOU + "medium_000", -2)],
        None,
        -13,
    ),
    "morsure-1": lambda: (
        [c("cre/eat_02"), c("cre2/attack_05", -8), c(POING + "medium_001", -4)],
        None,
        -13,
    ),
    "morsure-2": lambda: (
        [
            c("cre/eat_01", 0, dur=0.24),
            c("cre/barking_02", -10, 0, 0.7),
            c(POING + "medium_000", -5),
        ],
        None,
        -13,
    ),
    "os-1": lambda: (
        [c("wm/wood_hit_07", 0, 0, 1.3), c("rpg/item_wood_01", -7), c(POING + "medium_001", -8)],
        None,
        -13,
    ),
    "os-2": lambda: (
        [
            c("wm/wood_misc_08", 0, 0, 1.2),
            c("wm/wood_falling_04", -9, 0.03),
            c(POING + "medium_003", -8),
        ],
        None,
        -13,
    ),
    "pierre-1": lambda: (
        [c("imp/impactMining_000", -2), c("rpg/stones_04", -5), c("bfh/bfh1_rock_hit_01", -4)],
        None,
        -13,
    ),
    "pierre-2": lambda: (
        [
            c("imp/impactMining_002", -2),
            c("sfx2/sfx100v2_stones_02", -6),
            c("bfh/bfh1_rock_hit_01", -5, 0, 0.9),
        ],
        None,
        -13,
    ),
    "bois-1": lambda: (
        [
            c("wm/wood_hit_08"),
            c("imp/impactWood_heavy_000", -3),
            c("wm/wood_cracking_02", -8, 0.02),
        ],
        None,
        -12,
    ),
    "bois-2": lambda: (
        [
            c("wm/wood_hammer_02"),
            c("imp/impactPlank_medium_002", -3),
            c("wm/wood_cracking_04", -9, 0.02),
        ],
        None,
        -12,
    ),
    "bois-3": lambda: (
        [
            c("wm/wood_slam_01"),
            c("imp/impactWood_heavy_003", -3),
            c("bfh/bfh1_wood_breaking_02", -9, 0.03),
        ],
        None,
        -12,
    ),
    "critique": lambda: (
        [
            c("perc/BDrumNewhit_v7_rr1_Sum", 0, dur=0.8, fin=0.5),
            c("bfh/bfh1_metal_hit_04", -11),
            c("bang/bang_03", -7, lp=900),
        ],
        (0.2, 0.7),
        -10,
    ),
    "pare-1": lambda: (
        [
            c("imp/impactMetal_light_000", -4),
            c("wm/metal_hit_04", -7),
            c("lame/Big Knife - Tap 2", -6),
        ],
        (0.1, 0.4),
        -16,
    ),
    "pare-2": lambda: (
        [c("imp/impactPlate_light_003", -2), c("lame/Big Knife - Tap 3", -7)],
        (0.1, 0.4),
        -16,
    ),
    "pare-3": lambda: (
        [c("bfh/bfh1_metal_hit_02", -2), c("bfh/bfh1_metal_hit_06", -5)],
        (0.1, 0.4),
        -16,
    ),
    "bouclier": lambda: (
        [c("imp/impactPlate_medium_003"), c("wm/metal_hit_03", -7)],
        (0.1, 0.4),
        -13,
    ),
    # Corps
    "mort-humain-1": lambda: ([c("cre2/human_03", -3), *corps(0.42)], None, -13),
    "mort-humain-2": lambda: ([c("cre2/human_07", -3, 0, 0.95), *corps(0.42)], None, -13),
    "mort-gobelin-1": lambda: ([c("cre2/die_02", -3), *corps(0.4, -2)], None, -13),
    "mort-gobelin-2": lambda: (
        [c("cre/scream_02", -3, 0, 1.15, dur=0.5, fin=0.2), *corps(0.42, -2)],
        None,
        -13,
    ),
    "mort-orque-1": lambda: ([c("cre2/die_03", -2, 0, 0.8), *corps(0.5)], None, -12),
    "mort-orque-2": lambda: ([c("cre/troll_02", -2, 0, 0.78), *corps(0.42)], None, -12),
    "mort-bete-1": lambda: ([c("cre/hurt_03", -3, 0, 0.85), *corps(0.28, -3)], None, -13),
    "mort-bete-2": lambda: ([c("cre2/monster_10", -3, 0, 0.9), *corps(0.3, -3)], None, -13),
    "mort-insecte": lambda: (
        [
            c("cre2/bug_10", -3, 0, 0.55),
            c("cre2/bug_08", -6, 0.2, 0.55),
            c("cre/eat_01", -3, 0.38),
            *corps(0.42, -4),
        ],
        None,
        -13,
    ),
    "mort-os": lambda: (
        [
            c("wm/wood_falling_05"),
            c("rpg/stones_02", -7, 0.08),
            c("rpg/item_wood_01", -5, 0.24),
            c("wm/wood_misc_01", -6, 0.42),
        ],
        None,
        -13,
    ),
    "mort-zombie": lambda: ([c("cre2/monster_20", -2, 0, 0.85), *corps(0.7)], None, -13),
    "mort-pierre": lambda: (
        [
            c("bfh/bfh1_rock_breaking_02"),
            c("imp/impactMining_004", -1),
            c("rpg/stones_03", -3, 0.16),
            c("bfh/bfh1_rock_falling_01", -5, 0.4),
            c(grave(0.5, 90, 38), -4),
        ],
        (0.12, 0.6),
        -11,
    ),
    "mort-monstre": lambda: ([c("cre2/roar_05", -1, 0, 0.8), *corps(0.75, 1)], (0.1, 0.6), -11),
    "mort-engin": lambda: (
        [
            c("wm/wood_breaking_01"),
            c("bfh/bfh1_breaking_01", -3, 0.05),
            c("wm/wood_falling_05", -1, 0.18),
            c("wm/metal_falling_01", -10, 0.25),
            c("bang/bang_03", -4, lp=600),
        ],
        (0.15, 0.7),
        -11,
    ),
    "evanoui": lambda: (
        [c(souffle(0.6, 1500, 300, pic=0.25), -4), c(scintille(0.35, 700, 3000, 9, False), -9)],
        (0.3, 1.0),
        -17,
    ),
    "heros-tombe": lambda: (
        [
            c("timb/Timpani2_Hit_v3_rr1_Sum", 0, dur=1.4, fin=1),
            c("timb/Timpani2_Hit_v1_rr1_Sum", -4, 0.34, dur=1.4, fin=1),
            c("vlc/susvib_C1_v1_1", -9, 0.1, dur=2.2, fin=1.4, att=0.3),
            c("perc/TB_hit_G4_v4_rr1", -13, 0.35, 0.5, dur=3, fin=2.4),
        ],
        (0.3, 1.6),
        -13,
    ),
    # Déplacements
    "pas-herbe-1": lambda: ([c("imp/footstep_grass_001", lp=3500)], None, -24),
    "pas-herbe-2": lambda: ([c("imp/footstep_grass_002", lp=3500)], None, -24),
    "pas-herbe-3": lambda: (
        [c("imp/footstep_grass_000"), c("sfx2/sfx100v2_footstep_01", -14, dur=0.2)],
        None,
        -24,
    ),
    "pas-herbe-4": lambda: (
        [c("imp/footstep_grass_004"), c("sfx2/sfx100v2_footstep_02", -14)],
        None,
        -24,
    ),
    "pas-pierre-1": lambda: ([c("imp/footstep_concrete_000"), c("k/footstep_7", -9)], None, -23),
    "pas-pierre-2": lambda: ([c("imp/footstep_concrete_001"), c("k/footstep_8", -9)], None, -23),
    "pas-pierre-3": lambda: ([c("imp/footstep_concrete_002"), c("k/footstep_0", -9)], None, -23),
    "pas-bois-1": lambda: (
        [c("imp/footstep_wood_000", -3), c("imp/impactWood_light_001", -9)],
        None,
        -22,
    ),
    "pas-bois-2": lambda: (
        [c("imp/footstep_wood_002", -3), c("imp/impactWood_light_003", -9)],
        None,
        -22,
    ),
    "pas-bois-3": lambda: (
        [c("imp/footstep_wood_004", -3), c("imp/impactWood_light_004", -9)],
        None,
        -22,
    ),
    "pas-eau-1": lambda: ([c("sfx2/sfx100v2_footstep_wet_02"), c("eau/splash_09", -9)], None, -22),
    "pas-eau-2": lambda: ([c("sfx2/sfx100v2_footstep_wet_03"), c("eau/splash_10", -9)], None, -22),
    "pas-lourd-1": lambda: ([c("cre2/stomp_01"), c(MOU + "heavy_003", -3)], None, -17),
    "pas-lourd-2": lambda: ([c("cre2/stomp_01", 0, 0, 0.88), c(MOU + "heavy_002", -3)], None, -17),
    "roues-1": lambda: (
        [c("k/creak_1", -4, 0, 0.8), c("boucle/rolling", 0, dur=0.55, fin=0.3, lp=1800)],
        None,
        -20,
    ),
    "roues-2": lambda: (
        [c("k/creak_2", -4, 0, 0.8), c("boucle/rolling", 0, deb=0.8, dur=0.6, fin=0.3, lp=1800)],
        None,
        -20,
    ),
    "ailes-1": lambda: ([c("k/cloth_1", 0, 0, 0.75), c(souffle(0.24, 300, 700), -3)], None, -21),
    "ailes-2": lambda: ([c("k/cloth_3", 0, 0, 0.8), c(souffle(0.24, 260, 640), -3)], None, -21),
    "chute": lambda: (
        [
            c(souffle(1.0, 1500, 260, pic=0.3), -3),
            c("bfh/bfh1_rock_falling_01", -9, 0.1),
            c(grave(0.5, 80, 36), -2, 0.95),
            c("rpg/stones_03", -8, 0.98),
        ],
        (0.3, 1.2),
        -14,
    ),
    # Ouvrages et engins
    "porte-ouvre": lambda: ([c("k/door_open_1")], (0.08, 0.4), -17),
    "porte-ferme": lambda: ([c("k/door_close_4"), c("k/door_close_2", -4)], (0.08, 0.4), -16),
    "ouvrage-detruit": lambda: (
        [
            c("wm/wood_breaking_01"),
            c("bfh/bfh1_breaking_01", -4, 0.03),
            c("wm/wood_falling_05", -1, 0.15),
            c("wm/wood_falling_06", -5, 0.38),
            c("bang/bang_03", -3, lp=500),
        ],
        (0.15, 0.7),
        -11,
    ),
    "coeur-touche": lambda: (
        [
            c("perc/TB_hit_G4_v4_rr1", 0, 0, 0.5, dur=2.4, fin=1.9),
            c("bfh/bfh1_glass_hit_02", -13),
            c("imp/impactMining_000", -2),
        ],
        (0.3, 1.4),
        -12,
    ),
    "coeur-detruit": lambda: (
        [
            c("bfh/bfh1_glass_breaking_06", -2),
            c("bfh/bfh1_glass_falling_04", -5, 0.3),
            c("perc/gongHit_fff", -1, dur=4, fin=3),
            c("bang/bang_06", -5, lp=1500),
            c(grave(0.9, 70, 30), -3),
        ],
        (0.35, 2.0),
        -10,
    ),
    "herse": lambda: (
        [
            c("div/chain_grind", -2),
            c("wm/metal_slam_01", 0, 0.42),
            c("wm/metal_falling_01", -9, 0.44),
            c(grave(0.4, 95, 42), -3, 0.42),
        ],
        (0.15, 0.7),
        -11,
    ),
    "pont-coupe": lambda: (
        [
            c("wm/wood_cracking_04", -4),
            c("wm/wood_breaking_02", -1, 0.1),
            c("bfh/bfh1_breaking_01", -3, 0.22),
            c("wm/wood_falling_05", -1, 0.42),
            c("bang/bang_09", -10, 1.0, lp=500),
            c("wm/wood_falling_06", -12, 1.05),
        ],
        (0.25, 1.2),
        -11,
    ),
    "echelle": lambda: (
        [
            c("wm/wood_slam_03"),
            c("wm/wood_squeak_01", -10, 0.12),
            c("imp/impactPlank_medium_001", -2, 0.05),
        ],
        None,
        -13,
    ),
    "baliste": lambda: (
        [
            c("wm/wood_hit_08", -2),
            c(corde(58, 0.3), 0, hp=50),
            c("air/Swish 2", -5, 0.02, 0.7),
            c("imp/impactPlank_medium_001", -3),
        ],
        (0.12, 0.6),
        -12,
    ),
    "catapulte": lambda: (
        [
            c("wm/wood_slam_04", 0),
            c("wm/wood_squeak_02", -10),
            c(souffle(0.7, 260, 900, pic=0.3), -5, 0.1),
            c(grave(0.35, 90, 45), -3),
        ],
        (0.12, 0.6),
        -12,
    ),
    "rocher": lambda: (
        [
            c("bfh/bfh1_rock_breaking_01", -2),
            c("bang/bang_09", 0, lp=1600),
            c("rpg/stones_03", -3, 0.12),
            c("bfh/bfh1_rock_falling_01", -6, 0.38),
            c(grave(0.6, 80, 34), -1),
        ],
        (0.15, 0.8),
        -10,
    ),
    "belier": lambda: (
        [
            c("imp/impactWood_heavy_002"),
            c("bang/bang_01", -4, lp=900),
            c("wm/wood_cracking_02", -8, 0.03),
            c(grave(0.45, 85, 38), -1),
        ],
        (0.15, 0.7),
        -10,
    ),
    "huile": lambda: (
        [
            c("eau/splash_04", -1, 0, 0.85),
            c("sfx2/sfx100v2_air_02", -11, 0.12),
            c("rpg/spell_fire_03", -2, 0.28),
            c("rpg/spell_fire_05", -5, 0.4),
        ],
        None,
        -13,
    ),
    "piege": lambda: (
        [
            c("imp/impactMetal_light_002", -3),
            c("wm/metal_spring_02", -7),
            c("k/knife_slice", -9, deb=0.17),
            c(POING + "medium_002", -8, 0.03),
        ],
        None,
        -15,
    ),
    "construire": lambda: (
        [
            x
            for i in range(3)
            for x in (c("wm/wood_hammer_01", -i, 0.27 * i), c("wm/hammer_04", -13 - i, 0.27 * i))
        ]
        + [c("wm/wood_misc_03", -6, 0.86)],
        None,
        -14,
    ),
    "reparer": lambda: (
        [
            x
            for i in range(4)
            for x in (
                c("wm/wood_hammer_02", -(i % 2) * 3, 0.21 * i),
                c("wm/hammer_02", -13, 0.21 * i),
            )
        ],
        None,
        -14,
    ),
    "demonter": lambda: (
        [
            c("wm/wood_squeak_01", -6),
            c("wm/wood_falling_02", 0, 0.15),
            c("wm/wood_close_01", -5, 0.3),
        ],
        None,
        -15,
    ),
    # Magie : incantations, trajets, effets
    "incante-arcane": lambda: (
        [
            c(scintille(0.45, 900, 5200, 16), -5),
            c(souffle(0.6, 350, 2400, pic=0.8), -6),
            c("perc/vibraring_v1_rr1", -8, dur=1, fin=0.7),
        ],
        (0.35, 1.1),
        -17,
    ),
    "incante-sacre": lambda: (
        [*arpege(["D4", "A4", "D6"], 0.07, -1, dur=1.1), c(souffle(0.6, 500, 2600, pic=0.75), -11)],
        (0.4, 1.2),
        -17,
    ),
    "incante-ombre": lambda: (
        [
            c("perc/gongHit_p", 0, inv=True, deb=0.02, dur=0.85, fin=0.8),
            c("cre/breath", -7, 0.1, 0.55),
            c(grave(0.6, 62, 40), -5, 0.5),
        ],
        (0.4, 1.2),
        -16,
    ),
    "trait": lambda: (
        [c(souffle(0.42, 1500, 420, pic=0.25), 0), c("air/Swish 2", -7, 0, 0.8)],
        None,
        -18,
    ),
    "sort-arcane": lambda: (
        [
            c("perc/vibraring_v1_rr2", -3, dur=1.2, fin=0.9),
            c(scintille(0.25, 1100, 5200, 10, False), -9),
            c(MOU + "heavy_004", -2),
            c(souffle(0.25, 1800, 500, pic=0.1), -8),
        ],
        (0.3, 1.0),
        -13,
    ),
    "sort-feu": lambda: (
        [
            c("rpg/spell_fire_06", 0),
            c("rpg/spell_fire_03", -3, 0.04),
            c("bang/bang_08", -5, lp=700),
        ],
        (0.1, 0.5),
        -13,
    ),
    "sort-feu-gros": lambda: (
        [
            c("bang/bang_06", 0, lp=2600),
            c("rpg/spell_fire_03", -1, 0.04, 0.7),
            c("rpg/spell_fire_05", -2, 0.16, 0.75),
            c("bang/bang_09", -3, 0, 0.6),
            c(grave(0.8, 72, 30), 0),
        ],
        (0.2, 1.3),
        -9,
    ),
    "sort-feu-souffle": lambda: (
        [
            c("rpg/spell_fire_05", 0, 0, 0.8),
            c("rpg/spell_fire_04", -1, 0.12),
            c("rpg/spell_fire_03", -3, 0.3, 0.85),
            c(souffle(1.0, 300, 900, pic=0.3), -6),
        ],
        (0.12, 0.6),
        -12,
    ),
    "sort-glace": lambda: (
        [
            c("bfh/bfh1_glass_breaking_03", -2, 0, 1.1),
            c("bfh/bfh1_glass_falling_02", -6, 0.08),
            c(scintille(0.5, 2300, 8000, 14, False), -11),
            c(souffle(0.7, 3200, 1500, pic=0.15), -9),
            c(MOU + "medium_000", -5),
        ],
        (0.3, 1.2),
        -14,
    ),
    "sort-foudre": lambda: (
        [
            c(crepite(0.45, 260), 0),
            c("div/zap8", -6, dur=0.6, fin=0.3),
            c("bang/bang_05", -5),
            c(grave(0.3, 110, 48), -6),
        ],
        (0.18, 0.8),
        -12,
    ),
    "sort-foudre-gros": lambda: (
        [
            c(crepite(0.55, 320), -1),
            c("bang/bang_06", -1),
            c("sfx2/sfx100v2_thunder_01", 0, 0.05, deb=0.45, dur=3, fin=1.8),
            c(grave(0.7, 80, 32), -3),
        ],
        (0.25, 1.6),
        -10,
    ),
    "sort-acide": lambda: (
        [
            c("eau/slime_10", 0),
            c("eau/bubble_03", -5, 0.06),
            c("sfx2/sfx100v2_air_02", -12, 0.05, dur=0.7, fin=0.5),
            c("eau/slime_15", -5, 0.12),
        ],
        None,
        -14,
    ),
    "sort-sacre": lambda: (
        [
            *arpege(["D4", "A4", "D6"], 0.035, -2, dur=1.8),
            c("perc/TB_hit_G4_v4_rr1", -8, 0, 1.498, dur=2, fin=1.6),
            c(scintille(0.5, 1100, 4800, 9), -14, 0.1),
        ],
        (0.45, 1.8),
        -14,
    ),
    "sort-ombre": lambda: (
        [
            c("perc/gongscrape_mf", -2, dur=1.3, fin=0.8),
            c("cre2/breath_02", -5, 0.05, 0.5),
            c("rpg/creature_roar_01", -7, 0, 0.7),
            c(grave(0.7, 58, 34), -2),
        ],
        (0.45, 1.5),
        -13,
    ),
    "sort-onde": lambda: (
        [
            c("sfx/gong_02", -1, 0, 0.8),
            c("perc/susCymb1-hit-bell_mf", -9, dur=1.4, fin=1.1),
            c(grave(0.5, 130, 46), 0),
            c(souffle(0.4, 700, 200, pic=0.12), -7),
        ],
        (0.3, 1.2),
        -12,
    ),
    "sort-nature": lambda: (
        [
            c("k/creak_3", -4, 0, 0.7),
            c("wm/wood_squeak_02", -7, 0.08, 0.8),
            c("k/cloth_belt_2", -5),
            c("sfx/paper_04", -4, 0.05, 0.8),
            c("wm/wood_cracking_03", -9, 0.22),
        ],
        (0.12, 0.5),
        -15,
    ),
    "sort-griffes": lambda: (
        [
            c("air/Slash", -2, 0, 0.9),
            c("air/Swish 1", -2, 0.09),
            c("rpg/blade_02", -10, 0.02),
            c("cre2/slime_03", -8, 0.1),
            c(POING + "medium_002", -4, 0.06),
        ],
        None,
        -13,
    ),
    "sort-roche": lambda: (
        [c("bfh/bfh1_rock_breaking_01"), c("imp/impactMining_004", 0), c("rpg/stones_02", -5, 0.1)],
        (0.1, 0.5),
        -12,
    ),
    "bienfait": lambda: (
        [
            c(scintille(0.7, 700, 4200, 15), -4),
            c("perc/vibraring_v1_rr1", -5, dur=1.4, fin=1),
            c(souffle(0.8, 400, 1600, pic=0.6), -11),
        ],
        (0.4, 1.5),
        -16,
    ),
    "soin": lambda: (
        [
            *arpege(["D4", "F4", "A4", "C5"], 0.075, 0, dur=1.5),
            c("glock/glock_medium_G5", -17, 0.3, 0.749, dur=1.4, fin=1.1),
        ],
        (0.4, 1.5),
        -16,
    ),
    "convocation-mort": lambda: (
        [
            c("perc/gongscrape_mf", -1, dur=1.4, fin=0.9),
            c("cre/monster_04", -4, 0.25, 0.8),
            c("wm/wood_falling_05", -9, 0.5),
            c(grave(0.9, 55, 32), -1, 0.4),
        ],
        (0.45, 1.6),
        -13,
    ),
    "convocation-bete": lambda: (
        [
            *arpege(["D2", "A2", "D4", "F4", "A4"], 0.06, -1, dur=1.3),
            c("cre2/roar_04", -5, 0.5, 0.95),
            c("k/cloth_belt_2", -11, 0.4),
        ],
        (0.35, 1.3),
        -14,
    ),
    "convocation-element": lambda: (
        [
            c(souffle(1.0, 260, 2200, pic=0.6), -1),
            c("sfx2/sfx100v2_air_01", -10, 0.1, dur=1.2, fin=0.8),
            c(scintille(0.6, 900, 5200, 14), -9, 0.35),
            c(MOU + "heavy_002", -4, 0.52),
        ],
        (0.35, 1.3),
        -14,
    ),
    "fumee": lambda: (
        [c(souffle(0.7, 900, 260, pic=0.18), 0), c("k/cloth_2", -10)],
        (0.15, 0.6),
        -19,
    ),
    # Boss
    "boss-grotgar": lambda: (
        [
            c("cre/troll_01", 0, 0, 0.72),
            c("cre2/grunt_07", -3, 0.55, 0.8),
            c("tam/mallet/EthnicLargeMallet_hit_ff_1", -4, dur=1.4, fin=1),
        ],
        (0.3, 1.4),
        -10,
    ),
    "boss-fossoyeur": lambda: (
        [
            c("bete/Growl 1", 0, 0, 0.8, dur=2.4, fin=1),
            c("perc/gongHit_mf", -4, dur=3, fin=2.2),
            c("wm/metal_sheet_03", -13, 0.2, 0.6),
        ],
        (0.4, 1.8),
        -11,
    ),
    "boss-vashara": lambda: (
        [
            c("perc/gongscrape_pp", -1, dur=2.4, fin=1.5),
            c("cre/breath", -4, 0.3, 0.42),
            c("cre2/roar_06", -4, 0.7, 0.62),
            c(scintille(1.2, 300, 1600, 12, False), -13),
        ],
        (0.5, 2.0),
        -11,
    ),
    "boss-karnoth": lambda: (
        [
            c("cre2/roar_05", 0, 0, 0.62),
            c("bfh/bfh1_rock_breaking_02", -5, 0.1, 0.8),
            c("bfh/bfh1_rock_falling_01", -7, 0.6, 0.8),
            c(grave(1.0, 60, 30), -3),
        ],
        (0.35, 1.6),
        -10,
    ),
    "boss-matriarche": lambda: (
        [
            c("cre2/monster_17", 0, 0, 0.6),
            c("cre2/bug_10", -5, 0.35, 0.5),
            c("cre2/bug_12", -6, 0.75, 0.5),
            c("cre2/slime_02", -9, 0.5, 0.7),
        ],
        (0.35, 1.4),
        -11,
    ),
    # Moments de la partie (orchestre)
    "cor-vague": lambda: (
        [
            c("cor/MOHorn_sus_D2_v4_1", 0, 0, dur=0.62, fin=0.16),
            c("cor/MOHorn_sus_A2_v3_1", 1, 0.6, dur=2.3, fin=1.2),
            c("tbn/tenortbn_sus_D2_v3_1", -7, 0.6, dur=2.2, fin=1.3),
            *(
                c("tam/mallet/EthnicLargeMallet_hit_ff_1", -2 - d, t, dur=1.2, fin=0.9)
                for t, d in ((0, 0), (0.6, 0), (0.95, 5), (1.12, 3), (1.3, 0))
            ),
            c("perc/susCymb1-hit_f_rr1", -16, 0.6, dur=2, fin=1.6),
        ],
        (0.4, 2.2),
        -12,
    ),
    "vague-finie": lambda: (
        [
            c("cor/MOHorn_sus_D2_v3_1", -1, 0, dur=0.42, fin=0.14),
            c("cor/MOHorn_sus_F2_v3_1", -1, 0.4, dur=0.42, fin=0.14),
            c("cor/MOHorn_sus_A2_v3_1", 0, 0.8, dur=2.2, fin=1.3),
            c("tbn/tenortbn_sus_D2_v2_1", -6, 0.8, dur=2.2, fin=1.4),
            c("timb/Timpani4_Hit_v3_rr1_Sum", -5, 0.8, dur=1.6, fin=1.2),
            *arpege(["D2", "A2", "D4", "F4", "A4", "D6"], 0.055, -7, 0.8, 1.8),
        ],
        (0.4, 2.0),
        -14,
    ),
    "combat": lambda: (
        [
            c("lame/Big Knife - Unsheath 1", -6, 0, deb=0.9),
            c("tam/mallet/EthnicLargeMallet_hit_ff_2", 0, 0.15, dur=1.4, fin=1),
            c("tam/mallet/EthnicLargeMallet_hit_f_1", -4, 0.5, dur=1.2, fin=0.9),
            c("tam/mallet/EthnicLargeMallet_hit_ff_1", 0, 0.68, dur=1.4, fin=1.1),
            c("tbn/tenortbn_sus_D2_v3_1", -6, 0.68, dur=1.3, fin=0.9),
        ],
        (0.3, 1.6),
        -12,
    ),
    "boss-arrive": lambda: (
        [
            c("tbn/tenortbn_sus_F1_v3_1", 0, 0, 0.8409, dur=2.6, fin=1.5),
            c("tbn/tenortbn_sus_A#0_v2_1", -2, 0, 0.6300 * 2, dur=2.4, fin=1.5),
            c("cor/MOHorn_sus_D2_v4_1", -4, 0.02, 1.0595, dur=2.2, fin=1.4),
            c("perc/gongHit_fff", -3, dur=4.5, fin=3.5),
            c("timb/Rolls/Timpani2_Roll_v5_rr1_Sum", -5, dur=2.4, fin=1.6),
            c("perc/BDrumNewhit_v7_rr1_Sum", -1, dur=1.6, fin=1.2),
        ],
        (0.4, 2.4),
        -10,
    ),
    "presage": lambda: (
        [
            c("trem/trem_C1_v2_1", 0, 0, 1.0595, dur=2.4, fin=0.7, att=0.6),
            c("perc/susCymb1-cresc-Median_v1", -5, 0, dur=2.6, fin=0.6),
            c("perc/gongHit_mf", -4, 1.7, dur=3, fin=2.4),
            c(grave(0.9, 60, 32), -3, 1.7),
        ],
        (0.35, 1.8),
        -12,
    ),
    "niveau": lambda: (
        [
            *arpege(["D2", "A2", "D4", "F4", "A4", "C5", "D6"], 0.07, 0, dur=2.2),
            c("cor/MOHorn_sus_D2_v2_1", -10, 0.42, dur=2.2, fin=1.4, att=0.1),
            c("cor/MOHorn_sus_A2_v2_1", -10, 0.42, dur=2.2, fin=1.4, att=0.1),
            c("glock/glock_medium_G5", -16, 0.52, 0.749, dur=2, fin=1.6),
        ],
        (0.45, 2.0),
        -14,
    ),
    "relique": lambda: (
        [
            c("cloches/fx_med_main", -3, dur=2.6, fin=1.8),
            *arpege(["D4", "A4", "D6"], 0.12, -2, 0.1, 1.8),
            c(scintille(0.8, 1000, 5000, 14), -12, 0.25),
        ],
        (0.45, 2.0),
        -15,
    ),
    "pacte": lambda: (
        [
            c("perc/TB_hit_G4_v4_rr1", 0, 0, 0.375, dur=3.4, fin=2.8),
            c("perc/gongscrape_pp", -4, dur=2, fin=1.4),
            c("trem/trem_C1_v2_1", -5, 0.1, 1.0595, dur=2, fin=1.3, att=0.3),
        ],
        (0.4, 2.0),
        -13,
    ),
    "evenement": lambda: (
        [
            c("perc/TB_hit_G4_v4_rr1", -4, 0, 0.749, dur=2.6, fin=2.1),
            *arpege(["D4", "A4"], 0.16, -5, 0.1, 1.6),
        ],
        (0.4, 1.8),
        -17,
    ),
    "quete": lambda: (
        [c("rpg/book_02", -4), *arpege(["D4", "A4", "D6"], 0.1, -2, 0.1, 1.4)],
        (0.35, 1.4),
        -17,
    ),
    "tour": lambda: (
        [
            *arpege(["A2", "A4"], 0.02, 0, dur=1.2),
            c("harpe/KSHarp_D6_mf", -8, 0.1, dur=1.1, fin=0.8),
        ],
        (0.3, 1.2),
        -20,
    ),
    "reaction": lambda: (
        [
            c("glock/glock_medium_G5", -3, 0, 0.749, dur=0.7, fin=0.5),
            c("glock/glock_medium_G5", -2, 0.13, 1.0, dur=1, fin=0.8),
            c("imp/impactWood_medium_000", -8),
        ],
        (0.25, 0.9),
        -17,
    ),
    # Interface
    # Dé, roue et expérience (janvier 2027) : les rebonds suivent ceux de ui/dice20.ts.
    "de-roule": lambda: (
        [
            *[
                c(f"imp/impactWood_light_00{i % 5}", -2 - 1.4 * i, t, 1.5 + 0.13 * (i % 3), hp=500)
                for i, t in enumerate([0.12, 0.42, 0.68, 0.9, 1.07, 1.2, 1.3, 1.38])
            ],
            *[
                c(f"imp/impactPlate_light_00{i % 5}", -17 - i, t, 1.6, hp=1200)
                for i, t in enumerate([0.12, 0.42, 0.68, 0.9])
            ],
        ],
        (0.08, 0.4),
        -17,
    ),
    "de-pose": lambda: (
        [
            c("imp/impactWood_medium_000", 0, 0, 1.25, hp=250),
            c("imp/impactPlate_light_001", -14, 0.01, 1.4, hp=900),
        ],
        (0.1, 0.5),
        -17,
    ),
    "de-vingt": lambda: (
        [
            c("perc/vibraring_v1_rr1", -4, dur=1.6, fin=1.2),
            c(scintille(0.8, 900, 5200, 16), -7),
            *arpege(["D4", "A4", "D6"], 0.06, -3, dur=1.3),
        ],
        (0.4, 1.5),
        -14,
    ),
    "de-un": lambda: (
        [
            c("perc/gongHit_mf", -8, dur=1.4, fin=1.1),
            c("imp/impactWood_heavy_001", -3, 0, 0.7),
            c(grave(0.7, 60, 36), -4),
        ],
        (0.3, 1.0),
        -15,
    ),
    "roue-cran": lambda: (
        [c("imp/impactWood_light_002", 0, 0, 1.9, hp=900), c("ui/tick_002", -10)],
        None,
        -23,
    ),
    "xp": lambda: (
        [
            *arpege(["A4", "D6"], 0.11, -2, dur=1.4),
            c("glock/glock_medium_G5", -13, 0.11, 1.122, dur=1.3, fin=1.0),
            c("rpg/book_02", -16),
        ],
        (0.35, 1.3),
        -19,
    ),
    "ui-clic": lambda: (
        [c("imp/impactWood_light_000", 0, lp=2600), c("ui/tick_001", -18)],
        None,
        -25,
    ),
    "ui-page": lambda: ([c("rpg/book_02")], None, -21),
    "ui-livre": lambda: ([c("k/book_open"), c("rpg/book_01", -6, 0.02)], None, -21),
    "ui-sac": lambda: (
        [c("k/cloth_belt", 0, deb=0.05), c("k/handle_small_leather", -4)],
        None,
        -21,
    ),
    "ui-or": lambda: ([c("rpg/item_coins_02")], None, -19),
    "ui-or-gros": lambda: ([c("rpg/item_coins_04"), c("rpg/item_coins_02", -4, 0.12)], None, -18),
    "ui-refus": lambda: (
        [c("imp/impactWood_medium_002", 0, 0, 0.8), c("imp/impactWood_medium_002", -2, 0.12, 0.72)],
        None,
        -21,
    ),
    "ui-equiper": lambda: (
        [c("k/metal_latch", -3), c("k/drop_leather", 0), c("k/belt_handle_1", -9, 0.05)],
        None,
        -20,
    ),
    "ui-objet": lambda: ([c("k/handle_small_leather_2", 0), c("rpg/item_misc_02", -7)], None, -21),
    "ui-potion": lambda: (
        [c("sfx/plop_01", -4), c("eau/bubble_01", 0, 0.1), c("eau/bubble_02", -3, 0.42)],
        None,
        -18,
    ),
    "coffre": lambda: (
        [
            c("rpg/lock_02", -3),
            c("k/creak_1", -4, 0.1),
            c("k/door_close_4", -5, 0.02, 1.2),
            c("rpg/item_coins_01", -12, 0.5),
        ],
        (0.08, 0.4),
        -18,
    ),
}

# ----------------------------------------------------------------------------------------------
# Musiques : nom -> (fichier, début, fin, niveau en LUFS, fondu d'entrée, fondu de sortie)

MUSIQUES = {
    # Menus : CC BY 4.0, auteur à citer (dossier SOURCES/cc-by).
    "song-of-the-forge": ("Song Of The Forge", 0.35, 204, -20, 0.1, 1.5),
    "dark-lands": ("Dark Lands", 0, 115.8, -20, 0.1, 2),
    "night-vigil": ("Night Vigil", 2.2, 209, -23, 1, 5),
    "burts-requiem": ("Burt's Requiem", 0.5, 240, -23, 0.5, 3),
    "deep-tones": ("Deep Tones", 0.8, 78, -23, 0.5, 4),
    "winter": ("Winter", 1.5, 238, -23, 0.5, 3),
    "lonely-mountain": ("Lonely Mountain", 1.5, 126, -23, 2, 6),
    "the-enemy": ("The Enemy", 0, 102, -19, 0.3, 1.5),
    "strength-of-the-titans": ("Strength of the Titans", 0, 58, -19, 0.2, 1),
    "behind-the-sword": ("Behind the Sword", 74.4, 174.5, -19, 0.4, 1.5),
    "evil-incoming": ("Evil Incoming", 0, 169, -19, 0.2, 2),
    "blood-eagle": ("Blood Eagle", 0, 212, -19, 0.2, 5),
    "kings-trailer": ("Kings Trailer", 0, 148.5, -19, 0.2, 1),
    "epic-boss-battle": ("Epic Boss Battle", 0, 166.5, -18, 0.1, 1),
    "epic-blockbuster": ("Epic Blockbuster 2", 65.6, 141, -18, 0.2, 4),
    "rulers-of-our-lands": ("Rulers of Our Lands", 84.4, 135, -18, 0.3, 2),
    # Conversations : Monseigneur Midi et les chefs, la nuit, les confidences.
    "the-abyss": ("The Abyss", 0, 165, -24, 0.5, 4),
    "ghost-town": ("Ghost Town", 0, 136, -25, 0.5, 4),
    "creepy-hallow": ("Creepy Hallow", 0, 117, -25, 0.5, 4),
    "mysterious-lights": ("Mysterious Lights", 0, 174, -25, 1, 4),
    "dreams-of-vain": ("Dreams of Vain", 0, 95, -25, 0.5, 3),
    "fanfare-x": ("Fanfare X", 3.6, 39, -18, 0.2, 2),
    "after-the-end": ("After the End", 0, 97, -22, 0.3, 4),
}


def effets(names) -> None:
    for name in names:
        layers, rev, level = SONS[name]()
        y = finish(mix(layers, rev), level)
        write(OUT / f"{name}.mp3", y, 5)
        print(
            f'{name:22s} {y.shape[1] / SR:5.2f} s  {(OUT / f"{name}.mp3").stat().st_size / 1024:6.1f} Ko'
        )


def musiques(names) -> None:
    for name in names:
        title, a, b, lufs, fin, fout = MUSIQUES[name]
        src = next(
            p
            for d in ("cc0/freepd.com", "cc-by")
            for e in ("mp3", "flac")
            if (p := SRC / d / f"{title}.{e}").exists()
        )
        dur = b - a
        cut = f"atrim={a}:{b},asetpts=PTS-STARTPTS,afade=t=in:d={fin},afade=t=out:st={dur - fout}:d={fout}"
        log = subprocess.run(
            ["ffmpeg", "-hide_banner", "-i", str(src), "-af", f"{cut},ebur128", "-f", "null", "-"],
            capture_output=True,
            text=True,
            check=True,
        ).stderr
        loud = float(log.split("Integrated loudness:")[1].split("I:")[1].split("LUFS")[0])
        path = OUT / "musique" / f"{name}.mp3"
        path.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-i",
                str(src),
                "-af",
                f"{cut},volume={lufs - loud}dB,alimiter=limit=0.89:level=0",
                "-vn",
                "-ar",
                "44100",
                "-c:a",
                "libmp3lame",
                "-b:a",
                "96k" if lufs < -21 else "112k",
                "-map_metadata",
                "-1",
                str(path),
            ],
            check=True,
        )
        print(
            f"{name:24s} {dur:5.0f} s  {loud:6.1f} -> {lufs} LUFS  {path.stat().st_size / 1e6:5.2f} Mo"
        )


if __name__ == "__main__":
    wanted = sys.argv[2:]
    if not wanted or wanted == ["effets"]:
        effets(SONS)
    elif wanted == ["musiques"]:
        musiques(MUSIQUES)
    else:
        effets([n for n in wanted if n in SONS])
        musiques([n for n in wanted if n in MUSIQUES])
