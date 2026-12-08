import asyncio
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
BS_DIR = os.path.join(BASE_DIR, "blocky_shorts")
PROJECTS_DIR = os.path.join(BS_DIR, "projects")
USED_PATH = os.path.join(BASE_DIR, "used_topics.json")
NTFY_TOPIC = "blockyweird-ammar-alerts"

VALID_SETS = {
    "plaza", "street", "living_room", "bedroom", "classroom",
    "office", "farm", "clinic", "studio",
}
VALID_MOODS = {"day", "sunset", "night"}
VALID_PRESETS = {
    "kid", "girl", "boy", "dad", "mom", "grandma", "grandpa", "teacher",
    "mayor", "boss", "worker", "chef", "doctor", "dentist", "cop",
    "farmer", "gamer", "noob", "king", "robot", "villain",
}
VALID_EXPRS = {
    "smile", "grin", "happy", "laugh", "smirk", "surprised", "shock",
    "scared", "sad", "cry", "angry", "furious", "sleepy", "asleep",
    "yawn", "strain", "sus", "love", "dead", "wink", "nervous", "blank",
    "evil", "cool", "disgust", "proud", "dizzy", "cringe", "talk",
}
VALID_ACTIONS = {
    "walk", "run", "sneak", "slide", "turn", "sit", "stand", "lie", "float",
    "appear", "vanish", "show", "hide", "clap", "wave", "point", "cheer",
    "jump", "dance", "bow", "slam", "facepalm", "shrug", "think", "salute",
    "flex", "hug", "kneel", "yawn", "stretch", "tremble", "shake", "scared",
    "cry", "laugh", "nod", "headshake", "look", "talk", "hold", "fall",
    "faint", "spin", "panic", "type", "eat", "sleepstand",
}
VALID_PROPS = {
    "bulb", "phone", "book", "paper", "cup", "pizza", "trophy", "money",
    "gavel", "mic", "balloon", "cake", "alarm", "laptop", "sign", "box",
    "ball", "car", "chicken", "rooster", "dog", "cat", "tv", "table",
    "chair", "podium", "bed", "tree", "rock", "sword",
}
VALID_SHOT_SIZES = {"extreme", "close", "medium", "cowboy", "full", "wide", "establishing"}
VALID_ANGLES = {"eye", "low", "high", "top", "worm"}
VALID_MOVES = {
    "push", "pull", "static", "zoom-in", "zoom-out", "crane-up",
    "crane-down", "track-left", "track-right", "orbit-left", "orbit-right", "handheld",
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


def _call_llm_json(prompt, temperature=0.85):
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    groq_key = os.environ.get("GROQ_API_KEY", "").strip()
    if not api_key and not groq_key:
        raise RuntimeError("Missing GEMINI_API_KEY or GROQ_API_KEY env var")

    last_err = None
    if api_key:
        models = [
            "gemini-2.5-pro",
            "gemini-2.5-flash",
            "gemini-3.1-flash-lite",
            "gemini-2.5-flash-lite",
            "gemini-flash-latest",
        ]
        try:
            with urllib.request.urlopen(
                f"https://generativelanguage.googleapis.com/v1beta/models?key={api_key}", timeout=15
            ) as mresp:
                mdata = json.loads(mresp.read().decode("utf-8"))
            for info in mdata.get("models", []):
                name = str(info.get("name", "")).removeprefix("models/")
                methods = info.get("supportedGenerationMethods") or []
                if "generateContent" in methods and "flash" in name and name not in models:
                    models.append(name)
        except Exception:
            pass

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
        groq_models = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"]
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


def generate_story(used_topics):
    used_list = "\n".join(f"- {t}" for t in used_topics[-50:])
    mode = "mystery" if len(used_topics) % 2 == 0 else "comedy"

    if mode == "mystery":
        style_guide = """FORMAT: FIRST-PERSON MYSTERY & PLOT-TWIST STORYTIME ("In This Town" / Roblox Story viral style, 30-42s, 85-115 words, 14-18 fast shots):
1. Hook + Weird Clue (Shots 1-2): "In this town, [everyday thing] is illegal..." + "...but my [mom/dad/brother] [weird secret clue]."
2. Backstory Flash (Shots 3-4): Quick visual of what happened to the last person who broke the law (`"Last year, Mr. Pike vanished."`).
3. Sneaking Out (Shots 5-8): Nighttime trailing (`night` mood, `sneak` action, `street` -> `clinic`/`office`/`classroom`).
4. Discovery (Shots 9-12): Opening the door / peeking behind something -> shocking bright reveal (`mood` flip or `sparkles`, `shock` face, `crash` zoom!).
5. Plot Twist Ending (Shots 13-16): The supposedly missing person or authority is running the secret operation -> chilling/funny 1-line twist (`"Welcome to book club."` / `"Want a slice?"`)."""
    else:
        style_guide = """FORMAT: DEADPAN ABSURD-RULE COMEDY ("Clap Town" / @GreenBroRants style, 25-35s, 75-105 words, 14-18 fast shots):
1. Rule Hook (Shots 1-2): "In this town, when you [everyday action]..." -> immediate visible physical consequence ("...day turns to night.").
2. Exploit (Shots 3-4): One lazy kid discovers it's a cheat code (`bulb` + `sparkles`).
3. Rule of Three (Shots 5-7, 3 DIFFERENT sets): Ultra-punchy fragments! `"Pop quiz?"` / `"*Yawn.*"` / `"School's over."`
4. The Turn & Chaos (Shots 8-10): `"But he forgot *one thing.*" -> town-wide chaos (`flicker`, `walkers`, animals).
5. Authority Ban & Trigger (Shots 11-14): Mayor slams gavel (`"No. More. [Action]."`) -> mundane trigger breaks everyone.
6. Payoff + Dry Callback (Shots 15-16): Max-scale chaos + dry deadpan callback line."""

    # Stage 1: Tight script (zero AI-slop filler)
    writer_prompt = f"""You are a viral Roblox Story Shorts writer. Write a razor-tight, high-retention script (75 to 115 words TOTAL).

DO NOT REPEAT THESE USED TOPICS:
{used_list}

{style_guide}

ANTI-AI-SLOP RULES (STRICT):
- TOTAL WORDS MUST BE 75 TO 115 WORDS. Never pad, lecture, or explain!
- Use short punchy fragments and ellipses before reveals (`"when you"`, `"*clap...*"`).
- Each shot's `"lines"` = 2-3 chunks of 1-3 words max, with EXACTLY ONE `*keyword*` in asterisks per shot.
- FORBIDDEN clichés: "Little did they know", "Chaos ensued", "Needless to say", "Moral of the story", "Subscribe", "Like", or generic adjectives ("crazy", "unbelievable", "shocking").

Return ONLY valid JSON:
{{
  "topic": "Short 4-6 word premise",
  "slug": "short_slug",
  "youtube": {{
    "title": "Intriguing Hook Title + 1 emoji + #Shorts",
    "description": "1 punchy hook line + #Shorts #InThisTown #RobloxStory #BlockyWeird #FunnyShorts",
    "tags": ["in this town", "roblox story", "BlockyWeird", "3d animation", "funny shorts"]
  }},
  "beats": [
    {{"beat": "hook", "set": "street", "visual": "hero sneaks behind mom at night -> punch-in", "lines": ["In this town,", "candy is", "*illegal...*"]}}
  ]
}}"""

    script_data = _call_llm_json(writer_prompt, temperature=0.92)
    beats = script_data.get("beats") or []
    if len(beats) < 10:
        raise ValueError(f"Writer returned too few beats ({len(beats)})")

    # Stage 2: Three.js Director turns the approved beats into rich, dynamic choreography
    director_prompt = f"""You are the 3D Three.js Director for Blocky Shorts. Convert this exact beat-by-beat script into a polished `story.json`. Keep EVERY shot's `"lines"` EXACTLY as written below.

SCRIPT BEATS TO DIRECT:
{json.dumps(beats, indent=2, ensure_ascii=False)}

DIRECTOR QUALITY RULES:
1. NEVER have 3 `"medium"` shots in a row! Alternate `full -> wide -> close -> medium -> establishing` with `low` / `high` angles on reveals and authority shots.
2. EVERY shot needs camera motion (`push`, `pull`, `crane-up`, `orbit-left`, `orbit-right`, `track-right`) + `punch` or `crash` or `whip` on the `*asterisk*` word!
3. USE RICH ENGINE FX WHERE THEY FIT:
   - `{{"mood": "night", "at": "<word>"}}` for instant day/night flips
   - `{{"flicker": true, "at": "<word>"}}` for chaos
   - `{{"sign": "NO [ACTION]", "at": "<word>"}}` for bans
   - `{{"stamp": "DISMISSED!", "at": "<word>"}}` or `"CLOSED!"` on Rule of Three beats
   - `{{"bulb": true, "on": "hero", "at": "<word>"}}` + `{{"sparkles": true, "on": "hero", "at": "<word>"}}` on exploit
   - `{{"title": "3 YEARS LATER", "at": 0}}` on final callback if time jumps
4. Give cast distinct `"shirt"` hex colors and `"hat"` where fitting; give characters expressive `"expr"` and `"do"` animations synced to the `"*keyword*"`!

ENGINE CATALOGUE (USE ONLY THESE EXACT NAMES):
- CAST ("cast"): `"preset"` from: kid, girl, boy, dad, mom, grandma, grandpa, teacher, mayor, boss, worker, chef, doctor, dentist, cop, farmer, gamer, noob, king, robot, villain. Optional: `"expr"`, `"hold": "<prop>"`, `"hat": "cap|top|crown|beanie|fedora|chef|police"`, `"shirt": "#rrggbb"`.
- SETS ("set") & SPOTS:
  * plaza (spots: center, front, left, right, fountain, bench, podium, far; `setOpts: {{"stage": true}}`)
  * street (spots: sidewalk, center, road, left, right, door, crosswalk)
  * living_room (spots: sofa, sofa2, center, tv, window, door)
  * bedroom (spots: bed, bedside, center, window, door)
  * classroom (spots: desk1..desk6, teacher, board, center; `setOpts: {{"board": "POP QUIZ"}}`)
  * office (spots: desk1..desk6, center, cooler, window)
  * farm (spots: barn, field, center, post, fence)
  * clinic (spots: chair, doctor, center, door)
  * studio (spots: center, left, right; `setOpts: {{"color": "#3a7bd5"}}`)
- MOODS ("mood"): day, sunset, night
- EXPRESSIONS ("expr"): smile, grin, happy, laugh, smirk, surprised, shock, scared, sad, cry, angry, furious, sleepy, asleep, yawn, strain, sus, love, dead, wink, nervous, blank, evil, cool, disgust, proud, dizzy, cringe, talk
- ACTIONS ("do"): walk, run, sneak, slide, turn, sit, stand, lie, float, appear, vanish, clap, wave, point, cheer, jump, dance, bow, slam, facepalm, shrug, think, salute, flex, hug, kneel, yawn, stretch, tremble, shake, scared, cry, laugh, nod, headshake, look, talk, hold, fall, faint, spin, panic, type, eat
- PROPS & ANIMALS ("props"): bulb, phone, book, paper, cup, pizza, trophy, money, gavel, mic, balloon, cake, alarm, laptop, sign, box, ball, car, chicken, rooster, dog, cat, tv, table, chair, podium, bed, tree, rock, sword
- CAMERA: `{{"on": "hero", "shot": "medium|full|close|wide|extreme|cowboy|establishing", "angle": "eye|low|high", "from": "front|front-right|front-left|left|right", "move": "push|pull|crane-up|orbit-left|orbit-right|track-left|track-right|static"}}` + optional `"crash"` / `"whip"`.

Return ONLY valid JSON:
{{
  "story": {{
    "title": {json.dumps(script_data.get("youtube", {}).get("title", "Blocky Short"))},
    "fps": 30,
    "style": {{"caption": {{"size": 50, "y": 0.725}}, "clapBursts": true, "saturate": 1.18}},
    "cast": {{ "hero": {{"preset": "kid", "shirt": "#3b82f6"}} }},
    "shots": [
      {{
        "set": "plaza",
        "mood": "day",
        "lines": ["In this town,", "when you", "*clap...*"],
        "cast": {{
          "hero": {{
            "spot": "front",
            "do": [
              {{"do": "walk", "at": 0, "to": "center", "dur": 0.7}},
              {{"do": "clap", "at": "clap...", "dur": 0.5, "burst": true}},
              {{"expr": "happy", "at": "clap...+0.05"}}
            ]
          }}
        }},
        "extras": {{"walkers": 6}},
        "camera": {{"on": "hero", "shot": "full", "move": "push"}},
        "fx": [{{"punch": 0.18, "at": "clap..."}}]
      }}
    ]
  }}
}}"""

    directed = _call_llm_json(director_prompt, temperature=0.75)
    return {
        "topic": script_data.get("topic"),
        "slug": script_data.get("slug"),
        "youtube": script_data.get("youtube"),
        "story": directed.get("story") if isinstance(directed.get("story"), dict) else directed,
    }


def sanitize_story(story_raw):
    if not isinstance(story_raw, dict):
        raise ValueError("story must be a JSON object")

    raw_cast = story_raw.get("cast")
    if not isinstance(raw_cast, dict) or not raw_cast:
        raw_cast = {"hero": {"preset": "kid"}}

    clean_cast = {}
    for role, cfg in raw_cast.items():
        rname = re.sub(r"[^a-zA-Z0-9_]", "", str(role)).lower() or "hero"
        if not isinstance(cfg, dict):
            clean_cast[rname] = {"preset": "kid"}
            continue
        c = dict(cfg)
        if c.get("preset") not in VALID_PRESETS:
            c["preset"] = "kid"
        if "expr" in c and c["expr"] not in VALID_EXPRS:
            c["expr"] = "smile"
        if "hold" in c:
            h = c["hold"]
            if isinstance(h, str) and h not in VALID_PROPS:
                c.pop("hold", None)
            elif isinstance(h, dict) and h.get("type") not in VALID_PROPS:
                c.pop("hold", None)
        clean_cast[rname] = c

    cast_keys = list(clean_cast.keys())
    raw_shots = story_raw.get("shots")
    if not isinstance(raw_shots, list) or len(raw_shots) < 6:
        raise ValueError("story must have at least 6 shots")

    clean_shots = []
    total_words = 0
    for idx, sh in enumerate(raw_shots):
        if not isinstance(sh, dict):
            continue
        lines = [str(x).strip() for x in (sh.get("lines") or []) if str(x).strip()]
        if not lines:
            continue
        total_words += sum(len(x.replace("*", "").split()) for x in lines)

        s_name = sh.get("set") if sh.get("set") in VALID_SETS else "plaza"
        mood = sh.get("mood") if sh.get("mood") in VALID_MOODS else "day"

        # Clean shot cast
        sh_cast = {}
        raw_sc = sh.get("cast") if isinstance(sh.get("cast"), dict) else {}
        for rk, rv in raw_sc.items():
            rname = re.sub(r"[^a-zA-Z0-9_]", "", str(rk)).lower()
            if rname not in clean_cast:
                rname = cast_keys[0]
            if not isinstance(rv, dict):
                sh_cast[rname] = {"spot": "center"}
                continue
            actor = {}
            if isinstance(rv.get("at"), list) and len(rv["at"]) == 3:
                actor["at"] = [float(v) for v in rv["at"]]
            elif isinstance(rv.get("spot"), str):
                actor["spot"] = rv["spot"]
            else:
                actor["spot"] = "center" if len(sh_cast) == 0 else "right"
            if rv.get("expr") in VALID_EXPRS:
                actor["expr"] = rv["expr"]
            if isinstance(rv.get("face"), (int, float, str)):
                actor["face"] = rv["face"]
            if isinstance(rv.get("do"), list):
                dos = []
                for d in rv["do"]:
                    if not isinstance(d, dict):
                        continue
                    if d.get("expr") in VALID_EXPRS:
                        dos.append({"expr": d["expr"], "at": d.get("at", 0)})
                    elif d.get("do") in VALID_ACTIONS:
                        item = dict(d)
                        dos.append(item)
                if dos:
                    actor["do"] = dos
            sh_cast[rname] = actor
        if not sh_cast:
            sh_cast = {cast_keys[0]: {"spot": "center"}}
        first_actor = next(iter(sh_cast.values()))
        if "do" not in first_actor or not first_actor["do"]:
            fallback_act = "sneak" if mood == "night" else ("point" if idx % 2 == 1 else "talk")
            first_actor["do"] = [{"do": fallback_act, "at": 0, "dur": 0.9}]

        # Clean camera
        cam_in = sh.get("camera") if isinstance(sh.get("camera"), dict) else {}
        on_val = cam_in.get("on", next(iter(sh_cast.keys())))
        if isinstance(on_val, str) and on_val not in sh_cast and on_val not in ("crowd", "center"):
            on_val = next(iter(sh_cast.keys()))
        elif isinstance(on_val, list):
            on_val = [x for x in on_val if x in sh_cast] or next(iter(sh_cast.keys()))
        cam = {
            "on": on_val,
            "shot": cam_in.get("shot") if cam_in.get("shot") in VALID_SHOT_SIZES else ("full" if idx == 0 else "medium"),
            "angle": cam_in.get("angle") if cam_in.get("angle") in VALID_ANGLES else "eye",
            "from": cam_in.get("from", "front-right" if idx % 2 == 0 else "front-left"),
            "move": cam_in.get("move") if cam_in.get("move") in VALID_MOVES else "push",
        }
        if len(clean_shots) >= 2 and cam["shot"] == clean_shots[-1]["camera"]["shot"] == clean_shots[-2]["camera"]["shot"]:
            cam["shot"] = "close" if cam["shot"] != "close" else "wide"
        if cam["move"] == "static":
            cam["move"] = "push" if idx % 2 == 0 else "orbit-right"
        if isinstance(cam_in.get("crash"), dict):
            cam["crash"] = cam_in["crash"]
        if isinstance(cam_in.get("whip"), dict):
            cam["whip"] = cam_in["whip"]

        out_sh = {
            "set": s_name,
            "mood": mood,
            "lines": lines,
            "cast": sh_cast,
            "camera": cam,
        }
        if isinstance(sh.get("setOpts"), dict):
            out_sh["setOpts"] = sh["setOpts"]
        if isinstance(sh.get("extras"), dict):
            out_sh["extras"] = sh["extras"]
        elif s_name in ("plaza", "street"):
            out_sh["extras"] = {"walkers": 6}
        if isinstance(sh.get("props"), list):
            props = [p for p in sh["props"] if isinstance(p, dict) and p.get("type") in VALID_PROPS]
            if props:
                out_sh["props"] = props
        if isinstance(sh.get("fx"), list):
            fxs = [f for f in sh["fx"] if isinstance(f, dict)]
            if fxs:
                out_sh["fx"] = fxs
        clean_shots.append(out_sh)

    if total_words < 35 or len(clean_shots) < 6:
        raise ValueError(f"Story too short ({total_words} words, {len(clean_shots)} shots)")

    return {
        "title": str(story_raw.get("title") or "Blocky Short"),
        "fps": 30,
        "style": {
            "caption": {"size": 54, "y": 0.72, "uppercase": True, "anim": "bounce", "stroke": 11},
            "clapBursts": True,
            "saturate": 1.24,
        },
        "cast": clean_cast,
        "shots": clean_shots,
    }


def run_cmd(cmd, cwd=BS_DIR, retries=1, delay=5):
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


async def synthesize_edge(text, mp3_path):
    import edge_tts
    communicate = edge_tts.Communicate(text, "en-US-AndrewNeural", rate="+8%")
    await communicate.save(mp3_path)


def synthesize_kokoro_adam(text, wav_path):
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
    samples, sr = tts.create(text, voice="am_adam", speed=1.12, lang="en-us")
    sf.write(wav_path, np.asarray(samples, dtype=np.float32), sr)


def generate_bg_music(mp3_path, duration_s=50):
    """Synthesize a clean, quirky pizzicato/marimba + soft bass loop (copyright-free)."""
    import numpy as np
    import soundfile as sf

    sr = 44100
    n = int(sr * duration_s)
    t = np.arange(n, dtype=np.float32) / sr
    # Quirky 116 BPM playful marimba pattern (C minor / Eb major groove)
    step_dur = 60.0 / 116.0 / 2.0  # eighth note (~0.2586s)
    notes = [261.63, 311.13, 392.00, 311.13, 349.23, 392.00, 466.16, 392.00]
    bass = [130.81, 0, 155.56, 0, 174.61, 0, 196.00, 155.56]
    step_idx = (t / step_dur).astype(np.int32)
    step_t = t - step_idx * step_dur

    freqs = np.array([notes[i % len(notes)] for i in step_idx], dtype=np.float32)
    env = np.exp(-step_t * 14.0) * (1.0 - np.exp(-step_t * 220.0))
    melody = (np.sin(2 * np.pi * freqs * step_t) + 0.35 * np.sin(4 * np.pi * freqs * step_t)) * env * 0.28

    bfreqs = np.array([bass[i % len(bass)] for i in step_idx], dtype=np.float32)
    benv = np.exp(-step_t * 7.5) * (bfreqs > 0)
    sub = np.sin(2 * np.pi * bfreqs * step_t) * benv * 0.32

    wav_tmp = mp3_path + ".wav"
    sf.write(wav_tmp, np.clip(melody + sub, -0.9, 0.9), sr)
    run_cmd(["ffmpeg", "-v", "error", "-y", "-i", wav_tmp, "-ac", "1", "-ar", "44100", "-b:a", "128k", mp3_path])
    os.remove(wav_tmp)


def whisper_word_alignment(audio_path, out_json):
    import numpy as np
    from faster_whisper import WhisperModel

    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", audio_path, "-ac", "1", "-ar", "16000", "-f", "s16le", "-"],
        capture_output=True, check=True,
    ).stdout
    audio = np.frombuffer(raw, np.int16).astype(np.float32) / 32768.0
    segs, _ = WhisperModel("small", device="cpu", compute_type="int8").transcribe(
        audio, word_timestamps=True, vad_filter=False, language="en"
    )
    words = [
        {"text": w.word.strip(), "start": round(float(w.start), 3), "end": round(float(w.end), 3)}
        for s in segs for w in s.words if w.word.strip()
    ]
    save_json(out_json, {"words": words})
    print(f"Whisper aligned {len(words)} words -> {out_json}", flush=True)


