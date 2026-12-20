"""Render a segmented story clip end to end.

    python bounce/tools/story_render.py <clip_dir> [--res 540x960] [--samples 12] [--quality preview|final]
                                        [--segs 0,3,5] [--only-post]

<clip_dir>/story.py defines SEGMENTS and build(index); timings.json holds word times; audio/vo.wav the voice.
Steps: each segment -> run.py (frames in <clip>/segs/<i>/frames) -> joined into <clip>/frames (absolute numbering)
-> word captions (1-2 words, just below the middle) -> sfx.json from the segments' "sfx" effects + impacts
-> audio mix (audio_tools/mix.py) -> <clip>/out.mp4.
"""
import argparse
import glob
import importlib.util
import json
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
B = os.path.dirname(HERE)
ROOT = os.path.dirname(B)
sys.path.insert(0, HERE)
import post  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("clip")
ap.add_argument("--res", default="540x960")
ap.add_argument("--samples", type=int, default=12)
ap.add_argument("--quality", default=None)
ap.add_argument("--segs", default=None)
ap.add_argument("--only-post", action="store_true")
ap.add_argument("--ambience", action="store_true", help="add per-set ambience beds (off by default: user 2026-11-18)")
ap.add_argument("--jobs", type=int, default=3, help="segments rendered at the same time")
ap.add_argument("--grade", default="vivid", help="colour grade preset from grade.py, or none")
ap.add_argument("--music-db", default="21", help="music bed level under the voice, dB")
args = ap.parse_args()
clip = os.path.abspath(args.clip)

spec = importlib.util.spec_from_file_location("story", os.path.join(clip, "story.py"))
story = importlib.util.module_from_spec(spec)
spec.loader.exec_module(story)
FPS = story.FPS
segs = list(range(len(story.SEGMENTS))) if not args.segs else [int(s) for s in args.segs.split(",")]

