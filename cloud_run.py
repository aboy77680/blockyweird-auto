import argparse
import glob
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ITT_DIR = os.path.join(BASE_DIR, "in-this-town-3d")
STUDIO_PY = os.path.join(ITT_DIR, "scripts", "studio.py")
RENDER_MJS = os.path.join(ITT_DIR, "scripts", "render.mjs")
USED_PATH = os.path.join(BASE_DIR, "used_topics.json")
NTFY_TOPIC = "blockyweird-ammar-alerts"

VALID_SETS = {
    "suburb", "park", "downtown", "plaza", "beach", "forest", "school",
    "skyisland", "lab", "hallway", "classroom", "kitchen", "living_room",
    "bedroom", "office", "clinic", "farm", "studio",
}
SET_SPOTS = {
    "suburb": ["center", "sidewalk", "sidewalk2", "lawn", "door", "porch", "mailbox", "road", "crosswalk", "far", "left", "right"],
    "park": ["center", "path", "fountain", "bench", "bench2", "pond", "playground", "slide", "tree", "lawn", "far"],
    "downtown": ["center", "sidewalk", "door", "shop", "crosswalk", "road", "corner", "far", "bench"],
    "plaza": ["center", "front", "left", "right", "fountain", "bench", "podium", "far"],
    "beach": ["center", "sand", "shore", "water", "towel", "umbrella", "sandcastle", "rocks", "far"],
    "forest": ["center", "path", "deep", "clearing", "log", "tree"],
    "school": ["center", "yard", "steps", "door", "flag", "bus", "bench", "far"],
    "skyisland": ["center", "edge", "chest", "tree", "far"],
    "lab": ["center", "tube1", "tube2", "tube3", "console", "switch", "machine", "door"],
    "hallway": ["center", "locker", "locker2", "far", "door", "end"],
    "classroom": ["desk1", "desk2", "desk3", "desk4", "teacher", "board", "center"],
    "kitchen": ["center", "counter", "fridge", "table", "stove", "door"],
    "living_room": ["sofa", "sofa2", "center", "tv", "window", "door"],
    "bedroom": ["bed", "bedside", "center", "window", "door"],
    "office": ["desk1", "desk2", "desk3", "center", "cooler", "window"],
    "clinic": ["chair", "doctor", "center", "door"],
    "farm": ["barn", "field", "center", "post", "fence"],
    "studio": ["center", "left", "right"],
}
VALID_PRESETS = {
    "hero", "kid", "sister", "girl", "boy", "bestfriend", "bully", "dad", "mom",
    "grandma", "grandpa", "teacher", "principal", "mayor", "scientist", "boss",
    "villain", "guard", "worker", "chef", "doctor", "nurse", "cop", "farmer",
    "gamer", "noob", "king", "queen", "robot", "alien", "ghost", "zombie",
    "pirate", "knight", "wizard", "astronaut",
}
VALID_EXPRS = {
    "smile", "calm", "grin", "happy", "laugh", "smirk", "surprised", "shock",
    "scared", "terrified", "sad", "cry", "sob", "angry", "furious", "determined",
    "worried", "thinking", "confused", "sleepy", "asleep", "yawn", "strain",
    "sus", "love", "dead", "wink", "nervous", "blank", "empty", "evil", "cool",
    "disgust", "proud", "embarrassed", "dizzy", "cringe", "talk", "glow", "robot",
}
VALID_ACTIONS = {
    "walk", "run", "sneak", "fly", "slide", "turn", "appear", "vanish", "hide",
    "show", "sit", "stand", "lie", "float", "wave", "point", "clap", "cheer",
    "dance", "bow", "salute", "flex", "shrug", "think", "facepalm", "armscross",
    "handsonhips", "pray", "hug", "reach", "grab", "throw", "punch", "kick",
    "hold", "type", "eat", "talk", "nod", "headshake", "look", "gasp", "flinch",
    "scared", "tremble", "shake", "panic", "cry", "laugh", "yawn", "stretch",
    "sleepy", "sleepstand", "crouch", "kneel", "climb", "swim", "jump", "spin",
    "fall", "faint", "slam",
}
VALID_PROPS = {
    "bulb", "phone", "book", "paper", "cup", "pizza", "trophy", "money", "gavel",
    "mic", "balloon", "cake", "alarm", "laptop", "sign", "box", "ball", "car",
    "chicken", "rooster", "dog", "cat", "tv", "table", "chair", "podium", "bed",
    "tree", "rock", "sword", "chest", "crystal", "portal", "potion", "key",
    "lever", "screen", "whiteboard", "flashlight", "cage", "ufo", "meteor",
    "shell", "backpack",
}
VALID_STICKERS = {
    "cross", "check", "skull", "smiley", "sad", "angry", "cool", "shocked",
    "heart", "broken", "money", "coin", "brain", "clock", "warning", "lock",
    "key", "crown", "bolt", "fire", "question", "exclaim", "eye", "ghost",
    "moon", "sun", "star", "trophy", "paper", "phone", "bomb", "gift", "house",
    "drop", "shield", "potion", "arrow", "number", "no", "pizza", "music",
    "sparkles", "target", "calendar", "chip",
}
VALID_ICONS = {
    "exclaim", "question", "interrobang", "zzz", "anger", "heart", "sweat",
    "dots", "note", "dollar", "star", "skull", "check", "cross", "fire",
    "bulb", "clap", "clock", "phone", "stop",
}
VALID_CAM_SHOTS = {"extreme", "close", "medium", "cowboy", "full", "wide", "establishing"}
VALID_CAM_ANGLES = {"eye", "low", "high", "top", "worm", "drone"}
VALID_CAM_FROMS = {"front", "front-left", "front-right", "left", "right", "behind", "behind-left", "behind-right"}
VALID_CAM_MOVES = {
    "push", "pull", "static", "zoom-in", "zoom-out", "crane-up", "crane-down",
    "rise", "track-left", "track-right", "orbit-left", "orbit-right", "follow", "handheld",
}
VALID_MOODS = {"day", "golden", "sunset", "overcast", "storm", "night", "dark"}
VALID_MUSIC = {"mystery", "tension", "chase", "sad", "happy", "funny", "epic", "spooky", "wonder", "calm"}
VALID_TRANS = {"cut", "whip", "zoom", "flash", "glitch", "fade"}

