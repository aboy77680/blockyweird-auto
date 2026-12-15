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


def _get_gemini_models(api_key):
    preferred = [
        "gemini-3.5-flash",
        "gemini-3.5-flash-lite",
        "gemini-3.8-flash",
        "gemini-flash-latest",
        "gemini-3-flash-preview",
        "gemini-3.1-flash-lite",
        "gemini-2.5-flash",
    ]
    skip_sub = ("tts", "image", "lyria", "transcribe", "robotics", "computer-use", "nano-banana")
    try:
        req = urllib.request.Request(
            f"https://generativelanguage.googleapis.com/v1beta/models?key={api_key}",
            method="GET",
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        live = [
            m["name"].split("/")[-1]
            for m in (data.get("models") or [])
            if isinstance(m, dict)
            and "generateContent" in (m.get("supportedGenerationMethods") or [])
            and "gemini" in (m.get("name") or "").lower()
            and not any(s in m["name"].lower() for s in skip_sub)
        ]
        if live:
            ordered = [m for m in preferred if m in live] + [m for m in live if m not in preferred]
            return ordered[:6]
    except Exception as e:
        print(f"Gemini /models lookup warning: {e}", flush=True)
    return ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-flash-latest"]


def _call_llm_json(prompt, temperature=0.82, max_tokens=4096):
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    groq_key = os.environ.get("GROQ_API_KEY", "").strip()
    if not api_key and not groq_key:
        raise RuntimeError("Missing GEMINI_API_KEY or GROQ_API_KEY env var")

    last_err = None
    if api_key:
        for m in _get_gemini_models(api_key):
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
    """Stage 1: Write a tight, visual-first comedy script; Stage 2: Choreograph matching 3D shots & props."""
    is_film = (run_mode == "film")
    used_list = "\n".join(f"- {t}" for t in used_topics[-25:])
    shot_target = "28-36" if is_film else "16-22"
    yt_hint = (
        'Title like "In This Town, One Sneeze Broke Reality | Roblox 3D Movie" (NO #Shorts).'
        if is_film
        else 'Title with 1 emoji + "#Shorts", e.g. "In This Town, Never Yawn In Class 😳 #Shorts".'
    )

    stage1_prompt = f"""You write viral "In This Town" 3D blocky comedy shorts (like Clap Town).
Every single shot MUST have a clear, literal visual gag that directly shows what the narrator says!

DO NOT REPEAT THESE USED TOPICS:
{used_list}

VALID SETS: plaza, street, living_room, bedroom, classroom, office, farm, clinic, studio
VALID CAST PRESETS: kid, girl, boy, dad, mom, teacher, mayor, boss, worker, chef, doctor, cop, farmer, gamer, noob, king, robot, villain

STRUCTURE ({shot_target} shots):
1. HOOK (Shot 1-2): "In this town, when you <action>, <absurd physical rule happens>." Show the rule happening immediately!
2. RULE OF THREE (Middle shots): Hero exploits the rule in 3 DIFFERENT sets (e.g. `bedroom`, `classroom`, `office`, `farm`, `clinic`, `street`).
3. ESCALATION: Authority (`mayor`/`teacher`/`boss`/`cop`) bans it, chaos erupts!
4. TWIST ENDING (Final 2 shots): Deadpan callback + ironic twist!

RULES:
- Cut FAST every 1.0-1.8 seconds! Each shot has ONLY 1-2 short caption lines (1-3 words per line, wrap the punch word in `*word*`).
- Almost every shot should have 2 characters interacting (one doing the action, one reacting in shock/anger/laugh) or a crowd reaction!
- Include a concrete `visual_note` describing WHICH characters are in the shot, how they face/react to each other, WHAT props/animals appear, and WHAT physical action happens.
- Straight ASCII quotes/apostrophes only. Numbers as words ("five", "twenty").
- {yt_hint}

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
      "visual_note": "Hero trembles and sneezes in the plaza while passersby jump back in shock."
    }}
  ],
  "youtube": {{
    "title": "...",
    "description": "...",
    "tags": ["roblox story", "3d animation", "in this town", "shorts"]
  }}
}}"""

    s1 = _call_llm_json(stage1_prompt, temperature=0.85, max_tokens=2600)
    raw_shots = s1.get("shots") or []
    if not isinstance(raw_shots, list) or len(raw_shots) < 8:
        raise ValueError(f"Story Stage 1 has too few shots ({len(raw_shots)})")

    cast_keys = list((s1.get("cast") or {"hero": {"preset": "kid"}}).keys())
    choreographed = []
    batch_size = 8
    for start_i in range(0, len(raw_shots), batch_size):
        if start_i > 0:
            time.sleep(2.5)
        batch = raw_shots[start_i:start_i + batch_size]
        numbered = [{"i": start_i + idx, **sh} for idx, sh in enumerate(batch)]
        is_last_batch = (start_i + batch_size >= len(raw_shots))

        stage2_prompt = f"""You are the 3D Director for `blocky-shorts`. Choreograph EVERY shot so the 3D characters, props, actions, expressions, and FX LITERALLY match the `lines` and `visual_note`!

CAST AVAILABLE: {json.dumps(cast_keys)}
SHOTS TO CHOREOGRAPH:
{json.dumps(numbered, separators=(",", ":"), ensure_ascii=False)}

EXACT ENGINE VOCABULARY:
- Spots per set:
  * `plaza`: center, front, left, right, fountain, bench, podium, far (`setOpts: {{"stage": true}}` for speeches)
  * `street`: sidewalk, center, road, left, right, door, crosswalk
  * `living_room`: sofa, sofa2, center, tv, window, door
  * `bedroom`: bed, bedside, center, window, door
  * `classroom`: desk1..desk6, teacher, board, center (`setOpts: {{"board": "NO\\nYAWNING"}}`)
  * `office`: desk1..desk6, center, cooler, window
  * `farm`: barn, field, center, post, fence
  * `clinic`: chair, doctor, center, door
- Expressions: `smile`, `grin`, `happy`, `laugh`, `smirk`, `surprised`, `shock`, `scared`, `sad`, `cry`, `angry`, `furious`, `sleepy`, `yawn`, `strain`, `sus`, `nervous`, `blank`, `evil`, `cool`, `proud`, `dizzy`
- Actions (`do`): `walk`, `run`, `sneak`, `clap`, `wave`, `point`, `cheer`, `jump`, `dance`, `bow`, `slam`, `facepalm`, `shrug`, `think`, `salute`, `flex`, `yawn`, `tremble`, `scared`, `cry`, `laugh`, `nod`, `headshake`, `talk`, `fall`, `faint`, `spin`, `panic`, `type`, `eat`
  * Use `"face": "friend"` (or `"front"`, `"left"`, `"right"`) on cast entries so characters actually look at each other instead of staring straight at the camera!
  * Use `"at": "<exact word from that shot's lines>"` or `"at": 0` so the action fires ON the punch word!
  * Add `"talk"` when a character is speaking/reacting verbally, `"hold": "phone"` (or `pizza`, `trophy`, `money`, `gavel`, `mic`, `book`, `cup`, `alarm`, `laptop`, `sword`) when holding an item, and `"burst": true` on `clap`!
- Props (`props` array): `bulb`, `phone`, `book`, `paper`, `cup`, `pizza`, `trophy`, `money`, `gavel`, `mic`, `balloon`, `cake`, `alarm`, `laptop`, `sign`, `box`, `ball`, `car`, `chicken`, `rooster`, `dog`, `cat`, `tv`, `table`, `chair`, `podium`, `bed`, `tree`, `rock`, `sword`
- Camera: NEVER repeat the same `shot` + `from` twice in a row! Mix `close`, `medium`, `full`, `wide`, `extreme`, `low`/`high` angles, `move` (`push`, `pull`, `crane-up`, `track-left`, `track-right`, `orbit-left`, `orbit-right`), and `whip` pans (`"whip": {{"to": "friend", "at": "<word>", "dur": 0.25, "shot": "close"}}`).
  {"* On the VERY LAST shot, add `\"crash\": {\"at\": 0.2, \"dur\": 0.35, \"shot\": \"close\"}`!" if is_last_batch else ""}
- FX: `{{"punch": 0.18, "at": "<word>"}}`, `{{"shake": 0.1, "dur": 0.25, "at": "<word>"}}`, `{{"mood": "night", "at": "<word>"}}`, `{{"bulb": "hero"}}`, `{{"glint": "hero"}}`, `{{"sparkle": "hero"}}`, `{{"stamp": "BANNED!"}}`, `{{"sign": {{"text": "NO\\nYAWNING", "slash": true}}, "until": "end"}}`, `{{"icon": "!", "on": "hero"}}`.

Return ONLY valid JSON:
{{
  "shots": [
    {{
      "i": {numbered[0]['i']},
      "set": "{numbered[0].get('set', 'plaza')}",
      "mood": "{numbered[0].get('mood', 'day')}",
      "lines": {json.dumps(numbered[0].get('lines', ['Watch.']))},
      "cast": {{
        "hero": {{"spot": "front", "expr": "strain", "do": [{{"do": "tremble", "at": 0, "dur": 1.0}}]}}
      }},
      "props": [{{"type": "alarm", "at": [1.5, 0, 6.2]}}],
      "camera": {{"on": "hero", "shot": "medium", "from": "front-right", "move": "push"}},
      "fx": [{{"punch": 0.18, "at": 0}}]
    }}
  ]
}}"""

        s2 = _call_llm_json(stage2_prompt, temperature=0.65, max_tokens=3200)
        by_i = {sh.get("i"): sh for sh in (s2.get("shots") or []) if isinstance(sh, dict)}
        for item in numbered:
            merged = dict(item)
            if item["i"] in by_i:
                merged.update(by_i[item["i"]])
            merged["lines"] = item["lines"]
            choreographed.append(merged)

    s1["shots"] = choreographed
    return s1


def _to_float(val, default):
    if isinstance(val, bool) or val is None:
        return default
    try:
        return float(val)
    except (TypeError, ValueError):
        return default


def _valid_at(at_val, lines_joined):
    """Ensure `at` is either a float/int offset or a word/phrase that actually appears in this shot's lines."""
    if isinstance(at_val, (int, float)) and not isinstance(at_val, bool):
        return round(max(0.0, float(at_val)), 2)
    if isinstance(at_val, str):
        base = re.split(r"[+-]\s*[\d.]+$", at_val.strip())[0].strip().lower().replace("*", "")
        if base and base in lines_joined:
            return at_val.strip()
        if at_val.strip().lower() in {"end", "start"}:
            return at_val.strip().lower()
    return 0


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
        lines_joined = " ".join(lines).lower().replace("*", "")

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
            face_val = acfg.get("face")
            if isinstance(face_val, (int, float)) and not isinstance(face_val, bool):
                a_out["face"] = face_val
            elif isinstance(face_val, str) and (face_val in cast_out or face_val in {"front", "back", "left", "right"}):
                a_out["face"] = face_val

            dos = []
            for d in (acfg.get("do") if isinstance(acfg.get("do"), list) else []):
                if not isinstance(d, dict):
                    continue
                if d.get("expr") in VALID_EXPRS and "do" not in d:
                    dos.append({"expr": d["expr"], "at": _valid_at(d.get("at", 0), lines_joined)})
                elif d.get("do") in VALID_ACTIONS:
                    d_out = {
                        "do": d["do"],
                        "at": _valid_at(d.get("at", 0), lines_joined),
                        "dur": round(max(0.25, min(4.0, _to_float(d.get("dur"), 0.8))), 2),
                    }
                    if d.get("hold"):
                        d_out["hold"] = True
                    if d.get("burst"):
                        d_out["burst"] = True
                    if d["do"] in {"walk", "run", "sneak", "slide"}:
                        if isinstance(d.get("to"), list) and len(d.get("to")) == 3:
                            d_out["to"] = [round(_to_float(x, 0), 2) for x in d["to"]]
                        elif d.get("to") in valid_spots or d.get("to") in cast_out:
                            d_out["to"] = d["to"]
                        else:
                            d_out["to"] = valid_spots[(len(sh_cast) + 1) % len(valid_spots)]
                    elif d["do"] == "turn":
                        t_val = d.get("to")
                        if isinstance(t_val, (int, float)) and not isinstance(t_val, bool):
                            d_out["to"] = t_val
                        elif isinstance(t_val, str) and (t_val in cast_out or t_val in {"front", "back", "left", "right"}):
                            d_out["to"] = t_val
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
        if isinstance(cam_in.get("whip"), dict):
            w_to = cam_in["whip"].get("to")
            if isinstance(w_to, list):
                w_to = [x for x in w_to if isinstance(x, str) and x in sh_cast]
            elif not (isinstance(w_to, str) and w_to in sh_cast):
                w_to = None
            if w_to:
                cam_out["whip"] = {
                    "to": w_to,
                    "at": _valid_at(cam_in["whip"].get("at", 0.3), lines_joined),
                    "dur": round(max(0.18, min(0.45, _to_float(cam_in["whip"].get("dur"), 0.26))), 2),
                    "shot": cam_in["whip"].get("shot") if cam_in["whip"].get("shot") in VALID_SHOTS else "medium",
                }
        if isinstance(cam_in.get("crash"), dict):
            cam_out["crash"] = {"at": _valid_at(cam_in["crash"].get("at", 0.2), lines_joined), "dur": 0.35, "shot": "close"}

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
            elif isinstance(fx.get("icon"), str) and fx["icon"].strip():
                cleaned["icon"] = fx["icon"].strip()[:12]
                if fx.get("on") in sh_cast:
                    cleaned["on"] = fx["on"]
            elif isinstance(fx.get("title"), str) and fx["title"].strip():
                cleaned["title"] = fx["title"].strip()[:28]
            if cleaned:
                if "at" in fx:
                    cleaned["at"] = _valid_at(fx["at"], lines_joined)
                fx_out.append(cleaned)

        props_out = []
        for pr in (sh.get("props") if isinstance(sh.get("props"), list) else [])[:4]:
            if not isinstance(pr, dict) or pr.get("type") not in VALID_PROPS:
                continue
            p_at = pr.get("at")
            if not (isinstance(p_at, list) and len(p_at) == 3):
                p_at = [0.0, 0.0, 6.5]
            p_obj = {
                "type": pr["type"],
                "at": [round(_to_float(p_at[0], 0.0), 2), round(_to_float(p_at[1], 0.0), 2), round(_to_float(p_at[2], 6.5), 2)],
            }
            if "scale" in pr:
                p_obj["scale"] = round(max(0.4, min(2.5, _to_float(pr["scale"], 1.0))), 2)
            if "yaw" in pr:
                p_obj["yaw"] = round(_to_float(pr["yaw"], 0.0), 1)
            props_out.append(p_obj)

        sh_out = {
            "set": set_name,
            "mood": mood,
            "lines": lines,
            "cast": sh_cast,
            "camera": cam_out,
        }
        if isinstance(sh.get("setOpts"), dict):
            so = {}
            if set_name == "plaza" and sh["setOpts"].get("stage"):
                so["stage"] = True
            if set_name == "classroom" and isinstance(sh["setOpts"].get("board"), str):
                so["board"] = sh["setOpts"]["board"][:40]
            if so:
                sh_out["setOpts"] = so
        if props_out:
            sh_out["props"] = props_out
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
    pause_samples = np.zeros(int(sr_out * 0.12), dtype=np.float32)
    all_audio = []
    lines_out = []
    words_out = []
    t = 0.0
    line_idx = 0

    for sh_idx, sh in enumerate(story["shots"]):
        clean_lines = [raw_txt.replace("*", "").strip() or "uh" for raw_txt in sh["lines"]]
        shot_sentence = " ".join(clean_lines)
        samples, sr = tts.create(shot_sentence, voice="am_adam", speed=1.06, lang="en-us")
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
            toks = shot_sentence.split()
            step = dur / max(1, len(toks))
            w_found = [(round(t + k * step, 3), round(t + (k + 1) * step, 3), tk) for k, tk in enumerate(toks)]

        # Distribute aligned words sequentially across the shot's caption lines
        total_line_words = sum(max(1, len(cl.split())) for cl in clean_lines)
        w_cursor = 0
        for raw_txt, cl in zip(sh["lines"], clean_lines):
            n_tok = max(1, len(cl.split()))
            if line_idx == sum(len(s["lines"]) for s in story["shots"][:sh_idx + 1]) - 1:
                take = len(w_found) - w_cursor
            else:
                take = max(1, round(len(w_found) * n_tok / max(1, total_line_words)))
            chunk_w = w_found[w_cursor:min(len(w_found), w_cursor + take)]
            w_cursor += len(chunk_w)
            if not chunk_w:
                l_start = lines_out[-1]["end"] if lines_out else round(t, 3)
                l_end = round(l_start + 0.25, 3)
            else:
                l_start = chunk_w[0][0]
                l_end = max(l_start + 0.08, chunk_w[-1][1])
                for w0, w1, wd in chunk_w:
                    words_out.append({"w": wd, "start": w0, "end": max(w0 + 0.05, w1), "line": line_idx})
            lines_out.append({"text": raw_txt, "start": round(l_start, 3), "end": round(l_end, 3)})
            line_idx += 1

        all_audio.append(samples)
        t += dur
        if sh_idx < len(story["shots"]) - 1:
            all_audio.append(pause_samples)
            t += 0.12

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
