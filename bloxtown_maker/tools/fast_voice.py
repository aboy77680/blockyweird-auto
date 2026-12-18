"""Your own recorded voice -> vo.wav + timings.json, fast (about 15 seconds for a 1-minute video).

    python tools/fast_voice.py <video name> [part1.mp3 part2.mp3 ...]

With part files: joins them in the order given, with a short 0.35 s gap between parts, into
bounce/clips/<name>/audio/vo_raw.wav. Without them: uses the vo_raw.* that is already there.

Then it tightens long pauses (like the normal voice step), never speeds up or slows down your voice, and finds
when every script word is said using faster-whisper. It does the same job as `make_video.py voice`, but that
step's word finder can take over an hour on a long recording.

After this, carry on with: python make_video.py check <name>
"""
import json
import os
import re
import subprocess
import sys
import wave
from difflib import SequenceMatcher

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "audio_tools"))
import narrate as N  # noqa: E402

GAP = 0.35          # seconds of silence between your parts
MAX_PAUSE = 0.22    # longest pause kept inside a part (same as the normal voice step)


def read(path, sr, tmp):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", path, "-ar", str(sr), "-ac", "1", tmp], check=True)
    f = wave.open(tmp)
    a = np.frombuffer(f.readframes(f.getnframes()), np.int16).astype(np.float32) / 32768
    f.close()
    return a


def write(path, a, sr):
    w = wave.open(path, "w")
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
    w.writeframes((np.clip(a, -1, 1) * 32767).astype(np.int16).tobytes()); w.close()


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    clip = os.path.join(ROOT, "bounce", "clips", sys.argv[1])
    A = os.path.join(clip, "audio")
    os.makedirs(A, exist_ok=True)
    tmp = os.path.join(A, "_tmp.wav")
    script = os.path.join(clip, "script.txt")
    if not os.path.exists(script):
        sys.exit("no script.txt: run  python make_video.py new %s --text \"...\"  first" % sys.argv[1])

    parts = sys.argv[2:]
    if parts:                                            # join the parts, in order
        sr = 44100
        gap = np.zeros(int(GAP * sr), np.float32)
        joined = []
        for p in parts:
            joined += [read(p, sr, tmp), gap]
        for old in [f for f in os.listdir(A) if f.startswith("vo_raw")]:
            os.remove(os.path.join(A, old))
        write(os.path.join(A, "vo_raw.wav"), np.concatenate(joined[:-1]), sr)
    raws = [f for f in os.listdir(A) if f.startswith("vo_raw")]
    if not raws:
        sys.exit("no voice yet: give the part files, or put vo_raw.mp3 / vo_raw.wav in " + A)
    raw = os.path.join(A, raws[0])

    a = N.tidy(read(raw, N.SR, tmp), N.SR, MAX_PAUSE)   # tighten pauses (no speed change)
    tight = os.path.join(A, "_tight.wav")
    write(tight, a, N.SR)
    vo = os.path.join(A, "vo.wav")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", tight, "-ar", "48000", "-ac", "1", vo], check=True)
    f = wave.open(vo); dur = f.getnframes() / f.getframerate(); f.close()

    from faster_whisper import WhisperModel             # find every word
    toks = open(script, encoding="utf8").read().split()
    model = WhisperModel("base.en", device="cpu", compute_type="int8")
    segs, _ = model.transcribe(vo, word_timestamps=True, language="en", condition_on_previous_text=False)
    heard = [(w.word, w.start, w.end) for s in segs for w in s.words]
    key = lambda t: re.sub(r"[^a-z0-9]", "", t.lower())   # noqa: E731
    T = [None] * len(toks)
    sm = SequenceMatcher(None, [key(t) for t in toks], [key(w[0]) for w in heard], autojunk=False)
    for i, j, n in sm.get_matching_blocks():
        for k in range(n):
            T[i + k] = [heard[j + k][1], heard[j + k][2]]
    missed = [toks[i] for i, t in enumerate(T) if t is None]
    T = N.fill(T, toks, dur)
    json.dump(dict(words=toks, times=[[round(s, 3), round(e, 3)] for s, e in T], duration=round(dur, 3)),
              open(os.path.join(clip, "timings.json"), "w"), indent=0)
    for p in (tmp, tight):
        if os.path.exists(p):
            os.remove(p)

    print("voice ready: %.1f s, %d words, %d not found" % (dur, len(toks), len(missed)))
    if missed:
        print("not found (check the recording says these words):", " ".join(missed[:40]))
    said = " ".join(w[0].strip() for w in heard)
    print("heard:", said[:3000])


if __name__ == "__main__":
    main()
