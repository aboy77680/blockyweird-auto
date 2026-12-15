import argparse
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
SKILL_DIR = os.path.join(BASE_DIR, "blocky_skill")
PROJ_DIR = os.path.join(BASE_DIR, "blocky_work")
USED_PATH = os.path.join(BASE_DIR, "used_topics.json")
NTFY_TOPIC = "blockyweird-ammar-alerts"

SET_SPOTS = {
    "plaza": ["center", "front", "left", "right", "fountain", "bench", "podium", "far"],
    "street": ["sidewalk", "center", "road", "left", "right", "door", "crosswalk"],
    "living_room": ["sofa", "sofa2", "center", "tv", "window", "door"],
    "bedroom": ["bed", "bedside", "center", "window", "door"],
    "classroom": ["desk1", "desk2", "desk3", "desk4", "desk5", "desk6", "teacher", "board", "center"],
    "office": ["desk1", "desk2", "desk3", "desk4", "desk5", "desk6", "center", "cooler", "window"],
    "farm": ["barn", "field", "center", "post", "fence"],
    "clinic": ["chair", "doctor", "center", "door"],
    "studio": ["center", "left", "right"],
}
VALID_SETS = set(SET_SPOTS.keys())
VALID_PRESETS = {
    "kid", "girl", "boy", "dad", "mom", "grandma", "grandpa", "teacher", "mayor",
    "boss", "worker", "chef", "doctor", "dentist", "cop", "farmer", "gamer",
    "noob", "king", "robot", "villain",
}
VALID_EXPRS = {
    "smile", "grin", "happy", "laugh", "smirk", "surprised", "shock", "scared",
    "sad", "cry", "angry", "furious", "sleepy", "asleep", "yawn", "strain",
    "sus", "love", "dead", "wink", "nervous", "blank", "evil", "cool",
    "disgust", "proud", "dizzy", "cringe", "talk",
}
VALID_ACTIONS = {
    "walk", "run", "sneak", "slide", "turn", "sit", "stand", "lie", "float",
    "appear", "vanish", "show", "hide", "clap", "wave", "point", "cheer",
    "jump", "dance", "bow", "slam", "facepalm", "shrug", "think", "salute",
    "flex", "hug", "kneel", "yawn", "stretch", "tremble", "shake", "scared",
    "cry", "laugh", "nod", "headshake", "look", "talk", "hold", "fall",
    "faint", "spin", "panic", "type", "eat", "sleepstand",
}
VALID_SHOTS = {"extreme", "close", "medium", "cowboy", "full", "wide", "establishing"}
VALID_ANGLES = {"eye", "low", "high", "top", "worm"}
VALID_FROMS = {"front", "front-left", "front-right", "left", "right", "behind", "behind-left", "behind-right"}
VALID_MOVES = {
    "push", "pull", "static", "zoom-in", "zoom-out", "crane-up", "crane-down",
    "track-left", "track-right", "orbit-left", "orbit-right", "handheld",
}
VALID_MOODS = {"day", "sunset", "night"}
VALID_PROPS = {
    "bulb", "phone", "book", "paper", "cup", "pizza", "trophy", "money", "gavel",
    "mic", "balloon", "cake", "alarm", "laptop", "sign", "box", "ball", "car",
    "chicken", "rooster", "dog", "cat", "tv", "table", "chair", "podium",
    "bed", "tree", "rock", "sword",
}
VALID_INS = {"cut", "flash", "fade", "zoom", "whip", "glitch"}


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


def run_cmd(cmd, cwd=SKILL_DIR, env=None, retries=1, delay=5):
    merged_env = os.environ.copy()
    if env:
        merged_env.update(env)
    for attempt in range(1, retries + 1):
        print(">>", " ".join(cmd), flush=True)
        res = subprocess.run(cmd, cwd=cwd, env=merged_env)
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
    return ["qwen/qwen3.8-27b", "llama-3.3-70b-versatile", "openai/gpt-oss-120b"]


def _call_llm_json(prompt, temperature=0.82, max_tokens=4096):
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
                    with urllib.request.urlopen(req, timeout=90) as resp:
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


