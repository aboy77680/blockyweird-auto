import asyncio
import json
import math
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
RS_DIR = os.path.join(BASE_DIR, "roblox_shorts")
USED_PATH = os.path.join(BASE_DIR, "used_topics.json")
NTFY_TOPIC = "blockyweird-ammar-alerts"

VALID_PRESETS = {
    "kid", "girl", "boy", "dad", "mom", "grandma", "grandpa",
    "teacher", "cop", "baby sister", "baby brother", "doctor", "chef",
}
VALID_BUILDS = {
    "room:living", "room:classroom", "room:diner", "room:library", "room:bedroom",
    "world:suburb", "world:meadow", "world:plaza", "world:city", "world:downtown",
    "world:oldtown", "world:market", "world:forest", "world:hills", "world:beach",
    "world:sports", "world:park", "world:campus", "world:space",
}
VALID_FRAMES = {"wide", "medium", "face", "low", "top", "ots", "two"}
VALID_FACES = {
    "neutral", "smile", "smirk", "frown", "sad", "angry", "determined", "oh",
    "talk", "scream", "shout", "scared", "freezing", "cry", "happy", "sleep",
    "grin", "cute", "wink", "love", "cool", "worried", "teeth", "dizzy",
    "epic", "laugh", "squint", "bored", "tongue", "stare", "star", "spiral",
    "fang", "shy", "xd", "shock", "sweat", "tear", "shine", "mad", "blank",
}


def load_json(path, default=None):
    if not os.path.exists(path):
        return default
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def save_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)


def notify_phone(title, message):
    try:
        req = urllib.request.Request(
            f"https://ntfy.sh/{NTFY_TOPIC}",
            data=message.encode("utf-8"),
            headers={"Title": title, "Priority": "default"},
            method="POST",
        )
        urllib.request.urlopen(req, timeout=10)
    except Exception as e:
        print(f"Notification warning: {e}")


def run_cmd(cmd, cwd=RS_DIR, retries=1, delay=5):
    for attempt in range(1, retries + 1):
        print(">>", " ".join(cmd), flush=True)
        res = subprocess.run(cmd, cwd=cwd)
        if res.returncode == 0:
            return
        if attempt < retries:
            print(f"Command failed ({res.returncode}), retrying in {delay}s ({attempt}/{retries})...", flush=True)
            time.sleep(delay)
        else:
            raise RuntimeError(f"Command failed ({res.returncode}): {' '.join(cmd)}")


def _call_llm_json(prompt, temperature=0.85):
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    groq_key = os.environ.get("GROQ_API_KEY", "").strip()
    if not api_key and not groq_key:
        raise RuntimeError("Missing GEMINI_API_KEY or GROQ_API_KEY env var")

    last_err = None
    if api_key:
        models = ["gemini-2.5-pro", "gemini-2.5-flash"]

        for m in models:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent?key={api_key}"
            payload = {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"responseMimeType": "application/json", "temperature": temperature},
            }
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=75) as resp:
                    data = json.loads(resp.read().decode("utf-8"))
                raw = data["candidates"][0]["content"]["parts"][0]["text"]
                raw = re.sub(r"^```json\s*|\s*```$", "", raw.strip())
                parsed = json.loads(raw)
                print(f"LLM JSON via Gemini model: {m}", flush=True)
                return parsed
            except Exception as e:
                print(f"Gemini model {m} failed: {e}", flush=True)
                last_err = RuntimeError(f"Gemini model {m} failed: {e}")

    if groq_key:
        groq_models = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b"]
        for gm in groq_models:
            payload = {
                "model": gm,
                "messages": [{"role": "user", "content": prompt}],
                "response_format": {"type": "json_object"},
                "temperature": temperature,
                "max_tokens": 4096,
            }
            req = urllib.request.Request(
                "https://api.groq.com/openai/v1/chat/completions",
                data=json.dumps(payload).encode("utf-8"),
                headers={
                    "Authorization": f"Bearer {groq_key}",
                    "Content-Type": "application/json",
                    "User-Agent": "Mozilla/5.0",
                },
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=75) as resp:
                    data = json.loads(resp.read().decode("utf-8"))
                raw = data["choices"][0]["message"]["content"]
                raw = re.sub(r"^```json\s*|\s*```$", "", raw.strip())
                parsed = json.loads(raw)
                print(f"LLM JSON via Groq model: {gm}", flush=True)
                return parsed
            except Exception as e:
                print(f"Groq model {gm} failed: {e}", flush=True)
                last_err = RuntimeError(f"Groq model {gm} failed: {e}")

    raise last_err


