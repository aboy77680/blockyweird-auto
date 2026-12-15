import argparse
import asyncio
import json
import math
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
RS_DIR = os.path.join(BASE_DIR, "roblox_shorts")
USED_PATH = os.path.join(BASE_DIR, "used_topics.json")
NTFY_TOPIC = "blockyweird-ammar-alerts"

VALID_GENRES = {"comedy", "horror", "heartfelt", "action", "adventure", "heist"}
VALID_PRESETS = {
    "kid", "girl", "boy", "dad", "mom", "grandma", "grandpa",
    "teacher", "cop", "baby sister", "baby brother", "doctor", "chef",
}
VALID_ROLES = {
    "kid", "teen", "parent", "elder", "worker", "boss",
    "tough", "cute", "costume", "adventurer", "star", "casual",
}
VALID_PERSONALITIES = {
    "kind", "sweet", "cheerful", "silly", "calm", "smart", "nerdy", "sly",
    "sneaky", "scheming", "grumpy", "strict", "stern", "shy", "nervous",
    "cocky", "smug", "lazy", "sleepy", "bored", "tough", "mean", "villain", "brave",
}
VALID_STYLES = {"normal", "swagger", "sassy", "bouncy", "shy", "proper", "old", "tough", "sneaky"}
VALID_BUILDS = {
    "building:house:living room", "building:house:kitchen", "building:house:bedroom",
    "room:living", "room:kitchen", "room:bedroom", "room:classroom", "room:diner",
    "room:library", "room:office", "room:cafeteria", "room:gym", "room:hallway",
    "room:shop", "room:museum", "room:club",
    "world:suburb", "world:meadow", "world:plaza", "world:city", "world:downtown",
    "world:oldtown", "world:market", "world:forest", "world:hills", "world:beach",
    "world:sports", "world:park", "world:campus", "world:space",
    "city:house", "city:school", "city:store", "city:cafe", "city:diner", "city:police station",
}
VALID_CAMERAS = {
    "front", "left", "right", "profile-left", "profile-right",
    "low", "top", "wide", "two", "over",
}
VALID_FRAMES = {"wide", "medium", "face"}
VALID_HOW = {
    "establish", "action", "cause", "result", "reaction", "insert",
    "metaphor", "whole", "empty", "plant", "payoff", "hold",
    "scare", "reveal", "pov", "sightline", "chase",
}
VALID_TIMES = {"morning", "day", "noon", "evening", "night"}
VALID_FACES = {
    "angry", "blank", "bored", "buck", "cat", "confused", "cool", "crazy",
    "cry", "cute", "dead", "determined", "dizzy", "epic", "fang", "fangs",
    "freezing", "frown", "glasses", "grin", "happy", "hungry", "lash", "laugh",
    "love", "mad", "nervous", "neutral", "oh", "peek", "sad", "scared",
    "scream", "sharp", "shine", "shock", "shout", "shy", "sideeye", "sleep",
    "smile", "smirk", "spiral", "squint", "star", "stare", "sweat", "talk",
    "tear", "teeth", "tongue", "wink", "worried", "xd",
}
VALID_GESTURES = {
    "bro_hook", "tada", "arms_up", "shock", "hands_on_head", "head_grab_point",
    "arms_crossed", "point_accuse", "rant_fist", "hands_on_hips", "stomp_arms",
    "hands_behind_head", "slump", "shrug", "facepalm", "think", "adore_chin",
    "hug_self", "cute_lean", "selfie", "wave", "eat_at_face", "hold_up", "give",
    "shove", "throw_windup", "throw_release", "reach_down", "lean_back_pull",
    "cast", "kneel", "type", "clutch", "peek", "salute", "cane_stand", "write_lap", "rest",
}
VALID_LOOPS = {"shake", "sway", "scribble", "reel", "jitter", "wave", "nod", "laugh", "scoop"}
VALID_SEQUENCES = {"jump", "slap", "knocked_back", "turn_around", "look_back", "sneak"}
VALID_PROPS = {
    "gold star", "star", "trophy", "medal", "heart", "money", "clock",
    "phone", "trash bag", "slipper", "cake", "pizza", "crown", "gift",
    "bulb", "bomb", "book", "ball", "zzz", "question", "exclaim",
}
VALID_CUSTOM_PROPS = {
    "anger cloud", "shock lines", "sweat drops", "tumbleweed", "microphone",
    "speech bubble", "thought bubble", "question marks", "chant bubbles",
    "stamp card", "pop word", "sticker badge",
    "hitbox cube", "countdown board", "status ring",
}
SCREEN_OVERLAY_PROPS = {
    "anger cloud", "shock lines", "sweat drops",
    "speech bubble", "thought bubble", "question marks", "chant bubbles",
    "stamp card", "pop word", "sticker badge", "status ring",
}
NON_HELD_3D_PROPS = {"tumbleweed", "hitbox cube", "countdown board"}
VALID_THINGS = VALID_PROPS | VALID_CUSTOM_PROPS

# Locked recurring Xenost-style family & school universe cast so viewers recognize characters every Short
XENOST_CAST_ROSTER = {
    "me": {
        "name": "me", "preset": "kid", "role": "teen", "personality": "sly",
        "outfit": "3xnp5p8svd", "hair": "10644617308", "face": "dots-teeth",
        "why": "the sarcastic narrator who always bends the rule until it backfires",
        "acting": {"style": "normal", "energy": 1.35},
    },
    "bro": {
        "name": "bro", "preset": "kid", "role": "kid", "personality": "silly",
        "outfit": "gc5z4d2xtr", "hair": "12342594369", "face": "cute-teeth",
        "why": "my chaotic little brother who takes every stunt ten times too far",
        "acting": {"style": "bouncy", "energy": 1.45},
    },
    "mom": {
        "name": "mom", "preset": "mom", "role": "parent", "personality": "strict",
        "outfit": "6trw8pkwvc", "face": "brows-teeth",
        "why": "no-nonsense mom who enforces house rules at warp speed with a slipper",
        "acting": {"style": "sassy", "energy": 1.3},
    },
    "dad": {
        "name": "dad", "preset": "dad", "role": "parent", "personality": "tough",
        "outfit": "xv2sj2qfbn", "face": "stern-plain",
        "why": "deadpan flannel dad who stays calm until the whole house explodes",
        "acting": {"style": "tough", "energy": 1.2},
    },
    "principal": {
        "name": "principal", "preset": "teacher", "role": "boss", "personality": "stern",
        "outfit": "rx2325hwvf", "hair": "3780589016", "face": "stern-teeth",
        "why": "strict school authority waiting to bust any scheme right before the bell",
        "acting": {"style": "proper", "energy": 1.25},
    },
    "bully": {
        "name": "bully", "preset": "kid", "role": "tough", "personality": "cocky",
        "outfit": "fx88mpvt28", "face": "sharp",
        "why": "smug varsity rival who tests my scheme first and gets instant karma",
        "acting": {"style": "swagger", "energy": 1.3},
    },
}