def generate_blocky_story(used_topics, run_mode="short"):
    """Generate a complete blocky-shorts story.json storyboard + YouTube metadata."""
    is_film = (run_mode == "film")
    used_list = "\n".join(f"- {t}" for t in used_topics[-25:])
    shot_target = "24-30" if is_film else "12-16"
    yt_hint = (
        'Title like "In This Town, One Sneeze Broke Reality | Roblox 3D Movie" (NO #Shorts).'
        if is_film
        else 'Title with 1 emoji + "#Shorts", e.g. "In This Town, Never Yawn In Class 😳 #Shorts".'
    )

    prompt = f"""You create viral "In This Town" 3D blocky comedy animations for the `blocky-shorts` engine (exactly like Clap Town).

DO NOT REPEAT THESE USED TOPICS:
{used_list}

ENGINE VOCABULARY (use ONLY exact names):
- Sets & spots:
  * `plaza`: center, front, left, right, fountain, bench, podium, far
  * `street`: sidewalk, center, road, left, right, door, crosswalk
  * `living_room`: sofa, sofa2, center, tv, window, door
  * `bedroom`: bed, bedside, center, window, door
  * `classroom`: desk1..desk6, teacher, board, center
  * `office`: desk1..desk6, center, cooler, window
  * `farm`: barn, field, center, post, fence
  * `clinic`: chair, doctor, center, door
- Cast presets: `kid`, `girl`, `boy`, `dad`, `mom`, `teacher`, `mayor`, `boss`, `worker`, `chef`, `doctor`, `cop`, `farmer`, `gamer`, `noob`, `king`, `robot`, `villain`
- Expressions: `smile`, `grin`, `happy`, `laugh`, `smirk`, `surprised`, `shock`, `scared`, `sad`, `cry`, `angry`, `furious`, `sleepy`, `yawn`, `strain`, `sus`, `nervous`, `blank`, `evil`, `cool`, `proud`, `dizzy`
- Actions: `walk`, `run`, `clap`, `wave`, `point`, `cheer`, `jump`, `dance`, `bow`, `slam`, `facepalm`, `shrug`, `think`, `salute`, `flex`, `yawn`, `tremble`, `scared`, `cry`, `laugh`, `nod`, `headshake`, `talk`, `fall`, `faint`, `spin`, `panic`, `type`, `eat`
- Camera:
  * `shot`: `extreme`, `close`, `medium`, `cowboy`, `full`, `wide`
  * `angle`: `eye`, `low`, `high`
  * `from`: `front`, `front-left`, `front-right`, `left`, `right`
  * `move`: `push`, `pull`, `crane-up`, `track-left`, `track-right`, `orbit-left`, `orbit-right`
  * Ending shot can include `"crash": {{"at": 0.2, "dur": 0.35, "shot": "close"}}`
- FX (put 1-2 per big beat):
  * `{{"punch": 0.18}}`, `{{"shake": 0.1, "dur": 0.25}}`, `{{"bulb": "hero"}}`, `{{"glint": "hero"}}`, `{{"sparkle": "hero"}}`, `{{"stamp": "BANNED!"}}`, `{{"sign": {{"text": "NO\\nYAWNING", "slash": true}}, "until": "end"}}`, `{{"icon": "!", "on": "hero"}}`

STORY RULES:
1. Hook (Shot 1-2): "In this town, when you <everyday action>, <absurd physical rule happens>." Show it immediately!
2. Rule of Three (Middle shots): Hero exploits the rule across DIFFERENT sets (`classroom`, `office`, `living_room`, `street`, `farm`, `clinic`)!
3. Escalation: Authority (`mayor`/`teacher`/`boss`/`cop`) bans it with a `sign` or `stamp`, chaos erupts!
4. Ironic Twist (Final 2 shots): Deadpan callback + `crash` zoom into a funny face + `glint`!
5. Generate {shot_target} shots. Each shot has 2-3 short lines (1-3 words per line, wrap the key word in `*word*`).
6. Use straight ASCII quotes/apostrophes only. Write numbers as words.
7. {yt_hint}

Return ONLY valid JSON:
{{
  "title": "Short 3-5 word title",
  "logline": "One sentence summary",
  "cast": {{
    "hero": {{"preset": "kid"}},
    "friend": {{"preset": "boy"}},
    "authority": {{"preset": "mayor", "expr": "smirk"}}
  }},
  "shots": [
    {{
      "set": "plaza",
      "mood": "day",
      "lines": ["In this town,", "when you", "*sneeze...*"],
      "cast": {{
        "hero": {{"spot": "front", "expr": "strain", "do": [{{"do": "tremble", "at": 0, "dur": 1.0}}]}}
      }},
      "extras": {{"walkers": 6}},
      "camera": {{"on": "hero", "shot": "full", "from": "front-right", "move": "push"}},
      "fx": [{{"punch": 0.18, "at": "sneeze..."}}]
    }}
  ],
  "youtube": {{
    "title": "...",
    "description": "...",
    "tags": ["roblox story", "3d animation", "in this town", "shorts"]
  }}
}}"""

    res = _call_llm_json(prompt, temperature=0.85, max_tokens=4096)
    if not isinstance(res.get("shots"), list) or len(res["shots"]) < 8:
        raise ValueError(f"Story has too few shots ({len(res.get('shots') or [])})")
    return res


