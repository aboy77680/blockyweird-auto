import argparse
import base64
import json
import math
import os
import random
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
IDEAS_PATH = os.path.join(BASE_DIR, "viral_ideas.json")
LEARNINGS_PATH = os.path.join(BASE_DIR, "channel_learnings.json")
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
    "park": ["center", "left", "right", "bench_l", "bench_r"],
    "cafe": ["center", "left", "right", "counter", "table_l", "table_r"],
    "rooftop": ["center", "left", "right", "edge"],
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
    "bed", "tree", "rock", "sword", "glb",
}
VALID_INS = {"cut", "flash", "fade", "zoom", "whip", "glitch"}
VALID_ICONS = {
    "exclaim", "question", "interrobang", "zzz", "anger", "heart", "sweat", "dots",
    "note", "dollar", "star", "skull", "check", "cross", "stop", "fire", "bulb",
    "clap", "yawn", "sneeze", "laugh", "face", "sleep", "clock", "phone",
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


def run_cmd(cmd, cwd=SKILL_DIR, env=None, retries=1, delay=5, check=True):
    merged_env = os.environ.copy()
    if env:
        merged_env.update(env)
    for attempt in range(1, retries + 1):
        print(">>", " ".join(cmd), flush=True)
        res = subprocess.run(cmd, cwd=cwd, env=merged_env)
        if res.returncode == 0 or not check:
            return res.returncode
        if attempt < retries:
            print(f"Command failed ({res.returncode}), retrying in {delay}s ({attempt}/{retries})...", flush=True)
            time.sleep(delay)
        else:
            raise RuntimeError(f"Command failed ({res.returncode}): {' '.join(cmd)}")
    return 0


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


def _get_gemini_models(api_key):
    preferred = [
        "gemini-2.5-pro",
        "gemini-3.5-flash",
        "gemini-3.8-flash",
        "gemini-2.5-flash",
        "gemini-flash-latest",
        "gemini-3-flash-preview",
        "gemini-3.5-flash-lite",
        "gemini-3.1-flash-lite",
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
            strong = [m for m in preferred if m in live and "lite" not in m] + [m for m in live if m not in preferred and "lite" not in m]
            lite = [m for m in preferred if m in live and "lite" in m] + [m for m in live if m not in preferred and "lite" in m]
            return (strong + lite)[:8]
    except Exception as e:
        print(f"Gemini /models lookup warning: {e}", flush=True)
    return ["gemini-2.5-pro", "gemini-3.5-flash", "gemini-2.5-flash", "gemini-flash-latest", "gemini-3.5-flash-lite"]


def _get_groq_models(groq_key):
    preferred = [
        "llama-3.3-70b-versatile",
        "openai/gpt-oss-120b",
        "qwen/qwen3-32b",
        "qwen/qwen3.8-27b",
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
    return ["llama-3.3-70b-versatile", "openai/gpt-oss-120b", "qwen/qwen3-32b"]


def _call_llm_json(prompt, temperature=0.82, max_tokens=4096):
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    groq_key = os.environ.get("GROQ_API_KEY", "").strip()
    if not api_key and not groq_key:
        raise RuntimeError("Missing GEMINI_API_KEY or GROQ_API_KEY env var")

    gemini_all = _get_gemini_models(api_key) if api_key else []
    gemini_strong = [m for m in gemini_all if "lite" not in m]
    gemini_lite = [m for m in gemini_all if "lite" in m]

    def _try_gemini(models):
        nonlocal last_err
        for m in models:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent?key={api_key}"
            payload = {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"responseMimeType": "application/json", "temperature": temperature},
            }
            for g_try in range(2):
                req = urllib.request.Request(
                    url,
                    data=json.dumps(payload).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                try:
                    with urllib.request.urlopen(req, timeout=110) as resp:
                        data = json.loads(resp.read().decode("utf-8"))
                    raw = data["candidates"][0]["content"]["parts"][0]["text"]
                    parsed = _extract_json_text(raw)
                    print(f"LLM JSON via Gemini model: {m}", flush=True)
                    return parsed
                except urllib.error.HTTPError as e:
                    print(f"Gemini model {m} failed: HTTP {e.code}", flush=True)
                    last_err = RuntimeError(f"Gemini model {m} failed: HTTP {e.code}")
                    if e.code in (429, 503) and g_try == 0:
                        time.sleep(3)
                        continue
                    break
                except Exception as e:
                    print(f"Gemini model {m} failed: {e}", flush=True)
                    last_err = RuntimeError(f"Gemini model {m} failed: {e}")
                    if "timed out" in str(e).lower() and g_try == 0:
                        time.sleep(2)
                        continue
                    break
        return None

    last_err = None
    # Tier 1: Strong Gemini models (Pro / Flash — never drop straight to flash-lite!)
    if gemini_strong:
        res = _try_gemini(gemini_strong)
        if res is not None:
            return res

    # Tier 2: Strong free Groq models (Llama 3.3 70B / GPT-OSS 120B / Qwen3 32B)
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

    # Tier 3: Last-resort emergency fallback (Gemini flash-lite)
    if gemini_lite:
        res = _try_gemini(gemini_lite)
        if res is not None:
            return res

    raise last_err


def _call_gemini_vision_json(prompt, image_path):
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key or not os.path.exists(image_path):
        return None
    with open(image_path, "rb") as f:
        img_b64 = base64.b64encode(f.read()).decode("ascii")
    for m in _get_gemini_models(api_key)[:3]:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent?key={api_key}"
        payload = {
            "contents": [{
                "parts": [
                    {"text": prompt},
                    {"inlineData": {"mimeType": "image/jpeg", "data": img_b64}},
                ]
            }],
            "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2},
        }
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            raw = data["candidates"][0]["content"]["parts"][0]["text"]
            parsed = _extract_json_text(raw)
            print(f"Visual QA via Gemini Vision ({m}) OK", flush=True)
            return parsed
        except Exception as e:
            print(f"Gemini Vision {m} warning: {e}", flush=True)
    return None


def generate_blocky_script(used_topics, run_mode="short"):
    """Stage 1: Write viral comedy script + cast + set/visual_note per shot."""
    is_film = (run_mode == "film")
    used_list = "\n".join(f"- {t}" for t in used_topics[-25:])
    shot_target = "22-26" if is_film else "12-15"
    hook_styles = [
        "ARCHETYPE A (Mystery Object in `plaza` or `park`): A strange glowing machine/chest/kiosk appears with a bold rule sign. Townspeople test it honestly until someone gets greedy and triggers an absurd twist!",
        "ARCHETYPE B (Weird Town Physics Law): Every time someone does a normal habit (sneezing, complimenting, dancing, dropping coins) in `street`, `cafe`, or `park`, something hilarious happens. Show 3 escalating reactions + unexpected wholesome or ironic twist!",
        "ARCHETYPE C (School / Office Chaos): In `classroom` or `office`, `teacher` or `boss` announces a bizarre new rule or gadget. `kid`/`worker` exploits a clever loophole while `gamer`/`noob` accidentally causes chaos — ends with `PROMOTED!` or `DETENTION!` or funny karma!",
        "ARCHETYPE D (Friendly Rivalry / Contest): Two rivals (`boy` vs `girl`, or `chef` vs `gamer`) compete in `cafe` or `rooftop` over a weird prize/trophy. Shortcuts backfire comically and the unexpected underdog wins!",
        "ARCHETYPE E (Rooftop / Clinic Mishap): A character tries a DIY shortcut or weird invention in `living_room`/`rooftop`, ends up at `clinic` or `plaza` with `doctor`/`mayor`, and learns a hilarious lesson (`NEVER AGAIN!` or `GENIUS!`)!",
    ]
    chosen_style = random.choice(hook_styles)
    yt_hint = (
        'Title like "The Greedy Trick That Backfired | Roblox 3D Movie" (NO #Shorts).'
        if is_film
        else 'Unique catchy title with 1 emoji + "#Shorts" (vary titles — do NOT always start with "In This Town").'
    )

    stage1_prompt = f"""You write original, varied 3D blocky comedy story shorts in English (high retention, safe for YouTube monetization — NEVER repeat the same plot or ending).

DO NOT REPEAT THESE USED TOPICS:
{used_list}

TODAY'S ARCHETYPE (FOLLOW THIS FRESH STRUCTURE, DO NOT DEFAULT TO COP+VILLAIN UNLESS ARCHETYPE CALLS FOR IT):
{chosen_style}

PACING SKELETON:
1. HOOK (Shot 1-2, 0-5s): Punchy rule, weird gadget, or problem right in frame!
2. BUILDUP (Shot 3-6): 2-3 clear visual examples with different characters (`worker`, `kid`, `girl`, `boy`, `chef`, `gamer`, `teacher`, `doctor`).
3. ESCALATION (Shot 7-11): Someone tries a clever loophole, shortcut, or overdoes it — tension/comedy rises!
4. CLIMAX & TWIST (Final 3-4 shots): Big physical reaction + punchy payoff (`PROMOTED!`, `SOLD OUT!`, `WRONG BUTTON!`, `PLOT TWIST!`, `BUSTED!`, or speech-bubble punchline) + funny callback!

CUSTOM 3D PROPS RULE (CRITICAL):
- Built-in props you ALREADY have: `box`, `sign`, `money`, `bulb`, `phone`, `book`, `paper`, `cup`, `pizza`, `trophy`, `gavel`, `mic`, `balloon`, `cake`, `alarm`, `laptop`, `ball`, `car`, `chicken`, `rooster`, `dog`, `cat`, `tv`, `table`, `chair`, `podium`, `bed`, `tree`, `rock`, `sword`.
- If your story needs 1-3 special hero objects or set pieces NOT in that list (e.g. `giant_donut`, `vending_machine`, `magic_toaster`, `neon_arch`, `gold_crown`, `portal_gate`), declare them in `"custom_props"` so our Sculta-3D modeler builds exact `.glb` 3D models for them! Never write unrenderable invisible things like "handcuffs" or "underground vault".

RULES (CRITICAL FOR 45-60 SECOND STORYTELLING LIKE "THE FREE MONEY BOX"):
- Generate {shot_target} shots. Total narration MUST be 115-150 words (for Shorts) or 220-280 words (for Films) so the video is 45-60 seconds long — NEVER write tiny 2-word filler shots like "So light!" or "I'm strong!"!
- Each shot MUST have **3 to 4 narrative caption lines** (3-6 words per line, wrap 1 key word in `*word*`), telling a smooth continuous story from shot to shot!
- Example of good shot `lines`: `["First, a tired", "*office worker* walked up.", "He took just one bill,", "and said *thank you*."]`
- Include `visual_note` describing exact characters, props, 3D signs, speech bubbles, or stamps to show!
- Valid sets: `plaza`, `street`, `living_room`, `bedroom`, `classroom`, `office`, `farm`, `clinic`, `studio`, `park`, `cafe`, `rooftop`.
- Valid presets: `kid`, `girl`, `boy`, `dad`, `mom`, `teacher`, `mayor`, `boss`, `worker`, `chef`, `doctor`, `cop`, `farmer`, `gamer`, `noob`, `king`, `robot`, `villain`.
- You can customize `cast` outfits with optional fields: `shirt` ("#rrggbb"), `pants` ("#rrggbb"), `hat` ("cap"|"beanie"|"crown"|"wizard"|"chef"|"tophat"|"helmet"), `hair` ("short"|"spiky"|"bob"|"ponytail"|"curly"|"bald"), `shirtDesign` ("plain"|"stripe"|"heart"|"star"|"bolt"|"tie"|"badge"), `cape` ("#rrggbb"), `backpack` ("#rrggbb"), `glasses` (true).
- Straight ASCII quotes/apostrophes only. Write numbers as words ("five", "twenty").
- {yt_hint}

Return ONLY valid JSON:
{{
  "title": "Short 3-5 word title",
  "logline": "One sentence summary",
  "custom_props": [
    {{"name": "mystery_kiosk", "desc": "bright red kiosk with glowing cyan screen and gold button, ~1.2m tall"}}
  ],
  "cast": {{
    "hero": {{"preset": "kid"}},
    "worker": {{"preset": "worker"}},
    "villain": {{"preset": "villain", "expr": "smirk"}},
    "cop": {{"preset": "cop"}}
  }},
  "shots": [
    {{
      "set": "plaza",
      "mood": "day",
      "lines": ["City plaza had", "a *weird* box."],
      "visual_note": "Cardboard box in center of plaza with a 3D sign saying FREE CASH while townspeople walk past."
    }}
  ],
  "youtube": {{
    "title": "...",
    "description": "...",
    "tags": ["roblox story", "3d animation", "funny shorts"]
  }}
}}"""

    s1 = _call_llm_json(stage1_prompt, temperature=0.88, max_tokens=3000)
    raw_shots = s1.get("shots") or []
    if not isinstance(raw_shots, list) or len(raw_shots) < 8:
        raise ValueError(f"Story Stage 1 has too few shots ({len(raw_shots)})")
    return s1


def _sculta_cmd_prefix():
    """Return command prefix for sculta-3d CLI on Linux/CI or Windows."""
    sculta_bin = shutil.which("sculta") or shutil.which("sculta-3d")
    if sculta_bin:
        return [sculta_bin]
    if os.name == "nt":
        return ["cmd", "/c", "npx", "-y", "sculta-3d"]
    return ["npx", "-y", "sculta-3d"]


def build_sculta_assets(raw_story):
    """Generate 1-2 custom 3D .glb assets (hero prop + custom set piece) via Sculta-3D."""
    assets_dir = os.path.join(PROJ_DIR, "assets")
    os.makedirs(assets_dir, exist_ok=True)
    title = raw_story.get("title") or "Weird Town Story"
    logline = raw_story.get("logline") or ""
    notes = " | ".join(
        str(sh.get("visual_note") or "") for sh in (raw_story.get("shots") or [])[:5]
    )[:500]
    requested = raw_story.get("custom_props") if isinstance(raw_story.get("custom_props"), list) else []
    req_lines = []
    for rp in requested[:3]:
        if isinstance(rp, dict) and rp.get("name"):
            nm = re.sub(r"[^a-zA-Z0-9_]", "", str(rp["name"]))[:24]
            ds = str(rp.get("desc") or nm)[:120]
            if nm:
                req_lines.append(f"- `{nm}`: {ds}")
    if not req_lines:
        req_lines = [
            "- `hero_prop`: key story object (~0.7-1.2m tall, matching the visual notes).",
            "- `set_piece`: background set prop (~1.8-2.8m tall, matching the setting).",
        ]
    req_block = "\n".join(req_lines)

    prompt = f"""You are a 3D modeler using Sculta-Pipe (Z-up, meters, watertight).
Build these EXACT custom 3D models needed by the story:
Title: "{title}"
Logline: "{logline}"
Visual notes: {notes}

MODELS TO BUILD:
{req_block}

SCULTA-PIPE SYNTAX (STRICT):
- Primitives: `box(sx,sy,sz)`, `cyl(r,h,segs=24)`, `cone(r0,r1,h,segs=24)`, `sphere(r,segs=20)`, `torus(R,r,segs=24)`
- Placement: `at=(x,y,z)`, `rot=(rx,ry,rz)` (degrees), `z0=Z`
- Operations: `| add(b, at=(x,y,z))`, `| cut(b, at=(x,y,z))`, `| bevel("top_rim", 0.02)`, `| mat("name", color=(r,g,b), roughness=0.5, metallic=0.1)` (r,g,b in 0..1!)
- Name each part on its own line (`body = ...`), NO comments, NO loops, keep each script 3-8 lines max!
- Example:
  `base = box(0.8, 0.6, 0.9, z0=0) | bevel("top_rim", 0.03) | mat("red", color=(0.85,0.2,0.2), roughness=0.4)`
  `slot = box(0.5, 0.1, 0.25) | mat("dark", color=(0.15,0.15,0.18), roughness=0.6)`
  `body = base | cut(slot, at=(0, -0.28, 0.55))`

Return ONLY valid JSON:
{{
  "assets": [
    {{"name": "hero_prop", "role": "short description", "sculta": "line1\\nline2"}},
    {{"name": "set_piece", "role": "short description", "sculta": "line1\\nline2"}}
  ]
}}"""

    custom_assets = {}
    try:
        res = _call_llm_json(prompt, temperature=0.5, max_tokens=1600)
    except Exception as exc:
        print(f"Sculta asset prompt failed (non-fatal fallback): {exc}", flush=True)
        return custom_assets

    prefix = _sculta_cmd_prefix()
    raw_items = res if isinstance(res, list) else (res.get("assets") if isinstance(res, dict) else [])
    for item in (raw_items if isinstance(raw_items, list) else [])[:3]:
        if not isinstance(item, dict):
            continue
        aname = re.sub(r"[^a-zA-Z0-9_]", "", str(item.get("name") or ""))[:24]
        code = str(item.get("sculta") or "").strip()
        if not aname or not code:
            continue
        sculta_path = os.path.join(assets_dir, f"{aname}.sculta")
        glb_path = os.path.join(assets_dir, f"{aname}.glb")
        for sc_try in range(2):
            with open(sculta_path, "w", encoding="utf-8") as f:
                f.write(code + "\n")
            try:
                proc = subprocess.run(
                    prefix + ["eval", "--scene", "--no-strict", "--pivot", "base", "--out", glb_path, sculta_path],
                    cwd=BASE_DIR,
                    capture_output=True,
                    text=True,
                    timeout=35,
                )
                if proc.returncode == 0 and os.path.exists(glb_path) and os.path.getsize(glb_path) > 100:
                    custom_assets[aname] = f"assets/{aname}.glb"
                    print(f"Sculta 3D built: {aname}.glb ({os.path.getsize(glb_path)} bytes)", flush=True)
                    break
                err_msg = (proc.stderr or proc.stdout or "")[:240]
                print(f"Sculta 3D attempt {sc_try + 1} failed for {aname} (rc={proc.returncode}): {err_msg}", flush=True)
                if sc_try == 0:
                    fix_prompt = f"""Fix this Sculta-Pipe script so it compiles cleanly with zero syntax errors.
Error: {err_msg}
Broken script:
{code}

Rules: simple lines `part = box(w,d,h, at=(x,y,z)) | mat("m", color=(r,g,b))`, NO nested `=` inside `add(...)`, NO comments, NO loops.
Return ONLY JSON: {{"sculta": "fixed line1\\nfixed line2"}}"""
                    try:
                        fixed = _call_llm_json(fix_prompt, temperature=0.2, max_tokens=600)
                        if isinstance(fixed, dict) and str(fixed.get("sculta") or "").strip():
                            code = str(fixed["sculta"]).strip()
                            continue
                    except Exception:
                        pass
                break
            except Exception as exc:
                print(f"Sculta 3D error for {aname} (non-fatal): {exc}", flush=True)
                break
    return custom_assets


def direct_blocky_story(s1, shot_timings, custom_assets=None):
    """Stage 2: Dedicated Visual Director using exact real voiceover durations per shot."""
    raw_shots = s1["shots"]
    cast_keys = list((s1.get("cast") or {"hero": {"preset": "kid"}}).keys())
    choreographed = []
    batch_size = 8
    for start_i in range(0, len(raw_shots), batch_size):
        if start_i > 0:
            time.sleep(2.0)
        batch = raw_shots[start_i:start_i + batch_size]
        numbered = []
        for idx, sh in enumerate(batch):
            si = start_i + idx
            dur_s = shot_timings[si]["dur"] if si < len(shot_timings) else 2.0
            numbered.append({"i": si, "dur_sec": dur_s, **sh})
        is_last_batch = (start_i + batch_size >= len(raw_shots))

        custom_hint = ""
        if custom_assets:
            names = ", ".join(custom_assets.keys())
            custom_hint = (
                f"\n- CUSTOM SCULTA 3D ASSETS AVAILABLE ({names}):\n"
                f"  Place them in matching shots via `{{\"type\": \"glb\", \"asset\": \"<name>\", \"fallback\": \"box\", \"at\": [0, 0, 7.5], \"scale\": 1.0, \"anim\": \"hover\"}}` "
                f"(optional `anim`: `\"bob\"`, `\"spin\"`, `\"hover\"`, `\"pulse\"` to animate in Three.js! Characters can also `hold` one via `\"hold\": {{\"type\": \"glb\", \"asset\": \"<name>\", \"scale\": 0.45}}`)."
            )

        stage2_prompt = f"""You are the Visual Director for `blocky-shorts`. Voice-over is ALREADY recorded and timed (`dur_sec` is the exact length of each shot in seconds).
Choreograph EVERY shot so the 3D props, signs, speech bubbles, stamps, icons, expressions, and camera LITERALLY show what `lines` and `visual_note` describe and fit within `dur_sec`!

CAST AVAILABLE: {json.dumps(cast_keys)}{custom_hint}
SHOTS TO CHOREOGRAPH:
{json.dumps(numbered, separators=(",", ":"), ensure_ascii=False)}

EXACT ENGINE VOCABULARY:
- Spots per set:
  * `plaza`: center, front, left, right, fountain, bench, podium, far (`setOpts: {{"stage": true}}`)
  * `street`: sidewalk, center, road, left, right, door, crosswalk
  * `living_room`: sofa, sofa2, center, tv, window, door
  * `bedroom`: bed, bedside, center, window, door
  * `classroom`: desk1..desk6, teacher, board, center
  * `office`: desk1..desk6, center, cooler, window
  * `farm`: barn, field, center, post, fence
  * `clinic`: chair, doctor, center, door
  * `park`: center, left, right, bench_l, bench_r
  * `cafe`: center, left, right, counter, table_l, table_r
  * `rooftop`: center, left, right, edge
- Expressions: `smile`, `grin`, `happy`, `laugh`, `smirk`, `surprised`, `shock`, `scared`, `sad`, `cry`, `angry`, `furious`, `sleepy`, `yawn`, `strain`, `sus`, `nervous`, `blank`, `evil`, `cool`, `proud`, `dizzy`
- Actions (`do`): `walk`, `run`, `sneak`, `clap`, `wave`, `point`, `cheer`, `jump`, `dance`, `bow`, `slam`, `facepalm`, `shrug`, `think`, `salute`, `flex`, `yawn`, `tremble`, `scared`, `cry`, `laugh`, `nod`, `headshake`, `talk`, `fall`, `faint`, `spin`, `panic`, `type`, `eat`
- Held items (`hold` on cast entry): `money`, `box`, `phone`, `pizza`, `trophy`, `gavel`, `mic`, `book`, `paper`, `cup`, `alarm`, `laptop`, `sword`
- Props (`props` array): `box`, `sign` (`{{"type": "sign", "text": "FREE\\nCASH", "at": [0.8, 0, 8.2]}}`), `money`, `bulb`, `phone`, `book`, `paper`, `cup`, `pizza`, `trophy`, `gavel`, `mic`, `balloon`, `cake`, `alarm`, `laptop`, `ball`, `car`, `chicken`, `rooster`, `dog`, `cat`, `tv`, `table`, `chair`, `podium`, `bed`, `tree`, `rock`, `sword`
- Camera: `on` (actor name or `["hero","cop"]`), `shot` (`extreme`, `close`, `medium`, `cowboy`, `full`, `wide`), `angle` (`eye`, `low`, `high`), `from` (`front`, `front-left`, `front-right`, `left`, `right`), `move` (`push`, `pull`, `crane-up`, `track-left`, `track-right`, `orbit-left`, `orbit-right`), `whip` (`{{"to": "villain", "at": "<word>", "dur": 0.25, "shot": "close"}}`).
  {"* On the VERY LAST shot, add `\"crash\": {\"at\": 0.2, \"dur\": 0.35, \"shot\": \"close\"}`!" if is_last_batch else ""}
- FX (keep screen clean — MAX 1-2 FX per shot, NEVER combine `stamp` + `sign` in the same shot!):
  * `{{"say": "JACKPOT!", "on": "villain", "dur": 1.2}}` (speech bubble!)
  * `{{"stamp": "FAKE!"}}` (use ONLY ONCE on the twist/verdict shot!)
  * `{{"sign": {{"text": "TAKE WHAT\\nYOU NEED", "icon": "dollar"}}, "until": "end"}}` (use ONLY ONCE on the rule shot!)
  * `{{"bulb": "villain"}}` (lightbulb idea!)
  * `{{"icon": "question", "on": "hero"}}` (icons: `exclaim`, `question`, `dollar`, `anger`, `heart`, `sweat`, `laugh`, `skull`, `star`, `check`, `cross`, `fire`)
  * `{{"punch": 0.18}}`, `{{"shake": 0.1, "dur": 0.25}}`, `{{"glint": "hero"}}`, `{{"sparkle": "hero"}}`

Return ONLY valid JSON:
{{
  "shots": [
    {{
      "i": {numbered[0]['i']},
      "set": "{numbered[0].get('set', 'plaza')}",
      "mood": "{numbered[0].get('mood', 'day')}",
      "cast": {{
        "hero": {{"spot": "front", "face": "front", "expr": "surprised", "do": [{{"do": "look", "at": 0, "dur": 0.9}}]}}
      }},
      "props": [{{"type": "box", "at": [0, 0, 8.2]}}, {{"type": "sign", "text": "FREE\\nCASH", "at": [0.9, 0, 8.2]}}],
      "camera": {{"on": "hero", "shot": "full", "from": "front-right", "move": "push"}},
      "fx": [{{"icon": "question", "on": "hero"}}]
    }}
  ]
}}"""

        s2 = _call_llm_json(stage2_prompt, temperature=0.6, max_tokens=3600)
        shots_raw = s2 if isinstance(s2, list) else (s2.get("shots") if isinstance(s2, dict) else [])
        if not isinstance(shots_raw, list):
            shots_raw = []
        by_i = {sh.get("i"): sh for sh in shots_raw if isinstance(sh, dict) and sh.get("i") is not None}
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
    """Validate and normalize story.json against blocky_skill engine rules."""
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
            for hex_k in ("shirt", "pants", "skin", "cape", "backpack"):
                val = cdef.get(hex_k)
                if isinstance(val, str) and re.match(r"^#[0-9a-fA-F]{6}$", val):
                    entry[hex_k] = val
            for str_k in ("hat", "hair", "shirtDesign"):
                val = cdef.get(str_k)
                if isinstance(val, str) and val.strip() and len(val) <= 24:
                    entry[str_k] = val.strip()
            if cdef.get("glasses") is True or (isinstance(cdef.get("glasses"), str) and re.match(r"^#[0-9a-fA-F]{6}$", cdef["glasses"])):
                entry["glasses"] = cdef["glasses"]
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
            elif isinstance(acfg.get("hold"), dict) and acfg["hold"].get("type") == "glb" and acfg["hold"].get("asset"):
                ha = re.sub(r"[^a-zA-Z0-9_]", "", str(acfg["hold"]["asset"]))[:24]
                if ha:
                    a_out["hold"] = {"type": "glb", "asset": ha, "fallback": "box", "scale": round(max(0.25, min(1.2, _to_float(acfg["hold"].get("scale"), 0.45))), 2)}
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
                        if isinstance(d.get("to"), list) and len(d["to"]) == 3:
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

        if not sh_cast and not sh.get("props"):
            sh_cast[default_actor] = {"spot": valid_spots[0], "expr": "smile"}

        cam_in = sh.get("camera") if isinstance(sh.get("camera"), dict) else {}
        cam_on = cam_in.get("on")
        if isinstance(cam_on, list) and len(cam_on) == 3 and all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in cam_on):
            cam_on = [round(float(v), 2) for v in cam_on]
        elif isinstance(cam_on, list):
            cam_on = [x for x in cam_on if isinstance(x, str) and x in sh_cast] or (list(sh_cast.keys()) if sh_cast else [0, 0.9, 8])
        elif not (isinstance(cam_on, str) and (cam_on in sh_cast or cam_on == "crowd" or cam_on in valid_spots)):
            cam_on = next(iter(sh_cast.keys())) if sh_cast else [0, 0.9, 8]

        cam_out = {
            "on": cam_on,
            "shot": cam_in.get("shot") if cam_in.get("shot") in VALID_SHOTS else shots_cycle[si % len(shots_cycle)],
            "angle": cam_in.get("angle") if cam_in.get("angle") in VALID_ANGLES else ("low" if si % 5 == 3 else "eye"),
            "from": cam_in.get("from") if cam_in.get("from") in VALID_FROMS else froms_cycle[si % len(froms_cycle)],
            "move": cam_in.get("move") if cam_in.get("move") in VALID_MOVES else moves_cycle[si % len(moves_cycle)],
        }
        if isinstance(cam_in.get("amount"), (int, float)) and not isinstance(cam_in.get("amount"), bool):
            cam_out["amount"] = round(max(0.05, min(0.45, float(cam_in["amount"]))), 2)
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
            elif isinstance(fx.get("say"), str) and fx["say"].strip():
                cleaned["say"] = fx["say"].strip()[:40]
                cleaned["on"] = fx.get("on") if fx.get("on") in sh_cast else next(iter(sh_cast.keys()))
                cleaned["dur"] = round(max(0.6, min(2.5, _to_float(fx.get("dur"), 1.3))), 2)
            elif isinstance(fx.get("sign"), dict) and fx["sign"].get("text"):
                s_obj = {"text": str(fx["sign"]["text"])[:32]}
                if "slash" in fx["sign"]:
                    s_obj["slash"] = bool(fx["sign"]["slash"])
                if fx["sign"].get("icon") in VALID_ICONS:
                    s_obj["icon"] = fx["sign"]["icon"]
                cleaned["sign"] = s_obj
            elif isinstance(fx.get("icon"), str) and fx["icon"].strip():
                ic = fx["icon"].strip()
                cleaned["icon"] = ic if ic in VALID_ICONS else "exclaim"
                if fx.get("on") in sh_cast:
                    cleaned["on"] = fx["on"]
            elif isinstance(fx.get("title"), str) and fx["title"].strip():
                cleaned["title"] = fx["title"].strip()[:28]
            if cleaned:
                if "at" in fx:
                    cleaned["at"] = _valid_at(fx["at"], lines_joined)
                fx_out.append(cleaned)

        props_out = []
        for pr in (sh.get("props") if isinstance(sh.get("props"), list) else [])[:5]:
            if not isinstance(pr, dict) or pr.get("type") not in VALID_PROPS:
                continue
            p_at = pr.get("at")
            if not (isinstance(p_at, list) and len(p_at) == 3):
                p_at = [0.0, 0.0, 6.5]
            p_obj = {
                "type": pr["type"],
                "at": [round(_to_float(p_at[0], 0.0), 2), round(_to_float(p_at[1], 0.0), 2), round(_to_float(p_at[2], 6.5), 2)],
            }
            if pr["type"] == "sign" and isinstance(pr.get("text"), str):
                p_obj["text"] = pr["text"][:32]
            if pr["type"] == "glb":
                asset_name = re.sub(r"[^a-zA-Z0-9_]", "", str(pr.get("asset") or ""))[:24]
                if not asset_name:
                    continue
                p_obj["asset"] = asset_name
                fb = pr.get("fallback")
                p_obj["fallback"] = fb if (fb in VALID_PROPS and fb != "glb") else "box"
            if "scale" in pr:
                p_obj["scale"] = round(max(0.4, min(2.5, _to_float(pr["scale"], 1.0))), 2)
            if "yaw" in pr:
                p_obj["yaw"] = round(_to_float(pr["yaw"], 0.0), 1)
            if pr.get("anim") in {"bob", "spin", "hover", "pulse"}:
                p_obj["anim"] = pr["anim"]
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
        if set_name in {"plaza", "street", "park"}:
            sh_out["extras"] = {"walkers": 6}
        if fx_out:
            sh_out["fx"] = fx_out
        shots_out.append(sh_out)

    story = {
        "title": str(raw.get("title") or "In This Town")[:60],
        "logline": str(raw.get("logline") or "")[:200],
        "fps": 30,
        "width": 1280 if is_film else 720,
        "height": 720 if is_film else 1280,
        "style": {
            "caption": {"size": 44 if is_film else 50, "y": 0.78 if is_film else 0.725, "anim": "pop", "highlight": "#ffdc1f"},
            "clapBursts": True,
            "saturate": 1.18,
            "contrast": 1.06,
            "vignette": 0.40,
        },
        "cast": cast_out,
        "shots": shots_out,
    }
    if isinstance(raw.get("customAssets"), dict):
        ca_out = {}
        for ak, arel in raw["customAssets"].items():
            if isinstance(ak, str) and isinstance(arel, str) and arel.startswith("assets/") and arel.endswith(".glb"):
                if os.path.exists(os.path.join(PROJ_DIR, arel)):
                    ca_out[ak] = arel
        if ca_out:
            story["customAssets"] = ca_out
    return story


def synthesize_and_time_blocky(story):
    """Synthesize Kokoro / ElevenLabs VO per shot sentence, align word timestamps, write audio/vo.wav & build/timing.json."""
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

    el_key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    el_voice = os.environ.get("ELEVENLABS_VOICE_ID", "pNInz6obpgDQGcFmaJgB").strip()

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

        samples = None
        if el_key:
            try:
                el_req = urllib.request.Request(
                    f"https://api.elevenlabs.io/v1/text-to-speech/{el_voice}?output_format=mp3_44100_128",
                    data=json.dumps({"text": shot_sentence, "model_id": "eleven_turbo_v2_5"}).encode("utf-8"),
                    headers={"xi-api-key": el_key, "Content-Type": "application/json"},
                    method="POST",
                )
                with urllib.request.urlopen(el_req, timeout=30) as resp:
                    mp3_bytes = resp.read()
                tmp_mp3 = os.path.join(PROJ_DIR, "audio", "el_tmp.mp3")
                tmp_wav = os.path.join(PROJ_DIR, "audio", "el_tmp.wav")
                os.makedirs(os.path.dirname(tmp_mp3), exist_ok=True)
                with open(tmp_mp3, "wb") as f:
                    f.write(mp3_bytes)
                run_cmd(["ffmpeg", "-y", "-loglevel", "error", "-i", tmp_mp3, "-ar", str(sr_out), "-ac", "1", tmp_wav])
                samples, _ = sf.read(tmp_wav, dtype="float32")
                samples = np.asarray(samples, dtype=np.float32)
                for tf in (tmp_mp3, tmp_wav):
                    if os.path.exists(tf):
                        os.remove(tf)
            except Exception as e:
                print(f"ElevenLabs fallback to Kokoro: {e}", flush=True)
                samples = None

        if samples is None:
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

    shot_timings = []
    cursor = 0
    for sh in story["shots"]:
        n_l = len(sh["lines"])
        sh_lines = lines_out[cursor:cursor + n_l]
        cursor += n_l
        s0 = sh_lines[0]["start"] if sh_lines else 0.0
        s1_t = sh_lines[-1]["end"] if sh_lines else s0 + 1.0
        shot_timings.append({"start": round(s0, 2), "end": round(s1_t, 2), "dur": round(max(0.4, s1_t - s0), 2)})
    return shot_timings


def qa_preview_blocky(story):
    """Inspect build/preview/sheet.jpg with Gemini Vision and fix any cramped/blocked shots; returns True if modified."""
    sheet_path = os.path.join(PROJ_DIR, "build", "preview", "sheet.jpg")
    if not os.path.exists(sheet_path):
        return False
    shot_list = [{"i": idx, "set": sh["set"], "lines": sh["lines"]} for idx, sh in enumerate(story["shots"])]
    qa_prompt = f"""You are inspecting a contact sheet (3 frames per shot, left-to-right, top-to-bottom) for `blocky-shorts`:
{json.dumps(shot_list)}

Identify ONLY shots where a character is blocked, cut off, or too cramped.
Return ONLY valid JSON:
{{"fixes": [{{"i": 3, "shot": "wide", "from": "front"}}]}}
If all shots look clean, return {{"fixes": []}}."""
    qa_res = _call_gemini_vision_json(qa_prompt, sheet_path)
    fixes = (qa_res or {}).get("fixes") or []
    if isinstance(fixes, list) and fixes:
        applied = []
        for fx in fixes:
            if not isinstance(fx, dict) or not isinstance(fx.get("i"), int):
                continue
            idx = fx["i"]
            if 0 <= idx < len(story["shots"]):
                cam = story["shots"][idx]["camera"]
                if fx.get("shot") in VALID_SHOTS:
                    cam["shot"] = fx["shot"]
                if fx.get("from") in VALID_FROMS:
                    cam["from"] = fx["from"]
                applied.append(idx)
        if applied:
            save_json(os.path.join(PROJ_DIR, "story.json"), story)
            print(f"Applied Gemini Vision QA fixes to shots: {applied}", flush=True)
            return True
    return False


BLOXTOWN_DIR = os.path.join(BASE_DIR, "bloxtown_maker")
BLOXTOWN_VALID_SETS = {
    "baseplate", "baseplate_night", "beach", "bedroom", "cafeteria", "dining_room",
    "doctor_office", "driveway", "jail", "mall", "map_room", "north_pole", "park",
    "playground", "police_station", "school_front", "school_hall", "school_hall_night",
}
BLOXTOWN_AVATARS = {
    "aria", "blake", "carmen", "dad", "dante", "doctor", "eli", "finn", "grandma",
    "hazel", "jayden", "kit", "luna", "lunchlady", "maple", "mayor", "mom", "mr_beck",
    "officer", "old_walt", "omar", "pizza_pete", "poppy", "principal", "sadie", "santa",
    "teacher", "toby", "wren",
}


BLOXTOWN_HAIR_IDS = [
    10376960504, 10154313766, 14603381296, 6794704014, 78195816190825,
    10934249985, 11111488248, 12596049503, 13395037201, 14770789212,
    14921100234, 15069727041, 15280099803, 16768366082, 17844708555,
    18612807700, 5645317235, 5919566275, 6413944746, 9343077757,
]
BLOXTOWN_PROPS = {
    "bike", "camera", "cereal_bowl", "console", "controller", "cookie", "cookie_jar",
    "fallen_slab", "finish_ribbon", "homework", "homework_desk", "lamp", "lamp_broken",
    "mailbag", "map_paper", "map_stack", "marker", "microphone", "mud", "mug", "nest",
    "night_light", "oven_mitt", "phone", "pizza_box", "pizza_box_open", "pizza_slice",
    "plate_stack", "plates_broken", "pool_noodle", "puddle", "remote", "remote_floor",
    "rocking_chair", "skateboard", "soccer_ball", "soda", "statue_broken", "ticket",
    "toothbrush", "tray", "wedding_arch",
}


def _hex_or(val, default):
    return val if isinstance(val, str) and re.match(r"^#[0-9a-fA-F]{6}$", val) else default


def _auto_custom_spec(raw_story):
    """Synthesize a story-matched custom character spec when LLM omits custom_characters."""
    blob = f"{raw_story.get('title', '')} {raw_story.get('logline', '')}".lower()
    themes = [
        (("bee", "honey", "sneeze"), "buzz_kid", "bee magnet kid", "#EAB892", "stripes", "#facc15", "#111827", "bolt", "#111827", "joggers", "#1f2937", "#facc15", "#eab308"),
        (("pizza", "cookie", "food", "chef", "cafe"), "chef_rex", "chaotic food rival", "#F5CDB0", "jacket", "#ef4444", "#ffffff", "star", "#facc15", "jeans", "#1e3a8a", "#ef4444", "#78350f"),
        (("soda", "gum", "bubble", "float", "candy"), "fizz_kai", "soda float rebel", "#C68A5E", "varsity", "#06b6d4", "#ec4899", "bolt", "#fef08a", "joggers", "#0f172a", "#22d3ee", "#ec4899"),
        (("stone", "statue", "curse", "magic", "wizard"), "rune_leo", "cursed prankster", "#E0AC86", "hoodie", "#7c3aed", "#4c1d95", "star", "#facc15", "cargo", "#334155", "#a855f7", "#38bdf8"),
        (("police", "cop", "jail", "prison", "officer", "swat"), "warden_x", "strict chief", "#8D5A3B", "suit", "#1e293b", "#f8fafc", "star", "#facc15", "slacks", "#0f172a", "#111827", "#1e293b"),
        (("time", "rewind", "trip", "loop", "glitch"), "chrono_v", "time glitch kid", "#F2C6A8", "zip_hoodie", "#2563eb", "#22d3ee", "bolt", "#facc15", "joggers", "#111827", "#38bdf8", "#3b82f6"),
    ]
    for keys, nm, role, skin, ts, tc, tt, lg, lc, bs, bc, sh, hc in themes:
        if any(k in blob for k in keys):
            return {
                "name": nm, "role": role, "skin": skin,
                "top": {"style": ts, "color": tc, "trim": tt, "stripe_color": tt, "inner": tt, "logo": lg, "logo_color": lc},
                "bottom": {"style": bs, "color": bc, "shoes": sh},
                "hair_color": hc,
            }
    return {
        "name": "blox_ace", "role": "story wildcard", "skin": "#EAB892",
        "top": {"style": "varsity", "color": "#f97316", "trim": "#1e293b", "logo": "bolt", "logo_color": "#facc15"},
        "bottom": {"style": "joggers", "color": "#111827", "shoes": "#f97316"},
        "hair_color": "#1e293b",
    }


def build_custom_characters(raw_story):
    """Build 1-2 bespoke Roblox-style characters visually matched to this story via my_cast.py."""
    built = set()
    specs = raw_story.get("custom_characters")
    if not isinstance(specs, list) or not specs:
        specs = [_auto_custom_spec(raw_story)]

    tools_dir = os.path.join(BLOXTOWN_DIR, "tools")
    if tools_dir not in sys.path:
        sys.path.insert(0, tools_dir)
    try:
        import my_cast  # noqa: E402
    except Exception as exc:
        print(f"Custom character builder import warning: {exc}", flush=True)
        return built

    valid_tops = {"hoodie", "varsity", "raglan", "sweater", "flannel", "polo", "tee", "suit", "vest", "jacket", "zip_hoodie", "stripes"}
    valid_bottoms = {"joggers", "jeans", "cargo", "skirt", "slacks", "shorts"}
    valid_logos = {"bolt", "heart", "circle", "star", "plain"}

    for item in specs[:2]:
        if not isinstance(item, dict):
            continue
        cname = re.sub(r"[^a-z0-9_]", "", str(item.get("name") or "").lower())[:16]
        if not cname or cname in BLOXTOWN_AVATARS or len(cname) < 3:
            continue
        top_in = item.get("top") if isinstance(item.get("top"), dict) else {}
        bot_in = item.get("bottom") if isinstance(item.get("bottom"), dict) else {}
        hair_id = item.get("hair_id")
        if hair_id not in BLOXTOWN_HAIR_IDS:
            hair_id = random.choice(BLOXTOWN_HAIR_IDS)
        hair_col = _hex_or(item.get("hair_color"), "#2b1d12")
        tstyle = top_in.get("style") if top_in.get("style") in valid_tops else "hoodie"
        tcol = _hex_or(top_in.get("color"), "#2563eb")
        ttrim = _hex_or(top_in.get("trim"), "#1e40af")
        raw_logo = str(top_in.get("logo") or "bolt")
        logo = raw_logo if (raw_logo in valid_logos or raw_logo.startswith(("text:", "number:"))) else "bolt"
        top_dict = {
            "style": tstyle,
            "color": tcol,
            "trim": ttrim,
            "logo": logo,
            "logo_color": _hex_or(top_in.get("logo_color"), "#facc15"),
        }
        if tstyle in {"stripes", "sweater", "flannel"}:
            top_dict["stripe_color"] = _hex_or(top_in.get("stripe_color"), ttrim)
        if tstyle in {"suit", "vest", "jacket"}:
            top_dict["inner"] = _hex_or(top_in.get("inner"), "#f8fafc")
            top_dict["tie"] = _hex_or(top_in.get("tie"), "#dc2626")
        design = {
            "role": str(item.get("role") or "custom character")[:40],
            "height": round(max(0.85, min(1.25, _to_float(item.get("height"), 1.0))), 2),
            "skin": _hex_or(item.get("skin"), "#EAB892"),
            "top": top_dict,
            "bottom": {
                "style": bot_in.get("style") if bot_in.get("style") in valid_bottoms else "joggers",
                "color": _hex_or(bot_in.get("color"), "#1f2937"),
                "shoes": _hex_or(bot_in.get("shoes"), "#f8fafc"),
            },
            "hair": [(hair_id, hair_col)],
        }
        try:
            my_cast.build(cname, design)
            built.add(cname)
            print(f"Built story-matched custom character: {cname} ({tstyle})", flush=True)
        except Exception as exc:
            print(f"Custom character {cname} build warning (non-fatal): {exc}", flush=True)
    return built


def build_custom_blender_set(raw_story):
    """Generate a rich, unique bespoke Blender EEVEE set in bounce/render/setlib/custom_daily.py (+ .json)."""
    cs = raw_story.get("custom_set")
    if not isinstance(cs, dict):
        cs = {}
    setlib_dir = os.path.join(BLOXTOWN_DIR, "bounce", "render", "setlib")
    os.makedirs(setlib_dir, exist_ok=True)
    set_id = "custom_daily"

    # Story-matched cinematic Movie-Explain 3D palettes & lighting moods
    story_blob = f"{raw_story.get('title', '')} {raw_story.get('logline', '')} {cs.get('theme', '')}".lower()
    if any(k in story_blob for k in ("bunker", "door", "vault", "trap", "jail", "prison")):
        theme_key = "bunker"
        pal = {"indoor": True, "look": "movie_dark", "f1": "#1e293b", "f2": "#334155", "wall": "#0f172a", "acc": "#ef4444", "tree": "#475569"}
    elif any(k in story_blob for k in ("midnight", "purge", "night", "dark", "shadow", "sound", "silent", "siren")):
        theme_key = "city"
        pal = {"indoor": False, "look": "night", "f1": "#0f172a", "f2": "#1e293b", "wall": "#111827", "acc": "#f43f5e", "tree": "#312e81"}
    elif any(k in story_blob for k in ("timer", "test", "arena", "game", "quiz", "million", "neon", "glitch")):
        theme_key = "neon"
        pal = {"indoor": True, "look": "movie_neon", "f1": "#1e1b4b", "f2": "#312e81", "wall": "#0f172a", "acc": "#22d3ee", "tree": "#6366f1"}
    elif any(k in story_blob for k in ("rooftop", "escape", "fire", "lava", "sunset", "city")):
        theme_key = "dusk"
        pal = {"indoor": False, "look": "dusk", "f1": "#fde68a", "f2": "#fca5a5", "wall": "#334155", "acc": "#f97316", "tree": "#ea580c"}
    else:
        theme_key = "default"
        pal = {"indoor": False, "look": "night", "f1": "#1e1b4b", "f2": "#312e81", "wall": "#0f172a", "acc": "#22d3ee", "tree": "#6366f1"}
    indoor = bool(cs["indoor"]) if "indoor" in cs else pal["indoor"]
    floor1 = _hex_or(cs.get("floor_c1"), pal["f1"])
    floor2 = _hex_or(cs.get("floor_c2"), pal["f2"])
    wall_col = _hex_or(cs.get("wall_color"), pal["wall"])
    accent_col = _hex_or(cs.get("accent_color"), pal["acc"])
    tree_col = pal["tree"]
    valid_looks = {"day", "dusk", "night", "interior", "hall", "room", "movie_dark", "movie_neon"}
    look_name = cs.get("look") if cs.get("look") in valid_looks else pal["look"]
    raw_sign = cs.get("sign_text") or raw_story.get("title") or "BLOXTOWN"
    sign_text = re.sub(r"[^a-zA-Z0-9 !?'\-]", "", str(raw_sign)).strip()[:14] or "BLOXTOWN"

    structs = []
    for idx, st in enumerate((cs.get("structures") if isinstance(cs.get("structures"), list) else [])[:10]):
        if not isinstance(st, dict):
            continue
        pos = st.get("pos") if isinstance(st.get("pos"), list) and len(st.get("pos")) >= 3 else [(-10 + idx * 4), -8.0, 2.0]
        sz = st.get("size") if isinstance(st.get("size"), list) and len(st.get("size")) >= 3 else [3.0, 2.0, 4.0]
        px = round(_to_float(pos[0], 0.0), 2)
        py = round(_to_float(pos[1], -8.0), 2)
        # Keep foreground actor lane (y in [-3.8..3.8], x in [-8.5..8.5]) completely clear
        if -3.8 <= py <= 3.8 and -8.5 <= px <= 8.5:
            py = -8.0
        pz = round(max(0.2, _to_float(pos[2], 2.0)), 2)
        sx = round(max(0.4, min(14.0, _to_float(sz[0], 3.0))), 2)
        sy = round(max(0.4, min(10.0, _to_float(sz[1], 2.0))), 2)
        sz_h = round(max(0.4, min(16.0, _to_float(sz[2], 4.0))), 2)
        col = _hex_or(st.get("color"), accent_col)
        yaw = round(_to_float(st.get("yaw"), 0.0), 1)
        emit = bool(st.get("emit", False))
        structs.append((px, py, pz, sx, sy, sz_h, col, yaw, emit))

    if not structs:
        structs = [
            (-10.5, -8.5, 2.5, 3.5, 2.5, 5.0, accent_col, 0.0, False),
            (10.5, -8.5, 2.5, 3.5, 2.5, 5.0, accent_col, 0.0, False),
            (-5.5, -9.2, 1.5, 2.2, 1.8, 3.0, wall_col, 0.0, True),
            (5.5, -9.2, 1.5, 2.2, 1.8, 3.0, wall_col, 0.0, True),
        ]

    wall_kind, floor_kind = "concrete", ("concrete" if indoor else "asphalt")
    try:
        tools_dir = os.path.join(BLOXTOWN_DIR, "tools")
        if tools_dir not in sys.path:
            sys.path.insert(0, tools_dir)
        import polyhaven_fetch  # noqa: E402
        wall_kind, floor_kind = polyhaven_fetch.get_theme_textures(theme_key, indoor=indoor)
    except Exception as exc:
        print(f"Poly Haven integration warning (using built-in textures): {exc}", flush=True)

    # Fetch real Sketchfab CC0/CC-BY low-poly GLB environment FIRST (when SKETCHFAB_API_TOKEN is set).
    # If downloaded, SKIP the old dark bunker walls + yellow/red neon strips completely so the real
    # 3D Sketchfab environment IS the entire background!
    sf_glb_path = None
    try:
        tools_dir_sf = os.path.join(BLOXTOWN_DIR, "tools")
        if tools_dir_sf not in sys.path:
            sys.path.insert(0, tools_dir_sf)
        import sketchfab_fetch as _sf
        _sf_kw, _sf_query = _sf.pick_query_for_story(story_blob)
        sf_glb_path = _sf.fetch_model_glb(_sf_query, cache_name=_sf_kw)
    except Exception as _sf_exc:
        print(f"Sketchfab hero environment skipped safely: {_sf_exc}", flush=True)

    if sf_glb_path:
        py_lines = [
            '"""Auto-generated bespoke Blender set using a real Sketchfab CC0/CC-BY 3D environment."""',
            "import math",
            "from sets import Batch, plane, tex_mat",
            "",
            "def build(rng, lk):",
            f'    plane("cd_floor", -70, -70, 70, 70, -0.05, tex_mat("cd_floor", {floor_kind!r}, tile=10.0, tint={floor1!r}, tint_mix=0.45, rough=0.65, normal=0.9))',
        ]
    else:
        py_lines = [
            '"""Auto-generated rich textured bespoke Blender set for this story."""',
            "import math",
            "import sets_school as K",
            "from sets import Batch, mat, emit_mat, tex_mat, plane, cutaway",
            "",
            "FACE_PY = (math.radians(90), 0, math.radians(180))",
            "",
            "def build(rng, lk):",
            f'    plane("cd_floor", -70, -70, 70, 70, 0.0, tex_mat("cd_floor", {floor_kind!r}, tile=10.0, tint={floor1!r}, tint_mix=0.45, rough=0.65, normal=0.9))',
            f'    wall_m = tex_mat("cd_wall", {wall_kind!r}, tile=8.0, tint={wall_col!r}, tint_mix=0.55, rough=0.80, normal=0.95)',
            f'    acc_m = mat("cd_acc", {accent_col!r}, 0.42)',
            f'    win_m = emit_mat("cd_win", "#fef08a", 2.0)',
            f'    trim_m = tex_mat("cd_trim", {wall_kind!r}, tile=6.0, tint="#1e293b", tint_mix=0.72, rough=0.55, normal=0.75)',
        ]
    if not sf_glb_path and indoor:
        py_lines += [
            '    for nm, c, sz, p, n in [',
            '        ("cd_back", (0, -11.5, 9.0), (40.0, 0.8, 18.0), (0, -11.0, 0), (0, 1, 0)),',
            '        ("cd_front", (0, 11.5, 9.0), (40.0, 0.8, 18.0), (0, 11.0, 0), (0, -1, 0)),',
            '        ("cd_left", (20.0, 0, 9.0), (0.8, 24.0, 18.0), (19.5, 0, 0), (-1, 0, 0)),',
            '        ("cd_right", (-20.0, 0, 9.0), (0.8, 24.0, 18.0), (-19.5, 0, 0), (1, 0, 0)),',
            '        ("cd_ceil", (0, 0, 18.0), (41.0, 24.0, 0.8), (0, 0, 17.5), (0, 0, -1)),',
            '    ]:',
            '        B = Batch(nm)',
            '        B.box(c, sz, wall_m)',
            '        cutaway(B.build(), p, n)',
            '    # Indoor architectural pillars + recessed brick/panel trim + glowing ceiling beams',
            '    BI = Batch("cd_indoor_detail")',
            '    for px in (-16.0, -10.0, -4.0, 4.0, 10.0, 16.0):',
            '        BI.box((px, -10.8, 8.5), (1.3, 1.0, 17.0), trim_m)',
            '        BI.box((px, -10.25, 8.5), (0.28, 0.16, 15.0), win_m)',
            '    for hz in (3.0, 7.5, 12.0, 16.5):',
            '        BI.box((0.0, -10.95, hz), (38.0, 0.35, 0.45), trim_m)',
            '    BI.box((0.0, -10.9, 15.0), (36.0, 0.45, 0.55), acc_m)',
            '    BI.box((0.0, -4.0, 17.3), (28.0, 0.7, 0.4), acc_m)',
            '    BI.build()',
        ]
    elif not sf_glb_path:
        py_lines += [
            '    # Outdoor skyline buildings with glowing windows + voxel trees + streetlamps',
            '    BO = Batch("cd_skyline")',
            f'    trunk_m = mat("cd_trunk", "#78350f", 0.9)',
            f'    leaf_m = mat("cd_leaf", {tree_col!r}, 0.85)',
            '    lamp_m = emit_mat("cd_lamp", "#fde047", 2.8)',
            '    for bx, by, bw, bh in [(-18, -16, 8, 14), (-8, -18, 7, 18), (3, -17, 8, 16), (14, -15, 8, 13), (24, -18, 7, 15)]:',
            '        BO.box((bx, by, bh / 2.0), (bw, 6.0, bh), wall_m)',
            '        BO.box((bx, by, bh + 0.35), (bw + 0.6, 6.6, 0.7), acc_m)',
            '        for wz in range(3, int(bh) - 1, 3):',
            '            for wx in (-bw * 0.25, bw * 0.25):',
            '                BO.box((bx + wx, by + 3.05, wz), (1.3, 0.15, 1.4), win_m)',
            '    for tx, ty in [(-13.5, -6.8), (13.5, -6.8), (-16.5, -10.5), (16.5, -10.5)]:',
            '        BO.box((tx, ty, 1.8), (1.1, 1.1, 3.6), trunk_m)',
            '        BO.box((tx, ty, 4.3), (3.6, 3.6, 2.2), leaf_m)',
            '        BO.box((tx, ty, 6.0), (2.4, 2.4, 1.6), leaf_m)',
            '    for lx in (-9.5, 9.5):',
            '        BO.box((lx, -6.2, 3.2), (0.35, 0.35, 6.4), trim_m)',
            '        BO.box((lx, -6.0, 6.5), (1.2, 0.9, 0.6), lamp_m)',
            '    BO.build()',
        ]
    py_lines.append('    B = Batch("cd_props")')
    # Skip raw solid-color placeholder boxes (they look like flat red/purple/cyan blocks next to actors).
    # Only keep the architectural shell, Poly Haven PBR textures, Sketchfab GLB hero prop, and kitbashed prefab.
    sign_z = 9.2 if indoor else 7.6
    # Procedural multi-part 3D Story Hero Prefab (FALLBACK ONLY when no Sketchfab GLB was fetched)
    if not sf_glb_path:
        if any(k in story_blob for k in ("door", "bunker", "vault", "cell", "prison", "jail")):
            py_lines += [
                '    # Multi-part sealed steel bunker door with hazard beams & lock wheel',
                '    B.box((0.0, -10.35, 3.8), (6.2, 0.7, 7.6), trim_m)',
                '    B.box((0.0, -10.0, 3.6), (4.8, 0.38, 6.6), mat("cd_door", "#1f2937", 0.4))',
                '    B.box((0.0, -9.82, 3.6), (5.0, 0.16, 0.28), emit_mat("cd_door_glow", "#ef4444", 3.6))',
                '    B.box((0.0, -9.82, 6.55), (5.4, 0.22, 0.35), emit_mat("cd_door_top", "#facc15", 2.8))',
                '    for hz in (1.2, 2.4, 4.8, 5.8):',
                '        B.box((0.0, -9.80, hz), (4.4, 0.14, 0.18), trim_m)',
                '    # Center vault locking wheel',
                '    B.box((0.0, -9.68, 3.6), (1.35, 0.18, 0.22), acc_m)',
                '    B.box((0.0, -9.68, 3.6), (0.22, 0.18, 1.35), acc_m)',
                '    B.box((0.0, -9.62, 3.6), (0.45, 0.22, 0.45), emit_mat("cd_wheel_hub", "#f87171", 2.5))',
            ]
        elif any(k in story_blob for k in ("laser", "alarm", "siren", "sound", "silent", "volume")):
            py_lines += [
                '    # Multi-part security laser grid + hovering red surveillance drone',
                '    laser_m = emit_mat("cd_laser", "#ff2d55", 4.2)',
                '    for lz in (1.4, 2.8, 4.2, 5.6):',
                '        B.box((0.0, -8.2, lz), (18.4, 0.11, 0.11), laser_m)',
                '    for px_l in (-9.3, 9.3):',
                '        B.box((px_l, -8.2, 3.4), (0.85, 0.85, 6.8), trim_m)',
                '        B.box((px_l, -8.0, 6.95), (1.15, 1.15, 0.35), emit_mat("cd_beacon", "#ef4444", 3.5))',
                '    # Hovering surveillance drone centered high behind characters',
                '    B.box((0.0, -7.8, 6.2), (2.4, 1.4, 0.9), mat("cd_drone_body", "#0f172a", 0.35))',
                '    B.box((-1.9, -7.8, 6.3), (1.4, 0.25, 0.2), trim_m)',
                '    B.box((1.9, -7.8, 6.3), (1.4, 0.25, 0.2), trim_m)',
                '    B.box((-2.5, -7.8, 6.55), (0.9, 0.9, 0.08), emit_mat("cd_rotor", "#38bdf8", 2.2))',
                '    B.box((2.5, -7.8, 6.55), (0.9, 0.9, 0.08), emit_mat("cd_rotor2", "#38bdf8", 2.2))',
                '    B.box((0.0, -7.05, 6.15), (0.55, 0.18, 0.55), emit_mat("cd_drone_eye", "#ff2d55", 5.0))',
            ]
        elif any(k in story_blob for k in ("mirror", "portal", "rewind", "time", "reflection", "shadow")):
            py_lines += [
                '    # Stepped glowing portal arch + floating obelisk pylons',
                '    port_m = emit_mat("cd_portal", "#22d3ee", 3.6)',
                '    B.box((-3.8, -9.6, 4.4), (0.8, 0.9, 8.8), trim_m)',
                '    B.box((3.8, -9.6, 4.4), (0.8, 0.9, 8.8), trim_m)',
                '    B.box((-3.2, -9.45, 4.2), (0.4, 0.55, 8.4), port_m)',
                '    B.box((3.2, -9.45, 4.2), (0.4, 0.55, 8.4), port_m)',
                '    B.box((0.0, -9.5, 8.3), (8.2, 0.9, 0.7), trim_m)',
                '    B.box((0.0, -9.35, 8.15), (6.8, 0.5, 0.4), port_m)',
                '    B.box((0.0, -9.75, 4.1), (6.0, 0.2, 7.8), emit_mat("cd_mirror_core", "#0ea5e9", 1.35))',
                '    B.box((-6.2, -8.8, 3.6), (0.9, 0.9, 3.2), mat("cd_ob_l", "#1e293b", 0.45))',
                '    B.box((-6.2, -8.8, 5.4), (0.5, 0.5, 0.5), port_m)',
                '    B.box((6.2, -8.8, 3.6), (0.9, 0.9, 3.2), mat("cd_ob_r", "#1e293b", 0.45))',
                '    B.box((6.2, -8.8, 5.4), (0.5, 0.5, 0.5), port_m)',
            ]
        else:
            py_lines += [
                '    # Looming giant blocky Guardian / Boss Robot silhouette behind actors',
                '    bot_m = mat("cd_bot", "#334155", 0.5)',
                '    bot_dark = mat("cd_bot_dark", "#0f172a", 0.4)',
                '    eye_m = emit_mat("cd_bot_eye", "#38bdf8", 4.5)',
                '    B.box((-1.8, -10.8, 2.0), (2.2, 2.0, 4.0), bot_dark)',
                '    B.box((1.8, -10.8, 2.0), (2.2, 2.0, 4.0), bot_dark)',
                '    B.box((0.0, -10.8, 5.8), (6.0, 2.8, 4.2), bot_m)',
                '    B.box((0.0, -9.35, 5.9), (1.8, 0.25, 1.8), eye_m)',
                '    B.box((-4.2, -10.8, 6.2), (2.4, 2.4, 3.2), bot_dark)',
                '    B.box((4.2, -10.8, 6.2), (2.4, 2.4, 3.2), bot_dark)',
                '    B.box((0.0, -10.7, 9.1), (3.8, 2.6, 2.6), bot_m)',
                '    B.box((-0.95, -9.35, 9.25), (0.85, 0.2, 0.5), eye_m)',
                '    B.box((0.95, -9.35, 9.25), (0.85, 0.2, 0.5), eye_m)',
                '    B.box((0.0, -10.7, 10.6), (4.2, 1.0, 0.5), acc_m)',
            ]

    py_lines += [
        '    B.build()',
        '    # Optional Sketchfab CC0/CC-BY low-poly GLB hero prop (auto-scaled & grounded)',
    ]
    if sf_glb_path:
        py_lines += [
            '    try:',
            '        import bpy as _sf_bpy',
            '        from mathutils import Vector as _SFV',
            '        _before = set(_sf_bpy.data.objects)',
            f'        _sf_bpy.ops.import_scene.gltf(filepath={sf_glb_path!r})',
            '        _added = [o for o in _sf_bpy.data.objects if o not in _before]',
            '        _roots = [o for o in _added if o.parent not in _added]',
            '        _meshes = [o for o in _added if o.type == "MESH"]',
            '        if _meshes and _roots:',
            '            _xs, _ys, _zs = [], [], []',
            '            for _m in _meshes:',
            '                for _c in _m.bound_box:',
            '                    _w = _m.matrix_world @ _SFV(_c)',
            '                    _xs.append(_w.x); _ys.append(_w.y); _zs.append(_w.z)',
            '            _span = max(max(_xs) - min(_xs), max(_ys) - min(_ys), max(_zs) - min(_zs), 1e-3)',
            '            _sc = 32.0 / _span',
            '            _cx = 0.5 * (min(_xs) + max(_xs)); _cy = 0.5 * (min(_ys) + max(_ys)); _minz = min(_zs)',
            '            _grp = _sf_bpy.data.objects.new("sf_hero_root", None)',
            '            _sf_bpy.context.scene.collection.objects.link(_grp)',
            '            for _r in _roots:',
            '                _r.parent = _grp',
            '            _grp.scale = (_sc, _sc, _sc)',
            '            _grp.location = (-_cx * _sc, -8.5 - _cy * _sc, -_minz * _sc)',
            '            print(f"Sketchfab GLB imported cleanly (FULL BG): scale={_sc:.2f}, meshes={len(_meshes)}", flush=True)',
            '    except Exception as _e:',
            '        print("Sketchfab GLB import skipped:", _e)',
        ]
    py_lines += [
        '    # Practical 3-point colored lighting so characters match the background mood even in preview EEVEE',
        '    import bpy as _bpy',
        f'    _acc_hex = {accent_col!r}.lstrip("#")',
        '    _acc_rgb = tuple(int(_acc_hex[i:i+2], 16) / 255.0 for i in (0, 2, 4))',
        '    def _add_light(name, ltype, loc, color, energy, size=4.0, rot=(0, 0, 0)):',
        '        ld = _bpy.data.lights.new(name, type=ltype)',
        '        ld.color = color',
        '        ld.energy = energy',
        '        if ltype == "AREA":',
        '            ld.size = size',
        '        lo = _bpy.data.objects.new(name, ld)',
        '        _bpy.context.scene.collection.objects.link(lo)',
        '        lo.location = loc',
        '        lo.rotation_euler = rot',
        '        return lo',
        '    _add_light("cd_key", "AREA", (0.0, 6.5, 8.5), (1.0, 0.96, 0.92), 260.0 if ' + repr(indoor) + ' else 180.0, size=6.0, rot=(math.radians(52), 0, math.radians(180)))',
        '    _add_light("cd_rim_l", "POINT", (-8.5, -5.5, 6.5), _acc_rgb, 420.0)',
        '    _add_light("cd_rim_r", "POINT", (8.5, -5.5, 6.5), _acc_rgb, 420.0)',
        '    _add_light("cd_fill", "POINT", (0.0, 4.0, 3.2), (0.85, 0.90, 1.0), 120.0)',
    ]
    with open(os.path.join(setlib_dir, f"{set_id}.py"), "w", encoding="utf-8") as f:
        f.write("\n".join(py_lines) + "\n")

    meta = {
        "use": f"custom scene: {cs.get('theme', look_name)}",
        "look": look_name,
        "surface": "tile" if indoor else "concrete",
        "ambience": None,
        "stage": [-12, -5, 12, 6],
        "lanes": [],
        "spots": [[0, -6.5, 0]],
    }
    save_json(os.path.join(setlib_dir, f"{set_id}.json"), meta)
    print(f"Built custom Blender set: {set_id} (indoor={indoor}, look={look_name}, structures={len(structs)})", flush=True)
    return set_id


def update_channel_learnings(new_video=None, refresh_stats=True):
    """Self-learning loop: refresh live views/likes of our uploaded videos via yt-dlp & save winning patterns."""
    data = load_json(LEARNINGS_PATH, {"videos": [], "winning_patterns": []})
    if not isinstance(data, dict):
        data = {"videos": [], "winning_patterns": []}
    videos = [v for v in (data.get("videos") or []) if isinstance(v, dict) and v.get("id")]
    if isinstance(new_video, dict) and new_video.get("id"):
        if not any(v.get("id") == new_video["id"] for v in videos):
            videos.append(new_video)
    if refresh_stats and videos:
        for v in videos[-12:]:
            vid = v.get("id")
            try:
                proc = subprocess.run(
                    [sys.executable, "-m", "yt_dlp", "--dump-json", "--no-warnings",
                     "--skip-download", f"https://www.youtube.com/watch?v={vid}"],
                    capture_output=True, text=True, timeout=18,
                )
                if proc.returncode == 0 and proc.stdout.strip():
                    info = json.loads(proc.stdout.strip().splitlines()[0])
                    v["views"] = int(info.get("view_count") or v.get("views") or 0)
                    v["likes"] = int(info.get("like_count") or v.get("likes") or 0)
                    v["comments"] = int(info.get("comment_count") or v.get("comments") or 0)
            except Exception:
                pass
    ranked = sorted(videos, key=lambda x: int(x.get("views") or 0), reverse=True)
    winners = [v for v in ranked if int(v.get("views") or 0) > 0][:5]
    now_dt = datetime.now(timezone.utc)
    weak = []
    for v in reversed(ranked):
        if int(v.get("views") or 0) >= 300:
            continue
        up = v.get("uploaded_at")
        try:
            if up and (now_dt - datetime.fromisoformat(str(up).replace("Z", "+00:00"))).total_seconds() < 86400:
                continue
        except Exception:
            pass
        if v.get("title"):
            weak.append({"title": v.get("title"), "hook": v.get("hook", ""), "views": v.get("views", 0)})
    data["videos"] = videos[-40:]
    data["winning_patterns"] = [
        {
            "id": w.get("id"),
            "title": w.get("title"),
            "hook": w.get("hook", ""),
            "views": w.get("views", 0),
            "likes": w.get("likes", 0),
        }
        for w in winners
    ]
    data["weak_patterns"] = weak[:5]
    data["updated_at"] = now_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
    save_json(LEARNINGS_PATH, data)
    return data


def format_channel_learnings(learnings_data):
    """Format top-performing and weak own-channel patterns into a prompt guidance block."""
    winners = (learnings_data or {}).get("winning_patterns") or []
    weak = (learnings_data or {}).get("weak_patterns") or []
    if not winners and not weak:
        return ""
    lines = []
    if winners:
        lines.append("\nOUR OWN CHANNEL TOP-PERFORMING VIDEOS (SELF-LEARNING — REPEAT THESE WINNING PATTERNS):")
        for w in winners[:4]:
            lines.append(f"- {w.get('views', 0)} views | Title: {w.get('title')} | Hook: {w.get('hook', '')}")
    if weak:
        lines.append("\nLOW-PERFORMING TITLES/HOOKS TO AVOID (A/B LEARNED — DO NOT REPEAT):")
        for w in weak[:4]:
            lines.append(f"- {w.get('views', 0)} views | Avoid style: {w.get('title')} | Hook: {w.get('hook', '')}")
    return "\n".join(lines) + "\n"


def _render_3d_thumb_cutout(clip_path, avatar_name, pose_name="shock"):
    """Render a transparent high-res 3D character cutout PNG via thumb_blender.py (EEVEE, fast)."""
    tools_dir = os.path.join(BLOXTOWN_DIR, "bounce", "tools")
    if tools_dir not in sys.path:
        sys.path.insert(0, tools_dir)
    import thumb as th  # noqa: E402
    preset = th.CHARS.get(pose_name, th.CHARS["shock"])
    spec = {"hero": dict(preset, avatar=avatar_name)}
    baked, joint_order = th.bake(spec)
    out_dir = os.path.join(clip_path, "thumb_3d")
    os.makedirs(out_dir, exist_ok=True)
    job = {
        "out": out_dir,
        "res": 720,
        "samples": 8,
        "engine": "eevee",
        "joint_order": joint_order,
        "chars": {"hero": baked["hero"]},
        "views": ["close", "full"],
    }
    jp = os.path.join(out_dir, "_job.json")
    save_json(jp, job)
    cmd = [th.blender_exe(), "-b", "--python", os.path.join(tools_dir, "thumb_blender.py"), "--", jp]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
    if proc.returncode == 0 and "THUMBS DONE" in proc.stdout:
        close_png = os.path.join(out_dir, "hero_close.png")
        full_png = os.path.join(out_dir, "hero_full.png")
        if os.path.exists(close_png):
            return close_png
        if os.path.exists(full_png):
            return full_png
    return None


def generate_thumbnail(clip_path, title, is_film=False, plan=None):
    """Render a unified BlockyWeird Movie-Poster thumbnail template (clean raw frame + 3D cutout + 2-line title + brand pill)."""
    import glob as _glob
    from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont
    # Prefer raw uncaptioned Blender frames from segs/ so random subtitle words never appear behind the thumbnail headline
    raw_frames = sorted(_glob.glob(os.path.join(clip_path, "segs", "0", "frames", "*.png")))
    raw_frames += sorted(_glob.glob(os.path.join(clip_path, "segs", "1", "frames", "*.png")))
    frames = raw_frames or sorted(_glob.glob(os.path.join(clip_path, "frames", "*.png")))
    if not frames:
        return None
    pick_idx = min(len(frames) - 1, max(0, int(len(frames) * 0.35)))
    im = Image.open(frames[pick_idx]).convert("RGB")
    tw, th = (1280, 720) if is_film else (720, 1280)
    if im.size != (tw, th):
        im = im.resize((tw, th), Image.Resampling.LANCZOS)
    im = ImageEnhance.Contrast(im).enhance(1.20)
    im = ImageEnhance.Color(im).enhance(1.26)

    # Best-effort 3D multi-pose character foreground cutout (shock pose) over softly blurred scene
    cutout_path = None
    cast_vals = list(((plan or {}).get("cast") or {}).values())
    hero_av = next((v for v in cast_vals if v not in BLOXTOWN_AVATARS), cast_vals[0] if cast_vals else "finn")
    try:
        cutout_path = _render_3d_thumb_cutout(clip_path, hero_av, pose_name="shock")
    except (Exception, SystemExit) as exc:
        print(f"3D thumbnail cutout skipped (using raw scene frame): {exc}", flush=True)

    if cutout_path and os.path.exists(cutout_path):
        im = im.filter(ImageFilter.GaussianBlur(radius=3.5)).convert("RGBA")
        fg = Image.open(cutout_path).convert("RGBA")
        target_h = int(th * (0.94 if is_film else 0.62))
        scale = target_h / max(1, fg.height)
        fg = fg.resize((max(1, int(fg.width * scale)), target_h), Image.Resampling.LANCZOS)
        sh = Image.new("RGBA", fg.size, (0, 0, 0, 0))
        sh.paste((0, 0, 0, 200), (0, 0), fg.split()[3])
        sh = sh.filter(ImageFilter.GaussianBlur(radius=9))
        px = int(tw * (0.72 if is_film else 0.50) - fg.width / 2)
        py = th - fg.height
        im.alpha_composite(sh, (px + 10, py + 10))
        im.alpha_composite(fg, (px, py))
    else:
        im = im.convert("RGBA")

    # Unified dark cinematic top + bottom gradient scrims
    ov = Image.new("RGBA", im.size, (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    top_h = int(th * (0.36 if not is_film else 0.30))
    for y in range(top_h):
        a = int(205 * (1.0 - y / max(1, top_h)) ** 1.2)
        od.line([(0, y), (tw, y)], fill=(8, 12, 24, a))
    bot_h = int(th * 0.24)
    for y in range(bot_h):
        a = int(190 * (y / max(1, bot_h)) ** 1.4)
        od.line([(0, th - bot_h + y), (tw, th - bot_h + y)], fill=(8, 12, 24, a))
    im = Image.alpha_composite(im, ov)

    # Split title into 2 punchy balanced lines (WHITE top + ELECTRIC YELLOW bottom)
    clean_title = re.sub(r"#\w+", "", str(title or "")).split("|")[0].strip()
    clean_title = re.sub(r"[^\x20-\x7E]", "", clean_title).strip().upper()
    words = [w for w in clean_title.split() if w][:6] or ["WATCH", "THIS", "NOW!"]
    if len(words) <= 2:
        line1, line2 = words[0], " ".join(words[1:])
    else:
        mid = max(1, len(words) // 2)
        line1 = " ".join(words[:mid])
        line2 = " ".join(words[mid:])

    font_path = os.path.join(BLOXTOWN_DIR, "assets", "fonts", "Montserrat-900.ttf")
    max_text_w = tw * (0.58 if (is_film and cutout_path) else 0.86)
    fsize = int(tw * (0.072 if is_film else 0.112))
    while fsize > 24:
        try:
            font = ImageFont.truetype(font_path, fsize) if os.path.exists(font_path) else ImageFont.load_default()
        except Exception:
            font = ImageFont.load_default()
            break
        if font.getlength(line1) <= max_text_w and (not line2 or font.getlength(line2) <= max_text_w):
            break
        fsize -= 3

    d = ImageDraw.Draw(im)
    # Consistent brand pill badge at top-left / top-center
    badge_txt = "BLOXTOWN  •  3D MOVIE" if is_film else "BLOXTOWN STORY"
    bsize = max(18, int(tw * (0.024 if is_film else 0.042)))
    try:
        bfont = ImageFont.truetype(font_path, bsize) if os.path.exists(font_path) else font
    except Exception:
        bfont = font
    btw = int(bfont.getlength(badge_txt)) + 36
    bth = int(bsize * 1.65)
    bx0 = int(tw * 0.04) if is_film else int((tw - btw) / 2)
    by0 = int(th * 0.045)
    d.rounded_rectangle([bx0, by0, bx0 + btw, by0 + bth], radius=bth // 2,
                        fill=(229, 9, 20, 245), outline=(255, 255, 255, 220), width=2)
    d.text((bx0 + btw / 2, by0 + bth / 2 + 1), badge_txt, font=bfont, anchor="mm", fill=(255, 255, 255, 255))

    # Draw 2-line viral headline
    sw = max(4, int(fsize * 0.11))
    tx = int(tw * (0.31 if (is_film and cutout_path) else 0.50))
    ty1 = int(th * (0.42 if is_film else 0.175))
    lh = int(fsize * 1.15)
    d.text((tx, ty1), line1, font=font, anchor="mm", fill=(255, 255, 255, 255),
           stroke_width=sw, stroke_fill=(0, 0, 0, 255))
    if line2:
        d.text((tx, ty1 + lh), line2, font=font, anchor="mm", fill=(255, 230, 0, 255),
               stroke_width=sw, stroke_fill=(0, 0, 0, 255))

    # Signature glowing frame border matching every video on the channel
    bw = max(8, int(min(tw, th) * 0.014))
    accent_rgb = (229, 9, 20, 255) if is_film else (255, 214, 10, 255)
    d.rectangle([0, 0, tw - 1, th - 1], outline=accent_rgb, width=bw)

    out_path = os.path.join(clip_path, "thumb.jpg")
    im.convert("RGB").save(out_path, "JPEG", quality=93)
    print(f"Generated BlockyWeird template thumbnail: {out_path} ({line1} / {line2}, 3d_cutout={bool(cutout_path)})", flush=True)
    return out_path


def generate_bloxtown_story(used_topics, run_mode="short", researched_idea=None, learnings_block=""):
    """Stage 1: Write original comedy script + Bloxtown plan.json beats."""
    is_film = (run_mode == "film")
    used_list = "\n".join(f"- {t}" for t in used_topics[-25:])
    beat_target = "46-54" if is_film else "10-13"
    word_target = "500-600" if is_film else "90-120"
    archetypes = [
        "DEADLY TIMER / SURVIVAL RULE (In Time / Squid Game Movie-Explain style): Everyone has a secret timer or survival rule. Underdog hero fights to survive while a greedy rival cheats, ending with an ironic twist where the rival's own greed destroys them!",
        "LOCKED BUNKER / ESCAPE TRAP (Escape Room Movie-Explain style): Players are trapped in a mysterious vault/building with 3 escalating tests. One greedy player betrays the hero to steal the prize, only to walk straight into the final trap!",
        "MIDNIGHT PURGE / SILENT CURSE (The Purge / A Quiet Place Movie-Explain style): When the midnight siren sounds or a deadly silence rule begins, survival depends on one smart trick. The bully tries to expose the hero, and gets caught by their own trap!",
        "RIGGED TEST / MIND-BENDING LOOP (Death Note / Groundhog Day Movie-Explain style): A corrupt boss/billionaire rigs a city-wide test or time loop. A quiet underdog spots the hidden clue and flips the entire system against the villain!",
    ]
    chosen = random.choice(archetypes)
    idea_block = ""
    if isinstance(researched_idea, dict) and researched_idea.get("concept"):
        clean_idea_title = str(researched_idea.get("title") or "").replace("#Shorts", "").replace("#shorts", "").strip() if is_film else researched_idea.get("title")
        idea_block = (
            f"\nCOMPETITOR-RESEARCHED VIRAL BRIEF (USE THIS WINNING HOOK & CONCEPT):\n"
            f"- Suggested Title: {clean_idea_title}\n"
            f"- Scroll-Stopping Hook (Beat 0): {researched_idea.get('hook')}\n"
            f"- Plot Concept: {researched_idea.get('concept')}\n"
            f"- Final Twist: {researched_idea.get('twist')}\n"
        )
    yt_hint = (
        'Movie-Explain Title like "Trapped In A Zero-Rule Town | Roblox 3D Movie" (NO #Shorts).'
        if is_film
        else 'Curiosity-gap Movie-Explain viral title (4-7 words + 1 emoji + "#Shorts", e.g. "He Had 10 Seconds Left To Live ⏳ #Shorts", "The Red Door Nobody Survived 🚪 #Shorts" — dramatic, gripping, NEVER boring or generic!).'
    )

    prompt = f"""You write high-retention viral 3D Roblox **Movie-Explain / Thriller-Survival** Shorts (60%+ stayed-to-watch, 100%+ average view duration).
NEVER write boring silly pranks (no sneezing, spilling soda, chewing gum, or food bets). Write gripping mini-movie recaps with high stakes, betrayal, survival rules, and mind-blowing endings!

DO NOT REPEAT THESE USED TOPICS:
{used_list}

TODAY'S STORY ARCHETYPE:
{chosen}{idea_block}{learnings_block}

STORYTELLING RULES (CRITICAL FOR VIRAL RETENTION):
- Write {beat_target} beats totaling {word_target} words ({'~200-230' if is_film else '~30-42'} seconds — tight, funny, satisfying pacing with zero boring filler!). Each beat `text` = 1 punchy, active sentence (7-11 words).
- BEAT 0 (FIRST 2 SECONDS — STOP THE SCROLL): Beat 0 `text` MUST be <= 8 words with immediate stakes, danger, or an absurd bet (NEVER start with "In this town" or "One day"!). Stage a HUGE action right at `"at": 0.05` (`jump`, `fall`, or `run`).
- RULE OF 3 ESCALATION:
  * Beats 0-1: Immediate chaos / stakes!
  * Beats 2-4: Someone tests or exploits it for easy profit/fun.
  * Beats 5-7: Things spiral out of control in public (`park`, `mall`, `school_hall`, `police_station`).
  * Final 2 beats: Instant ironic karma / deadpan twist that loops cleanly back to Beat 0!
- ACTIVE & EMOTIONAL WRITING: Never write dry summaries ("Finn tries to walk"). Write vivid cause-and-effect ("Finn sneezed once and launched over the bus!").

TECHNICAL ENGINE RULES:
1. PICTURE-WORD RULE (STRICT VISUAL WHITELIST): Whatever concrete object/place/action a beat's `text` mentions, ONLY write things that actually exist in our 3D engine!
   - NEVER mention unbuilt objects like `car`, `truck`, `bus`, `helicopter`, `tank`, `gates`, `spots`, `handcuffs`, `diamond`, `spaceship`, `desk`, `rooftop`, or `mirror` unless that exact set/prop is staged.
   - Instead use stageable props (`camera`, `phone`, `pizza_slice`, `cookie`, `soda`, `homework`, `tray`, `mug`, `ticket`, `remote`, `controller`) and real sets (`school_hall`, `school_front`, `cafeteria`, `mall`, `police_station`, `jail`, `park`, `playground`, `beach`, `bedroom`, `dining_room`, `doctor_office`, `custom_daily`).
2. Valid `set` values ONLY: {sorted(BLOXTOWN_VALID_SETS)}
3. Valid `cast` avatar values ONLY: {sorted(BLOXTOWN_AVATARS)} (pick 3-5 distinct characters).
4. Valid `do` verbs: `walk` (`to: [x, y]`), `run` (`to: [x, y]`), `jump` (`dx`, `height`), `fall`, `get_up`, `sit`, `stand`, `wave`, `shock`, `nod`, `look`, `face` (`face`: `happy`, `grin`, `shock`, `angry`, `sad`, `smug`, `sus`, `laugh`, `love`, `furious`, `worried`), `hold` (`item`: `phone` | `pizza_slice` | `homework` | `cookie` | `soda` | `soccer_ball` | `camera`), `eat` (`item`: `pizza_slice` | `cookie`).
5. CUSTOM CHARACTERS (`custom_characters` — REQUIRED): ALWAYS create 1-2 NEW unique characters visually matching this script's theme/role (e.g. `"pizza_chef"` for pizza, `"buzz_kid"` for bees, `"warden_x"` for jail/police) and USE them in `cast` and `beats`! Give each a lowercase `name`, `role`, `skin` hex, `top` (`style`: `hoodie`|`varsity`|`raglan`|`sweater`|`flannel`|`polo`|`tee`|`suit`|`vest`|`jacket`|`zip_hoodie`|`stripes`, `color`, `trim`, `logo`: `bolt`|`heart`|`circle`|`star`|`plain`, `logo_color`), `bottom` (`style`: `joggers`|`jeans`|`cargo`|`skirt`|`slacks`|`shorts`, `color`, `shoes`), and `hair_color` hex!
6. CUSTOM BLENDER SET (`custom_set` — REQUIRED): Design a unique bespoke 3D Blender set (`custom_daily`) tailored to this story's theme with `theme`, `indoor` (true/false), `look` (`"day"`|`"dusk"`|`"night"`|`"interior"`), `floor_c1`, `floor_c2`, `wall_color`, `accent_color`, `sign_text`, and 4-6 background `structures` (`pos`: `[x, -8.5, z]`, `size`: `[w, d, h]`, `color`, `emit`: true/false). ALWAYS use `"set": "custom_daily"` on Beats 0-2 (and mix other sets like `park`, `mall`, `school_hall`, `police_station`, `beach`, `rooftop` for later escalation beats so every video has fresh backgrounds!).
7. PROPS, OVERHEAD 3D SIGNS & CAMERA SHOTS PER BEAT:
   - ALWAYS place 2-3 interacting characters in `"place"` on EVERY beat (never just 1 lonely character!).
   - Add `"signs"` for overhead 3D floating timers/labels above characters' heads when the story has timers, counters, rules, or scores: `[{{"text": "10 SEC", "over": "finn", "show": "w0", "color": "#ef4444", "size": 1.0}}]`!
   - Add `"props"` on beats using valid props ({sorted(list(BLOXTOWN_PROPS)[:22])}) OR colored 3D boxes `{{"pos": [x, y, z_bottom], "size": [w, d, h], "color": "#hex", "name": "box"}}`!
   - Add `"shots"` on dramatic beats for dynamic cinematography: `[{{"at": 0.0, "on": "finn", "size": "close"|"medium"|"wide", "height": "ground"|"chest"|"high", "az": 25, "move": "push"|"pull"|"orbit"|"hold"}}]`!
8. `yaw = 0` faces the camera! ALWAYS keep `place` yaws between `-25` and `25` (e.g. `[-5, 0, -15]` and `[5, 0, 15]`) and space characters at least 4.5 studs apart on X (same `y = 0`) so they never overlap or block the lens!
9. Valid `sfx` names: `boing`, `whoosh_0`, `punch_0`, `bodyfall_0`, `ui_pop_0`, `ui_confirm_0`, `ui_error_0`, `siren`, `door_open_0`.
10. {yt_hint}

Return ONLY valid JSON:
{{
  "title": "Short 3-5 word title",
  "logline": "One sentence summary",
  "custom_characters": [
    {{"name": "neon_kai", "role": "arcade rival", "skin": "#EAB892", "top": {{"style": "varsity", "color": "#7c3aed", "trim": "#4c1d95", "logo": "bolt", "logo_color": "#facc15"}}, "bottom": {{"style": "joggers", "color": "#111827", "shoes": "#22d3ee"}}, "hair_color": "#06b6d4"}}
  ],
  "custom_set": {{
    "theme": "Neon Prize Arcade",
    "indoor": true,
    "floor_c1": "#1e1b4b",
    "floor_c2": "#312e81",
    "wall_color": "#0f172a",
    "accent_color": "#ec4899",
    "sign_text": "WIN PRIZES",
    "structures": [
      {{"pos": [-9, -8.5, 2.5], "size": [3.5, 2.0, 5.0], "color": "#22d3ee", "emit": true}},
      {{"pos": [9, -8.5, 2.5], "size": [3.5, 2.0, 5.0], "color": "#facc15", "emit": true}}
    ]
  }},
  "cast": {{"neon_kai": "neon_kai", "luna": "luna", "officer": "officer"}},
  "beats": [
    {{
      "text": "In Bloxtown, every sneeze launches you ten feet high!",
      "set": "school_front",
      "place": {{"finn": [-4, 0.5, 0], "luna": [4, -0.5, -20]}},
      "do": [
        {{"who": "finn", "do": "face", "face": "shock", "at": 0}},
        {{"who": "finn", "do": "walk", "to": [-1.5, 0.0], "at": 0.05}},
        {{"who": "luna", "do": "point", "at": "w3"}}
      ],
      "sfx": [["boing", 0.2, 0.7]],
      "life": [3, 1]
    }}
  ],
  "youtube": {{
    "title": "...",
    "description": "...",
    "tags": ["roblox story", "3d animation", "blender", "shorts"]
  }}
}}"""
    return _call_llm_json(prompt, temperature=0.85, max_tokens=6500 if is_film else 3600)


def _norm_topic(text):
    """Normalize a topic/title string for fuzzy duplicate detection (strip emojis, #Shorts, punctuation)."""
    s = re.sub(r"#\w+", "", str(text or "")).lower()
    s = re.sub(r"[^a-z0-9\s]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def _is_topic_used(title, used_norms):
    """Return True if a candidate idea title closely matches any already-used topic."""
    nt = _norm_topic(title)
    if not nt:
        return True
    if nt in used_norms:
        return True
    t_words = {w for w in nt.split() if len(w) > 3}
    for un in used_norms:
        if nt in un or un in nt:
            return True
        if t_words:
            u_words = {w for w in un.split() if len(w) > 3}
            if len(t_words & u_words) >= 3:
                return True
    return False


def _extract_beat_text(b):
    """Extract spoken narration text from a beat dict, handling alternate LLM key names."""
    if not isinstance(b, dict):
        return ""
    for k in ("text", "narration", "line", "sentence", "voiceover", "dialogue", "script"):
        val = b.get(k)
        if isinstance(val, str) and val.strip():
            return re.sub(r"\s+", " ", val).strip()
    return ""


def _expand_film_story(raw_story, target_beats=44):
    """Expand a short LLM film draft (~10-20 beats) into a full 3-Act 3+ minute Movie-Explain script."""
    cur_beats = raw_story.get("beats") if isinstance(raw_story.get("beats"), list) else []
    cur_words = sum(len(_extract_beat_text(b).split()) for b in cur_beats)
    cast = raw_story.get("cast") or {"finn": "finn", "luna": "luna", "officer": "officer"}
    existing_txt = "\n".join(f"{i+1}. {_extract_beat_text(b)}" for i, b in enumerate(cur_beats) if _extract_beat_text(b))
    prompt = f"""You are expanding a short draft into a FULL **3 to 3.5 minute (44-52 beats, 480-580 words)** 3D Roblox Movie-Explain video.
DO NOT return only 10 beats! You MUST return at least {target_beats} distinct beats across 3 full acts:
- Act I (Beats 0-14): The deadly world rule, hook at Beat 0, hero's struggle, and first near-miss.
- Act II (Beats 15-31): Escalation, rival/bully steals an advantage, secret clue discovered, dramatic betrayal!
- Act III (Beats 32-{target_beats + 4}): Final showdown, clever loophole reversal, shocking twist ending!

TITLE: {raw_story.get('title', 'Bloxtown Survival Movie')}
CAST (use ONLY these keys in `place`/`do`): {json.dumps(cast)}
DRAFT TO EXPAND:
{existing_txt}

VALID `set` values: {sorted(BLOXTOWN_VALID_SETS)} + `custom_daily` (if custom_set exists).
CRITICAL: EVERY beat object MUST have the exact key `"text"` (9-13 word punchy spoken sentence), plus `"set"`, `"place"` (2 chars spaced 5+ studs apart, yaw -15..15), and `"do"` (at least 1 `face` + 1 action verb like `run`, `walk`, `jump`, `fall`, `shock`, `hold`, `wave`).

Return ONLY valid JSON matching this EXACT schema:
{{
  "beats": [
    {{
      "text": "Every photo taken with this camera freezes people solid.",
      "set": "custom_daily",
      "place": {{"finn": [-3.0, 0.0, 0], "luna": [3.0, 0.0, -10]}},
      "do": [{{"who": "finn", "do": "face", "face": "shock", "at": 0}}, {{"who": "finn", "do": "walk", "to": [-1.0, 0.0], "at": 0.05}}]
    }}
  ]
}}"""
    res = _call_llm_json(prompt, temperature=0.8, max_tokens=7000)
    raw_new = res.get("beats") if isinstance(res, dict) and isinstance(res.get("beats"), list) else []
    new_beats = []
    for b in raw_new:
        txt = _extract_beat_text(b)
        if txt:
            b_copy = dict(b)
            b_copy["text"] = txt
            new_beats.append(b_copy)
    new_words = sum(len(b["text"].split()) for b in new_beats)
    if len(new_beats) > len(cur_beats) and new_words > cur_words:
        raw_story["beats"] = new_beats
    else:
        print(f"Film expansion ignored (returned {len(new_beats)} valid beats, {new_words} words vs current {len(cur_beats)}/{cur_words})", flush=True)
    return raw_story


def sanitize_bloxtown_plan(raw, custom_avatars=None, custom_set_name=None):
    """Normalize LLM output into a clean Bloxtown plan.json dict."""
    allowed_avatars = BLOXTOWN_AVATARS | (custom_avatars or set())
    allowed_sets = BLOXTOWN_VALID_SETS | ({custom_set_name} if custom_set_name else set())
    cast_in = raw.get("cast") if isinstance(raw.get("cast"), dict) else {}
    cast_out = {}
    for k, v in cast_in.items():
        ck = re.sub(r"[^a-zA-Z0-9_]", "", str(k))[:20].lower()
        av = str(v).strip().lower()
        if ck and av in allowed_avatars:
            cast_out[ck] = av
        elif ck and ck in (custom_avatars or set()):
            cast_out[ck] = ck
    if not cast_out:
        cast_out = {"finn": "finn", "luna": "luna", "officer": "officer"}
    for cname in sorted(custom_avatars or set()):
        if cname not in cast_out.values():
            # Swap first generic cast slot to this story-matched custom character so it gets full lead animations
            swap_k = next((k for k, v in cast_out.items() if v not in (custom_avatars or set())), None)
            if swap_k:
                cast_out[swap_k] = cname
            else:
                cast_out[cname] = cname
    default_who = next(iter(cast_out.keys()))

    valid_verbs = {
        "walk", "run", "scurry", "jump", "hop", "fall", "fall_back", "drop",
        "sink", "pop", "slide", "backwards", "get_up", "help_up", "pose",
        "look", "nod", "shock", "wave", "point", "face", "turn", "alive",
        "hide", "show", "hold", "sit", "stand", "lie", "eat",
    }
    valid_faces = {
        "angry", "blank", "blushing", "cry", "dizzy", "evil", "furious",
        "grin", "happy", "joy", "love", "neutral", "pain", "sad", "scream",
        "shock", "smug", "sob", "sus", "talk", "teary", "terror", "worried",
    }

    beats_out = []
    for bi, b in enumerate(raw.get("beats") or []):
        if not isinstance(b, dict):
            continue
        txt = _extract_beat_text(b)
        if not txt:
            continue
        set_name = b.get("set") if b.get("set") in allowed_sets else (custom_set_name or "park")
        low_txt = txt.lower()
        # Hard keyword-to-set lock so spoken location ALWAYS matches the rendered 3D set
        set_locks = (
            (("jail", "cell", "prison", "inmate"), "jail"),
            (("police", "station", "cop ", "cops ", "precinct"), "police_station"),
            (("locker", "hallway", "school hall", "corridor"), "school_hall"),
            (("cafeteria", "lunchroom", "lunch room"), "cafeteria"),
            (("bedroom", "bed ", "pillow", "sleep"), "bedroom"),
            (("mall", "food court", "storefront", "shopper"), "mall"),
            (("doctor", "clinic", "hospital"), "doctor_office"),
            (("beach", "ocean", "sand "), "beach"),
            (("playground", "slide ", "swing"), "playground"),
        )
        for kws, locked_set in set_locks:
            if locked_set in allowed_sets and any(kw in low_txt for kw in kws):
                # Keep custom_daily on Beat 0 if it's the hook establishing set
                if not (bi == 0 and set_name == custom_set_name):
                    set_name = locked_set
                break

        place_out = {}
        place_in = b.get("place") if isinstance(b.get("place"), dict) else {}
        used_xs = []
        for idx_p, (who, coords) in enumerate(place_in.items()):
            if who not in cast_out or not isinstance(coords, list) or len(coords) < 2:
                continue
            x = round(_to_float(coords[0], -1.8 + idx_p * 3.5), 2)
            y = round(max(-0.8, min(0.8, _to_float(coords[1], 0.0))), 2)
            yaw = round(max(-15.0, min(15.0, _to_float(coords[2], 0.0) if len(coords) >= 3 else 0.0)), 1)
            for px in used_xs:
                if abs(x - px) < 3.4:
                    x = round(px + 3.4, 2)
            used_xs.append(x)
            place_out[who] = [x, y, yaw]
        if not place_out:
            place_out[default_who] = [-1.7, 0.0, 8.0]
        # Auto-add ANY character named in the spoken line into `place_out` so WHO always matches the script!
        for ck in cast_out:
            parts = [p for p in ck.lower().split("_") if len(p) > 2]
            if ck not in place_out and (ck.lower() in low_txt or any(re.search(rf"\b{re.escape(p)}\b", low_txt) for p in parts)):
                next_x = round(max(v[0] for v in place_out.values()) + 3.4, 2)
                place_out[ck] = [next_x, 0.0, -10.0]
        # Ensure at least 2 characters are staged together in vertical 9:16 two-shot range
        if len(place_out) < 2 and len(cast_out) >= 2:
            second_who = next((ck for ck in cast_out if ck not in place_out), None)
            if second_who:
                max_x = max(v[0] for v in place_out.values())
                place_out[second_who] = [round(max_x + 3.4, 2), 0.0, -10.0]
        # Re-center horizontal positions around x=0 so vertical 9:16 frames both characters cleanly
        if place_out:
            avg_x = sum(v[0] for v in place_out.values()) / len(place_out)
            for ck in place_out:
                place_out[ck][0] = round(place_out[ck][0] - avg_x, 2)

        do_out = []
        for d in (b.get("do") if isinstance(b.get("do"), list) else []):
            if not isinstance(d, dict):
                continue
            who = d.get("who") if d.get("who") in place_out else next(iter(place_out.keys()))
            verb = d.get("do")
            if verb not in valid_verbs:
                continue
            item = {"who": who, "do": verb}
            at_val = d.get("at", 0)
            if isinstance(at_val, (int, float)) and not isinstance(at_val, bool):
                item["at"] = round(max(0.0, float(at_val)), 2)
            elif isinstance(at_val, str) and re.match(r"^w\d+([+-]\d+(\.\d+)?)?$", at_val.strip()):
                item["at"] = at_val.strip()
            else:
                item["at"] = 0

            if verb == "face":
                item["face"] = d.get("face") if d.get("face") in valid_faces else "happy"
            elif verb in {"walk", "run", "scurry"}:
                to_v = d.get("to")
                tx = round(_to_float(to_v[0], 2.0), 2) if isinstance(to_v, list) and len(to_v) >= 2 else 2.5
                ty = round(max(1.2, min(2.6, abs(_to_float(to_v[1], 1.6)) + 1.2)), 2) if isinstance(to_v, list) and len(to_v) >= 2 else 1.8
                # Keep walker >= 4.0 studs clear of other placed characters AND angled toward the camera
                # (pure sideways X-axis walking turns the head 90-108 deg away -> triggers BACK!)
                for ow, oc in place_out.items():
                    if ow != who and abs(tx - oc[0]) < 4.0 and abs(ty - oc[1]) < 2.2:
                        tx = round(oc[0] - 4.0 if place_out[who][0] <= oc[0] else oc[0] + 4.0, 2)
                if abs(tx - place_out[who][0]) > 1.8:
                    sx = place_out[who][0]
                    tx = round(sx + (1.6 if tx > sx else -1.6), 2)
                item["to"] = [tx, ty]
            elif verb == "jump":
                item["dx"] = round(_to_float(d.get("dx"), 2.0), 2)
                item["height"] = round(max(2.0, min(14.0, _to_float(d.get("height"), 6.0))), 2)
            elif verb in {"hold", "eat"}:
                raw_item = str(d.get("item") or "phone").strip().lower()[:24]
                item_alias = {
                    "lunch": "tray", "food": "pizza_slice", "pizza": "pizza_slice",
                    "drink": "soda", "cup": "mug", "coffee": "mug", "paper": "homework",
                    "note": "ticket", "book": "homework", "map": "map_paper", "photo": "camera",
                }
                valid_held = {
                    "camera", "controller", "cookie", "homework", "knife", "mailbag", "map_paper",
                    "marker", "mug", "oven_mitt", "phone", "pizza_box", "pizza_box_open",
                    "pizza_slice", "pool_noodle", "remote", "soda", "ticket", "toothbrush", "tray",
                }
                mapped = item_alias.get(raw_item, raw_item)
                if mapped not in valid_held:
                    mapped = "cookie" if verb == "eat" else "phone"
                item["item"] = mapped
            do_out.append(item)

        # Eliminate random unmotivated jumps (like real Movie-Explain videos: only jump when text says jump/fly/launch!)
        low_txt = txt.lower()
        allow_jump = any(k in low_txt for k in ("jump", "leap", "hop", "bounce", "fly", "flew", "float", "launch", "sky", "roof", "fall", "fell", "drop"))
        if not allow_jump:
            cleaned_do = []
            for d in do_out:
                if d.get("do") in {"jump", "hop"}:
                    who_j = d["who"]
                    hx, hy = place_out[who_j][0], place_out[who_j][1]
                    others = [oc for ow, oc in place_out.items() if ow != who_j]
                    if others:
                        ox = others[0][0]
                        tx = round(ox - 4.0 if hx <= ox else ox + 4.0, 2)
                        cleaned_do.append({"who": who_j, "do": "walk", "to": [tx, hy], "at": d.get("at", 0.05)})
                    else:
                        cleaned_do.append({"who": who_j, "do": "point", "at": d.get("at", 0.05)})
                else:
                    cleaned_do.append(d)
            do_out = cleaned_do

        # If narration describes stepping/approaching/stealing/shadow interaction, walk actor toward the other character
        if (any(k in low_txt for k in ("step", "steps", "stepping", "walk", "approach", "steal", "grab", "shadow", "behind", "sneak"))
                and len(place_out) >= 2
                and not any(d.get("do") in {"walk", "run", "scurry"} for d in do_out)):
            cast_ks = list(place_out.keys())
            mover_k = next((k for k in cast_ks if k.replace("_", " ") in low_txt or k in low_txt), cast_ks[0])
            target_k = next((k for k in cast_ks if k != mover_k), cast_ks[0])
            mx, my = place_out[mover_k][0], place_out[mover_k][1]
            ox = place_out[target_k][0]
            tx = round(ox - 4.0 if mx <= ox else ox + 4.0, 2)
            do_out.insert(0, {"who": mover_k, "do": "walk", "to": [tx, my], "at": 0.05})

        # Strict word-to-word held prop matching so whatever the narrator names is actually shown in-hand
        held_map = (
            (("camera", "photo", "selfie", "snapshot", "flash"), "camera"),
            (("phone", "battery", "ringtone", "alarm", "app", "screen"), "phone"),
            (("pizza", "slice"), "pizza_slice"),
            (("cookie",), "cookie"),
            (("soda", "drink"), "soda"),
            (("homework", "paper", "binder", "exam", "test"), "homework"),
        )
        already_held = {d.get("item") for d in do_out if d.get("do") in {"hold", "eat"}}
        for kws, prop_item in held_map:
            if any(re.search(rf"\b{re.escape(kw)}", low_txt) for kw in kws) and prop_item not in already_held:
                do_out.append({"who": next(iter(place_out.keys())), "do": "hold", "item": prop_item, "at": "w0"})
                already_held.add(prop_item)
                break

        if bi == 0:
            # Never start Beat 0 with a face-down fall that clips the camera lens; match action to the narration!
            do_out = [d for d in do_out if d.get("do") not in {"fall", "drop", "fall_back", "lie"}]
            has_motion = any(d.get("do") in {"jump", "run", "walk", "slide"} for d in do_out)
            if not has_motion:
                hero_k = next(iter(place_out.keys()))
                hx, hy = place_out[hero_k][0], place_out[hero_k][1]
                if any(k in low_txt for k in ("jump", "leap", "launch", "fly", "float", "sky")):
                    do_out.insert(0, {"who": hero_k, "do": "jump", "dx": 1.2, "height": 7.0, "at": 0.05})
                else:
                    # Guarantee a fast forward camera-facing hook action (>= 3.0 studs toward lens -> passes HOOK + avoids BACK!)
                    do_out.insert(0, {"who": hero_k, "do": "run", "to": [round(hx, 2), round(hy + 3.4, 2)], "at": 0.0})

        # Ensure expressive, MOOD-MATCHED face swap on every beat (never smile during theft/alarm/dark/panic!)
        tension_kws = ("steal", "stole", "chase", "grab", "arrest", "alarm", "siren", "whistle", "disappear", "vanish",
                       "dark", "night", "trap", "trapped", "scream", "freeze", "frozen", "explode", "boom", "banned",
                       "jail", "busted", "shock", "chaos", "danger", "dead", "die", "murder", "kill", "zero",
                       "erase", "erases", "erasing", "memory", "memories", "forgot", "forget", "flash", "flashed",
                       "mirror", "shield", "halt", "police", "wiped", "wiping", "empty", "delete", "deleted")
        is_tension = any(k in low_txt for k in tension_kws)
        if not any(d.get("do") == "face" for d in do_out):
            if any(k in low_txt for k in ("angry", "furious", "mad", "officer", "principal", "penalty", "stop", "steal", "stole", "chase", "halt")):
                auto_face = "furious"
            elif any(k in low_txt for k in ("laugh", "haha", "funny", "joke", "prank")) and not is_tension:
                auto_face = "laugh"
            elif any(k in low_txt for k in ("smug", "cheat", "win", "easy")) and not is_tension:
                auto_face = "smug"
            elif any(k in low_txt for k in ("cry", "lost", "fail", "sad", "puddle", "dropped")):
                auto_face = "cry"
            elif any(k in low_txt for k in ("worried", "nervous", "oops", "uh", "dark", "night", "forgot", "forget", "empty")):
                auto_face = "worried"
            elif is_tension:
                auto_face = "shock"
            else:
                auto_face = "neutral" if bi % 2 == 0 else "shock"
            do_out.insert(0, {"who": next(iter(place_out.keys())), "do": "face", "face": auto_face, "at": "w0"})
        elif is_tension:
            for d in do_out:
                if d.get("do") == "face" and d.get("face") in {"grin", "happy", "joy", "love", "blushing", "classic"}:
                    d["face"] = "furious" if any(k in low_txt for k in ("steal", "stole", "chase", "angry", "arrest", "halt")) else "shock"

        life_sets = {"park", "school_front", "school_hall", "cafeteria", "mall", "playground", "beach", "driveway"}
        life_val = [1, 1] if set_name in life_sets else [0, 0]
        b_out = {"text": txt, "set": set_name, "place": place_out, "do": do_out, "life": life_val}
        # Match lighting mood across ALL sets + force night/dark look whenever the beat text says dark/night/midnight/shadow/alarm
        indoor_sets = {"school_hall", "cafeteria", "mall", "doctor_office", "dining_room", "bedroom", "jail"}
        wants_dark = any(k in low_txt for k in ("dark", "night", "midnight", "shadow", "blackout", "siren", "alarm", "lockdown"))
        if wants_dark and set_name != custom_set_name:
            b_out["look"] = "hall_night" if set_name in indoor_sets else "night"
        elif custom_set_name and set_name != custom_set_name:
            cd_meta_path = os.path.join(BLOXTOWN_DIR, "bounce", "render", "setlib", f"{custom_set_name}.json")
            cd_look = ""
            if os.path.exists(cd_meta_path):
                try:
                    cd_look = str(json.load(open(cd_meta_path, encoding="utf-8")).get("look") or "")
                except Exception:
                    cd_look = ""
            if cd_look in {"night", "movie_dark", "movie_neon"}:
                b_out["look"] = "hall_night" if set_name in indoor_sets else "night"
            elif cd_look == "dusk" and set_name not in indoor_sets:
                b_out["look"] = "dusk"
        # Disable cluttered floating 3D overhead beat signs (they overlap POLICE/MALL signs and turn into white bars at angles).
        # Clean built-in set signage stays untouched.
        if isinstance(b.get("props"), list):
            props_clean = []
            for pr in b["props"][:4]:
                if not isinstance(pr, dict):
                    continue
                if pr.get("prop") in BLOXTOWN_PROPS:
                    pos = pr.get("pos") if isinstance(pr.get("pos"), list) and len(pr["pos"]) >= 3 else [0.0, -4.5, 0.0]
                    p_obj = {
                        "prop": pr["prop"],
                        "pos": [round(_to_float(pos[0], 0.0), 2), round(_to_float(pos[1], -4.5), 2), round(max(0.0, _to_float(pos[2], 0.0)), 2)],
                        "scale": round(max(0.5, min(2.0, _to_float(pr.get("scale"), 1.0))), 2),
                    }
                    if pr.get("name"):
                        p_obj["name"] = str(pr["name"])[:24]
                    props_clean.append(p_obj)
            if props_clean:
                b_out["props"] = props_clean
        # Hard "The Translator" shot/reverse-shot camera rule:
        # On every beat with 2+ characters, guarantee Shot 1 = wide two-shot (both full frame, tight ±10 deg az so zero BACK),
        # and alternating crisp reaction cuts every ~2.0s so NO shot ever exceeds the 3.0s limit even on long beats!
        cast_order = list(place_out.keys())
        shots_clean = []
        est_dur = max(2.2, len(txt.split()) * 0.34)
        if len(cast_order) >= 2:
            c1, c2 = cast_order[0], cast_order[1]
            az1 = -10.0 if bi % 2 == 0 else 10.0
            az2 = 16.0 if bi % 2 == 0 else -16.0
            shots_clean = [
                {"at": 0.0, "on": [c1, c2], "size": "wide", "height": "chest", "az": az1, "move": "push"},
                {"at": 1.1, "on": c2 if bi % 2 == 0 else c1, "size": "medium", "height": "chest", "az": az2, "move": "push"},
            ]
            # Extra alternating cuts only within the estimated beat duration (prevents past-end shots!)
            t_cut = 3.0
            flip = 0
            while t_cut < est_dur - 0.6 and len(shots_clean) < 5:
                if flip % 2 == 0:
                    shots_clean.append({"at": round(t_cut, 1), "on": c1 if bi % 2 == 0 else c2, "size": "medium", "height": "chest", "az": -14.0 if flip % 4 == 0 else 14.0, "move": "push"})
                else:
                    shots_clean.append({"at": round(t_cut, 1), "on": [c1, c2], "size": "wide", "height": "chest", "az": 8.0, "move": "pull"})
                t_cut += 2.1
                flip += 1
        elif isinstance(b.get("shots"), list):
            for sh in b["shots"][:3]:
                if not isinstance(sh, dict):
                    continue
                on = sh.get("on")
                if isinstance(on, list):
                    on = [w for w in on if w in place_out] or list(place_out.keys())
                elif on not in place_out:
                    on = next(iter(place_out.keys()))
                shots_clean.append({
                    "at": sh.get("at", 0.0) if isinstance(sh.get("at"), (int, float, str)) else 0.0,
                    "on": on,
                    "size": sh.get("size") if sh.get("size") in {"close", "medium", "wide"} else "medium",
                    "height": sh.get("height") if sh.get("height") in {"ground", "chest", "high"} else "chest",
                    "az": round(max(-35.0, min(35.0, _to_float(sh.get("az"), 15.0))), 1),
                    "move": sh.get("move") if sh.get("move") in {"push", "pull", "orbit", "hold"} else "push",
                })
        if len(shots_clean) >= 2:
            b_out["shots"] = shots_clean
        if isinstance(b.get("sfx"), list):
            sfx_clean = []
            for sf_item in b["sfx"][:3]:
                if isinstance(sf_item, list) and len(sf_item) >= 2:
                    sfx_clean.append([str(sf_item[0])[:24], sf_item[1], round(_to_float(sf_item[2] if len(sf_item) > 2 else 0.7, 0.7), 2)])
            if sfx_clean:
                b_out["sfx"] = sfx_clean
        beats_out.append(b_out)

    if custom_set_name and beats_out:
        # Cap custom_daily to at most 2 beats so the Short NEVER gets trapped in one room!
        locked_kws = ("jail", "cell", "prison", "police", "station", "precinct", "locker", "hallway",
                      "school hall", "cafeteria", "bedroom", "mall", "food court", "doctor", "clinic", "beach", "playground")
        rotate_pool = ["school_hall", "mall", "park", "cafeteria", "police_station", "school_front"]
        cd_indices = [i for i, b in enumerate(beats_out) if b.get("set") == custom_set_name]
        for extra_i in cd_indices[2:]:
            rep = rotate_pool[(extra_i // 2) % len(rotate_pool)]
            beats_out[extra_i]["set"] = rep
        cd_count = min(2, len(cd_indices))
        for idx_b, b_item in enumerate(beats_out):
            if cd_count >= 2:
                break
            if b_item.get("set") == custom_set_name:
                continue
            if idx_b in (0, 1) and not any(kw in b_item.get("text", "").lower() for kw in locked_kws):
                b_item["set"] = custom_set_name
                b_item.pop("look", None)
                cd_count += 1

    return {"cast": cast_out, "beats": beats_out}


def _load_director_rules():
    """Load persistent channel-trained film director rules from DIRECTOR_RULES.md."""
    rules_path = os.path.join(BASE_DIR, "DIRECTOR_RULES.md")
    if os.path.exists(rules_path):
        try:
            with open(rules_path, "r", encoding="utf-8") as f:
                return f.read().strip()[:2800]
        except Exception:
            pass
    return ""


def _gemini_vision_qa(clip_path, title, script_txt):
    """Build a compact 2x3 contact sheet from raw rendered segment frames and ask Gemini Vision
    to grade framing, faces, props, and visual-to-script match so future videos learn automatically."""
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None
    try:
        import base64
        import glob as _g
        import io
        from PIL import Image
        segs = sorted(_g.glob(os.path.join(clip_path, "segs", "*", "frames", "*.png")))
        if not segs:
            return None
        # Pick 6 evenly spaced frames across the entire video
        n = len(segs)
        idxs = [min(n - 1, int(round(i * (n - 1) / 5.0))) for i in range(6)]
        picked = [segs[i] for i in idxs]
        tw, th = 320, 180 if Image.open(picked[0]).width > Image.open(picked[0]).height else 360
        cols, rows = (3, 2)
        sheet = Image.new("RGB", (tw * cols, th * rows), (15, 15, 20))
        for k, fp in enumerate(picked):
            im = Image.open(fp).convert("RGB").resize((tw, th), Image.LANCZOS)
            sheet.paste(im, ((k % cols) * tw, (k // cols) * th))
        buf = io.BytesIO()
        sheet.save(buf, format="JPEG", quality=78)
        b64_img = base64.b64encode(buf.getvalue()).decode("ascii")
        prompt = (
            f"You are a senior 3D Roblox Film Director auditing 6 frames of our rendered video.\n"
            f"Title: {title}\nScript: {script_txt[:700]}\n"
            "Inspect the contact sheet (left-to-right, top-to-bottom) and return ONLY JSON:\n"
            '{"score": 1-10, "issues": ["short specific issue 1", "..."], "fix_next": "1 concise rule to improve next video"}'
        )
        payload = json.dumps({
            "contents": [{
                "parts": [
                    {"text": prompt},
                    {"inline_data": {"mime_type": "image/jpeg", "data": b64_img}},
                ]
            }],
            "generationConfig": {"temperature": 0.2, "maxOutputTokens": 450, "responseMimeType": "application/json"},
        }).encode("utf-8")
        for model in ("gemini-2.5-flash", "gemini-2.0-flash"):
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
            req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"})
            try:
                with urllib.request.urlopen(req, timeout=30) as resp:
                    data = json.loads(resp.read().decode("utf-8"))
                txt = data["candidates"][0]["content"]["parts"][0]["text"]
                res = json.loads(txt)
                print(f"[Gemini Vision QA] score={res.get('score')}/10 issues={res.get('issues')} fix={res.get('fix_next')}", flush=True)
                return res
            except Exception as _exc:
                print(f"Vision QA model {model} notice: {_exc}", flush=True)
                continue
    except Exception as exc:
        print(f"Gemini Vision QA skipped safely: {exc}", flush=True)
    return None


def director_review_plan(plan, custom_avatars=None, custom_set_name=None, is_film=False):
    """Dedicated AI Film Director pass: enforce WHO, WHERE, WHAT, and CAMERA continuity per beat before rendering."""
    beats = (plan or {}).get("beats") or []
    if not beats:
        return plan
    # Skip full LLM rewrite on huge 45-beat film plans to avoid token truncation; sanitize rules still enforce continuity
    if is_film and len(beats) > 22:
        print(f"AI Director Pass: keeping {len(beats)}-beat film intact via rule-based continuity sanitizer.", flush=True)
        return plan
    valid_sets = sorted(BLOXTOWN_VALID_SETS | ({custom_set_name} if custom_set_name else set()))
    rules_block = _load_director_rules()
    prompt = f"""You are a Hollywood 3D Roblox FILM DIRECTOR reviewing this shot-by-shot storyboard BEFORE Blender renders it.
DO NOT change any beat's `"text"` words or remove any beat! Only fix the staging (`set`, `place`, `do`, `shots`, `props`) so EVERY frame matches what the narrator says:

{rules_block}

VALID SETS: {valid_sets}
CURRENT PLAN:
{json.dumps(plan, separators=(",", ":"), ensure_ascii=False)}

Return ONLY valid JSON with exact keys `"cast"` and `"beats"`."""
    try:
        reviewed = _call_llm_json(prompt, temperature=0.25, max_tokens=4200)
        new_beats = reviewed.get("beats") if isinstance(reviewed, dict) and isinstance(reviewed.get("beats"), list) else []
        if len(new_beats) == len(beats):
            # Preserve exact spoken narration text in case the LLM slightly altered punctuation/words
            for orig_b, rev_b in zip(beats, new_beats):
                if isinstance(rev_b, dict):
                    rev_b["text"] = orig_b["text"]
            fixed = sanitize_bloxtown_plan(reviewed, custom_avatars=custom_avatars, custom_set_name=custom_set_name)
            if len(fixed.get("beats") or []) == len(beats):
                print(f"AI Film Director Pass applied cleanly across {len(beats)} beats!", flush=True)
                return fixed
        print(f"AI Director Pass skipped (beat count mismatch: {len(new_beats)} vs {len(beats)})", flush=True)
    except Exception as exc:
        print(f"AI Director Pass warning (continuing with sanitized plan): {exc}", flush=True)
    return plan


def _auto_fix_plan_from_check(plan, chk_out):
    """Permanent deterministic auto-fixer: parses `make_video.py check` warnings and fixes
    BACK, BLOCK, EDGE, INSIDE, bodies overlap, HOOK, and long shots directly in Python (zero LLM guesswork)."""
    beats = plan.get("beats") or []
    if not beats or not chk_out:
        return plan, 0
    cur_bi = None
    fixes = 0
    beat_issues = {}
    beat_durs = {}
    for raw_line in chk_out.splitlines():
        line = raw_line.strip()
        m_beat = re.match(r"^beat\s+(\d+)\s+b\d+\s+(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)", line)
        if m_beat:
            cur_bi = int(m_beat.group(1))
            beat_durs[cur_bi] = max(1.5, float(m_beat.group(3)) - float(m_beat.group(2)))
            beat_issues.setdefault(cur_bi, [])
            continue
        if cur_bi is not None and line.startswith("- "):
            beat_issues.setdefault(cur_bi, []).append(line[2:].strip())

    for bi, issues in beat_issues.items():
        if not issues or bi >= len(beats):
            continue
        b = beats[bi]
        place = b.get("place") or {}
        do_list = b.get("do") or []
        shots = b.get("shots") or []
        cast_order = list(place.keys())
        dur = beat_durs.get(bi, max(2.2, len(str(b.get("text") or "").split()) * 0.34))

        for msg in issues:
            # 1. BACK: actor faces 70+ deg away (almost always sideways X-walk or side az)
            m_back = re.search(r"BACK:\s+([a-zA-Z0-9_]+)\s+faces", msg)
            if m_back:
                who = m_back.group(1)
                if who in place:
                    place[who][2] = 0.0
                for d in do_list:
                    if d.get("who") == who and d.get("do") in {"walk", "run", "scurry"}:
                        if bi == 0:
                            sx = place[who][0] if who in place else 0.0
                            sy = place[who][1] if who in place else 0.0
                            d["to"] = [round(sx, 2), round(sy + 3.4, 2)]
                        else:
                            d["do"] = "point"
                            d.pop("to", None)
                        fixes += 1
                for sh in shots:
                    sh["az"] = 0.0
                    fixes += 1

            # 2. BLOCK: other stands between lens and subj
            if "BLOCK:" in msg:
                for idx_c, ck in enumerate(cast_order):
                    place[ck][0] = round(-2.2 + idx_c * 4.4, 2)
                    place[ck][2] = 0.0
                for sh in shots:
                    sh["size"] = "wide"
                    sh["az"] = 0.0
                    if len(cast_order) >= 2:
                        sh["on"] = [cast_order[0], cast_order[1]]
                fixes += 1

            # 3. EDGE / INSIDE: widen framing and re-center actors
            if "EDGE:" in msg or "INSIDE:" in msg:
                if place:
                    avg_x = sum(v[0] for v in place.values()) / len(place)
                    for ck in place:
                        place[ck][0] = round(place[ck][0] - avg_x, 2)
                        place[ck][2] = 0.0
                for sh in shots:
                    sh["size"] = "wide"
                    sh["az"] = 0.0
                fixes += 1

            # 4. bodies overlap: push actors apart on X and stop overlapping walks
            if "bodies overlap:" in msg:
                for idx_c, ck in enumerate(cast_order):
                    place[ck][0] = round(-2.3 + idx_c * 4.6, 2)
                    place[ck][1] = 0.0
                    place[ck][2] = 0.0
                b["do"] = [d for d in do_list if d.get("do") not in {"walk", "run", "scurry"}]
                do_list = b["do"]
                fixes += 1

            # 5. HOOK: Beat 0 needs fast forward camera-facing movement in first second
            if "HOOK:" in msg and cast_order:
                hk = cast_order[0]
                hx, hy = place[hk][0], place[hk][1]
                b["do"] = [d for d in do_list if not (d.get("who") == hk and d.get("do") in {"walk", "run", "scurry", "jump"})]
                b["do"].insert(0, {"who": hk, "do": "run", "to": [round(hx, 2), round(hy + 3.6, 2)], "at": 0.0})
                do_list = b["do"]
                fixes += 1

            # 6. Shot too long (max 3 s): split evenly every ~2.0s across actual measured beat duration
            if re.search(r"is\s+\d+(?:\.\d+)?s\s+long", msg):
                new_shots = []
                t = 0.0
                k = 0
                while t < dur - 0.35 and len(new_shots) < 10:
                    if len(cast_order) >= 2:
                        if k % 2 == 0:
                            new_shots.append({"at": round(t, 2), "on": [cast_order[0], cast_order[1]], "size": "wide", "height": "chest", "az": 0.0, "move": "push"})
                        else:
                            tgt = cast_order[(k // 2) % 2]
                            new_shots.append({"at": round(t, 2), "on": tgt, "size": "medium", "height": "chest", "az": 8.0 if k % 4 == 1 else -8.0, "move": "push"})
                    else:
                        new_shots.append({"at": round(t, 2), "on": cast_order[0], "size": "wide" if k % 2 == 0 else "medium", "height": "chest", "az": 6.0 if k % 2 == 0 else -6.0, "move": "push"})
                    t += 2.0
                    k += 1
                if new_shots:
                    b["shots"] = new_shots
                    shots = new_shots
                    fixes += 1

    return plan, fixes


def main():
    parser = argparse.ArgumentParser(description="BlockyWeird Bloxtown-Story-Maker Pipeline")
    parser.add_argument("--mode", choices=["short", "film"], default=os.environ.get("RUN_MODE", "short"))
    args = parser.parse_args()
    run_mode = args.mode
    is_film = (run_mode == "film")
    print(f"=== BlockyWeird Bloxtown-Story-Maker Mode: {run_mode.upper()} ===", flush=True)

    if os.environ.get("CLIENT_SECRETS_JSON"):
        with open(os.path.join(BASE_DIR, "client_secrets.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["CLIENT_SECRETS_JSON"])
    if os.environ.get("TOKEN_JSON"):
        with open(os.path.join(BASE_DIR, "token.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["TOKEN_JSON"])

    used_topics = load_json(USED_PATH, [])
    learnings_data = update_channel_learnings(refresh_stats=True)
    learnings_block = format_channel_learnings(learnings_data)
    ideas_queue = load_json(IDEAS_PATH, [])
    if not isinstance(ideas_queue, list):
        ideas_queue = []
    # Fuzzy dedupe against BOTH used_topics.json AND already-uploaded videos in channel_learnings.json
    used_norms = {_norm_topic(t) for t in used_topics if _norm_topic(t)}
    for lv in (learnings_data.get("videos") or []):
        if isinstance(lv, dict) and lv.get("title"):
            used_norms.add(_norm_topic(lv["title"]))
    unused_ideas = [
        it for it in ideas_queue
        if isinstance(it, dict) and not it.get("used") and not _is_topic_used(it.get("title", ""), used_norms)
    ]
    if is_film and unused_ideas:
        # Film mode pulls from the back of the queue so concurrent Short runs never pick the same topic
        selected_idea = unused_ideas[-1]
    elif unused_ideas:
        # Short mode picks randomly among top unused ideas to eliminate collisions across runs
        selected_idea = random.choice(unused_ideas[:min(4, len(unused_ideas))])
    else:
        selected_idea = None
    if selected_idea:
        print(f"Using researched viral idea ({run_mode}): {selected_idea.get('title')}", flush=True)
    py_bin = sys.executable
    clip_name = "daily_run"
    clip_path = os.path.join(BLOXTOWN_DIR, "bounce", "clips", clip_name)

    try:
        raw_story = None
        for attempt in range(1, 5):
            try:
                raw_story = generate_bloxtown_story(
                    used_topics,
                    run_mode=run_mode,
                    researched_idea=selected_idea,
                    learnings_block=learnings_block,
                )
                if not isinstance(raw_story.get("youtube"), dict) or not raw_story.get("beats"):
                    raise ValueError("Missing youtube metadata or beats")
                break
            except Exception as exc:
                print(f"Stage 1 script attempt {attempt} failed: {exc}", flush=True)
                if attempt == 4:
                    raise
                time.sleep(4)

        # Guarantee film mode is ACTUALLY a 3+ minute movie (never 0:34!)
        if is_film:
            for exp_try in range(2):
                cur_b = raw_story.get("beats") or []
                cur_w = sum(len(str(b.get("text") or "").split()) for b in cur_b if isinstance(b, dict))
                print(f"Film draft check (try {exp_try + 1}): {len(cur_b)} beats, {cur_w} words", flush=True)
                if len(cur_b) >= 32 and cur_w >= 340:
                    break
                print("Expanding film draft to full 3-Act 3+ minute script...", flush=True)
                try:
                    raw_story = _expand_film_story(raw_story, target_beats=44)
                except Exception as exc:
                    print(f"Film expansion warning: {exc}", flush=True)
            final_b = raw_story.get("beats") or []
            final_w = sum(len(str(b.get("text") or "").split()) for b in final_b if isinstance(b, dict))
            print(f"Final film script size: {len(final_b)} beats, {final_w} words", flush=True)

        shutil.rmtree(clip_path, ignore_errors=True)
        custom_avatars = build_custom_characters(raw_story)
        custom_set_name = build_custom_blender_set(raw_story)
        plan = sanitize_bloxtown_plan(raw_story, custom_avatars=custom_avatars, custom_set_name=custom_set_name)
        plan = director_review_plan(plan, custom_avatars=custom_avatars, custom_set_name=custom_set_name, is_film=is_film)
        script_txt = " ".join(b["text"] for b in plan["beats"]).strip()
        if not script_txt:
            raise ValueError("Generated plan has 0 spoken script words after sanitization")

        run_cmd([py_bin, "make_video.py", "new", clip_name, "--text", script_txt], cwd=BLOXTOWN_DIR)
        save_json(os.path.join(clip_path, "plan.json"), plan)

        idea_sec = 42
        if isinstance(selected_idea, dict) and selected_idea.get("target_sec"):
            idea_sec = max(28, min(45, int(_to_float(selected_idea.get("target_sec"), 42))))
        target_sec = "210" if is_film else str(idea_sec)
        run_cmd([py_bin, "make_video.py", "voice", clip_name, "--target", target_sec], cwd=BLOXTOWN_DIR)

        # Self-check loop: up to 3 auto-fix rounds (4 checks total), then ALWAYS continue rendering
        # so the unattended daily pipeline never halts when the user is away from home.
        last_chk_out = ""
        for chk_try in range(4):
            chk_proc = subprocess.run(
                [py_bin, "make_video.py", "check", clip_name],
                cwd=BLOXTOWN_DIR,
                capture_output=True,
                text=True,
            )
            chk_out = (chk_proc.stdout or "") + "\n" + (chk_proc.stderr or "")
            last_chk_out = chk_out
            print(chk_out, flush=True)
            if "0 problem(s)" in chk_out or chk_try == 3:
                break
            # First apply permanent deterministic Python auto-fixer (instant, zero LLM errors)
            plan, py_fixes = _auto_fix_plan_from_check(plan, chk_out)
            if py_fixes > 0:
                print(f"Auto-Fixer applied {py_fixes} deterministic fix(es) on try {chk_try + 1}", flush=True)
                save_json(os.path.join(clip_path, "plan.json"), plan)
                continue
            fix_prompt = f"""Fix every problem reported by `make_video.py check` in this Bloxtown `plan.json` (do NOT change beat `text` words unless needed to match `place`/`do`, and keep beat 0's first-second hook action!).
CHECK REPORT:
{chk_out[-2500:]}

CURRENT PLAN:
{json.dumps(plan, separators=(",", ":"), ensure_ascii=False)}

Return ONLY valid fixed JSON with keys `cast` and `beats`."""
            try:
                fixed_plan = _call_llm_json(fix_prompt, temperature=0.2, max_tokens=3600)
                if isinstance(fixed_plan, dict) and fixed_plan.get("beats"):
                    plan = sanitize_bloxtown_plan(fixed_plan, custom_avatars=custom_avatars, custom_set_name=custom_set_name)
                    save_json(os.path.join(clip_path, "plan.json"), plan)
            except Exception as exc:
                print(f"Auto-fix check warning (continuing): {exc}", flush=True)
                break

        # Log final check summary and ALWAYS proceed to render (never stall unattended cron runs)
        crit_hits = re.findall(
            r"(BACK:|BLOCK:|INSIDE:|EDGE:.*out of frame|bodies overlap|is \d+(?:\.\d+)?s long)",
            last_chk_out,
        )
        total_m = re.search(r"(\d+)\s+problem\(s\)", last_chk_out)
        total_probs = int(total_m.group(1)) if total_m else len(crit_hits)
        print(f"Auto-Fix Done -> {total_probs} total problem(s), {len(crit_hits)} critical remaining. Proceeding to render!", flush=True)

        render_script = os.path.join(BLOXTOWN_DIR, "bounce", "tools", "story_render.py")
        res_arg = "960x540" if is_film else "720x1280"
        samples_arg = "6" if is_film else "12"
        qual_arg = "preview"
        run_cmd(
            [py_bin, render_script, clip_path, "--res", res_arg, "--samples", samples_arg, "--quality", qual_arg, "--jobs", "2"],
            cwd=BLOXTOWN_DIR,
        )

        # Free Gemini Vision QA pass: inspect 6 rendered frames and save critique to channel_learnings.json
        qa_res = _gemini_vision_qa(clip_path, raw_story.get("title") or "BlockyWeird", script_txt)
        if isinstance(qa_res, dict) and qa_res.get("fix_next"):
            try:
                learn = load_json(LEARNINGS_PATH, {"videos": [], "winning_patterns": []})
                wp = learn.get("winning_patterns") if isinstance(learn.get("winning_patterns"), list) else []
                wp.append(f"VisionQA ({qa_res.get('score')}/10): {str(qa_res['fix_next'])[:160]}")
                learn["winning_patterns"] = wp[-12:]
                save_json(LEARNINGS_PATH, learn)
            except Exception:
                pass

        final_mp4 = os.path.join(clip_path, "out.mp4")
        if not os.path.exists(final_mp4):
            raise FileNotFoundError(f"Expected rendered video missing: {final_mp4}")

        from upload_youtube import upload_video

        now_utc = datetime.now(timezone.utc)
        target_slots = ((20, 0),) if is_film else ((19, 0), (21, 15), (23, 20))
        candidates = []
        for day_off in (0, 1):
            base_day = now_utc + timedelta(days=day_off)
            for utc_hr, utc_min in target_slots:
                cand = base_day.replace(hour=utc_hr, minute=utc_min, second=0, microsecond=0)
                if cand > now_utc + timedelta(minutes=15):
                    candidates.append(cand)
        publish_at = min(candidates).strftime("%Y-%m-%dT%H:%M:%SZ")
        print(f"Scheduled YouTube publishAt: {publish_at} (UTC)", flush=True)

        yt = raw_story["youtube"]
        topic = str(raw_story.get("title") or "Bloxtown Story")[:60]
        logline = str(raw_story.get("logline") or "")[:200]
        if is_film:
            title = str(yt.get("title") or f"{topic} | Roblox 3D Movie").replace("#Shorts", "").strip()[:95]
            base_desc = str(yt.get("description") or logline).replace("#Shorts", "").strip()
            desc = (
                f"{base_desc}\n\n"
                f"Watch till the ending twist! Subscribe for daily Roblox 3D Movie-Explain stories.\n"
                f"#RobloxMovie #RobloxStory #InThisWorld #3DAnimation #RobloxAnimation"
            )
            base_tags = yt.get("tags") if isinstance(yt.get("tags"), list) else []
            extra_tags = [
                "roblox movie", "roblox 3d movie", "in this world roblox", "roblox story",
                "roblox animation", "roblox movie explain", "3d animation", "bloxtown",
                "roblox survival story", "roblox thriller",
            ]
            tags = list(dict.fromkeys([str(t).strip() for t in (base_tags + extra_tags) if str(t).strip()]))[:18]
            cat_id = "1"
        else:
            title = str(yt.get("title") or f"{topic} #Shorts")[:95]
            base_desc = str(yt.get("description") or logline).strip()
            desc = (
                f"{base_desc}\n\n"
                f"#Shorts #RobloxStory #InThisWorld #RobloxAnimation #3DAnimation"
            )
            base_tags = yt.get("tags") if isinstance(yt.get("tags"), list) else []
            extra_tags = [
                "roblox shorts", "roblox story", "in this world roblox", "roblox animation",
                "3d animation", "bloxtown", "shorts", "roblox movie recap",
            ]
            tags = list(dict.fromkeys([str(t).strip() for t in (base_tags + extra_tags) if str(t).strip()]))[:15]
            cat_id = "24"

        thumb_path = None
        try:
            thumb_path = generate_thumbnail(clip_path, title, is_film=is_film, plan=plan)
        except Exception as exc:
            print(f"Thumbnail generation warning (non-fatal): {exc}", flush=True)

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
                    thumbnail_path=thumb_path,
                )
                break
            except Exception as exc:
                print(f"YouTube upload attempt {up_attempt} failed: {exc}", flush=True)
                if up_attempt == 3:
                    raise
                time.sleep(8)

        used_topics.append(topic)
        save_json(USED_PATH, used_topics[-100:])
        update_channel_learnings(
            new_video={
                "id": vid_id,
                "title": title,
                "hook": plan["beats"][0]["text"] if plan.get("beats") else "",
                "views": 0,
                "likes": 0,
                "uploaded_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            },
            refresh_stats=False,
        )
        if selected_idea is not None:
            selected_idea["used"] = True
            save_json(IDEAS_PATH, ideas_queue)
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