def generate_v38_story(used_topics):
    used_list = "\n".join(f"- {t}" for t in used_topics[-50:])
    mode = "mystery" if len(used_topics) % 2 == 0 else "comedy"

    if mode == "mystery":
        style_guide = """STYLE: FIRST-PERSON MYSTERY & PLOT-TWIST ROBLOX STORY ("In This Town" viral style, 8-10 lines, 65-100 words TOTAL):
- Line 1-2: Absurd town rule/law + weird personal clue involving a visible prop (`pizza`, `phone`, `money`, `crown`, `cake`, `book`, `clock`).
- Line 3-4: What happened to the last rule-breaker + someone sneaking out at night.
- Line 5-7: Narrator follows them from an outdoor world into a secret indoor room.
- Line 8-9: Shocking twist reveal + deadpan final punchline."""
    else:
        style_guide = """STYLE: DEADPAN ABSURD-RULE ROBLOX COMEDY (8-10 lines, 65-100 words TOTAL):
- Line 1-2: Absurd physical town rule + instant exploit.
- Line 3-5: Rule of three across 3 DIFFERENT places (`room:classroom`, `room:diner`, `room:living`, `world:market`) using visible props (`pizza`, `phone`, `money`, `trophy`, `bomb`, `cake`).
- Line 6-7: Side effect turns chaotic + authority ban ("No. More. ...").
- Line 8-9: Mundane trigger + massive payoff + dry callback button."""

    # Stage 1: Comedy/Mystery Writer (writes ONLY a tight, visual, prop-driven script)
    writer_prompt = f"""You are a top viral Roblox Story Shorts writer. Write a razor-tight, high-retention 8-10 line script (65 to 100 words TOTAL).

DO NOT REPEAT THESE USED TOPICS:
{used_list}

{style_guide}

STRICT WRITING RULES:
- Every line MUST describe something VISUALLY ACTABLE with these built-in 3D props: pizza, phone, money, crown, bomb, cake, trophy, medal, book, clock, gift, ball, star, heart.
- Short, punchy spoken English (6-13 words per line). ZERO AI clichés ("Little did they know", "Chaos ensued", "Needless to say", "Subscribe", "Like").
- End on a sharp deadpan twist or punchline.

Return ONLY valid JSON:
{{
  "topic": "Short 4-6 word premise",
  "slug": "short_slug",
  "youtube": {{
    "title": "Intriguing Hook Title + 1 emoji + #Shorts",
    "description": "1 punchy hook line + #Shorts #RobloxStory #InThisTown #BlockyWeird #FunnyShorts",
    "tags": ["roblox story", "in this town", "BlockyWeird", "roblox", "funny shorts"]
  }},
  "cast": [
    {{"name": "me", "preset": "kid", "why": "the kid narrating and investigating the rule"}}
  ],
  "places": [
    {{"name": "the street", "lines": ["1-3"], "build": "world:suburb"}}
  ],
  "lines": [
    {{"line": "Spoken line 1...", "place": "the street", "prop": "pizza"}}
  ]
}}"""

    script = _call_llm_json(writer_prompt, temperature=0.92)
    lines = script.get("lines") or []
    if len(lines) < 6:
        raise ValueError(f"Stage 1 writer returned too few lines ({len(lines)})")

    # Stage 2: Word-Synced Visual Director (matches every shot 1-to-1 with the exact spoken words!)
    director_prompt = f"""You are the 3D Visual Director for `roblox-shorts` v3.8. Match EVERY spoken line word-for-word to exact 3D shots so what the viewer SEES matches what the narrator SAYS at every second!

APPROVED CAST: {json.dumps(script.get("cast"), ensure_ascii=False)}
APPROVED PLACES: {json.dumps(script.get("places"), ensure_ascii=False)}
APPROVED LINES:
{json.dumps(lines, indent=2, ensure_ascii=False)}

STRICT RULES FOR `plan-scene.mjs` & `render.mjs`:
1. `cast`: 2-5 characters. `"preset"` ONLY from `{sorted(VALID_PRESETS)}`. Keep `"why"` on every character.
2. `places`: 3-4 DISTINCT places with DIFFERENT `"build"` values ONLY from `{sorted(VALID_BUILDS)}`. Cover every line 1..{len(lines)}.
3. `beats`: Exact same {len(lines)} lines in the exact same order! Each beat has:
   - `"line"`: exact spoken line from APPROVED LINES.
   - `"place"`: exact name from `places`.
   - `"style": "town"`, `"scene": "story"`.
   - `"shots"`: 2-3 shots per beat:
     * Shot 1: `"on": 0`. Whenever `place` changes from previous beat, Shot 1 MUST be `"frame": "wide"`.
     * Shots 2+: `"on": "<exact_lowercase_word_from_this_beat_line>"` where the key action/reveal happens!
     * `"frame"` ONLY from: `wide`, `medium`, `face`, `low`, `top`, `ots`, `two`. Never 3 identical frames in a row. Use `"face"` only on shock/fear/twist.
     * `"who"`: non-empty list of cast names visibly acting in this shot.
     * `"does"`: vivid physical action matching the exact spoken word (e.g. `"holds up the glowing pizza slice as everyone stares"`, `"sneaks past the streetlight looking over his shoulder"`). NEVER write `"stands and talks"`.
     * `"face"`: expression ONLY from `{sorted(VALID_FACES)}` matching the emotion at that exact word!
     * Optional `"has"`: `[{{"thing": "<prop>", "owner": "<who>"}}]` when a prop (`pizza`, `phone`, `money`, `crown`, `bomb`, `cake`, `trophy`, `book`, `clock`, `gift`, `ball`) is mentioned!

Return ONLY valid JSON:
{{
  "title": {json.dumps(script.get("youtube", {}).get("title", "Roblox Story"))},
  "format": "vertical",
  "fps": 30,
  "captions": true,
  "captionWords": 1,
  "music": "audio/bg.mp3",
  "musicVolume": 0.14,
  "cast": [...],
  "places": [...],
  "beats": [...]
}}"""

    directed = _call_llm_json(director_prompt, temperature=0.72)
    return {
        "topic": script.get("topic"),
        "slug": script.get("slug"),
        "youtube": script.get("youtube"),
        "story": directed.get("story") if isinstance(directed.get("story"), dict) else directed,
    }