def _to_float(val, default):
    if isinstance(val, bool) or val is None:
        return default
    try:
        return float(val)
    except (TypeError, ValueError):
        return default


def sanitize_blocky_story(raw, run_mode="short"):
    """Validate and normalize story.json against blocky-shorts engine rules."""
    is_film = (run_mode == "film")
    cast_in = raw.get("cast") if isinstance(raw.get("cast"), dict) else {}
    cast_out = {}
    for cname, cdef in cast_in.items():
        if not isinstance(cname, str) or not cname.strip():
            continue
        key = re.sub(r"[^a-zA-Z0-9_]", "", cname)[:20]
        if not key:
            continue
        if isinstance(cdef, dict):
            preset = cdef.get("preset") if cdef.get("preset") in VALID_PRESETS else "kid"
            entry = {"preset": preset}
            if cdef.get("expr") in VALID_EXPRS:
                entry["expr"] = cdef["expr"]
            cast_out[key] = entry
        else:
            cast_out[key] = {"preset": "kid"}
    if "hero" not in cast_out:
        cast_out["hero"] = {"preset": "kid"}
    default_actor = next(iter(cast_out.keys()))

    shots_out = []
    froms_cycle = ["front-right", "front-left", "front", "right", "left"]
    moves_cycle = ["push", "crane-up", "track-right", "push", "track-left", "orbit-left"]
    shots_cycle = ["full", "medium", "wide", "close", "medium"]

    for si, sh in enumerate(raw.get("shots") or []):
        if not isinstance(sh, dict):
            continue
        set_name = sh.get("set") if sh.get("set") in VALID_SETS else "plaza"
        valid_spots = SET_SPOTS[set_name]
        mood = sh.get("mood") if sh.get("mood") in VALID_MOODS else "day"

        raw_lines = sh.get("lines") if isinstance(sh.get("lines"), list) else []
        lines = []
        for ln in raw_lines:
            txt = ln.get("text") if isinstance(ln, dict) else str(ln)
            txt = txt.replace("\u2018", "'").replace("\u2019", "'").replace("\u201c", '"').replace("\u201d", '"')
            txt = re.sub(r"[\u2010-\u2015\u2212]+", " ", txt)
            txt = re.sub(r"\s+", " ", txt).strip()
            if txt:
                lines.append(txt)
        if not lines:
            lines = ["Watch closely."]

        sh_cast_in = sh.get("cast") if isinstance(sh.get("cast"), dict) else {}
        sh_cast = {}
        for aname, acfg in sh_cast_in.items():
            if aname not in cast_out or not isinstance(acfg, dict):
                continue
            a_out = {}
            if isinstance(acfg.get("at"), list) and len(acfg["at"]) == 3:
                a_out["at"] = [round(_to_float(acfg["at"][0], 0), 2), round(_to_float(acfg["at"][1], 0), 2), round(_to_float(acfg["at"][2], 6), 2)]
            elif acfg.get("spot") in valid_spots:
                a_out["spot"] = acfg["spot"]
            else:
                a_out["spot"] = valid_spots[len(sh_cast) % len(valid_spots)]

            if acfg.get("expr") in VALID_EXPRS:
                a_out["expr"] = acfg["expr"]
            if acfg.get("hold") in VALID_PROPS:
                a_out["hold"] = acfg["hold"]

            dos = []
            for d in (acfg.get("do") if isinstance(acfg.get("do"), list) else []):
                if not isinstance(d, dict):
                    continue
                if d.get("expr") in VALID_EXPRS and "do" not in d:
                    dos.append({"expr": d["expr"], "at": d.get("at", 0) if isinstance(d.get("at"), (int, float, str)) else 0})
                elif d.get("do") in VALID_ACTIONS:
                    d_out = {
                        "do": d["do"],
                        "at": d.get("at", 0) if isinstance(d.get("at"), (int, float, str)) else 0,
                        "dur": round(max(0.25, min(4.0, _to_float(d.get("dur"), 0.8))), 2),
                    }
                    if d["do"] in {"walk", "run", "sneak", "slide"}:
                        if isinstance(d.get("to"), list) and len(d["to"]) == 3:
                            d_out["to"] = [round(_to_float(x, 0), 2) for x in d["to"]]
                        elif d.get("to") in valid_spots or d.get("to") in cast_out:
                            d_out["to"] = d["to"]
                        else:
                            d_out["to"] = valid_spots[(len(sh_cast) + 1) % len(valid_spots)]
                    dos.append(d_out)
            if dos:
                a_out["do"] = dos
            sh_cast[aname] = a_out

        if not sh_cast:
            sh_cast[default_actor] = {"spot": valid_spots[0], "expr": "smile"}

        cam_in = sh.get("camera") if isinstance(sh.get("camera"), dict) else {}
        cam_on = cam_in.get("on")
        if isinstance(cam_on, list):
            cam_on = [x for x in cam_on if x in sh_cast] or list(sh_cast.keys())
        elif cam_on not in sh_cast and cam_on != "crowd" and cam_on not in valid_spots:
            cam_on = next(iter(sh_cast.keys()))

        cam_out = {
            "on": cam_on,
            "shot": cam_in.get("shot") if cam_in.get("shot") in VALID_SHOTS else shots_cycle[si % len(shots_cycle)],
            "angle": cam_in.get("angle") if cam_in.get("angle") in VALID_ANGLES else ("low" if si % 5 == 3 else "eye"),
            "from": cam_in.get("from") if cam_in.get("from") in VALID_FROMS else froms_cycle[si % len(froms_cycle)],
            "move": cam_in.get("move") if cam_in.get("move") in VALID_MOVES else moves_cycle[si % len(moves_cycle)],
        }
        if isinstance(cam_in.get("crash"), dict):
            cam_out["crash"] = {"at": 0.2, "dur": 0.35, "shot": "close"}

        fx_out = []
        for fx in (sh.get("fx") if isinstance(sh.get("fx"), list) else []):
            if not isinstance(fx, dict):
                continue
            cleaned = {}
            if "punch" in fx:
                cleaned["punch"] = round(max(0.08, min(0.35, _to_float(fx["punch"], 0.18))), 2)
            elif "shake" in fx:
                cleaned["shake"] = round(max(0.04, min(0.25, _to_float(fx["shake"], 0.1))), 2)
                cleaned["dur"] = round(max(0.1, min(0.6, _to_float(fx.get("dur"), 0.25))), 2)
            elif fx.get("mood") in VALID_MOODS:
                cleaned["mood"] = fx["mood"]
            elif fx.get("bulb") in sh_cast:
                cleaned["bulb"] = fx["bulb"]
            elif fx.get("glint") in sh_cast:
                cleaned["glint"] = fx["glint"]
            elif fx.get("sparkle") in sh_cast:
                cleaned["sparkle"] = fx["sparkle"]
            elif isinstance(fx.get("stamp"), str) and fx["stamp"].strip():
                cleaned["stamp"] = fx["stamp"].strip()[:20].upper()
            elif isinstance(fx.get("sign"), dict) and fx["sign"].get("text"):
                cleaned["sign"] = {"text": str(fx["sign"]["text"])[:32], "slash": bool(fx["sign"].get("slash", True))}
            if cleaned:
                if "at" in fx and isinstance(fx["at"], (int, float, str)):
                    cleaned["at"] = fx["at"]
                fx_out.append(cleaned)

        sh_out = {
            "set": set_name,
            "mood": mood,
            "lines": lines,
            "cast": sh_cast,
            "camera": cam_out,
        }
        if sh.get("in") in VALID_INS:
            sh_out["in"] = sh["in"]
        if set_name in {"plaza", "street"}:
            sh_out["extras"] = {"walkers": 5}
        if fx_out:
            sh_out["fx"] = fx_out
        shots_out.append(sh_out)

    story = {
        "title": str(raw.get("title") or "In This Town")[:60],
        "logline": str(raw.get("logline") or "")[:200],
        "fps": 30,
        "width": 1280 if is_film else 720,
        "height": 720 if is_film else 1280,
        "style": {"caption": {"size": 44 if is_film else 50, "y": 0.78 if is_film else 0.725}, "clapBursts": True, "saturate": 1.16},
        "cast": cast_out,
        "shots": shots_out,
    }
    return story