# ------------------------------------------------------------------ 1. render segments
if not args.only_post:
    from concurrent.futures import ThreadPoolExecutor

    def render_seg(i):
        out = os.path.join(clip, "segs", str(i))
        cmd = [sys.executable, os.path.join(B, "run.py"), os.path.join(clip, "story.py"), "--fps", str(FPS),
               "--res", args.res, "--samples", str(args.samples), "--sheet-only", "--out", out]
        if args.quality:
            cmd += ["--quality", args.quality]
        env = dict(os.environ, SEG=str(i), PYTHONUNBUFFERED="1")
        proc = subprocess.Popen(cmd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
        out_lines = []
        last_print = 0
        for line in proc.stdout:
            out_lines.append(line)
            s = line.strip()
            if s.startswith("Fra:"):
                # Print every 10th frame or frame 1 to keep logs readable & live
                import re as _re
                m = _re.search(r"Fra:(\d+)", s)
                fn = int(m.group(1)) if m else 0
                if fn == 1 or fn - last_print >= 10:
                    last_print = fn
                    print(f"[seg {i} {story.SEGMENTS[i][0]}] {s[:80]}", flush=True)
            elif "baked " in s or "RENDERED" in s or "Error" in s or "render failed" in s:
                print(f"[seg {i} {story.SEGMENTS[i][0]}] {s}", flush=True)
        proc.wait()
        full_out = "".join(out_lines)
        ok = (proc.returncode == 0 and "done ->" in full_out)
        print("segment %d %s %s" % (i, story.SEGMENTS[i][0], "ok" if ok else "FAILED"), flush=True)
        if not ok:
            print(full_out[-2000:], flush=True)
        return ok

    with ThreadPoolExecutor(max(1, args.jobs)) as ex:
        results = list(ex.map(render_seg, segs))
    if not all(results):
        sys.exit(1)

# ------------------------------------------------------------------ 2. join frames
fdir = os.path.join(clip, "frames")
os.makedirs(fdir, exist_ok=True)
for f in glob.glob(os.path.join(fdir, "*.png")):
    os.remove(f)
import foley  # noqa: E402
sfx, pairs, amb, vfx_events = [], [], [], []
prev_set = None
for i, (name, t0, t1, set_name, fn) in enumerate(story.SEGMENTS):
    f0, f1 = story.frames_of(t0, t1)
    src = sorted(glob.glob(os.path.join(clip, "segs", str(i), "frames", "*.png")))
    if len(src) != f1 - f0:
        print("segment %d has %d frames, expected %d" % (i, len(src), f1 - f0))
    for k, s in enumerate(src[: f1 - f0]):
        pairs.append((s, os.path.join(fdir, "%04d.png" % (f0 + k + 1))))
    bake = json.load(open(os.path.join(clip, "segs", str(i), "bake.json")))
    base = f0 / FPS
    fx, bed = foley.segment(bake, base, set_name, prev_set)
    sfx += fx
    if bed and args.ambience:          # ambience beds read as hiss/noise to the user: off unless asked for
        amb.append(bed)
    prev_set = set_name
    for e in bake.get("effects", []):
        if e["kind"] == "sfx":
            sfx.append([round(base + e["t"], 3), e["name"], e.get("gain", 1.0), e.get("dur")])
        elif e["kind"] == "flash":
            vfx_events.append(dict(e, t=round(base + e["t"], 3)))
if args.grade != "none":
    import grade
    grade.grade_files(pairs, args.grade)
else:
    for s, d in pairs:
        shutil.copyfile(s, d)
sfx.sort(key=lambda e: e[0])
if not any(e[0] < 0.25 and e[1] in ("vine_boom", "boing", "whoosh", "thud") for e in sfx):
    sfx.insert(0, [0.05, "vine_boom", 0.55])
json.dump(sfx, open(os.path.join(clip, "sfx.json"), "w"))
json.dump(amb, open(os.path.join(clip, "amb.json"), "w"))

# ------------------------------------------------------------------ 3. kinetic viral captions (2-word chunks, active yellow/red pop)
tm = json.load(open(os.path.join(clip, "timings.json")))
words, times = tm["words"], tm["times"]
cp = os.path.join(clip, "captions.json")       # a dub (tools/dub.py): staging keeps the source words, captions
if os.path.exists(cp):                         # show the spoken language
    c = json.load(open(cp, encoding="utf8"))
    words, times = c["words"], c["times"]
POWER_WORDS = {
    "BOOM", "RUN", "JAIL", "STOP", "NO", "DROP", "DROPPED", "EXPLODE", "NEVER",
    "CRASH", "CAUGHT", "BANNED", "POLICE", "TRAP", "TRAPPED", "DIED", "DEAD",
    "CHAOS", "FIRE", "FLY", "FLOATING", "FLEW", "SLIPPED", "PANIC", "BROKE",
    "RULE", "RULES", "CURSE", "STEAL", "STOLE", "FAIL", "FAILED", "LOST",
    "LOSE", "SCREAM", "SCREAMED", "SMASH", "SLAM", "PENALTY", "BUSTED",
}
clean_items = []
for k, w in enumerate(words):
    t0 = times[k][0]
    t1 = times[k + 1][0] if k + 1 < len(words) else tm["duration"]
    raw_w = str(w).strip()
    ended_sent = raw_w.endswith((".", "!", "?"))
    text = raw_w.strip('".,!?;:¿¡').upper()
    if text:
        clean_items.append((t0, t1, text, ended_sent))

caps = []
idx_w = 0
while idx_w < len(clean_items):
    # Group 2 short/medium words together unless sentence ends or word is very long
    chunk = [clean_items[idx_w]]
    if (not clean_items[idx_w][3] and idx_w + 1 < len(clean_items)
            and len(clean_items[idx_w][2]) + len(clean_items[idx_w + 1][2]) <= 15):
        chunk.append(clean_items[idx_w + 1])
    chunk_text = " ".join(c[2] for c in chunk)
    for local_i, (wt0, wt1, wtxt, _) in enumerate(chunk):
        caps.append([wt0, wt1, chunk_text, "kinetic", local_i, wtxt in POWER_WORDS])
    idx_w += len(chunk)
# Auto-detect dramatic Movie-Explain VFX (red_alert, glitch, shake, flash) + film chapter cards
plan_p = os.path.join(clip, "plan.json")
if os.path.exists(plan_p):
    try:
        plan_beats = json.load(open(plan_p, encoding="utf8")).get("beats") or []
    except Exception:
        plan_beats = []
    for i, (name, t0, t1, set_name, fn) in enumerate(story.SEGMENTS):
        if i >= len(plan_beats):
            continue
        btxt = str(plan_beats[i].get("text") or "").lower()
        seg_t0 = story.frames_of(t0, t1)[0] / FPS
        if any(k in btxt for k in ("siren", "midnight", "alarm", "police", "jail", "bunker", "lock", "trapped", "zero")):
            vfx_events.append({"kind": "red_alert", "t": round(seg_t0 + 0.05, 3), "dur": min(1.4, max(0.5, t1 - t0))})
        if any(k in btxt for k in ("glitch", "rewind", "loop", "vanish", "disappear", "time", "telep")):
            vfx_events.append({"kind": "glitch", "t": round(seg_t0 + 0.1, 3), "dur": 0.28})
        if any(k in btxt for k in ("boom", "crash", "slam", "explode", "shock", "betray", "cheat", "trap")):
            vfx_events.append({"kind": "shake", "t": round(seg_t0 + 0.15, 3), "dur": 0.35, "amp": 10})
            vfx_events.append({"kind": "flash", "t": round(seg_t0 + 0.15, 3), "color": "#ffffff", "half": 2.0, "peak": 0.65, "frames": 8})

if tm["duration"] >= 90.0:
    d_tot = tm["duration"]
    caps.append([0.1, 2.3, "ACT I: THE RULE", "chapter"])
    caps.append([round(d_tot * 0.35, 2), round(d_tot * 0.35 + 2.2, 2), "ACT II: THE BETRAYAL", "chapter"])
    caps.append([round(d_tot * 0.72, 2), round(d_tot * 0.72 + 2.2, 2), "ACT III: THE FINAL TWIST", "chapter"])

data = dict(fps=FPS, captions=caps, effects=vfx_events)
post.captions(fdir, data)

# ------------------------------------------------------------------ 4. audio + encode
subprocess.run([sys.executable, os.path.join(ROOT, "audio_tools", "mix.py"), "%.3f" % tm["duration"]], cwd=clip,
               check=True, env=dict(os.environ, MUSIC_DB=args.music_db))
post.sheet(fdir, clip, FPS, per=FPS * 3, cols=8, w=120)
silent = os.path.join(clip, "silent.mp4")
post.encode(fdir, silent, FPS)
out = os.path.join(clip, "out.mp4")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", silent, "-i", os.path.join(clip, "audio", "final_audio.wav"),
                "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", out], check=True)
print("done ->", out)