def sanitize_v38_story(raw_story):
    if not isinstance(raw_story, dict):
        raise ValueError("story must be a JSON object")

    raw_cast = raw_story.get("cast") or []
    cast = []
    seen_cast = set()
    for c in raw_cast:
        if not isinstance(c, dict):
            continue
        name = re.sub(r"[^a-z0-9_]", "", str(c.get("name", "")).lower()) or "kid"
        if name in seen_cast:
            continue
        seen_cast.add(name)
        preset = c.get("preset") if c.get("preset") in VALID_PRESETS else "kid"
        why = str(c.get("why") or "").strip()
        if len(why) < 10:
            why = f"the {preset} who plays a key role in this town story"
        cast.append({"name": name, "preset": preset, "why": why})
    if not cast:
        cast = [
            {"name": "me", "preset": "kid", "why": "the narrator experiencing the weird town rule"},
            {"name": "friend", "preset": "boy", "why": "the friend who gets caught in the chaos"},
        ]
    cast_names = [c["name"] for c in cast]

    raw_beats = raw_story.get("beats") or []
    if len(raw_beats) < 6:
        raise ValueError(f"Too few beats ({len(raw_beats)})")

    raw_places = raw_story.get("places") or []
    place_map = {}
    used_builds = set()
    fallback_builds = [
        "world:suburb", "room:living", "room:classroom", "world:city",
        "room:diner", "world:park", "room:bedroom", "world:market",
    ]
    for p in raw_places:
        if not isinstance(p, dict) or not p.get("name"):
            continue
        pname = str(p["name"]).strip()
        bld = p.get("build") if p.get("build") in VALID_BUILDS else None
        if not bld or bld in used_builds:
            bld = next((b for b in fallback_builds if b not in used_builds), "world:plaza")
        used_builds.add(bld)
        item = {"name": pname, "lines": [], "build": bld}
        if p.get("time") == "night":
            item["time"] = "night"
        place_map[pname] = item

    if len(place_map) < 2:
        place_map = {
            "the street": {"name": "the street", "lines": [], "build": "world:suburb"},
            "the living room": {"name": "the living room", "lines": [], "build": "room:living"},
            "the classroom": {"name": "the classroom", "lines": [], "build": "room:classroom"},
        }
    place_names = list(place_map.keys())

    beats = []
    prev_place = None
    prev_frames = []
    for idx, b in enumerate(raw_beats):
        if not isinstance(b, dict):
            continue
        line = re.sub(r"\s+", " ", str(b.get("line", "")).replace("*", "")).strip()
        if not line:
            continue
        pname = str(b.get("place", "")).strip()
        if pname not in place_map:
            pname = place_names[min(idx // 3, len(place_names) - 1)]
        place_map[pname]["lines"].append(idx + 1)

        words = [re.sub(r"[^a-z0-9'’]", "", w.lower()) for w in line.split()]
        words = [w for w in words if w]
        raw_shots = b.get("shots") or []
        shots = []
        used_on = set()
        for sk, s in enumerate(raw_shots):
            if not isinstance(s, dict):
                continue
            frame = s.get("frame") if s.get("frame") in VALID_FRAMES else "medium"
            if sk == 0 and (idx == 0 or pname != prev_place):
                frame = "wide"
            if len(prev_frames) >= 2 and frame == prev_frames[-1] == prev_frames[-2] and frame != "medium":
                frame = "medium"
            if frame == "face" and sum(1 for f in prev_frames if f == "face") > max(2, len(prev_frames) // 3):
                frame = "medium"

            on_val = 0 if sk == 0 else str(s.get("on", "")).strip().lower()
            on_clean = re.sub(r"[^a-z0-9'’]", "", str(on_val))
            if sk > 0:
                if not on_clean or on_clean not in words or on_clean in used_on:
                    cand = [w for w in words[1:] if w not in used_on]
                    if not cand:
                        continue
                    on_clean = cand[min(len(cand) - 1, sk)]
                used_on.add(on_clean)
                on_val = on_clean

            who_raw = s.get("who") if isinstance(s.get("who"), list) else [s.get("who")]
            who = [w for w in who_raw if w in seen_cast] or [cast_names[0]]
            does = str(s.get("does") or "").strip()
            if len(does) < 16 or "stand" in does.lower():
                does = f"{who[0]} steps forward pointing excitedly across the room"
            face = s.get("face") if s.get("face") in VALID_FACES else "grin"
            shot_obj = {"on": on_val, "frame": frame, "who": who, "face": face, "does": does}
            if isinstance(s.get("has"), list) and s["has"]:
                shot_obj["has"] = s["has"]
            shots.append(shot_obj)
            prev_frames.append(frame)

        if not shots:
            shots = [{"on": 0, "frame": "wide" if (idx == 0 or pname != prev_place) else "medium", "who": [cast_names[0]], "face": "grin", "does": f"{cast_names[0]} walks forward gesturing toward the scene"}]
            prev_frames.append(shots[0]["frame"])

        prev_place = pname
        beats.append({"line": line, "place": pname, "style": "town", "scene": "story", "shots": shots})

    places = [p for p in place_map.values() if p["lines"]]
    # Compress consecutive line numbers into readable ranges
    for p in places:
        nums = sorted(set(p["lines"]))
        p["lines"] = [str(n) if idx == 0 else str(n) for idx, n in enumerate(nums)]

    return {
        "title": str(raw_story.get("title") or "Roblox Story"),
        "format": "vertical",
        "fps": 30,
        "captions": True,
        "captionWords": 1,
        "music": "audio/bg.mp3",
        "musicVolume": 0.14,
        "cast": cast,
        "places": places,
        "beats": beats,
    }


def synthesize_kokoro_adam_beats(story, vdir):
    import numpy as np
    import soundfile as sf
    from kokoro_onnx import Kokoro
    from faster_whisper import WhisperModel

    kdir = os.path.join(os.path.expanduser("~"), ".cache", "kokoro")
    os.makedirs(kdir, exist_ok=True)
    files = {
        "kokoro-v1.0.onnx": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx",
        "voices-v1.0.bin": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin",
    }
    for fname, url in files.items():
        dst = os.path.join(kdir, fname)
        if not os.path.exists(dst):
            print(f"Downloading Kokoro model {fname}...", flush=True)
            urllib.request.urlretrieve(url, dst + ".part")
            os.replace(dst + ".part", dst)

    tts = Kokoro(os.path.join(kdir, "kokoro-v1.0.onnx"), os.path.join(kdir, "voices-v1.0.bin"))
    whisper = WhisperModel("small", device="cpu", compute_type="int8")

    os.makedirs(vdir, exist_ok=True)
    sr_out = 24000
    pause_s = 0.14
    pause_samples = np.zeros(int(sr_out * pause_s), dtype=np.float32)
    tail_samples = np.zeros(int(sr_out * 0.55), dtype=np.float32)

    all_audio = []
    lines = []
    t = 0.0

    for idx, beat in enumerate(story["beats"]):
        text = beat["line"]
        samples, sr = tts.create(text, voice="am_adam", speed=1.12, lang="en-us")
        samples = np.asarray(samples, dtype=np.float32)
        if sr != sr_out:
            ratio = sr_out / sr
            samples = np.interp(
                np.linspace(0, len(samples) - 1, int(len(samples) * ratio)),
                np.arange(len(samples)),
                samples,
            ).astype(np.float32)

        # Trim leading/trailing near-silence while keeping 0.03s/0.06s breath
        nz = np.where(np.abs(samples) > 0.008)[0]
        if len(nz):
            s0 = max(0, int(nz[0]) - int(0.03 * sr_out))
            s1 = min(len(samples), int(nz[-1]) + int(0.06 * sr_out))
            samples = samples[s0:s1]

        dur = len(samples) / sr_out
        # Whisper 16k audio for exact word timestamps on this beat
        audio_16k = np.interp(
            np.linspace(0, len(samples) - 1, max(1, int(len(samples) * 16000 / sr_out))),
            np.arange(len(samples)),
            samples,
        ).astype(np.float32)
        segs, _ = whisper.transcribe(audio_16k, word_timestamps=True, vad_filter=False, language="en")
        w_list = [
            {"word": w.word.strip(), "start": round(t + float(w.start), 3), "end": round(t + float(w.end), 3)}
            for seg in segs for w in seg.words if w.word.strip()
        ]
        if not w_list:
            # Proportional fallback
            toks = text.split()
            step = dur / max(1, len(toks))
            w_list = [
                {"word": tk, "start": round(t + k * step, 3), "end": round(t + (k + 1) * step, 3)}
                for k, tk in enumerate(toks)
            ]

        lines.append({
            "index": idx,
            "text": text,
            "start": round(t, 3),
            "end": round(t + dur, 3),
            "words": w_list,
        })
        all_audio.append(samples)
        t += dur
        if idx < len(story["beats"]) - 1:
            all_audio.append(pause_samples)
            t += pause_s

    all_audio.append(tail_samples)
    t += 0.55

    full_audio = np.concatenate(all_audio)
    wav_full = os.path.join(vdir, "voice_full.wav")
    mp3_full = os.path.join(vdir, "voice.mp3")
    sf.write(wav_full, full_audio, sr_out)
    run_cmd(["ffmpeg", "-v", "error", "-y", "-i", wav_full, "-c:a", "libmp3lame", "-q:a", "2", mp3_full])
    os.remove(wav_full)

    save_json(os.path.join(vdir, "timing.json"), {
        "provider": "kokoro",
        "voice": "am_adam",
        "duration": round(t, 3),
        "lines": lines,
    })

    # Compute lip-sync mouth.json ([open, wide, round] per frame at 30fps)
    fps = int(story.get("fps", 30))
    hop = int(sr_out / fps)
    n_frames = int(math.ceil(len(full_audio) / hop))
    rms = np.array([
        float(np.sqrt(np.mean(full_audio[f * hop:min(len(full_audio), f * hop + int(hop * 1.5))] ** 2) + 1e-12))
        for f in range(n_frames)
    ])
    top = float(np.percentile(rms, 97)) or 1.0
    floor = float(np.percentile(rms, 30)) * 1.5
    mouth_frames = []
    jaw = 0.0
    for val in rms:
        v = max(0.0, (val - floor) / max(1e-6, top - floor))
        target = min(1.0, v ** 0.8)
        jaw += (target - jaw) * (0.7 if target > jaw else 0.45)
        if jaw > 0.06:
            mouth_frames.append([round(min(1.0, jaw * 1.25), 2), round(min(1.0, jaw * 0.75), 2), round(min(1.0, jaw * 0.25), 2)])
        else:
            mouth_frames.append([0, 0, 0])
    save_json(os.path.join(vdir, "mouth.json"), {"fps": fps, "frames": mouth_frames})
    print(f"Kokoro Adam voiced {len(lines)} beats ({t:.2f}s) -> voice/voice.mp3, timing.json, mouth.json", flush=True)
    return lines


def fit_shots_to_voice_durations(story, timing_lines):
    """Adjust shot count per beat to match plan-check.mjs exact duration bounds."""
    for idx, beat in enumerate(story["beats"]):
        if idx >= len(timing_lines):
            break
        dur = max(0.8, timing_lines[idx]["end"] - timing_lines[idx]["start"])
        most = max(1, int(math.floor(dur / 0.6)))
        want = max(1, int(round(dur / 1.1)))
        shots = beat["shots"]
        while len(shots) > most and len(shots) > 1:
            shots.pop()
        words = [re.sub(r"[^a-z0-9'’]", "", w.lower()) for w in beat["line"].split()]
        words = [w for w in words if w]
        used_on = {str(s.get("on", "")).lower() for s in shots[1:]}
        while len(shots) < min(want, most):
            cand = next((w for w in words[1:] if w not in used_on), None)
            if not cand:
                break
            used_on.add(cand)
            who = shots[-1]["who"]
            shots.append({
                "on": cand,
                "frame": "medium" if shots[-1]["frame"] != "medium" else "low",
                "who": who,
                "face": "shock" if idx == len(story["beats"]) - 1 else "talk",
                "does": f"{who[0]} reacts sharply and gestures toward the center",
            })


def main():
    if os.environ.get("CLIENT_SECRETS_JSON"):
        with open(os.path.join(BASE_DIR, "client_secrets.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["CLIENT_SECRETS_JSON"])
    if os.environ.get("TOKEN_JSON"):
        with open(os.path.join(BASE_DIR, "token.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["TOKEN_JSON"])

    used_topics = load_json(USED_PATH, [])
    node_bin = shutil.which("node") or "node"
    story_json_path = os.path.join(RS_DIR, "story.json")
    vdir = os.path.join(RS_DIR, "voice")
    out_mp4 = os.path.join(RS_DIR, "out", "video.mp4")

    try:
        gen = None
        story = None
        for attempt in range(1, 5):
            try:
                gen = generate_v38_story(used_topics)
                if not gen.get("topic") or not isinstance(gen.get("youtube"), dict):
                    raise ValueError("Missing topic or youtube metadata")
                story = sanitize_v38_story(gen.get("story"))
                words_total = sum(len(b["line"].split()) for b in story["beats"])
                if words_total < 55:
                    raise ValueError(f"Story too short ({words_total} words)")
                break
            except Exception as exc:
                print(f"Story attempt {attempt} failed: {exc}", flush=True)
                if attempt == 4:
                    raise
                time.sleep(4)

        shutil.rmtree(vdir, ignore_errors=True)
        shutil.rmtree(os.path.join(RS_DIR, "out"), ignore_errors=True)
        save_json(story_json_path, story)

        # 1. Generate Adam (Kokoro) voiceover + Whisper word timestamps + mouth.json lip-sync
        timing_lines = synthesize_kokoro_adam_beats(story, vdir)
        fit_shots_to_voice_durations(story, timing_lines)
        save_json(story_json_path, story)

        # 2. Compile scenes/story.js from story.json plan -> validate -> render full video
        run_cmd([node_bin, "plan-scene.mjs", "story", "--force"])
        run_cmd([node_bin, "render.mjs", "check"])
        run_cmd([node_bin, "render.mjs", "video"], retries=2, delay=5)

        if not os.path.exists(out_mp4):
            raise FileNotFoundError(f"Expected rendered video missing: {out_mp4}")

        # 3. Upload to YouTube scheduled for next PKT slot: 12:00 AM (19:00 UTC), 2:00 AM (21:00 UTC), or 4:00 AM (23:00 UTC)
        from upload_youtube import upload_video

        now_utc = datetime.now(timezone.utc)
        candidates = []
        for day_off in (0, 1):
            base_day = now_utc + timedelta(days=day_off)
            for utc_hr in (19, 21, 23):
                cand = base_day.replace(hour=utc_hr, minute=0, second=0, microsecond=0)
                if cand > now_utc + timedelta(minutes=15):
                    candidates.append(cand)
        pub_dt = min(candidates)
        publish_at = pub_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
        print(f"Scheduled YouTube publishAt: {publish_at} (UTC)", flush=True)

        yt = gen["youtube"]
        topic = gen["topic"]
        title = yt.get("title") or f"{topic[:55]} #Shorts"
        desc = yt.get("description") or "#Shorts #RobloxStory #InThisTown #BlockyWeird #FunnyShorts"
        tags = yt.get("tags") or ["roblox story", "in this town", "BlockyWeird", "roblox", "funny shorts"]

        vid_id = None
        for up_attempt in range(1, 4):
            try:
                vid_id = upload_video(
                    out_mp4,
                    title,
                    desc,
                    tags,
                    category_id="24",
                    privacy="private",
                    publish_at=publish_at,
                )
                break
            except Exception as exc:
                print(f"YouTube upload attempt {up_attempt} failed: {exc}", flush=True)
                if up_attempt == 3:
                    raise
                time.sleep(10 * up_attempt)

        used_topics.append(topic)
        save_json(USED_PATH, used_topics)
        notify_phone("BlockyWeird Uploaded!", f"{title}\nhttps://youtube.com/shorts/{vid_id}")
    except Exception as e:
        notify_phone("BlockyWeird Cloud Error", str(e))
        raise


if __name__ == "__main__":
    main()