# Validated Ashyyy/Xenost punchy comedy taste profile (warm sunlit look + 1-word bold captions)
XENOST_TASTE = {
    "theme": "sunny",
    "pace": {"shot": 1.05, "gap": 0.62, "hold": 1.6, "speed": 1.25},
    "shots": {"wide": 0.2, "medium": 0.48, "face": 0.22, "low": 0.06, "top": 0.02, "ots": 0.0, "two": 0.02},
    "camera": {"lens": 1.05, "shake": 0.25, "push": 0.85, "low": 0.2},
    "look": {"time": "noon", "saturation": 1.30, "contrast": 1.08, "warmth": 0.24, "brightness": 1.08, "bloom": 0.20},
    "acting": {"energy": 1.35, "idle": 1.15, "often": 1.2},
    "life": {"people": 5, "cars": 3},
    "sound": {"sfx": 2.0, "music": 0.16},
}
# Validated 3-4 min 16:9 horizontal cinema film taste profile (Ashyyy warm sunlit R6 style)
FILM_TASTE = {
    "theme": "sunny",
    "pace": {"shot": 1.45, "gap": 0.65, "hold": 2.2, "speed": 1.1},
    "shots": {"wide": 0.28, "medium": 0.44, "face": 0.16, "low": 0.08, "top": 0.02, "ots": 0.0, "two": 0.02},
    "camera": {"lens": 1.0, "shake": 0.2, "push": 0.8, "low": 0.25},
    "look": {"time": "noon", "saturation": 1.28, "contrast": 1.1, "warmth": 0.24, "brightness": 1.06, "bloom": 0.22},
    "acting": {"energy": 1.25, "idle": 1.05, "often": 1.0},
    "life": {"people": 6, "cars": 4},
    "sound": {"sfx": 2.0, "music": 0.14},
}
VALID_SFX = {
    "whoosh", "whoosh2", "swoosh", "click", "tick", "pop", "ting",
    "camera", "snap", "break", "hit", "drop",
    "crowd_cheer", "crowd_panic", "drip", "fire", "hiss",
    "rain_heavy", "rain_light", "splash", "thunder",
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
    """Discover active text/JSON chat models from Groq /v1/models, preferring high-reliability JSON ones."""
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
        models = ["gemini-2.5-pro", "gemini-2.5-flash", "gemini-2.0-flash"]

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
                parsed = _extract_json_text(raw)
                print(f"LLM JSON via Gemini model: {m}", flush=True)
                return parsed
            except Exception as e:
                print(f"Gemini model {m} failed: {e}", flush=True)
                last_err = RuntimeError(f"Gemini model {m} failed: {e}")

    if groq_key:
        groq_models = _get_groq_models(groq_key)
        for gm in groq_models:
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


def _norm_word(w):
    return re.sub(r"[^a-z0-9']", "", str(w or "").lower())


def generate_world_script(used_topics, run_mode="short"):
    """Stage 1: Write a viral Short (50-65s) OR a full 3-Act Roblox 3D Film (3-4 min)."""
    used_list = "\n".join(f"- {t}" for t in used_topics[-25:])
    mode = "horror" if len(used_topics) % 3 == 2 else ("adventure" if len(used_topics) % 3 == 1 else "comedy")

    if run_mode == "film":
        film_prompt = f"""You are a top YouTube Roblox 3D Animation Film Director writing a FULL 3-Act 16:9 Cinema Movie (3 to 4 minutes runtime).

DO NOT REPEAT THESE USED TOPICS:
{used_list}

GENRE: "{mode}" (Full 3-Act Roblox 3D Animated Film, 28-32 lines, 340-440 words TOTAL):
- ACT 1 — SETUP & INCITING INCIDENT (Lines 1-8):
  * Line 1 (COLD OPEN HOOK <= 10 words): "In this town, [uncanny or absurd rule]."
  * Lines 2-5: Introduce our recurring cast (`me`, `bro`, `mom`, `dad`, `principal`, `bully`), show life under the rule, and plant one repeatable `device` prop (`slipper`, `money`, `gold star`, `pizza`, `phone`, `bomb`, `microphone`, `trophy`, `clock`).
  * Lines 6-8: "But one day..." — the conflict erupts with a short quoted dialogue line (`Mom yelled, "..."`).
- ACT 2 — INVESTIGATION, JOURNEY & MIDPOINT TWIST (Lines 9-22):
  * Move across 4 distinct places (`building:house:living room`, `room:classroom`, `world:market`, `city:house` or `room:office`).
  * Include 4-5 punchy quoted character dialogue exchanges (`"..."`) so characters talk on screen!
  * Drop `pop word` chapter/time markers (`"ACT TWO"`, `"THAT NIGHT"`, `"NEXT DAY"`) and escalating complications.
  * Lines 19-22: Major midpoint betrayal or reversal where `me` gets cornered!
- ACT 3 — CLIMAX, LOOPHOLE PAYOFF & ENDING (Lines 23-30):
  * Lines 23-26: Big showdown where the planted `device` returns bigger (`stamp card`, `shock lines`, `slap`/`knocked_back`).
  * Lines 27-30: Emotional/funny resolution mirroring Line 1 + final question ("What would YOU do in this town?").

CRITICAL STORYTELLING & ANTI-SLOP RULES (High-Retention Human Writing):
- ZERO AI-SLOP CLICHES: Never write silly chore/slipper gags, "slapped into orbit", "Little did they know", "Chaos ensued", "Subscribe", or generic "Would you survive?" filler. Write like a real human storyteller telling a crazy secret!
- HIGH-STAKES HOOK (Lines 1-2): Start with a chilling or intriguing rule that creates instant curiosity ("In this town, every secret stops a golden clock." / "In this world, nobody can say their own name."). State the real danger or mystery immediately in Line 2.
- EMOTIONAL ANCHOR + TWIST: Give `me` a genuine reason to care (saving `bro`, protecting `mom`, exposing `principal`'s hidden secret) + plant a subtle clue/object early (`"device"`) + deliver an unexpected mid-story twist and a clever loophole payoff!
1. LENGTH: 28 to 32 lines total, 9 to 15 words per line (340 to 440 words TOTAL).
2. RECURRING CAST: Start with `"me"`, include 3 to 5 regulars (`bro`, `mom`, `dad`, `principal`, `bully`).
3. 4 DISTINCT PLACES from: {', '.join(sorted(VALID_BUILDS))}
4. FILMABLE PROPS & SUBTLE VISUALS ONLY (never spam overlays):
   - Physical props: {', '.join(sorted(VALID_PROPS | {'microphone', 'tumbleweed', 'hitbox cube', 'countdown board'}))}
   - Minimal clean overlays (use ONLY when the story genuinely needs a sign/status, max 2-3 per story): `countdown board`, `hitbox cube`, `status ring`, `stamp card`, `speech bubble`, `thought bubble`
5. Straight ASCII quotes `"..."` only; numbers written as words ("three", "ten"). NO `#Shorts` tag in title/description!

Return ONLY valid JSON:
{{
  "topic": "Short 5-7 word movie premise",
  "slug": "movie_slug",
  "genre": "{mode}",
  "premise": "One-line 3-act premise + reversal",
  "device": "clock",
  "youtube": {{
    "title": "Full Dramatic Movie Title (No #Shorts) | Roblox 3D Animated Film",
    "description": "2-sentence cinema synopsis + chapter summary + #RobloxMovie #RobloxAnimation #Blocky3DFilm",
    "tags": ["roblox movie", "roblox 3d animation", "blocky 3d film", "roblox story", "animated short film"]
  }},
  "cast": [
    {{"name": "me", "preset": "kid", "role": "teen", "personality": "sly", "style": "normal", "why": "the narrator caught in the town mystery"}}
  ],
  "places": [
    {{"name": "the living room", "build": "building:house:living room", "time": "day"}},
    {{"name": "the classroom", "build": "room:classroom", "time": "day"}},
    {{"name": "the market", "build": "world:market", "time": "evening"}},
    {{"name": "the street", "build": "city:house", "time": "night"}}
  ],
  "lines": [
    {{"line": "In this town, every secret stops a golden clock.", "place": "the living room", "time": "day", "see": "In the living room, me holds a clock while bro watches.", "how": ["establish", "plant"], "props": ["clock", "pop word"]}}
  ]
}}"""
        script = _call_llm_json(film_prompt, temperature=0.88)
        lines = script.get("lines") or []
        if len(lines) < 18:
            raise ValueError(f"Stage 1 film writer returned too few lines ({len(lines)})")
        return script

    if mode == "horror":
        beat_shape = """GENRE: "horror" (creepy 'In This Town' mystery, 9-11 lines, 85-120 words TOTAL):
- Line 1 (HOOK <= 8 words): "In this town, [short uncanny law or rule]."
- Lines 2-3 (HOW IT WORKS + DEVICE): 2 quick physical examples + plant a visible prop (`clock`, `phone`, `bulb`, `trash bag`, `book`, `crown`) that returns at the climax.
- Lines 4-6 (TURN): Someone breaks the rule or stays out past `night` on a street (`city:house` or `world:suburb`), seen through doors/windows or sneaky movement.
- Lines 7-8 (REVEAL): Follow them indoors (`building:house:living room` or `room:bedroom`), twist flip (`scare`, `reveal`).
- Lines 9-11 (LAST STING): Chilling callback punchline on the planted prop/rule."""
    elif mode == "adventure":
        beat_shape = """GENRE: "adventure" (strange world with one literal rule, 9-11 lines, 85-120 words TOTAL):
- Line 1 (HOOK <= 8 words): "In this world, [short strange physical rule]."
- Lines 2-3 (EXAMPLES + DEVICE): Show it hurting/helping twice using a repeatable `device` prop (`gold star`, `money`, `crown`, `pizza`, `clock`, `bomb`, `trophy`).
- Lines 4-6 (ESCALATION): The narrator (`me`) bends the rule across a second and third place (`world:market`, `room:classroom`, `world:plaza`).
- Lines 7-9 (REFRAME & CLIMAX): The rule bends back twice as hard; big physical payoff.
- Lines 10-11 (CODA + QUESTION): Present-tense new normal + short 1-word-answer comment question."""
    else:
        beat_shape = """GENRE: "comedy" (High-Retention Mystery/Rule Storytime + Clever Twist, 12-14 lines, 130-165 words TOTAL):
- Lines 1-2 (HOOK + STAKES): Line 1 <= 9 words: "In this town, [intriguing uncanny/digital rule]." Line 2: immediate real consequence!
- Lines 3-4 (WORLD-BUILDING): 2 concrete, surprising details of how people secretly live around the rule.
- Lines 5-6 (NARRATOR + ANCHOR + PLANTED CLUE): Who "me" is, why `bro` or `mom` is in trouble, and plant a specific physical `device` (`clock`, `phone`, `hitbox cube`, `countdown board`, `microphone`, `gold star`, `money`).
- Lines 7-8 (INCITING INCIDENT + DIALOGUE): "But one day..." the rule catches someone close; include a sharp, realistic spoken quote (`Mom whispered, "..."`).
- Lines 9-10 (TWIST & ESCALATION): A twist flips who is really behind the rule across a second/third place (`room:classroom`, `city:house`, `world:plaza`).
- Lines 11-12 (CLEVER LOOPHOLE CLIMAX): Planted `device` solves the mystery or outsmarts the authority cleanly ("Click." / "Silence.").
- Lines 13-14 (CALLBACK): Smart closing twist mirroring Line 1 + natural curiosity question."""

    writer_prompt = f"""You are a top YouTube Shorts storytime writer crafting gripping, high-retention 3D Roblox stories (55-65 seconds runtime) — NEVER cheap AI slop.

DO NOT REPEAT THESE USED TOPICS:
{used_list}

{beat_shape}

CRITICAL STORYTELLING & ANTI-SLOP RULES:
- ZERO AI-SLOP CLICHES: Ban silly chore/slipper jokes, "slapped into orbit", "Little did they know", "Chaos ensued", "Subscribe", and generic "Would you survive?" endings. Write natural, punchy human sentences with real curiosity and tension!
1. SHORT PUNCHY BEATS (55-65s RETENTION SWEET SPOT): 12 to 14 lines total, 6 to 12 words per line (130 to 165 words TOTAL). Confident first-person narrator (`me`), plus 2-3 crisp natural dialogue quotes (`Mom whispered, "..."`).
2. RECURRING SIGNATURE CAST:
   Always start with `"me"`, and cast 2 to 4 regulars: `me`, `bro`, `mom`, `dad`, `principal`, `bully` (or 1 guest if plot demands).
3. RULE OF THREE & PLANT/PAYOFF: Plant one specific prop (`"device"`) in lines 1-6 and bring it back cleanly at the twist and ending.
4. CLEAN FILMABLE VISUALS (avoid cartoon overlay clutter):
   - Held/world props: {', '.join(sorted(VALID_PROPS | {'microphone', 'tumbleweed', 'hitbox cube', 'countdown board'}))}
   - Minimal overlays (use sparingly, ONLY 1-2 times when a scene genuinely shows a screen/sign): `status ring` ("MUTED", "RECONNECTING...", "BLOCKED"), `countdown board`, `hitbox cube`, `stamp card`, `speech bubble`, `thought bubble`
   - Valid places ONLY from: {', '.join(sorted(VALID_BUILDS))}
   - Physical slapstick actions: walk, run, sneak, sit, give, point, yell, slap, knocked back, jump, trip, faint, hide, wave, shrug, throw, write, sleep, open door.
   NEVER write unfilmable abstractions — turn every joke into an exaggerated visual!
5. ZERO AI CLICHES ("Little did they know", "Chaos ensued", "Subscribe"). Write all numbers as words ("five", "twenty"). Use straight ASCII quotes `"..."` only.
6. `cast`: 3 to 5 characters. First MUST be `"me"`. Include `"name"`, `"preset"` ({', '.join(sorted(VALID_PRESETS))}), `"role"` ({', '.join(sorted(VALID_ROLES))}), `"personality"` ({', '.join(sorted(VALID_PERSONALITIES))}), `"style"` ({', '.join(sorted(VALID_STYLES))}), `"why"`.
7. `places`: 3 distinct builds from the Valid places list above (mix indoor rooms like `building:house:living room`, `room:classroom` + outdoor streets like `city:house`, `world:suburb`, `world:plaza`).

Return ONLY valid JSON:
{{
  "topic": "Short 4-6 word premise",
  "slug": "short_slug",
  "genre": "{mode}",
  "premise": "One-line rule + ironic reversal",
  "device": "slipper",
  "youtube": {{
    "title": "In This Town, ... (Intriguing Title) + 1 emoji + #Shorts",
    "description": "1 punchy curiosity hook + #Shorts #InThisTown #RobloxStory #BlockyWeird",
    "tags": ["in this town", "roblox story", "blocky 3d story", "BlockyWeird", "funny shorts"]
  }},
  "cast": [
    {{"name": "me", "preset": "kid", "role": "teen", "personality": "sly", "style": "normal", "why": "the sarcastic narrator testing every rule"}},
    {{"name": "mom", "preset": "mom", "role": "parent", "personality": "strict", "style": "sassy", "why": "strict mom ready to throw her slipper"}}
  ],
  "places": [
    {{"name": "the living room", "build": "building:house:living room", "time": "noon"}},
    {{"name": "the classroom", "build": "room:classroom", "time": "noon"}},
    {{"name": "the street", "build": "city:house", "time": "noon"}}
  ],
  "lines": [
    {{
      "line": "In this town, skipping chores summons Mom's heat-seeking slipper.",
      "place": "the living room",
      "time": "noon",
      "see": "In the living room, me freezes while mom raises a pink slipper with a red anger cloud.",
      "how": ["establish", "plant"],
      "props": ["slipper", "anger cloud"]
    }}
  ]
}}"""

    script = _call_llm_json(writer_prompt, temperature=0.9)
    lines = script.get("lines") or []
    if len(lines) < 6:
        raise ValueError(f"Stage 1 writer returned too few lines ({len(lines)})")
    return script


def sanitize_stage1_script(script):
    """Normalize Stage 1 script before TTS and world inspection, locking recurring Xenost cast looks."""
    genre = script.get("genre") if script.get("genre") in VALID_GENRES else "comedy"
    cast = []
    seen = set()
    for c in script.get("cast") or []:
        if not isinstance(c, dict):
            continue
        name = re.sub(r"[^a-z0-9_]", "", str(c.get("name", "")).lower()) or "kid"
        if name in seen:
            continue
        seen.add(name)
        if name in XENOST_CAST_ROSTER:
            locked = dict(XENOST_CAST_ROSTER[name])
            locked["acting"] = dict(XENOST_CAST_ROSTER[name]["acting"])
            cast.append(locked)
            continue
        preset = c.get("preset") if c.get("preset") in VALID_PRESETS else "kid"
        role = c.get("role") if c.get("role") in VALID_ROLES else "kid"
        pers = c.get("personality") if c.get("personality") in VALID_PERSONALITIES else "cheerful"
        style = c.get("style") if c.get("style") in VALID_STYLES else "normal"
        why = str(c.get("why") or "").strip() or f"the {preset} involved in the town rule"
        cast.append({
            "name": name,
            "preset": preset,
            "role": role,
            "personality": pers,
            "why": why,
            "acting": {"style": style},
        })
    if not cast or cast[0]["name"] != "me":
        cast = [c for c in cast if c["name"] != "me"]
        me_locked = dict(XENOST_CAST_ROSTER["me"])
        me_locked["acting"] = dict(XENOST_CAST_ROSTER["me"]["acting"])
        cast.insert(0, me_locked)
    if len(cast) < 2:
        bro_locked = dict(XENOST_CAST_ROSTER["bro"])
        bro_locked["acting"] = dict(XENOST_CAST_ROSTER["bro"]["acting"])
        cast.append(bro_locked)

    places = []
    used_builds = set()
    fallback_builds = ["city:house", "building:house:living room", "room:classroom", "world:market"]
    place_map = {}
    for p in script.get("places") or []:
        if not isinstance(p, dict) or not p.get("name"):
            continue
        pname = str(p["name"]).strip()
        bld = p.get("build") if p.get("build") in VALID_BUILDS else None
        if not bld or bld in used_builds:
            bld = next((b for b in fallback_builds if b not in used_builds), "world:plaza")
        used_builds.add(bld)
        item = {"name": pname, "build": bld, "lines": []}
        if p.get("time") in VALID_TIMES:
            item["time"] = p["time"]
        places.append(item)
        place_map[pname] = item

    if len(places) < 2:
        places = [
            {"name": "the street", "build": "city:house", "lines": []},
            {"name": "the living room", "build": "building:house:living room", "lines": []},
            {"name": "the classroom", "build": "room:classroom", "lines": []},
        ]
        place_map = {p["name"]: p for p in places}
    place_names = list(place_map.keys())

    clean_lines = []
    for idx, ln in enumerate(script.get("lines") or []):
        if not isinstance(ln, dict):
            continue
        txt = str(ln.get("line", "")).replace("*", "")
        txt = txt.replace("\u2018", "'").replace("\u2019", "'").replace("\u201c", '"').replace("\u201d", '"')
        txt = re.sub(r"[\u2010-\u2015\u2212-]+", " ", txt)
        txt = re.sub(r"\s+", " ", txt).strip()
        if not txt:
            continue
        pname = str(ln.get("place", "")).strip()
        if pname not in place_map:
            pname = place_names[min(idx // 3, len(place_names) - 1)]
        place_map[pname]["lines"].append(str(len(clean_lines) + 1))
        tm = ln.get("time") if ln.get("time") in VALID_TIMES else place_map[pname].get("time", "day")
        see = str(ln.get("see") or "").strip()
        if len(see.split()) < 4:
            see = f"In {pname}, {cast[0]['name']} reacts to the town rule."
        how = [h for h in (ln.get("how") or []) if h in VALID_HOW]
        if not how:
            how = ["establish", "action"] if idx == 0 else ["action", "reaction"]
        props = [p for p in (ln.get("props") or []) if p in VALID_THINGS]
        clean_lines.append({
            "line": txt, "place": pname, "time": tm,
            "see": see, "how": how, "props": props,
        })

    places = [p for p in places if p["lines"]]
    if not clean_lines:
        raise ValueError("No valid lines after Stage 1 sanitization")
    if genre == "comedy" and not re.search(r"(\?$|^(comment|like|follow)\b)", clean_lines[-1]["line"], re.I):
        clean_lines[-1]["line"] = clean_lines[-1]["line"].rstrip(".!") + ", right?"

    device = str(script.get("device") or "gold star").strip().lower()
    return {
        "topic": str(script.get("topic") or "Town Rule Secret"),
        "slug": str(script.get("slug") or "town_rule"),
        "genre": genre,
        "premise": str(script.get("premise") or script.get("topic") or "One strange town rule."),
        "device": device,
        "youtube": script.get("youtube") if isinstance(script.get("youtube"), dict) else {},
        "cast": cast,
        "places": places,
        "lines": clean_lines,
    }


def inspect_real_world(node_bin, stage1):
    """Build a stub story so `render.mjs world` outputs exact furniture marks and room dimensions."""
    main_who = stage1["cast"][0]["name"]
    stub_beats = []
    for ln in stage1["lines"]:
        stub_beats.append({
            "line": ln["line"],
            "place": ln["place"],
            "scene": "story",
            "style": "town",
            "shots": [{"on": 0, "frame": "wide", "who": [main_who], "face": "grin", "does": f"{main_who} walks in"}],
        })
    stub_story = {
        "title": stage1["youtube"].get("title", "Roblox Story"),
        "format": "vertical",
        "fps": 30,
        "captions": True,
        "captionWords": 1,
        "music": "audio/bg.mp3",
        "musicVolume": 0.14,
        "cast": stage1["cast"],
        "places": stage1["places"],
        "beats": stub_beats,
    }
    save_json(os.path.join(RS_DIR, "story.json"), stub_story)
    world_txt = ""
    world_json = {}
    try:
        run_cmd([node_bin, "plan-scene.mjs", "story", "--force"])
        run_cmd([node_bin, "render.mjs", "world"])
        wtxt_path = os.path.join(RS_DIR, "world.txt")
        wjson_path = os.path.join(RS_DIR, "world.json")
        if os.path.exists(wtxt_path):
            with open(wtxt_path, "r", encoding="utf-8") as f:
                world_txt = f.read()
        if os.path.exists(wjson_path):
            world_json = load_json(wjson_path, {}) or {}
    except Exception as exc:
        print(f"World inspection warning (using coordinate fallback marks): {exc}", flush=True)
    return world_txt, world_json


def _valid_marks_by_place(world_json):
    marks = {}
    for pl, info in (world_json or {}).items():
        s = {"center"}
        for pc in info.get("pieces") or []:
            pid = pc.get("id")
            if pid:
                s.add(pid)
                for mk in (pc.get("marks") or {}).keys():
                    s.add(f"{pid}:{mk}")
        marks[pl] = s
    return marks


def direct_v38_shots(stage1, timing_lines, world_txt):
    """Stage 2: Generate full v3.8 `directed: true` visual choreography synced to exact voice timings."""
    timed_lines = []
    for i, ln in enumerate(stage1["lines"]):
        tl = timing_lines[i] if i < len(timing_lines) else {"start": 0.0, "end": 3.0, "words": []}
        dur = round(max(0.8, tl["end"] - tl["start"]), 2)
        words = [
            [_norm_word(w["word"]), round(float(w["start"]) - tl["start"], 2)]
            for w in (tl.get("words") or []) if _norm_word(w["word"])
        ]
        timed_lines.append({
            "index": i + 1,
            "line": ln["line"],
            "place": ln["place"],
            "time": ln["time"],
            "see": ln["see"],
            "how": ln["how"],
            "props": ln["props"],
            "dur_s": dur,
            "words_t": words,
        })

    compact_cast = [{"name": c["name"], "preset": c["preset"], "role": c["role"]} for c in stage1["cast"]]
    world_summary = (world_txt or "")[:1200]
    batch_size = 7 if len(timed_lines) > 7 else len(timed_lines)
    all_beats = []
    for start_i in range(0, len(timed_lines), batch_size):
        if start_i > 0:
            time.sleep(3)
        chunk = timed_lines[start_i:start_i + batch_size]
        director_prompt = f"""You are the Lead 3D Animation Director for `roblox-shorts` v3.8 in `"directed": true` mode.
Every single visual comes ONLY from your structured JSON (`blocking`, `move`, `has`, `act`, `face`, `camera`, `frame`, `sfx`). The engine does NOT read free-text `"does"`.

STORY METADATA:
- genre: {stage1["genre"]}
- premise: {stage1["premise"]}
- device (MUST appear visibly 3+ times and in final beat): {stage1["device"]}
- cast: {json.dumps(compact_cast, separators=(",", ":"), ensure_ascii=False)}

ACTUAL GENERATED SETS & VALID FURNITURE MARKS (`world.txt`):
{world_summary or "(Outdoor/open sets — use coordinate marks like [-2.5, 1], [2.5, 1], [0, -1] or 'center')"}

SPOKEN LINES ({start_i + 1}..{start_i + len(chunk)} of {len(timed_lines)}) WITH WORD TIMINGS (`dur_s` and `[word, t_s]`):
{json.dumps(chunk, separators=(",", ":"), ensure_ascii=False)}

STRICT v3.8 DIRECTING RULES:
1. CUT TIMING: Each shot >= 0.7s long! Shot 1 starts at `"on": 0`. Shots 2+ use `"on": "<exact_word_from_line>"` where consecutive cuts are >= 0.70s apart and last shot has >= 0.60s before `dur_s`.
   - When `place` changes from previous line, Shot 1 MUST use `"frame": "wide"` (and `"camera": "wide"` or `"two"` or `"front"`).
2. `blocking`: Give EVERY person in `who` a position in the place (`blocking` on line or shot):
   `{{"me": {{"at": [-2.0, 1.0], "pose": "stand", "facing": "maya"}}}}`
   - `at`: `"center"`, `[x, z]` (keep x within -5..5, z within -4..4 indoors), OR an EXACT mark listed in `world.txt` above (like `dining:a`, `sofa:1`, `desk`). NEVER invent furniture not in `world.txt`!
   - `pose`: `"stand"` | `"sit"` | `"lie"`. Leave `"facing"` out or set `"facing": "<other_name>"` / `"camera"`.
3. LIVE FACES & MOUTHS (ANTI-FREEZE RULE):
   - EVERY shot has `"face": {{"<who>": "<emotion>"}}` ONLY from: {', '.join(sorted(VALID_FACES))}.
   - Characters MUST change expressions across cuts AND mid-shot on long shots (`>1.6s`) via `"act": {{"<who>": [{{"on": "<word>", "face": "<new_emotion>", "pose": "<gesture>"}}]}}`.
   - `"talk"`: Set `"talk": "<name>"` ONLY when a character in the shot is actually speaking quoted dialogue (`"..."`) or shouting a reaction! Leave `"talk"` omitted or `""` during plain narration.
4. REAL GESTURES, LOOPS, SEQUENCES & SLAPSTICK MOVEMENT:
   - `"act"`: `{{"me": [{{"on": 0, "pose": "point_accuse"}}, {{"on": "<word>", "loop": "shake", "face": "shock"}}]}}`
     * `pose` ONLY from {', '.join(sorted(VALID_GESTURES))}.
     * `loop` ONLY from {', '.join(sorted(VALID_LOOPS))}.
     * `seq` ONLY from {', '.join(sorted(VALID_SEQUENCES))} (use `"slap"` + `"knocked_back"` or `"jump"` on comedic slapstick hits!).
     * Optional `reach`: `{{"armR": "<person_or_prop>"}}`, `rise`: 0..6, `drop`: 0..2, `tilt`: [-25..25, 0].
   - `"move"`: `{{"me": {{"to": [2.5, 0], "speed": "walk"|"sneak"|"hurry"|"run", "pose": "stand"}}}}` OR `"leave"` | `"run off"` | `"faint"` | `"trip"` | `"hide"` | `{{"approach": "<name>", "run": true}}`.
5. PROPS & ASHYYY / XENOST COMIC GAGS (`has`):
   - Built-in & custom 3D props: {', '.join(sorted(VALID_PROPS | {'microphone', 'tumbleweed', 'hitbox cube', 'countdown board'}))}
     * Held props: `{{"thing": "<prop>", "hold": true|"hug"|"lift"|"up", "owner": "<name>"}}` (MAX 1 held prop per person! Drop previous with `"gone": true` before holding a new one).
     * World 3D gags (`"hold": false`): `"tumbleweed"`, `"hitbox cube"` (giant blue wireframe box!), `"countdown board"` (`{{"thing": "countdown board", "hold": false, "text": "9 DAYS"}}`).
   - Screen viral overlays & HUD badges (do NOT take hand slot! Pair freely with any held prop — use 1 every 3-5 shots AND ALWAYS put a `stamp card`, `pop word`, or `sticker badge` on Shot 1 of Line 1 to hook viewers!):
     * `"status ring"` -> `{{"thing": "status ring", "text": "MUTED", "color": "#ff3b30", "owner": "me"}}` (digital HUD badge!)
     * `"stamp card"` -> `{{"thing": "stamp card", "text": "BANNED!", "color": "#e0242b"}}` (rubber stamp slam!)
     * `"pop word"` -> `{{"thing": "pop word", "text": "THAT NIGHT", "color": "#ffd21f"}}` (glowing rule/time-skip pop text!)
     * `"sticker badge"` -> `{{"thing": "sticker badge", "icon": "cross"|"check"|"skull"|"dollar"|"star"|"fire"|"heart"|"bolt", "owner": "me"}}` (glowing vector sticker!)
     * `"anger cloud"` -> `{{"thing": "anger cloud", "owner": "mom"}}` (furious head rage cloud!)
     * `"shock lines"` -> `{{"thing": "shock lines", "owner": "me"}}` (impact speed-line burst!)
     * `"sweat drops"` -> `{{"thing": "sweat drops", "owner": "me"}}` (nervous sweat drops!)
     * `"question marks"` -> `{{"thing": "question marks", "owner": "me"}}` (`???` bubble)
     * `"speech bubble"` / `"thought bubble"` / `"chant bubbles"` -> `{{"thing": "speech bubble", "text": "WAIT WHAT?!", "owner": "mom"}}`
   - Every prop/word in `"line"` that matches a built-in prop, `"microphone"`, or `"tumbleweed"` MUST appear in that line's `"has"`!
6. CAMERA & SFX:
   - `"subject"`: who/what the shot is about (`who[0]` or a prop in `"has"`). Never set a shot subject who isn't in `"who"` or `"has"`.
   - `"camera"` ONLY from {', '.join(sorted(VALID_CAMERAS))} (`two` requires 2+ people in `who`; `over` requires `"over": "<name_in_who>"` and 2+ people).
   - `"frame"` ONLY from {', '.join(sorted(VALID_FRAMES))}.
   - `"sfx"` (sparingly on key impacts/reveals/storms/crowds!) ONLY from {', '.join(sorted(VALID_SFX))}.

Return ONLY valid JSON:
{{
  "beats": [
    {{
      "line": "exact spoken line 1",
      "place": "the street",
      "time": "day",
      "see": "what sound-off viewer sees",
      "how": ["establish", "plant"],
      "blocking": {{"me": {{"at": [0, 1], "pose": "stand"}}}},
      "shots": [
        {{
          "on": 0,
          "who": ["me"],
          "subject": "me",
          "camera": "wide",
          "frame": "wide",
          "face": {{"me": "smirk"}},
          "has": [{{"thing": "bomb", "hold": true, "owner": "me"}}],
          "act": {{"me": [{{"on": 0, "pose": "hold_up"}}]}},
          "sfx": "pop"
        }}
      ]
    }}
  ]
}}"""
        res = _call_llm_json(director_prompt, temperature=0.65, max_tokens=1800)
        all_beats.extend(res.get("beats") or [])
    return {"beats": all_beats}


def sanitize_directed_story(stage1, raw_directed, timing_lines, world_json, run_mode="short"):
    """Deterministically enforce all v3.8 `directed: true` invariants so plan-scene & render.mjs pass cleanly."""
    valid_marks = _valid_marks_by_place(world_json)
    cast = stage1["cast"]
    cast_names = [c["name"] for c in cast]
    cast_set = set(cast_names)
    places = stage1["places"]
    place_set = {p["name"] for p in places}
    raw_beats = raw_directed.get("beats") if isinstance(raw_directed, dict) else None
    if not isinstance(raw_beats, list):
        raw_beats = []

    def sanitize_mark(place_name, raw_at, fallback_idx=0):
        presets = [[-2.4, 1.2], [2.4, 1.2], [0.0, -1.5], [-3.2, -1.0], [3.2, -1.0]]
        if isinstance(raw_at, list) and len(raw_at) >= 2:
            try:
                x = max(-6.5, min(6.5, float(raw_at[0])))
                z = max(-5.0, min(5.0, float(raw_at[1])))
                return [round(x, 2), round(z, 2)]
            except Exception:
                return presets[fallback_idx % len(presets)]
        if isinstance(raw_at, str) and raw_at.strip():
            s = raw_at.strip()
            if s in valid_marks.get(place_name, {"center"}):
                return s
        return presets[fallback_idx % len(presets)]

    def sanitize_act_map(raw_act, who_set, line_words_set):
        if not isinstance(raw_act, dict):
            return None
        out = {}
        for nm, keys in raw_act.items():
            if nm not in who_set:
                continue
            arr = keys if isinstance(keys, list) else [keys]
            clean_keys = []
            for k in arr:
                if isinstance(k, str) and k in VALID_GESTURES:
                    clean_keys.append({"on": 0, "pose": k})
                    continue
                if not isinstance(k, dict):
                    continue
                ck = {}
                on_v = k.get("on", 0)
                if isinstance(on_v, (int, float)) and 0 <= float(on_v) <= 8:
                    ck["on"] = round(float(on_v), 2)
                elif isinstance(on_v, str) and _norm_word(on_v) in line_words_set:
                    ck["on"] = _norm_word(on_v)
                else:
                    ck["on"] = 0
                if isinstance(k.get("pose"), str) and k["pose"] in VALID_GESTURES:
                    ck["pose"] = k["pose"]
                if isinstance(k.get("loop"), str) and k["loop"] in VALID_LOOPS:
                    ck["loop"] = k["loop"]
                if isinstance(k.get("seq"), str) and k["seq"] in VALID_SEQUENCES:
                    ck["seq"] = k["seq"]
                if isinstance(k.get("face"), str) and k["face"] in VALID_FACES:
                    ck["face"] = k["face"]
                if isinstance(k.get("rise"), (int, float)) and 0 <= float(k["rise"]) <= 12:
                    ck["rise"] = round(float(k["rise"]), 2)
                if isinstance(k.get("drop"), (int, float)) and 0 <= float(k["drop"]) <= 3:
                    ck["drop"] = round(float(k["drop"]), 2)
                if k.get("ease") in {"cut", "snap", "smooth", "slow", "bounce"}:
                    ck["ease"] = k["ease"]
                if any(x in ck for x in ("pose", "loop", "seq", "face", "rise", "drop")):
                    clean_keys.append(ck)
            if clean_keys:
                out[nm] = clean_keys
        return out or None

    ledger_blocking = {}  # place -> { name: mark }
    place_held = {}       # place -> { owner: prop_name }
    prev_place = None
    prev_time = None
    prev_face = {}        # name -> last face emotion
    is_film = (run_mode == "film")
    all_frames = []
    face_shot_count = 0
    gshot = {"horror": 2.0, "heartfelt": 2.0, "action": 0.9, "adventure": 1.3, "heist": 1.4}.get(stage1["genre"], 1.1)
    distinct_faces = ["grin", "shock", "angry", "laugh", "scared", "sad", "wink", "determined"]
    beats = []

    for idx, s1 in enumerate(stage1["lines"]):
        rb = raw_beats[idx] if idx < len(raw_beats) and isinstance(raw_beats[idx], dict) else {}
        pname = rb.get("place") if rb.get("place") in place_set else s1["place"]
        tm = rb.get("time") if rb.get("time") in VALID_TIMES else s1["time"]
        see = str(rb.get("see") or s1["see"]).strip()
        how = [h for h in (rb.get("how") or s1["how"]) if h in VALID_HOW] or list(s1["how"])
        if idx > 0 and pname != prev_place and "establish" not in how:
            how.insert(0, "establish")

        tl = timing_lines[idx] if idx < len(timing_lines) else {"start": 0.0, "end": 3.0, "words": []}
        line_start = float(tl["start"])
        line_end = float(timing_lines[idx + 1]["start"]) if idx + 1 < len(timing_lines) else float(tl["end"]) + 0.3
        dur = max(0.75, line_end - line_start)
        want_shots = max(1, int(round(dur / gshot)))
        most_shots = max(1, int(math.floor(dur / 0.62)))

        line_words_all = [_norm_word(w) for w in s1["line"].split() if _norm_word(w)]
        line_words_set = set(line_words_all)
        word_pairs = [
            (_norm_word(w["word"]), float(w["start"]))
            for w in (tl.get("words") or [])
            if _norm_word(w["word"]) in line_words_set
        ]

        def word_time(on_val, after_t):
            if on_val == 0 or on_val is None:
                return line_start
            nw = _norm_word(on_val)
            for wd, wt in word_pairs:
                if wd == nw and wt > after_t + 1e-3:
                    return wt
            for wd, wt in word_pairs:
                if wd == nw:
                    return wt
            return None

        lb = ledger_blocking.setdefault(pname, {})
        beat_blocking = {}
        raw_bb = rb.get("blocking") if isinstance(rb.get("blocking"), dict) else {}
        for k_i, (nm, binfo) in enumerate(raw_bb.items()):
            if nm not in cast_set or not isinstance(binfo, dict):
                continue
            pose = binfo.get("pose") if binfo.get("pose") in {"stand", "sit", "lie"} else "stand"
            at = sanitize_mark(pname, binfo.get("at"), k_i)
            entry = {"at": at, "pose": pose}
            if binfo.get("facing") == "camera" or binfo.get("facing") in cast_set:
                entry["facing"] = binfo["facing"]
            beat_blocking[nm] = entry
            lb[nm] = entry

        # Collect props explicitly named in the spoken line so say-it-show-it passes
        line_lower = s1["line"].lower()
        physical_things = VALID_PROPS | {"microphone", "tumbleweed", "hitbox cube", "countdown board"}
        required_props = [p for p in physical_things if re.search(rf"\b{re.escape(p)}s?\b", line_lower)]

        held = place_held.setdefault(pname, {})
        raw_shots = rb.get("shots") if isinstance(rb.get("shots"), list) and rb["shots"] else [{}]
        shots = []
        last_cut_t = -99.0
        used_on = set()

        def pick_face(actor, offset=0):
            f_prev = prev_face.get(actor)
            for k in range(len(distinct_faces)):
                cand_f = distinct_faces[(idx + offset + k) % len(distinct_faces)]
                if cand_f != f_prev:
                    return cand_f
            return "shock"

        for sk, rs in enumerate(raw_shots):
            if not isinstance(rs, dict):
                continue
            if sk == 0:
                on_val = 0
                cut_t = line_start
            else:
                if len(shots) >= most_shots:
                    continue
                cand = _norm_word(rs.get("on", ""))
                ct = word_time(cand, last_cut_t) if cand and cand not in used_on else None
                if ct is None or (ct - last_cut_t) < 0.72 or (line_end - ct) < 0.58:
                    # Find a clean timing-safe spoken word
                    found = None
                    for wd, wt in word_pairs[1:]:
                        if len(wd) > 2 and wd not in used_on and (wt - last_cut_t) >= 0.72 and (line_end - wt) >= 0.58:
                            found = (wd, wt)
                            break
                    if not found:
                        continue
                    cand, ct = found
                used_on.add(cand)
                on_val = cand
                cut_t = ct

            last_cut_t = cut_t
            who_raw = rs.get("who") if isinstance(rs.get("who"), list) else ([rs.get("who")] if rs.get("who") else [])
            who = []
            for w in who_raw:
                if w in cast_set and w not in who:
                    who.append(w)
            if not who and shots:
                who = list(shots[-1]["who"])
            if not who:
                who = [cast_names[0]]

            shot_blocking = {}
            raw_sb = rs.get("blocking") if isinstance(rs.get("blocking"), dict) else {}
            for w_i, w in enumerate(who):
                if w in raw_sb and isinstance(raw_sb[w], dict):
                    sb = raw_sb[w]
                    at = sanitize_mark(pname, sb.get("at"), w_i)
                    pose = sb.get("pose") if sb.get("pose") in {"stand", "sit", "lie"} else "stand"
                    sbe = {"at": at, "pose": pose}
                    if sb.get("facing") == "camera" or sb.get("facing") in cast_set:
                        sbe["facing"] = sb["facing"]
                    shot_blocking[w] = sbe
                    lb[w] = sbe
                elif w not in lb:
                    at = sanitize_mark(pname, None, cast_names.index(w) if w in cast_names else w_i)
                    sbe = {"at": at, "pose": "stand"}
                    if sk == 0 and w not in beat_blocking:
                        beat_blocking[w] = sbe
                    else:
                        shot_blocking[w] = sbe
                    lb[w] = sbe

            # Enforce face per actor + avoid repeating frozen faces across shots
            raw_face = rs.get("face") if isinstance(rs.get("face"), dict) else {}
            face_map = {}
            for w_i, w in enumerate(who):
                f = raw_face.get(w) if raw_face.get(w) in VALID_FACES else None
                if not f or f == prev_face.get(w):
                    f = pick_face(w, sk + w_i)
                face_map[w] = f
                prev_face[w] = f

            frame = rs.get("frame") if rs.get("frame") in VALID_FRAMES else "medium"
            camera = rs.get("camera") if rs.get("camera") in VALID_CAMERAS else "front"
            if sk == 0 and (idx == 0 or pname != prev_place):
                frame = "wide"
                camera = "two" if len(who) >= 2 else "wide"
            if frame == "face" and face_shot_count >= max(2, len(all_frames) // 3):
                frame = "medium"
            if len(all_frames) >= 2 and frame == all_frames[-1] == all_frames[-2] and frame != "medium":
                frame = "medium"
            if len(all_frames) >= 4 and all(x == "medium" for x in all_frames[-4:]) and frame == "medium":
                frame = "wide"

            if camera == "two" and len(who) < 2:
                camera = "front"
            if camera == "over":
                ov = rs.get("over") if rs.get("over") in who else (who[1] if len(who) > 1 else None)
                if not ov or len(who) < 2:
                    camera = "front"
            if frame == "wide" and camera in {"front", "left", "right"} and sk == 0 and pname != prev_place:
                camera = "wide"

            subject = rs.get("subject") if rs.get("subject") in who else who[0]

            # Sanitize props (`has`): screen overlays never occupy hands; max 1 held item per owner at a time!
            has_list = []
            raw_has = rs.get("has") if isinstance(rs.get("has"), list) else []
            for h in raw_has:
                if isinstance(h, str):
                    h = {"thing": h, "hold": (h not in SCREEN_OVERLAY_PROPS and h not in NON_HELD_3D_PROPS), "owner": who[0]}
                if not isinstance(h, dict):
                    continue
                th = str(h.get("thing", "")).lower().strip()
                if th not in VALID_THINGS:
                    continue
                owner = h.get("owner") if h.get("owner") in cast_set else who[0]
                item = {"thing": th}
                if th in SCREEN_OVERLAY_PROPS:
                    item["owner"] = owner
                    if h.get("text"):
                        item["text"] = str(h["text"])[:48]
                    if h.get("icon"):
                        item["icon"] = str(h["icon"])[:24]
                    if h.get("color"):
                        item["color"] = str(h["color"])
                    if isinstance(h.get("n"), int) and 1 <= h["n"] <= 7:
                        item["n"] = h["n"]
                    has_list.append(item)
                    continue
                if h.get("gone") is True:
                    item["gone"] = True
                    if held.get(owner) == th:
                        held.pop(owner, None)
                elif th in NON_HELD_3D_PROPS:
                    item["hold"] = False
                    if h.get("text"):
                        item["text"] = str(h["text"])[:24]
                    if h.get("color"):
                        item["color"] = str(h["color"])
                    if isinstance(h.get("size"), (int, float)) and 0.4 <= float(h["size"]) <= 3.5:
                        item["size"] = round(float(h["size"]), 2)
                elif h.get("at") in {"table", "wall", "side"}:
                    item["at"] = h["at"]
                    item["owner"] = owner
                    if held.get(owner) == th:
                        held.pop(owner, None)
                else:
                    hold_v = h.get("hold")
                    want_hold = hold_v if hold_v in {True, False, "hug", "lift", "up"} else True
                    if want_hold:
                        prev_h = held.get(owner)
                        if prev_h and prev_h != th:
                            has_list.append({"thing": prev_h, "gone": True})
                        held[owner] = th
                        item["hold"] = want_hold
                        item["owner"] = owner
                    else:
                        item["hold"] = False
                        item["owner"] = owner
                has_list.append(item)

            if sk == 0:
                present_things = {h["thing"] for h in has_list if not h.get("gone")}
                for rp in required_props:
                    if rp not in present_things:
                        if rp in NON_HELD_3D_PROPS:
                            has_list.append({"thing": rp, "hold": False})
                            continue
                        prev_h = held.get(who[0])
                        if prev_h and prev_h != rp:
                            has_list.append({"thing": prev_h, "gone": True})
                        held[who[0]] = rp
                        has_list.append({"thing": rp, "hold": True, "owner": who[0]})

            # Sanitize `move`
            move_map = {}
            raw_mv = rs.get("move") if isinstance(rs.get("move"), dict) else {}
            for w, mv in raw_mv.items():
                if w not in who:
                    continue
                if isinstance(mv, str) and mv in {"leave", "run off", "faint", "trip", "hide"}:
                    move_map[w] = mv
                elif isinstance(mv, dict) and mv.get("approach") in cast_set and mv["approach"] != w:
                    move_map[w] = {"approach": mv["approach"], **({"run": True} if mv.get("run") else {})}
                elif isinstance(mv, dict) and "to" in mv:
                    spd = mv.get("speed") if mv.get("speed") in {"sneak", "walk", "hurry", "run"} else "walk"
                    to_m = sanitize_mark(pname, mv["to"], 1)
                    pose_m = mv.get("pose") if mv.get("pose") in {"stand", "sit", "lie"} else "stand"
                    move_map[w] = {"to": to_m, "speed": spd, "pose": pose_m}
                    lb[w] = {"at": to_m, "pose": pose_m}

            act_map = sanitize_act_map(rs.get("act"), set(who), line_words_set)

            # Satisfy plan-scene.mjs --strict verb checks on the primary shot if Stage 1 mentions them
            if sk == 0:
                actor0 = who[0]
                verb_txt = f"{line_lower} {see.lower()}"
                if re.search(r"\b(hid|hide|hides|hiding)\b", verb_txt) and actor0 not in move_map:
                    move_map[actor0] = "hide"
                if re.search(r"\b(walk|walks|walked|walking|ran|run|runs|running|rushed|sneak|sneaks|sneaked|snuck)\b", verb_txt) and actor0 not in move_map:
                    spd = "sneak" if "sneak" in verb_txt or "snuck" in verb_txt else ("run" if re.search(r"\b(ran|run|runs|running|rushed)\b", verb_txt) else "walk")
                    to_m = sanitize_mark(pname, [2.2, 1.0], 1)
                    move_map[actor0] = {"to": to_m, "speed": spd, "pose": "stand"}
                    lb[actor0] = {"at": to_m, "pose": "stand"}
                if re.search(r"\b(yell|yelled|yells|shout|shouted|shouts|scream|screamed|screams|yelling|shouting|screaming)\b", verb_txt):
                    if not any(v in {"scream", "shout"} for v in face_map.values()):
                        face_map[actor0] = "shout"
                if re.search(r"\b(laugh|laughed|laughs|laughing)\b", verb_txt):
                    if not any(v in {"laugh", "epic", "xd"} for v in face_map.values()):
                        face_map[actor0] = "laugh"
                if re.search(r"\b(smile|smiles|smiled|smiling|grin|grins|grinned|grinning)\b", verb_txt):
                    if not any(v in {"smile", "grin", "happy", "laugh"} for v in face_map.values()):
                        face_map[actor0] = "grin"
                if re.search(r"\b(cry|cries|cried|crying|sob|sobs|sobbed|sobbing)\b", verb_txt):
                    if not any(v in {"cry", "sad", "frown"} for v in face_map.values()):
                        face_map[actor0] = "cry"
                if re.search(r"\b(throw|throws|threw|throwing)\b", verb_txt):
                    ev_cur = json.dumps(act_map or {})
                    if "throw" not in ev_cur:
                        act_map = act_map or {}
                        act_map.setdefault(actor0, []).append({"on": 0, "pose": "throw_release"})

            shot_obj = {
                "on": on_val,
                "who": who,
                "subject": subject,
                "camera": camera,
                "frame": frame,
                "face": face_map,
            }
            if camera == "over":
                shot_obj["over"] = rs.get("over") if rs.get("over") in who else who[1]
            if shot_blocking:
                shot_obj["blocking"] = shot_blocking
            if act_map:
                shot_obj["act"] = act_map
            if has_list:
                shot_obj["has"] = has_list
            if move_map:
                shot_obj["move"] = move_map
            if isinstance(rs.get("talk"), str) and (rs["talk"] == "" or rs["talk"] in who):
                shot_obj["talk"] = rs["talk"]
            if rs.get("sfx") in VALID_SFX:
                shot_obj["sfx"] = rs["sfx"]

            shots.append(shot_obj)
            all_frames.append(frame)
            if frame == "face":
                face_shot_count += 1

        if not shots:
            w0 = cast_names[0]
            if w0 not in lb:
                lb[w0] = {"at": [0, 1.0], "pose": "stand"}
                beat_blocking[w0] = lb[w0]
            f0 = pick_face(w0, 0)
            prev_face[w0] = f0
            fr0 = "wide" if (idx == 0 or pname != prev_place) else "medium"
            shots = [{
                "on": 0, "who": [w0], "subject": w0, "camera": "wide" if fr0 == "wide" else "front",
                "frame": fr0, "face": {w0: f0}, "act": {w0: [{"on": 0, "pose": "point_accuse"}]},
            }]
            all_frames.append(fr0)
            last_cut_t = line_start

        # Auto-fill additional reaction/angle cuts up to plan-check want_shots
        cam_cycle = ["left", "right", "low", "front"]
        gest_cycle = ["point_accuse", "shrug", "hands_on_head", "rant_fist", "arms_up"]
        while len(shots) < min(want_shots, most_shots):
            next_cands = [
                (wd, wt) for wd, wt in word_pairs[1:]
                if len(wd) > 2 and wd not in used_on and (wt - last_cut_t) >= 0.70 and (line_end - wt) >= 0.58
            ]
            if not next_cands:
                break
            wd, wt = next_cands[0]
            used_on.add(wd)
            last_cut_t = wt
            prev_s = shots[-1]
            actor = prev_s["who"][1] if len(prev_s["who"]) > 1 else prev_s["who"][0]
            nf = pick_face(actor, len(shots))
            prev_face[actor] = nf
            if prev_s["frame"] != "medium":
                fr = "medium"
            elif face_shot_count < max(2, len(all_frames) // 3) and len(all_frames) % 2 == 1:
                fr = "face"
                face_shot_count += 1
            else:
                fr = "wide"
            shots.append({
                "on": wd,
                "who": [actor],
                "subject": actor,
                "camera": cam_cycle[(idx + len(shots)) % len(cam_cycle)],
                "frame": fr,
                "face": {actor: nf},
                "act": {actor: [{"on": 0, "pose": gest_cycle[(idx + len(shots)) % len(gest_cycle)]}]},
            })
            all_frames.append(fr)

        # Handle time jumps cleanly: prepend a clock insert if space allows, else keep consistent time
        if idx > 0 and prev_time and tm != prev_time:
            if len(shots) >= 2 and (word_time(shots[1]["on"], line_start) or 0) - line_start >= 0.72:
                is_thing0 = shots[0].get("subject") not in shots[0].get("who", [])
                if not is_thing0:
                    t_map = {"morning": "8:00", "day": "12:00", "noon": "12:00", "evening": "18:00", "night": "21:30"}
                    clock_shot = {
                        "on": 0, "who": [], "subject": "clock", "camera": "front", "frame": "medium",
                        "has": [{"thing": "clock", "at": "wall", "from": t_map.get(prev_time, "12:00"), "to": t_map.get(tm, "21:30"), "spin": 0.6}],
                    }
                    old0 = dict(shots[0])
                    old0["on"] = shots[1]["on"]
                    shots = [clock_shot, old0] + shots[2:]
                if "insert" not in how:
                    how.insert(0, "insert")
            else:
                tm = prev_time

        # Ensure duration bounds never fail plan-check
        beat_holds = len(shots) if len(shots) < want_shots else None

        # Ensure every actor on a shot lasting >1.35s swaps face mid-shot so faceHold never complains
        for sk, sh in enumerate(shots):
            t0 = line_start if sk == 0 else (word_time(sh["on"], line_start) or line_start)
            t1 = (word_time(shots[sk + 1]["on"], t0) if sk + 1 < len(shots) else None) or line_end
            if (t1 - t0) > 1.35 and word_pairs:
                mid_w = next(
                    (wd for wd, wt in word_pairs if len(wd) > 2 and (t0 + 0.50) <= wt <= (t1 - 0.30)),
                    None,
                )
                if mid_w:
                    for a_i, actor in enumerate(sh["who"]):
                        act_d = sh.setdefault("act", {})
                        arr = act_d.setdefault(actor, [])
                        if not any(isinstance(x, dict) and "face" in x for x in arr):
                            alt_f = pick_face(actor, sk + a_i + 1)
                            prev_face[actor] = alt_f
                            arr.append({
                                "on": mid_w,
                                "face": alt_f,
                                "pose": gest_cycle[(sk + a_i) % len(gest_cycle)],
                            })

        # Normalize `how` list so every listed picture type is backed by actual shots
        prev_subj_last = beats[-1]["shots"][-1].get("subject") if beats else None
        ev_str = json.dumps(shots)
        valid_how = []
        for h in how:
            if h == "establish" and not (
                (len(shots) > 0 and (shots[0].get("frame") == "wide" or shots[0].get("camera") in {"wide", "two", "top"}))
                or (len(shots) > 1 and shots[0].get("subject") not in shots[0].get("who", []) and shots[1].get("frame") == "wide")
            ):
                continue
            if h == "action" and not any(k in ev_str for k in ('"pose"', '"seq"', '"move"', '"loop"')):
                continue
            if h in {"cause", "result"} and len(shots) < 2:
                continue
            if h == "reaction" and not any(
                len(q.get("who", [])) == 1 and q.get("frame", "medium") in {"face", "medium"}
                and q.get("subject") != (shots[j - 1].get("subject") if j > 0 else prev_subj_last)
                for j, q in enumerate(shots) if q.get("subject") in q.get("who", [])
            ):
                continue
            if h == "insert" and not any(q.get("subject") not in q.get("who", []) for q in shots):
                continue
            if h in {"metaphor", "plant", "payoff"} and '"has"' not in ev_str:
                continue
            if h == "pov" and not any(q.get("camera") == "over" for q in shots):
                continue
            if h == "chase" and '"run"' not in ev_str and '"hurry"' not in ev_str and '"approach"' not in ev_str:
                continue
            if h not in valid_how:
                valid_how.append(h)

        if idx > 0 and pname != prev_place:
            if shots[0].get("subject") not in shots[0].get("who", []) and "insert" not in valid_how:
                valid_how.insert(0, "insert")
            elif "establish" not in valid_how:
                valid_how.insert(0, "establish")
        if not valid_how:
            valid_how = ["action"] if any(k in ev_str for k in ('"pose"', '"seq"', '"move"', '"loop"')) else ["reveal"]

        beat_obj = {
            "line": s1["line"],
            "place": pname,
            "scene": "story",
            "style": "town",
            "time": tm,
            "see": see,
            "how": valid_how,
            "shots": shots,
        }
        if beat_blocking:
            beat_obj["blocking"] = beat_blocking
        if beat_holds is not None:
            beat_obj["holds"] = beat_holds
        beats.append(beat_obj)
        prev_place = pname
        prev_time = tm

    # Rebuild places[i].lines from final beats so places-check.mjs matches 100%
    p_lines = {p["name"]: [] for p in places}
    for b_i, b in enumerate(beats):
        p_lines.setdefault(b["place"], []).append(str(b_i + 1))
    final_places = []
    for p in places:
        if p_lines.get(p["name"]):
            p_copy = dict(p)
            p_copy["lines"] = p_lines[p["name"]]
            final_places.append(p_copy)

    out_story = {
        "directed": True,
        "look": "natural",
        "title": str(stage1["youtube"].get("title") or ("Roblox 3D Film" if is_film else "In This Town... #Shorts")),
        "genre": stage1["genre"],
        "premise": stage1["premise"],
        "device": stage1["device"],
        "taste": FILM_TASTE if is_film else XENOST_TASTE,
        "format": "wide" if is_film else "vertical",
        "fps": 24 if is_film else 30,
        "captions": True,
        "captionWords": 1,
        "music": "audio/bg.mp3",
        "musicVolume": 0.14 if is_film else 0.16,
        "cast": cast,
        "places": final_places,
        "beats": beats,
    }
    if is_film:
        out_story["captionSize"] = 0.068
    return out_story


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
    pause_s = 0.20
    pause_samples = np.zeros(int(sr_out * pause_s), dtype=np.float32)
    tail_samples = np.zeros(int(sr_out * 0.55), dtype=np.float32)

    all_audio = []
    lines = []
    t = 0.0

    for idx, beat in enumerate(story["beats"]):
        text = beat["line"]
        samples, sr = tts.create(text, voice="am_adam", speed=1.04, lang="en-us")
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


def main():
    parser = argparse.ArgumentParser(description="BlockyWeird 3D Shorts & Film Pipeline")
    parser.add_argument("--mode", choices=["short", "film"], default=os.environ.get("RUN_MODE", "short"))
    args = parser.parse_args()
    run_mode = args.mode
    is_film = (run_mode == "film")
    print(f"=== BlockyWeird Pipeline Mode: {run_mode.upper()} ===", flush=True)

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
        stage1 = None
        min_words = 220 if is_film else 60
        for attempt in range(1, 5):
            try:
                raw_script = generate_world_script(used_topics, run_mode=run_mode)
                if not raw_script.get("topic") or not isinstance(raw_script.get("youtube"), dict):
                    raise ValueError("Missing topic or youtube metadata")
                stage1 = sanitize_stage1_script(raw_script)
                words_total = sum(len(ln["line"].split()) for ln in stage1["lines"])
                if words_total < min_words:
                    raise ValueError(f"Story too short ({words_total} words < {min_words})")
                break
            except Exception as exc:
                print(f"Stage 1 script attempt {attempt} failed: {exc}", flush=True)
                if attempt == 4:
                    raise
                time.sleep(4)

        shutil.rmtree(vdir, ignore_errors=True)
        shutil.rmtree(os.path.join(RS_DIR, "out"), ignore_errors=True)

        # 1. Inspect generated 3D world furniture/marks for this script's cast & places
        world_txt, world_json = inspect_real_world(node_bin, stage1)

        # 2. Synthesize Kokoro Adam voiceover + Whisper word timings + mouth.json lip-sync
        tts_stub = {
            "fps": 24 if is_film else 30,
            "beats": [{"line": ln["line"]} for ln in stage1["lines"]],
        }
        timing_lines = synthesize_kokoro_adam_beats(tts_stub, vdir)

        # 3. Stage 2: Direct v3.8 structured shots aligned to real world marks & word timings
        story = None
        for d_attempt in range(1, 4):
            try:
                raw_dir = direct_v38_shots(stage1, timing_lines, world_txt)
                story = sanitize_directed_story(stage1, raw_dir, timing_lines, world_json, run_mode=run_mode)
                break
            except Exception as exc:
                print(f"Stage 2 directing attempt {d_attempt} failed: {exc}", flush=True)
                if d_attempt == 3:
                    raise
                time.sleep(4)

        save_json(story_json_path, story)

        # 4. Compile scenes/story.js from directed plan -> validate -> render full video
        run_cmd([node_bin, "plan-scene.mjs", "story", "--force"])
        run_cmd([node_bin, "render.mjs", "check"])
        render_args = [node_bin, "render.mjs", "video", "--res", "720", "--workers", "3"] if is_film else [node_bin, "render.mjs", "video"]
        run_cmd(render_args, retries=2, delay=5)

        if not os.path.exists(out_mp4):
            raise FileNotFoundError(f"Expected rendered video missing: {out_mp4}")

        # 5. Upload to YouTube scheduled for next PKT slot (Shorts: 12 AM/2 AM/4 AM PKT; Film: 10 PM PKT / 17:00 UTC)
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
        pub_dt = min(candidates)
        publish_at = pub_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
        print(f"Scheduled YouTube publishAt: {publish_at} (UTC)", flush=True)

        yt = stage1["youtube"]
        topic = stage1["topic"]
        if is_film:
            title = str(yt.get("title") or f"{topic[:60]} | Roblox 3D Animated Film").replace("#Shorts", "").strip()
            desc = str(yt.get("description") or f"{stage1['premise']}\n\n#RobloxMovie #RobloxAnimation #Blocky3DFilm").replace("#Shorts", "").strip()
            tags = yt.get("tags") or ["roblox movie", "roblox 3d animation", "blocky 3d film", "roblox story", "animated short film"]
            cat_id = "1"
        else:
            title = yt.get("title") or f"{topic[:55]} #Shorts"
            desc = yt.get("description") or "#Shorts #RobloxStory #InThisTown #BlockyWeird #FunnyShorts"
            tags = yt.get("tags") or ["roblox story", "in this town", "BlockyWeird", "roblox", "funny shorts"]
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