RECURRING_CAST = {
    "leo": {"preset": "hero"},
    "mia": {"preset": "sister", "hairColor": "#2a1a0e"},
    "mom": {"preset": "mom"},
    "dad": {"preset": "dad"},
    "principal": {"preset": "principal"},
    "bully": {"preset": "bully"},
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
        print(f"Notification warning: {e}", flush=True)


def run_cmd(cmd, cwd=BASE_DIR, retries=1, delay=5):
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


def _extract_json_text(raw):
    text = re.sub(r"<think>.*?</think>", "", str(raw or ""), flags=re.S).strip()
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.I).strip()
    try:
        return json.loads(text)
    except Exception:
        m = re.search(r"\{.*\}", text, flags=re.S)
        if m:
            return json.loads(m.group(0))
        raise


def _get_groq_models(groq_key):
    preferred = [
        "qwen/qwen3.8-27b",
        "qwen/qwen3-32b",
        "llama-3.3-70b-versatile",
        "meta-llama/llama-4-maverick-17b-128e-instruct",
        "meta-llama/llama-4-scout-17b-16e-instruct",
        "openai/gpt-oss-120b",
        "openai/gpt-oss-20b",
    ]
    skip_sub = ("whisper", "guard", "safeguard", "orpheus", "tts", "embed", "allam")
    try:
        req = urllib.request.Request(
            "https://api.groq.com/openai/v1/models",
            headers={"Authorization": f"Bearer {groq_key}", "User-Agent": "Mozilla/5.0"},
            method="GET",
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        live = [
            m["id"] for m in (data.get("data") or [])
            if isinstance(m, dict) and m.get("id") and not any(s in m["id"].lower() for s in skip_sub)
        ]
        if live:
            ordered = [m for m in preferred if m in live] + [m for m in live if m not in preferred]
            return ordered[:6]
    except Exception as e:
        print(f"Groq /models lookup warning: {e}", flush=True)
    return ["qwen/qwen3.8-27b", "openai/gpt-oss-120b", "openai/gpt-oss-20b"]


def _call_llm_json(prompt, temperature=0.85, max_tokens=2200):
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    groq_key = os.environ.get("GROQ_API_KEY", "").strip()
    if not api_key and not groq_key:
        raise RuntimeError("Missing GEMINI_API_KEY or GROQ_API_KEY env var")

    last_err = None
    if api_key:
        for m in ("gemini-2.5-pro", "gemini-2.5-flash", "gemini-2.0-flash"):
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
                parsed = _extract_json_text(raw)
                print(f"LLM JSON via Gemini model: {m}", flush=True)
                return parsed
            except Exception as e:
                print(f"Gemini model {m} failed: {e}", flush=True)
                last_err = RuntimeError(f"Gemini model {m} failed: {e}")

    if groq_key:
        for gm in _get_groq_models(groq_key):
            use_json_mode = True
            rate_retries = 0
            while True:
                payload = {
                    "model": gm,
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": temperature,
                    "max_tokens": max_tokens,
                }
                if use_json_mode:
                    payload["response_format"] = {"type": "json_object"}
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
                    parsed = _extract_json_text(raw)
                    print(f"LLM JSON via Groq model: {gm}", flush=True)
                    return parsed
                except urllib.error.HTTPError as e:
                    err_body = ""
                    try:
                        err_body = e.read().decode("utf-8", errors="ignore")[:300]
                    except Exception:
                        pass
                    print(f"Groq model {gm} HTTP {e.code} failed: {err_body or e}", flush=True)
                    last_err = RuntimeError(f"Groq model {gm} HTTP {e.code}: {err_body or e}")
                    if e.code == 429 and rate_retries < 2:
                        m_wait = re.search(r"try again in ([\d.]+)s", err_body)
                        wait_s = min(62.0, (float(m_wait.group(1)) if m_wait else 20.0) + 1.5)
                        print(f"Groq TPM cooldown: waiting {wait_s:.1f}s before retrying {gm}...", flush=True)
                        time.sleep(wait_s)
                        rate_retries += 1
                        continue
                    if e.code == 400 and "json_validate_failed" in err_body and use_json_mode:
                        use_json_mode = False
                        continue
                    break
                except Exception as e:
                    print(f"Groq model {gm} failed: {e}", flush=True)
                    last_err = RuntimeError(f"Groq model {gm} failed: {e}")
                    break

    raise last_err


def generate_itt_script(used_topics, run_mode="short"):
    """Stage 1: Write a gripping 7-act In-This-Town storytime script with emphasis marks."""
    is_film = (run_mode == "film")
    used_list = "\n".join(f"- {t}" for t in used_topics[-25:])
    target_words = "340-430" if is_film else "175-215"
    target_len = "2.5-3.5 min 16:9 movie" if is_film else "60-72s vertical Short"
    yt_rule = (
        'No "#Shorts" anywhere. Title like: "The Town Where Birthdays Disappeared | Roblox 3D Movie".'
        if is_film
        else 'Title with 1 emoji + "#Shorts", e.g.: "In This Town, Lying Turns You Invisible 😳 #Shorts".'
    )

    prompt = f"""You write viral first-person "In this town / In this world" 3D Roblox storytime scripts ({target_len}, {target_words} words TOTAL).

DO NOT REPEAT THESE USED TOPICS:
{used_list}

7-ACT STORY STRUCTURE (high retention, zero AI slop):
1. HOOK (0-5%): First sentence MUST start with "In this town," or "In this world," stating a gripping rule. Sentence 2 states the immediate stakes/danger.
2. WORLD-BUILDING (5-20%): 2-3 concrete, visual details of how people live with the rule ("So at my school...").
3. NARRATOR + ANCHOR + PLANTED CLUE (20-30%): Who `leo` (the narrator "I") is, someone they care about (`mia`, `mom`, `dad`), and a small planted physical object (`clock`, `phone`, `key`, `crystal`, `paper`, `toy`).
4. INCITING INCIDENT (30-40%): "But one day..." the rule catches someone close. Include short quoted dialogue (`"..."`, <= 10 words).
5. DISCOVERY & ESCALATION (40-70%): Sneak into a new place (`lab`, `school`, `hallway`, `downtown`, `forest`, `office`), uncover who is behind the rule, stakes double.
6. LOOPHOLE CLIMAX (70-90%): The planted detail flips the rule or outsmarts the villain in a clever payoff ("Boom." / "Click." / "Silence.").
7. CALLBACK ENDING (90-100%): Warm or twisty final image mirroring the opening scene.

STYLE & ENGINE RULES:
- Short sentences (4-12 words each). Concrete filmable nouns ONLY. Write numbers as words ("five", "thirty").
- Straight ASCII quotes `"..."` only; NO Unicode em-dashes or non-breaking hyphens (use plain spaces).
- Emphasis marks inside `script_marked`: `*word*` for yellow highlight (key rule/numbers), `**word**` for red alert (danger words). About 1 mark every 2 sentences, max 1 mark per phrase.
- Cast names: start with `"leo"` (narrator "I"), plus 2-5 from `mia`, `mom`, `dad`, `principal`, `bully`, or preset names from: {', '.join(sorted(VALID_PRESETS))}.
- Sets we can film in: {', '.join(sorted(VALID_SETS))}.
- {yt_rule}

Return ONLY valid JSON:
{{
  "topic": "Short 5-7 word premise",
  "slug": "short_slug",
  "title": "Clean Short Title",
  "script_marked": "In this town, *laughing* is **illegal**.\nOne giggle, and guards lock you away.\n...",
  "cast": {{
    "leo": {{"preset": "hero"}},
    "mia": {{"preset": "sister"}}
  }},
  "youtube": {{
    "title": "...",
    "description": "...",
    "tags": ["in this town", "roblox story", "roblox animation"]
  }}
}}"""

    res = _call_llm_json(prompt, temperature=0.88, max_tokens=2200)
    raw_txt = str(res.get("script_marked") or "").strip()
    raw_txt = raw_txt.replace("\u2018", "'").replace("\u2019", "'").replace("\u201c", '"').replace("\u201d", '"')
    raw_txt = re.sub(r"[\u2010-\u2015\u2212-]+", " ", raw_txt)
    clean_words = len(re.sub(r"\*", "", raw_txt).split())
    min_w = 240 if is_film else 120
    if clean_words < min_w:
        raise ValueError(f"Stage 1 script too short ({clean_words} < {min_w} words)")
    res["script_marked"] = raw_txt
    return res


def synthesize_vo_mp3(vo_text, mp3_path):
    """Synthesize natural human-paced Kokoro am_adam narration to audio/vo.mp3."""
    import numpy as np
    import soundfile as sf
    from kokoro_onnx import Kokoro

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
    sr_out = 24000
    pause_samples = np.zeros(int(sr_out * 0.20), dtype=np.float32)
    tail_samples = np.zeros(int(sr_out * 0.45), dtype=np.float32)

    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+|\n+", vo_text) if s.strip()]
    all_audio = []
    for i, sent in enumerate(sentences):
        samples, sr = tts.create(sent, voice="am_adam", speed=1.04, lang="en-us")
        samples = np.asarray(samples, dtype=np.float32)
        if sr != sr_out:
            ratio = sr_out / sr
            samples = np.interp(
                np.linspace(0, len(samples) - 1, int(len(samples) * ratio)),
                np.arange(len(samples)),
                samples,
            ).astype(np.float32)
        nz = np.where(np.abs(samples) > 0.008)[0]
        if len(nz):
            samples = samples[max(0, int(nz[0]) - int(0.03 * sr_out)):min(len(samples), int(nz[-1]) + int(0.06 * sr_out))]
        all_audio.append(samples)
        if i < len(sentences) - 1:
            all_audio.append(pause_samples)
    all_audio.append(tail_samples)

    full = np.concatenate(all_audio)
    wav_tmp = mp3_path + ".wav"
    os.makedirs(os.path.dirname(mp3_path), exist_ok=True)
    sf.write(wav_tmp, full, sr_out)
    run_cmd(["ffmpeg", "-v", "error", "-y", "-i", wav_tmp, "-c:a", "libmp3lame", "-q:a", "2", mp3_path])
    os.remove(wav_tmp)


def direct_itt_shots(stage1, chunks_data):
    """Stage 2: Direct deterministic In-This-Town 3D shots over aligned chunks in small batches."""
    chunks = chunks_data["chunks"]
    cast_names = list((stage1.get("cast") or {"leo": {"preset": "hero"}}).keys())
    chunk_rows = [
        {"i": c.get("i", idx), "len": round(c["end"] - c["start"], 2), "t": c["text"]}
        for idx, c in enumerate(chunks)
    ]

    batch_size = 20
    raw_shots = []
    music_cues = []
    for start_i in range(0, len(chunk_rows), batch_size):
        if start_i > 0:
            time.sleep(3)
        batch = chunk_rows[start_i:start_i + batch_size]
        c0, c1 = batch[0]["i"], batch[-1]["i"]
        prompt = f"""You are the 3D Storyboard Director for `in-this-town-3d`.
Map chunks {c0}..{c1} (inclusive, NO gaps or overlaps!) into visual shots (1-2 chunks per shot, <= 2.8s each).

CAST: {json.dumps(cast_names)}
SETS & SPOTS: {', '.join(f"{k}({','.join(v[:5])})" for k, v in sorted(SET_SPOTS.items()))}
EXPRESSIONS: {', '.join(sorted(VALID_EXPRS))}
ACTIONS: {', '.join(sorted(VALID_ACTIONS))}
PROPS: {', '.join(sorted(VALID_PROPS))}
STICKERS: {', '.join(sorted(VALID_STICKERS))}
CAMERA shots/angles/from/moves: {sorted(VALID_CAM_SHOTS)} / {sorted(VALID_CAM_ANGLES)} / {sorted(VALID_CAM_FROMS)} / {sorted(VALID_CAM_MOVES)}
MOODS / MUSIC: {sorted(VALID_MOODS)} / {sorted(VALID_MUSIC)}

CHUNKS ({c0}..{c1}):
{json.dumps(batch, separators=(",", ":"), ensure_ascii=False)}

RULES:
- Every chunk {c0}..{c1} covered in order: `"c": [first_i, last_i]`.
- Vary camera size (`wide` -> `full` -> `medium` -> `close`) and `from` every cut! Use `move: "push"|"orbit-left"|"crane-up"|"track-right"|"handheld"`.
- `"talk": true` on the cast member speaking a quoted line!
- Add `"fx": [{{"sticker": "<name>", "slam": true}}]` or `"pop"` on key rule/climax shots (about 1 every 4 shots).

Return ONLY valid JSON:
{{
  "music": [{{"at": "c{c0}", "mood": "mystery"}}],
  "shots": [
    {{
      "c": [{c0}, {min(c0 + 1, c1)}],
      "set": "suburb",
      "mood": "day",
      "cast": {{
        "{cast_names[0]}": {{"spot": "sidewalk", "face": "front", "expr": "shock", "do": [{{"do": "gasp", "at": "start"}}]}}
      }},
      "camera": {{"on": "{cast_names[0]}", "shot": "wide", "angle": "low", "from": "front", "move": "push"}},
      "fx": [{{"sticker": "warning", "slam": true, "at": "start"}}]
    }}
  ]
}}"""
        res = _call_llm_json(prompt, temperature=0.65, max_tokens=2000)
        raw_shots.extend(res.get("shots") or [])
        if start_i == 0 and isinstance(res.get("music"), list):
            music_cues = res["music"]

    return {"music": music_cues, "shots": raw_shots}


def sanitize_itt_story(stage1, raw_dir, chunks_data, run_mode="short"):
    """Enforce zero-warning continuous chunk coverage, valid sets/spots/actions/cameras for In-This-Town 3D."""
    is_film = (run_mode == "film")
    chunks = chunks_data["chunks"]
    n_chunks = len(chunks)

    # 1. Build clean cast dict
    cast_spec = {}
    for nm, spec in (stage1.get("cast") or {}).items():
        clean_nm = re.sub(r"[^a-z0-9_]", "", str(nm).lower()) or "leo"
        if clean_nm in RECURRING_CAST:
            cast_spec[clean_nm] = dict(RECURRING_CAST[clean_nm])
        elif isinstance(spec, dict):
            preset = spec.get("preset") if spec.get("preset") in VALID_PRESETS else "kid"
            cast_spec[clean_nm] = {"preset": preset}
        else:
            cast_spec[clean_nm] = {"preset": "kid"}
    if "leo" not in cast_spec:
        cast_spec = {"leo": {"preset": "hero"}, **cast_spec}
    cast_names = list(cast_spec.keys())

    # 2. Index raw shots by start chunk and normalize contiguous 0..n_chunks-1 coverage with <= 3.0s duration
    raw_by_c0 = {}
    for rs in raw_dir.get("shots") or []:
        if not isinstance(rs, dict):
            continue
        c = rs.get("c")
        if isinstance(c, int):
            c0 = c
        elif isinstance(c, list) and len(c) >= 1 and isinstance(c[0], int):
            c0 = c[0]
        else:
            continue
        if 0 <= c0 < n_chunks and c0 not in raw_by_c0:
            raw_by_c0[c0] = rs

    def sanitize_one_shot(rs, c0, c1, idx):
        st_name = rs.get("set") if rs.get("set") in VALID_SETS else "suburb"
        valid_spots = SET_SPOTS[st_name]
        mood = rs.get("mood") if rs.get("mood") in VALID_MOODS else "day"

        raw_cast = rs.get("cast") if isinstance(rs.get("cast"), dict) else {}
        shot_cast = {}
        for k_i, (nm, cd) in enumerate(raw_cast.items()):
            cn = re.sub(r"[^a-z0-9_]", "", str(nm).lower())
            if cn not in cast_spec or not isinstance(cd, dict):
                continue
            entry = {}
            sp = cd.get("spot")
            entry["spot"] = sp if sp in valid_spots else valid_spots[k_i % len(valid_spots)]
            fc = cd.get("face")
            entry["face"] = fc if (fc in {"front", "back", "left", "right"} or fc in cast_spec) else "front"
            ex = cd.get("expr")
            entry["expr"] = ex if ex in VALID_EXPRS else ("shock" if idx == 0 else "calm")
            if cd.get("talk") is True:
                entry["talk"] = True
            if isinstance(cd.get("hold"), str) and cd["hold"] in VALID_PROPS:
                entry["hold"] = cd["hold"]
            if isinstance(cd.get("do"), list):
                dos = []
                for d in cd["do"]:
                    if not isinstance(d, dict):
                        continue
                    if d.get("do") in VALID_ACTIONS:
                        act_obj = {"do": d["do"], "at": "start"}
                        if isinstance(d.get("dur"), (int, float)) and 0.2 <= float(d["dur"]) <= 3.0:
                            act_obj["dur"] = round(float(d["dur"]), 2)
                        if d.get("to") in valid_spots or d.get("to") in cast_spec:
                            act_obj["to"] = d["to"]
                        dos.append(act_obj)
                    elif d.get("expr") in VALID_EXPRS:
                        dos.append({"expr": d["expr"], "at": "mid"})
                if dos:
                    entry["do"] = dos
            shot_cast[cn] = entry

        if not shot_cast:
            main_nm = cast_names[0]
            shot_cast[main_nm] = {
                "spot": valid_spots[0],
                "face": "front",
                "expr": "shock" if idx == 0 else "determined",
                "do": [{"do": "point" if idx % 2 else "talk", "at": "start", "dur": 1.0}],
            }
        shot_actors = list(shot_cast.keys())

        cam_cycle_shot = ["wide", "medium", "full", "close"]
        cam_cycle_from = ["front", "front-left", "front-right", "left", "right"]
        cam_cycle_move = ["push", "orbit-left", "crane-up", "track-right", "pull"]
        rc = rs.get("camera") if isinstance(rs.get("camera"), dict) else {}
        cam = {
            "on": rc.get("on") if rc.get("on") in shot_actors else shot_actors[0],
            "shot": rc.get("shot") if rc.get("shot") in VALID_CAM_SHOTS else cam_cycle_shot[idx % len(cam_cycle_shot)],
            "angle": rc.get("angle") if rc.get("angle") in VALID_CAM_ANGLES else ("low" if idx == 0 else "eye"),
            "from": rc.get("from") if rc.get("from") in VALID_CAM_FROMS else cam_cycle_from[idx % len(cam_cycle_from)],
            "move": rc.get("move") if rc.get("move") in VALID_CAM_MOVES else cam_cycle_move[idx % len(cam_cycle_move)],
        }

        fx_list = []
        for fx in (rs.get("fx") if isinstance(rs.get("fx"), list) else []):
            if not isinstance(fx, dict):
                continue
            if fx.get("sticker") in VALID_STICKERS:
                item = {"sticker": fx["sticker"], "at": "start", "size": 0.36}
                if fx.get("slam"):
                    item["slam"] = True
                fx_list.append(item)
            elif fx.get("pop"):
                fx_list.append({"pop": str(fx["pop"])[:28], "at": "start", "color": "#ffd21f"})
            elif fx.get("icon") in VALID_ICONS:
                fx_list.append({"icon": fx["icon"], "on": fx.get("on") if fx.get("on") in shot_actors else shot_actors[0], "at": "start"})
            elif fx.get("punch"):
                fx_list.append({"punch": 0.14, "at": "start"})

        sh = {"c": [c0, c1], "set": st_name, "mood": mood, "cast": shot_cast, "camera": cam}
        if fx_list:
            sh["fx"] = fx_list
        tr = rs.get("in")
        if tr in VALID_TRANS:
            sh["in"] = tr
        return sh

    shots = []
    cur = 0
    while cur < n_chunks:
        rs = raw_by_c0.get(cur, {})
        raw_c = rs.get("c")
        want_c1 = raw_c[1] if isinstance(raw_c, list) and len(raw_c) >= 2 and isinstance(raw_c[1], int) else (cur + 1)
        c1 = max(cur, min(n_chunks - 1, want_c1, cur + 2))
        while c1 > cur:
            end_t = chunks[c1 + 1]["start"] if c1 + 1 < n_chunks else (chunks[c1]["end"] + 1.0)
            if (end_t - chunks[cur]["start"]) <= 2.8:
                break
            c1 -= 1
        shots.append(sanitize_one_shot(rs, cur, c1, len(shots)))
        cur = c1 + 1

    if shots:
        if not shots[0].get("fx"):
            shots[0]["fx"] = [{"sticker": "warning", "slam": True, "at": "start", "size": 0.38}]
        shots[-1]["out"] = "fade"

    # 3. Music cues
    music = []
    for mc in (raw_dir.get("music") or []):
        if isinstance(mc, dict) and mc.get("mood") in VALID_MUSIC:
            at_val = str(mc.get("at") or "c0")
            if re.match(r"^c\d+$", at_val) and int(at_val[1:]) < n_chunks:
                music.append({"at": at_val, "mood": mc["mood"]})
    if not music or music[0]["at"] != "c0":
        music.insert(0, {"at": "c0", "mood": "mystery"})

    return {
        "title": str(stage1.get("title") or stage1.get("topic") or "In This Town").strip(),
        "fps": 24 if is_film else 30,
        "width": 1280 if is_film else 720,
        "height": 720 if is_film else 1280,
        "seed": 7,
        "tail": 1.0,
        "style": {
            "caption": {"preset": "bold"},
            "faceStyle": "classic",
            "head": "classic",
            "dof": 1,
            "saturate": 1.25,
            "contrast": 1.08,
            "vignette": 0.25,
            "drift": 1,
        },
        "cast": cast_spec,
        "music": music,
        "shots": shots,
    }


def main():
    parser = argparse.ArgumentParser(description="BlockyWeird In-This-Town 3D Pipeline")
    parser.add_argument("--mode", choices=["short", "film"], default=os.environ.get("RUN_MODE", "short"))
    args = parser.parse_args()
    run_mode = args.mode
    is_film = (run_mode == "film")
    print(f"=== BlockyWeird In-This-Town 3D Mode: {run_mode.upper()} ===", flush=True)

    if os.environ.get("CLIENT_SECRETS_JSON"):
        with open(os.path.join(BASE_DIR, "client_secrets.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["CLIENT_SECRETS_JSON"])
    if os.environ.get("TOKEN_JSON"):
        with open(os.path.join(BASE_DIR, "token.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["TOKEN_JSON"])

    used_topics = load_json(USED_PATH, [])
    node_bin = shutil.which("node") or "node"
    py_bin = sys.executable

    try:
        stage1 = None
        for attempt in range(1, 5):
            try:
                stage1 = generate_itt_script(used_topics, run_mode=run_mode)
                if not stage1.get("topic") or not isinstance(stage1.get("youtube"), dict):
                    raise ValueError("Missing topic or youtube metadata")
                break
            except Exception as exc:
                print(f"Stage 1 script attempt {attempt} failed: {exc}", flush=True)
                if attempt == 4:
                    raise
                time.sleep(4)

        slug = re.sub(r"[^a-z0-9_-]", "", str(stage1.get("slug") or "town_story").lower()) or "town_story"
        proj_dir = os.path.join(BASE_DIR, "projects", slug)
        shutil.rmtree(proj_dir, ignore_errors=True)
        run_cmd([py_bin, STUDIO_PY, "init", proj_dir])

        with open(os.path.join(proj_dir, "script.txt"), "w", encoding="utf-8") as f:
            f.write(stage1["script_marked"])
        run_cmd([py_bin, STUDIO_PY, "script", proj_dir])

        vo_script = open(os.path.join(proj_dir, "build", "vo_script.txt"), encoding="utf-8").read()
        vo_mp3 = os.path.join(proj_dir, "audio", "vo.mp3")
        synthesize_vo_mp3(vo_script, vo_mp3)

        run_cmd([py_bin, STUDIO_PY, "align", proj_dir, "--model", "base.en"])
        chunks_data = load_json(os.path.join(proj_dir, "build", "chunks.json"))
        if not chunks_data or not chunks_data.get("chunks"):
            raise RuntimeError("studio.py align produced no chunks")

        raw_dir = None
        for d_attempt in range(1, 4):
            try:
                raw_dir = direct_itt_shots(stage1, chunks_data)
                break
            except Exception as exc:
                print(f"Stage 2 directing attempt {d_attempt} failed: {exc}", flush=True)
                if d_attempt == 3:
                    raise
                time.sleep(4)

        story = sanitize_itt_story(stage1, raw_dir, chunks_data, run_mode=run_mode)
        save_json(os.path.join(proj_dir, "story.json"), story)

        run_cmd([node_bin, RENDER_MJS, "check", proj_dir])
        workers = "3" if is_film else "4"
        run_cmd([node_bin, RENDER_MJS, "frames", proj_dir, "--workers", workers], retries=2, delay=5)
        run_cmd([py_bin, STUDIO_PY, "mix", proj_dir])
        run_cmd([py_bin, STUDIO_PY, "encode", proj_dir])

        mp4s = glob.glob(os.path.join(proj_dir, "out", "*.mp4"))
        if not mp4s:
            raise FileNotFoundError(f"Expected rendered MP4 missing in {os.path.join(proj_dir, 'out')}")
        out_mp4 = mp4s[0]

        from upload_youtube import upload_video

        now_utc = datetime.now(timezone.utc)
        target_hours = (17,) if is_film else (19, 21, 23)
        candidates = []
        for day_off in (0, 1):
            base_day = now_utc + timedelta(days=day_off)
            for utc_hr in target_hours:
                cand = base_day.replace(hour=utc_hr, minute=0, second=0, microsecond=0)
                if cand > now_utc + timedelta(minutes=15):
                    candidates.append(cand)
        publish_at = min(candidates).strftime("%Y-%m-%dT%H:%M:%SZ")
        print(f"Scheduled YouTube publishAt: {publish_at} (UTC)", flush=True)

        yt = stage1["youtube"]
        topic = stage1["topic"]
        if is_film:
            title = str(yt.get("title") or f"{topic[:60]} | Roblox 3D Animated Film").replace("#Shorts", "").strip()
            desc = str(yt.get("description") or f"{topic}\n\n#RobloxMovie #RobloxAnimation #InThisTown").replace("#Shorts", "").strip()
            tags = yt.get("tags") or ["roblox movie", "roblox animation", "in this town", "roblox story"]
            cat_id = "1"
        else:
            title = yt.get("title") or f"{topic[:55]} #Shorts"
            desc = yt.get("description") or "#Shorts #InThisTown #RobloxStory #RobloxAnimation"
            tags = yt.get("tags") or ["in this town", "roblox story", "roblox animation", "shorts"]
            cat_id = "24"

        vid_id = None
        for up_attempt in range(1, 4):
            try:
                vid_id = upload_video(
                    out_mp4,
                    title,
                    desc,
                    tags,
                    category_id=cat_id,
                    privacy="private",
                    publish_at=publish_at,
                )
                break
            except Exception as exc:
                print(f"YouTube upload attempt {up_attempt} failed: {exc}", flush=True)
                if up_attempt == 3:
                    raise
                time.sleep(10 * up_attempt)

        used_topics.append(f"[FILM] {topic}" if is_film else topic)
        save_json(USED_PATH, used_topics)
        vid_url = f"https://youtu.be/{vid_id}" if is_film else f"https://youtube.com/shorts/{vid_id}"
        notify_phone("BlockyWeird Film Uploaded!" if is_film else "BlockyWeird Uploaded!", f"{title}\n{vid_url}")
    except Exception as e:
        notify_phone("BlockyWeird Cloud Error", str(e))
        raise


if __name__ == "__main__":
    main()
