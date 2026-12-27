"""Cuts the game's effects out of ESC-50 recordings (see src/sounds/README.md for who made them).

Usage: python make_sounds.py <folder with the ESC-50 wavs, and a second with more>
"""
import subprocess, sys, wave
from pathlib import Path
import numpy as np

dirs = [Path(d) for d in sys.argv[1:]]
out = Path(__file__).resolve().parent.parent / "src" / "sounds"
out.mkdir(exist_ok=True)
RATE = 44100

def cut(clip, start, length, fx="anull"):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(start), "-t", str(length), "-i", str(next(d / f"{clip}.wav" for d in dirs if (d / f"{clip}.wav").exists())), "-af", fx, "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()

def onset(a, level=0.12):
    """Drops the silence before the sound starts, so it answers the player at once."""
    first = int(np.argmax(np.abs(a) > level * np.abs(a).max()))
    return a[max(0, first - RATE // 400):]

def save(name, a, peak=0.85, tail=0.06):
    if tail: a[-int(tail * RATE):] *= np.linspace(1, 0, int(tail * RATE))
    a = a / np.abs(a).max() * peak
    tmp = out / f"{name}.wav"
    with wave.open(str(tmp), "wb") as w:
        w.setparams((1, 2, RATE, 0, "NONE", ""))
        w.writeframes((a * 32767).astype("<i2").tobytes())
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(tmp), "-b:a", "96k", str(out / f"{name}.mp3")], check=True)
    tmp.unlink()

KNOCK = ("4-261068-A-30", 0.8, 0.6)
# Coins are small and hard: the same knock, twice as high and very short.
save("clack", onset(cut(*KNOCK, "highpass=f=500,asetrate=92000,aresample=44100"), 0.3)[: int(0.09 * RATE)], 0.9, 0.05)
save("strike", onset(cut(*KNOCK, "highpass=f=180,asetrate=60000,aresample=44100"), 0.3)[: int(0.14 * RATE)], 0.95, 0.08)
save("wall", onset(cut(*KNOCK, "lowpass=f=1400"), 0.3)[: int(0.16 * RATE)], 0.8, 0.1)
save("drop", onset(cut("2-133889-A-30", 0.1, 0.5, "lowpass=f=900,asetrate=38000,aresample=44100"), 0.3)[: int(0.24 * RATE)], 0.9, 0.15)
save("clink", onset(cut("3-203371-A-39", 0.22, 0.5, "highpass=f=2600"), 0.3)[: int(0.35 * RATE)], 0.5, 0.25)
save("pour", onset(cut("3-108451-A-17", 0.2, 3.2)), 0.7, 0.8)
save("clap", onset(cut("5-221567-A-22", 0, 3.0)), 0.8, 1.2)
save("laugh-man", onset(cut("5-263775-A-26", 0, 0.9)), 0.8, 0.15)
save("laugh-woman", onset(cut("1-72695-A-26", 0, 1.8)), 0.8, 0.4)
save("laugh-child", onset(cut("4-164243-A-26", 0, 1.6)), 0.8, 0.4)

# Night outside: 4 s of crickets blended into themselves, so they repeat without a seam. The file runs past
# the repeat because mp3 adds a little silence at both ends; the game loops the part in the middle.
a, loop, blend = cut("4-181362-A-13", 0.2, 4.7), 4 * RATE, RATE // 2
k = np.linspace(0, np.pi / 2, blend)
one = a[:loop].copy()
one[:blend] = a[:blend] * np.sin(k) + a[loop:loop + blend] * np.cos(k)
save("night", np.concatenate([one, one[: RATE // 2]]), 0.7, 0)
