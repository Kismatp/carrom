"""Performs every line in src/voices/lines.json: open Nepali Piper voices, then acting on top.

A plain computer voice reads. To make it act, each phrase is spoken on its own and reshaped in Praat:
wider pitch, a pause before the punchline, a last vowel held a little. The jokes are dry, so it stays light.

pip install piper-tts praat-parselmouth, put ne_NP-google-medium and ne_NP-chitwan-medium in one folder
as google.onnx and chitwan.onnx (with their .json files), then: python make_voices.py <folder> [person ...]
"""
import json, re, subprocess, sys, tempfile, wave
from pathlib import Path
import numpy as np
import parselmouth
from parselmouth.praat import call
from piper_tts import PiperVoice, SynthesisConfig

models = Path(sys.argv[1])
only = sys.argv[2:]
work = Path(tempfile.mkdtemp())
out = Path(__file__).resolve().parent.parent / "src" / "voices"
RATE = 22050
# who: model, speaker, size of the voice (above 1 = smaller person). chitwan is a man, every google speaker a woman.
CAST = {"kaila": ("google", 9, 1.17), "sahuji": ("chitwan", None, 0.87), "master": ("chitwan", None, 0.96), "kale": ("chitwan", None, 1.08), "bajyai": ("google", 3, 0.93)}
SLOWER = {"bajyai": 0.86, "master": 0.95}
WOBBLE = {"bajyai": 0.04}
# mood: pitch, how wide the tune swings, speed, pitch step per phrase, stretch of the last vowel, shake, gap between phrases
MOOD = {
    "dry":   (1.00, 1.45, 1.00, 0.99, 1.15, 0.00, 0.24),
    "sly":   (1.04, 1.70, 0.98, 1.02, 1.30, 0.00, 0.28),
    "quick": (1.07, 1.55, 1.14, 1.03, 1.10, 0.00, 0.16),
    "low":   (0.94, 1.45, 0.94, 0.97, 1.30, 0.00, 0.28),
    "proud": (1.09, 1.75, 1.03, 1.04, 1.35, 0.00, 0.20),
}
voices = {m: PiperVoice.load(str(models / f"{m}.onnx")) for m in {CAST[w][0] for w in only or CAST}}

def speak(text, model, speaker, speed):
    raw = work / "raw.wav"
    with wave.open(str(raw), "wb") as f:
        voices[model].synthesize_wav(text, f, syn_config=SynthesisConfig(speaker_id=speaker, length_scale=1 / speed, noise_scale=0.8, noise_w_scale=0.7))
    with wave.open(str(raw)) as f: a = np.frombuffer(f.readframes(f.getnframes()), "<i2") / 32768
    loud = np.where(np.abs(a) > 0.02 * np.abs(a).max())[0]
    return a[max(0, loud[0] - 200): loud[-1] + 400]

def act(a, pitch, swing, drawl, shake, asks, low):
    snd = parselmouth.Sound(a, RATE)
    m = call(snd, "To Manipulation", 0.01, low, low * 4.2)
    old = call(m, "Extract pitch tier")
    n = call(old, "Get number of points")
    if n < 4: return a
    t = np.array([call(old, "Get time from index", i + 1) for i in range(n)])
    f = np.array([call(old, "Get value at index", i + 1) for i in range(n)])
    mid = np.median(f)
    st = np.clip(12 * np.log2(f / mid), -8, 8)
    st = np.convolve(np.pad(st, 2, "edge"), np.ones(5) / 5, "valid") * swing
    where = (t - t[0]) / max(0.01, t[-1] - t[0])
    st += 2.5 * np.sin(np.pi * np.clip(where * 1.1, 0, 1))          # lean into the middle of the phrase
    if asks: st += 7 * np.clip((where - 0.7) / 0.3, 0, 1)            # a question climbs at the end
    st = np.clip(st, -9, 11) + shake * 12 * np.sin(2 * np.pi * 6.5 * t)
    new = call("Create PitchTier", "p", 0, snd.duration)
    for ti, s in zip(t, st): call(new, "Add point", ti, float(np.clip(mid * pitch * 2 ** (s / 12), 75, 620)))
    call([new, m], "Replace pitch tier")
    # Hold the last vowel: stretch only the end of the voiced part.
    end = t[-1]; start = max(0.02, end - 0.16)
    d = call("Create DurationTier", "d", 0, snd.duration)
    for ti, v in ((0, 1), (start - 0.01, 1), (start, drawl), (end, drawl), (end + 0.005, 1)): call(d, "Add point", ti, v)
    call([d, m], "Replace duration tier")
    return call(m, "Get resynthesis (overlap-add)").values[0]

report = []
for who, moments in json.loads((out / "lines.json").read_text("utf8")).items():
    if only and who not in only: continue
    model, speaker, size = CAST[who]
    for moment, n, mood, text in [(m, n, *line) for m, lines in moments.items() for n, line in enumerate(lines, 1)]:
        pitch, swing, speed, step, drawl, shake, gap = MOOD[mood]
        speed *= SLOWER.get(who, 1)
        parts = []
        phrases = [p.strip() for p in re.findall(r"[^!?,।]+[!?,।]?", text) if p.strip()]
        for k, p in enumerate(phrases):
            last = k == len(phrases) - 1
            held = drawl if last else 1 + (drawl - 1) * 0.3
            a = act(speak(p, model, speaker, speed / size), pitch / size * step ** k, swing, held, shake + WOBBLE.get(who, 0), p.endswith("?"), 75 if model == "chitwan" else 130)
            parts += [a / np.abs(a).max() * (0.75 + 0.25 * (k + 1) / len(phrases)), np.zeros(int(gap * (0.35 if p.endswith(",") else 1) * RATE))]
        a = np.concatenate(parts[:-1])
        a = np.tanh(a * 1.5) / np.tanh(1.5)
        raw = work / "act.wav"
        with wave.open(str(raw), "wb") as w:
            w.setparams((1, 2, RATE, 0, "NONE", "")); w.writeframes((a * 30000).astype("<i2").tobytes())
        fx = (f"asetrate={int(RATE * size)},aresample=32000,highpass=f=110,equalizer=f=2800:t=q:w=1:g=4,"
              "acompressor=threshold=-20dB:ratio=4:attack=4:release=80:makeup=3,aecho=0.9:0.22:30:0.15,loudnorm=I=-15:TP=-1.5,aresample=32000")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-af", fx, "-ac", "1", "-b:a", "56k", str(out / f"{who}-{moment}-{n}.mp3")], check=True)
        report.append((who, moment, n, round(len(a) / RATE / size, 1)))
for r in report: print(*r)