def main():
    if os.environ.get("CLIENT_SECRETS_JSON"):
        with open(os.path.join(BASE_DIR, "client_secrets.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["CLIENT_SECRETS_JSON"])
    if os.environ.get("TOKEN_JSON"):
        with open(os.path.join(BASE_DIR, "token.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["TOKEN_JSON"])

    used_topics = load_json(USED_PATH, [])
    node_bin = shutil.which("node") or "node"

    try:
        gen = None
        proj_name = None
        proj_dir = None

        for attempt in range(1, 5):
            try:
                gen = generate_story(used_topics)
                if not gen.get("topic") or not isinstance(gen.get("youtube"), dict):
                    raise ValueError("Missing topic or youtube metadata")
                story = sanitize_story(gen.get("story"))
                spoken_words = sum(
                    len(str(ln).replace("*", "").split())
                    for sh in story["shots"] for ln in sh["lines"]
                )
                if spoken_words < 65 or len(story["shots"]) < 12:
                    raise ValueError(f"Story too short ({spoken_words} words, {len(story['shots'])} shots)")

                slug = re.sub(r"[^a-z0-9_]+", "_", gen.get("slug", "short").lower()).strip("_") or "short"
                date_str = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M")
                proj_name = f"{date_str}_{slug}"
                proj_dir = os.path.join(PROJECTS_DIR, proj_name)
                shutil.rmtree(proj_dir, ignore_errors=True)
                run_cmd([sys.executable, "scripts/bs.py", "init", proj_dir])
                save_json(os.path.join(proj_dir, "story.json"), story)
                run_cmd([node_bin, "scripts/render.mjs", "check", proj_dir])
                break
            except Exception as exc:
                print(f"Story attempt {attempt} failed: {exc}", flush=True)
                if attempt == 4:
                    raise
                time.sleep(4)

        # 1. Export clean voice-over script
        run_cmd([sys.executable, "scripts/bs.py", "script", proj_dir])
        vo_script = os.path.join(proj_dir, "build", "vo_script.txt")
        vo_text = open(vo_script, encoding="utf-8").read().strip()

        # 2. Generate voiceover with Kokoro (am_adam), fallback to Edge-TTS -> audio/vo.mp3
        vo_wav = os.path.join(proj_dir, "audio", "vo_kokoro.wav")
        vo_mp3 = os.path.join(proj_dir, "audio", "vo.mp3")
        try:
            synthesize_kokoro_adam(vo_text, vo_wav)
            print("Voice generated using Kokoro (am_adam)", flush=True)
            run_cmd(["ffmpeg", "-v", "error", "-y", "-i", vo_wav, "-ac", "1", "-ar", "44100", "-b:a", "192k", vo_mp3])
        except Exception as kexc:
            print(f"Kokoro failed ({kexc}), falling back to Edge-TTS...", flush=True)
            asyncio.run(synthesize_edge(vo_text, vo_mp3))

        # 3. Exact word timestamps with faster-whisper -> bs.py align
        whisper_json = os.path.join(proj_dir, "build", "whisper_align.json")
        whisper_word_alignment(vo_mp3, whisper_json)
        run_cmd([sys.executable, "scripts/bs.py", "align", proj_dir, "--alignment", whisper_json])

        # 4. Refresh sound events with real timing & render all frames in Headless Chrome
        run_cmd([node_bin, "scripts/render.mjs", "check", proj_dir])
        run_cmd([node_bin, "scripts/render.mjs", "frames", proj_dir, "--fps", "30", "--workers", "2"], retries=2, delay=5)

        # 5. Add subtle quirky background music + mix audio (-14 LUFS) & encode 720x1280 9:16 MP4
        try:
            generate_bg_music(os.path.join(proj_dir, "audio", "music.mp3"), duration_s=50)
        except Exception as mexc:
            print(f"Background music generation skipped: {mexc}", flush=True)
        run_cmd([sys.executable, "scripts/bs.py", "mix", proj_dir])
        out_mp4 = os.path.join(proj_dir, "out", f"{proj_name}.mp4")
        run_cmd([sys.executable, "scripts/bs.py", "encode", proj_dir, "--out", out_mp4])

        if not os.path.exists(out_mp4):
            raise FileNotFoundError(f"Expected rendered video missing: {out_mp4}")

        # 6. Upload to YouTube scheduled for next PKT slot: 12:00 AM (19:00 UTC), 2:00 AM (21:00 UTC), or 4:00 AM (23:00 UTC)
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
        desc = yt.get("description") or "#Shorts #BlockyWeird #RobloxStory #WeirdRules #FunnyShorts"
        tags = yt.get("tags") or ["BlockyWeird", "in this town", "roblox story", "3d animation", "funny shorts"]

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