def synthesize_and_time_blocky(story):
    """Synthesize Kokoro VO per line, align word timestamps with faster-whisper, write audio/vo.wav & build/timing.json."""
    import numpy as np
    import soundfile as sf
    from kokoro_onnx import Kokoro
    from faster_whisper import WhisperModel

    kdir = os.path.join(os.path.expanduser("~"), ".cache", "kokoro")
    os.makedirs(kdir, exist_ok=True)
    for fname, url in {
        "kokoro-v1.0.onnx": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx",
        "voices-v1.0.bin": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin",
    }.items():
        dst = os.path.join(kdir, fname)
        if not os.path.exists(dst):
            print(f"Downloading Kokoro model {fname}...", flush=True)
            urllib.request.urlretrieve(url, dst + ".part")
            os.replace(dst + ".part", dst)

    tts = Kokoro(os.path.join(kdir, "kokoro-v1.0.onnx"), os.path.join(kdir, "voices-v1.0.bin"))
    whisper = WhisperModel("small", device="cpu", compute_type="int8")

    sr_out = 24000
    pause_samples = np.zeros(int(sr_out * 0.14), dtype=np.float32)
    all_audio = []
    lines_out = []
    words_out = []
    t = 0.0
    line_idx = 0

    for sh in story["shots"]:
        for raw_txt in sh["lines"]:
            clean_txt = raw_txt.replace("*", "").strip()
            samples, sr = tts.create(clean_txt or "uh", voice="am_adam", speed=1.08, lang="en-us")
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
                samples = samples[max(0, int(nz[0]) - int(0.025 * sr_out)):min(len(samples), int(nz[-1]) + int(0.04 * sr_out))]
            dur = len(samples) / sr_out

            a16 = np.interp(
                np.linspace(0, len(samples) - 1, max(1, int(len(samples) * 16000 / sr_out))),
                np.arange(len(samples)),
                samples,
            ).astype(np.float32)
            segs, _ = whisper.transcribe(a16, word_timestamps=True, vad_filter=False, language="en")
            w_found = [
                (round(t + float(w.start), 3), round(t + float(w.end), 3), w.word.strip())
                for seg in segs for w in seg.words if w.word.strip()
            ]
            if not w_found:
                toks = clean_txt.split()
                step = dur / max(1, len(toks))
                w_found = [(round(t + k * step, 3), round(t + (k + 1) * step, 3), tk) for k, tk in enumerate(toks)]

            for w0, w1, wd in w_found:
                words_out.append({"w": wd, "start": w0, "end": max(w0 + 0.05, w1), "line": line_idx})

            lines_out.append({"text": raw_txt, "start": round(t, 3), "end": round(t + dur, 3)})
            all_audio.append(samples)
            t += dur
            all_audio.append(pause_samples)
            t += 0.14
            line_idx += 1

    total_dur = round(t + 0.35, 3)
    full = np.concatenate(all_audio)
    os.makedirs(os.path.join(PROJ_DIR, "audio"), exist_ok=True)
    os.makedirs(os.path.join(PROJ_DIR, "build"), exist_ok=True)
    vo_wav = os.path.join(PROJ_DIR, "audio", "vo.wav")
    sf.write(vo_wav, full, sr_out)

    bg_src = os.path.join(BASE_DIR, "roblox_shorts", "audio", "bg.mp3")
    if os.path.exists(bg_src):
        shutil.copyfile(bg_src, os.path.join(PROJ_DIR, "audio", "music.mp3"))

    save_json(os.path.join(PROJ_DIR, "build", "timing.json"), {
        "source": "faster-whisper",
        "total": total_dur,
        "lines": lines_out,
        "words": words_out,
    })
    print(f"Synthesized {len(lines_out)} lines, {len(words_out)} words, total={total_dur:.2f}s", flush=True)


def main():
    parser = argparse.ArgumentParser(description="BlockyWeird blocky-shorts Pipeline")
    parser.add_argument("--mode", choices=["short", "film"], default=os.environ.get("RUN_MODE", "short"))
    args = parser.parse_args()
    run_mode = args.mode
    is_film = (run_mode == "film")
    print(f"=== BlockyWeird blocky-shorts Mode: {run_mode.upper()} ===", flush=True)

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
        raw_story = None
        for attempt in range(1, 5):
            try:
                raw_story = generate_blocky_story(used_topics, run_mode=run_mode)
                if not isinstance(raw_story.get("youtube"), dict):
                    raise ValueError("Missing youtube metadata")
                break
            except Exception as exc:
                print(f"Stage 1 story attempt {attempt} failed: {exc}", flush=True)
                if attempt == 4:
                    raise
                time.sleep(4)

        shutil.rmtree(PROJ_DIR, ignore_errors=True)
        os.makedirs(PROJ_DIR, exist_ok=True)
        os.makedirs(os.path.join(PROJ_DIR, "out"), exist_ok=True)

        story = sanitize_blocky_story(raw_story, run_mode=run_mode)
        save_json(os.path.join(PROJ_DIR, "story.json"), story)
        synthesize_and_time_blocky(story)

        run_cmd([node_bin, "scripts/render.mjs", "check", PROJ_DIR])
        run_cmd([node_bin, "scripts/render.mjs", "preview", PROJ_DIR])
        run_cmd([node_bin, "scripts/render.mjs", "frames", PROJ_DIR, "--workers", "3"], retries=2, delay=5)

        mix_cmd = [py_bin, "scripts/bs.py", "mix", PROJ_DIR]
        if os.path.exists(os.path.join(PROJ_DIR, "audio", "music.mp3")):
            mix_cmd.extend(["--music", "audio/music.mp3"])
        run_cmd(mix_cmd)

        final_mp4 = os.path.join(PROJ_DIR, "out", "final.mp4")
        run_cmd([py_bin, "scripts/bs.py", "encode", PROJ_DIR, "--out", final_mp4])

        if not os.path.exists(final_mp4):
            raise FileNotFoundError(f"Expected rendered video missing: {final_mp4}")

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

        yt = raw_story["youtube"]
        topic = story["title"]
        if is_film:
            title = str(yt.get("title") or f"{topic} | Roblox 3D Movie").replace("#Shorts", "").strip()
            desc = str(yt.get("description") or f"{story['logline']}\n\n#RobloxMovie #3DAnimation").replace("#Shorts", "").strip()
            tags = yt.get("tags") or ["roblox movie", "3d animation", "in this town"]
            cat_id = "1"
        else:
            title = yt.get("title") or f"{topic} #Shorts"
            desc = yt.get("description") or f"{story['logline']}\n\n#Shorts #RobloxStory #3DAnimation"
            tags = yt.get("tags") or ["roblox story", "3d animation", "shorts"]
            cat_id = "24"

        vid_id = None
        for up_attempt in range(1, 4):
            try:
                vid_id = upload_video(
                    final_mp4,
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
                time.sleep(8)

        used_topics.append(topic)
        save_json(USED_PATH, used_topics[-100:])
        notify_phone(
            f"BlockyWeird {run_mode.title()} Uploaded",
            f"{title}\nPublish: {publish_at}\nhttps://youtube.com/watch?v={vid_id}",
        )
        print(f"SUCCESS: https://youtube.com/watch?v={vid_id}", flush=True)
    except Exception as exc:
        notify_phone(f"BlockyWeird {run_mode.title()} FAILED", f"{type(exc).__name__}: {exc}")
        raise


if __name__ == "__main__":
    main()
