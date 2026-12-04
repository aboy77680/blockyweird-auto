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
STUDIO_DIR = os.path.join(BASE_DIR, "studio")
PROJECTS_DIR = os.path.join(STUDIO_DIR, "projects")
OUT_DIR = os.path.join(STUDIO_DIR, "out")
SFX_DIR = os.path.join(STUDIO_DIR, "sfx")
PUBLIC_AUDIO_DIR = os.path.join(STUDIO_DIR, "public", "audio")
USED_PATH = os.path.join(BASE_DIR, "used_topics.json")
NTFY_TOPIC = "blockyweird-ammar-alerts"

VALID_SETS = {
    "tabletPlaza", "fireStreet", "waterStreet", "kitchen", "nightField",
    "aerialKingdoms", "fireCourtyard", "waterCourtyard", "volcano",
}
VALID_LOOKS = {
    "DAY_COOL", "DAY_SUN", "NIGHT_EMBER", "DUSK_MAGENTA",
    "RAIN_OVERCAST", "FIRE_WARM", "PEACH_HIGHKEY", "INTERIOR_NEUTRAL",
}
VALID_CLIPS = {
    "rest", "shrugOut", "handUpQuick", "pointUp", "armsUp", "wave",
    "reachForward", "presentPlate", "castForward", "castUpBoth",
    "cheerLoop", "walk", "runLeaning",
}
VALID_FACES = {
    "neutralTalk", "bigHappy", "laugh", "happyArcs", "dotSmile", "smug",
    "angryTalk", "angryFrown", "grittedAngry", "hollowShock", "scream",
    "worried", "nervous", "disgust", "deadpan", "blank",
    "eyesClosedTalk", "mouthSmall",
}
VALID_HAIRS = {
    "sidePart", "bob", "long", "ponytail", "tufts", "bun",
    "curly", "spikyTop", "bald", "beanie", "rainHat",
}
VALID_VFX = {"embers", "flame", "jet", "fireballs", "rain", "steam", "cloud", "props", "water"}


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


def valid_sfx_set():
    s = {"hit", "whoosh"}
    if os.path.isdir(SFX_DIR):
        for fn in os.listdir(SFX_DIR):
            if fn.endswith(".wav"):
                s.add(fn[:-4])
    return s


def sanitize_hex(val, fallback="#ffffff"):
    if isinstance(val, str) and re.match(r"^#[0-9a-fA-F]{6}$", val.strip()):
        return val.strip()
    return fallback


def generate_story(used_topics):
    api_key = os.environ.get("GEMINI_API_KEY", "")
    if not api_key:
        raise RuntimeError("Missing GEMINI_API_KEY env var")

    used_list = "\n".join(f"- {t}" for t in used_topics[-50:])
    sfx_list = ", ".join(sorted(valid_sfx_set()))
    prompt = f"""You are directing a viral 45-60 second vertical 9:16 Roblox-style story Short in the exact style of @GreenBroRants for YouTube Shorts ("BlockyWeird") using the Three.js + Remotion Blocky Story Engine.

ALREADY USED TOPICS (DO NOT REPEAT OR CLOSELY COPY):
{used_list}

STYLE & PACING (@GreenBroRants REVERSE-ENGINEERED):
1. TITLE: 2 to 4 intriguing words + 1 emoji + #Shorts (e.g. "One Last Flag 🚩 #Shorts", "A Glass Twin 🤔 #Shorts", "The Empty Chair 🪑 #Shorts").
2. FAST CUTS (20 to 25 shots, 5-8 words per shot `"line"`, ~130-170 words total = ~45-55 seconds).
   - Every shot in "shots" MUST have `"line"` (one crisp 5-8 word sentence) AND visuals that show EXACTLY what `"line"` says!
   - NEVER mention objects or places not in this engine (no schools, lockers, skateboards, controllers, cars, or phones).
3. LIGHTING & MULTI-SET ARC (NEVER stay on one background!):
   - Switch across 4-5 DIFFERENT sets with a cinematic lighting arc:
     * Setup: `aerialKingdoms` (`DAY_SUN`) or `fireStreet` / `waterStreet` (`DAY_SUN`)
     * Escalation: `kitchen` (`INTERIOR_NEUTRAL`) or `tabletPlaza` (`DUSK_MAGENTA`)
     * Climax/Ending: `fireCourtyard` / `nightField` / `volcano` (`FIRE_WARM` or `NIGHT_EMBER` — warm golden key light + deep dark shadows!)
   - Available VFX: personal rain `cloud` (`"follow": 0`), `rain`, `flame`, `jet` (`castForward`), `fireballs`, `embers`, `steam`, `water`, plus `crowds`!
4. STORY ARC:
   - First-person `"I"` narration: surreal world rule + permanent consequence in Shot 1 -> 2 quick examples -> loved one/friend at risk -> clever twist/loophole -> action climax -> hard-stop callback ending. NEVER end with "Subscribe", "Like", or a moral.
5. EXPRESSIVE ACTORS & TIGHT FRAMING:
   - Swap faces mid-shot (`"f": 0` -> `"f": 18`, e.g. `worried` -> `hollowShock` -> `scream` -> `smug` -> `deadpan`) with `"talk": true`.
   - Use 3/4 side-angled medium (`10-12` studs) and close-up (`7.5-8.5` studs) cameras so the character fills the upper-middle 9:16 frame above the captions!

ENGINE CATALOGUE (STRICT — USE ONLY THESE EXACT IDS):
- CAST ("cast"): 2 to 4 characters with lowercase keys (e.g. "hero", "mia", "mayor").
  Each character has: skin (#rrggbb), hair ({{style: sidePart|bob|long|ponytail|tufts|bun|curly|spikyTop|bald|beanie|rainHat, color: #rrggbb}}),
  outfit ({{torso: {{kind: "plain"|"varsity"|"stripes"|"plaid"|"coat", color: #rrggbb, ...}}, sleeves: {{color: #rrggbb, length: 0.4..1}}, legs: {{color: #rrggbb, length: 0.5..1, shoes: #rrggbb}}}}).
  Make outfits distinct bright colours (do NOT dress hero in red jacket + white sleeves + brown pants).
- SETS: tabletPlaza, fireStreet, waterStreet, kitchen, nightField, aerialKingdoms, fireCourtyard, waterCourtyard, volcano
  (Note: for "kitchen", actors stand around [-4, -3] and camera near [9, 4.5, 2.5]; for "aerialKingdoms", no actors; for streets/courtyards/plaza, actors near [0, 0] with camera on +Z).
- LOOKS: DAY_COOL, DAY_SUN, NIGHT_EMBER, DUSK_MAGENTA, RAIN_OVERCAST, FIRE_WARM, PEACH_HIGHKEY, INTERIOR_NEUTRAL
- CLIPS (gestures): rest, shrugOut, handUpQuick, pointUp, armsUp, wave, reachForward, presentPlate, castForward, castUpBoth, cheerLoop, walk, runLeaning
- FACES: neutralTalk, bigHappy, laugh, happyArcs, dotSmile, smug, angryTalk, angryFrown, grittedAngry, hollowShock, scream, worried, nervous, disgust, deadpan, blank
- SFX: {sfx_list}
- VFX types: embers, flame, fireballs, rain, steam, cloud, water
- SHOTS: Create 20 to 25 fast shots (~1.5-2.2s per shot). Each shot MUST have `"line"` (its exact spoken sentence) + matching visuals!
  - Include "sound": "hit" on reveals/impacts (every ~3rd shot) and "whoosh" on location switches, plus "sfx": [{{"type": "pop_soft", "at": 0}}] / "pop_b" / "bell_pop" / "whoosh_quick" / "riser".
  - Each actor in a shot has: "character", "pos": [x, z], "yaw": degrees (0 faces +Z), "talk": true (for speaking character), optional "to": [x2, z2] for walking/running, "clips": [{{"clip": "...", "at": 0}}], "faces": [{{"f": 0, "v": "..."}}, {{"f": 18, "v": "..."}}].
  - Keep characters >= 3.5 studs apart! Add "crowds" on outdoor street/courtyard shots for life.
  - Camera: 2 keys with "u": 0 and "u": 1 ("ease": "linear") using 3/4 angles (x offset +-3.5 to +-5.5) for depth!
    - Medium 3/4 shot: pos [x+4, 4.1, z+10.5], target [x, 4.0, z] -> creep to [x+3.5, 4.1, z+9.2]
    - Close-up: pos [x-2.5, 4.6, z+7.8], target [x, 4.6, z] -> creep to [x-2.1, 4.6, z+6.9]
    - Wide shot: pos [5, 7.5, 24], target [0, 3.8, 0]

Return ONLY valid JSON (no markdown fences):
{{
  "topic": "One Last Spark",
  "slug": "one_last_spark",
  "youtube": {{
    "title": "One Last Spark 🔥 #Shorts",
    "description": "2-line description with #Shorts #BlockyWeird #RobloxStory #WeirdRules #FunnyShorts",
    "tags": ["BlockyWeird", "roblox story", "weird rules", "3d animation", "funny shorts"]
  }},
  "script": "Full 130-180 word spoken script here...",
  "names": ["Mia", "Mayor"],
  "cast": {{
    "hero": {{
      "skin": "#e8b48a",
      "hair": {{"style": "spikyTop", "color": "#2b2118"}},
      "outfit": {{
        "torso": {{"kind": "varsity", "color": "#2d6cdf", "strip": "#ffffff", "trim": "#ffd166"}},
        "sleeves": {{"color": "#2d6cdf", "length": 1}},
        "legs": {{"color": "#242938", "length": 1, "shoes": "#11131a"}}
      }}
    }},
    "mia": {{
      "skin": "#f0c2a0",
      "hair": {{"style": "ponytail", "color": "#6a3d28"}},
      "outfit": {{
        "torso": {{"kind": "plain", "color": "#e0569c"}},
        "sleeves": {{"color": "#e0569c", "length": 0.45}},
        "legs": {{"color": "#2b3a67", "length": 0.65, "shoes": "#ffffff"}}
      }}
    }}
  }},
  "shots": [
    {{
      "id": "1_hook",
      "line": "In this town, a storm cloud follows every single lie.",
      "set": "fireStreet",
      "look": "DAY_SUN",
      "sound": "hit",
      "vfx": [{{"type": "cloud", "pos": [0, 7.3, 0], "size": 3.2, "dark": 0.9, "rain": 1.0, "follow": 0}}],
      "actors": [
        {{
          "character": "hero",
          "pos": [0, 0],
          "yaw": 0,
          "talk": true,
          "clips": [{{"clip": "armsUp", "at": 0}}],
          "faces": [{{"f": 0, "v": "hollowShock"}}, {{"f": 30, "v": "scream"}}]
        }}
      ],
      "camera": {{
        "fov": 47,
        "keys": [
          {{"u": 0, "pos": [0, 4.2, 12.5], "target": [0, 4.0, 0]}},
          {{"u": 1, "pos": [0, 4.2, 10.8], "target": [0, 4.0, 0], "ease": "linear"}}
        ]
      }}
    }}
  ]
}}"""

    models = [
        "gemini-3.1-flash-lite",
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite",
        "gemini-2.0-flash",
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

    last_err = None
    for m in models:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent?key={api_key}"
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"responseMimeType": "application/json", "temperature": 0.9},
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
            raw = re.sub(r"^```json\s*|\s*```$", "", raw.strip())
            parsed = json.loads(raw)
            print(f"Generated story using model: {m}")
            return parsed
        except Exception as e:
            print(f"Model {m} failed: {e}", flush=True)
            last_err = RuntimeError(f"Gemini model {m} failed: {e}")
    raise last_err


def sanitize_cast(raw_cast):
    default_char = {
        "skin": "#e8b48a",
        "hair": {"style": "spikyTop", "color": "#2b2118"},
        "outfit": {
            "torso": {"kind": "varsity", "color": "#2d6cdf", "strip": "#ffffff"},
            "sleeves": {"color": "#2d6cdf", "length": 1},
            "legs": {"color": "#242938", "length": 1, "shoes": "#11131a"},
        },
    }
    if not isinstance(raw_cast, dict) or not raw_cast:
        return {"hero": default_char}

    clean = {}
    for k, v in raw_cast.items():
        name = re.sub(r"[^a-zA-Z0-9_]", "", str(k)).lower()
        if not name or not name[0].isalpha():
            name = f"char_{len(clean) + 1}"
        if not isinstance(v, dict):
            clean[name] = default_char
            continue

        hair = v.get("hair") if isinstance(v.get("hair"), dict) else {}
        hstyle = hair.get("style") if hair.get("style") in VALID_HAIRS else "sidePart"
        hcol = sanitize_hex(hair.get("color"), "#2b2118")

        out = v.get("outfit") if isinstance(v.get("outfit"), dict) else {}
        t_raw = out.get("torso") if isinstance(out.get("torso"), dict) else {}
        tkind = t_raw.get("kind", "plain")
        tcol = sanitize_hex(t_raw.get("color"), "#2d6cdf")
        if tkind == "varsity":
            torso = {"kind": "varsity", "color": tcol, "strip": sanitize_hex(t_raw.get("strip"), "#ffffff")}
            if t_raw.get("trim"):
                torso["trim"] = sanitize_hex(t_raw.get("trim"), "#ffd166")
        elif tkind == "stripes":
            bands = t_raw.get("bands")
            torso = {"kind": "stripes", "color": tcol, "color2": sanitize_hex(t_raw.get("color2"), "#ffffff")}
            if isinstance(bands, int) and 2 <= bands <= 12:
                torso["bands"] = bands
        elif tkind == "plaid":
            torso = {"kind": "plaid", "color": tcol, "color2": sanitize_hex(t_raw.get("color2"), "#1d3557")}
        elif tkind == "coat":
            torso = {"kind": "coat", "color": tcol, "trim": sanitize_hex(t_raw.get("trim"), "#ffd166")}
        else:
            torso = {"kind": "plain", "color": tcol}

        s_raw = out.get("sleeves") if isinstance(out.get("sleeves"), dict) else None
        sleeves = None
        if s_raw:
            sl_len = float(s_raw.get("length", 1))
            sleeves = {"color": sanitize_hex(s_raw.get("color"), tcol), "length": max(0.0, min(1.0, sl_len))}
            if s_raw.get("cuff"):
                sleeves["cuff"] = sanitize_hex(s_raw.get("cuff"), "#ffffff")

        l_raw = out.get("legs") if isinstance(out.get("legs"), dict) else {}
        lg_len = float(l_raw.get("length", 1))
        legs = {
            "color": sanitize_hex(l_raw.get("color"), "#242938"),
            "length": max(0.0, min(1.0, lg_len)),
            "shoes": sanitize_hex(l_raw.get("shoes"), "#11131a"),
        }

        outfit = {"torso": torso, "legs": legs}
        if sleeves:
            outfit["sleeves"] = sleeves

        clean[name] = {
            "skin": sanitize_hex(v.get("skin"), "#e8b48a"),
            "hair": {"style": hstyle, "color": hcol},
            "outfit": outfit,
        }
    return clean


def sanitize_story(gen, word_count, project_name):
    cast = sanitize_cast(gen.get("cast"))
    cast_keys = list(cast.keys())
    sfx_avail = valid_sfx_set()

    raw_shots = gen.get("shots")
    if not isinstance(raw_shots, list) or not raw_shots:
        raise ValueError("Story must have at least 1 shot")

    # If shots carry per-shot "line", compute exact cumulative word cues (100% Visual = Voice sync!)
    has_lines = all(isinstance(s, dict) and isinstance(s.get("line"), str) and s["line"].strip() for s in raw_shots)
    if has_lines:
        cum = 0
        for s in raw_shots:
            s["cue"] = cum
            cum += len([w for w in s["line"].split() if re.sub(r"[^a-zA-Z0-9']", "", w)])
        word_count = cum
    elif len(raw_shots) < 14 and word_count >= 70:
        # Ensure 14-18 fast-paced shots (~2.5s each) when cues aren't line-bound
        target_n = min(18, max(12, word_count // 9))
        step = max(4, (word_count - 4) // target_n)
        expanded = []
        for i in range(target_n):
            base = dict(raw_shots[min(len(raw_shots) - 1, (i * len(raw_shots)) // target_n)])
            base["id"] = f"shot_{i + 1}"
            base["cue"] = 0 if i == 0 else min(word_count - 4, i * step)
            expanded.append(base)
        raw_shots = expanded

    clean_shots = []
    prev_cue = -1
    prev_set = None
    max_cue = max(0, word_count - 2)
    sfx_cycle = ["pop_soft", "pop_b", "whoosh_quick", "pop_c", "bell_pop"]

    for idx, s in enumerate(raw_shots):
        if not isinstance(s, dict):
            continue
        if idx == 0:
            cue = 0
        else:
            raw_cue = int(s.get("cue", prev_cue + 6)) if isinstance(s.get("cue"), (int, float)) else (prev_cue + 6)
            cue = max(prev_cue + 2, raw_cue)
            if cue > max_cue:
                break
        prev_cue = cue

        set_name = s.get("set") if s.get("set") in VALID_SETS else "fireStreet"
        look_name = s.get("look") if s.get("look") in VALID_LOOKS else "DAY_SUN"
        if set_name == "kitchen":
            look_name = "INTERIOR_NEUTRAL"
        elif set_name == "nightField":
            look_name = "NIGHT_EMBER"

        shot = {
            "id": re.sub(r"[^a-zA-Z0-9_]", "_", str(s.get("id") or f"shot_{idx + 1}")),
            "cue": cue,
            "set": set_name,
            "look": look_name,
        }
        if isinstance(s.get("setParams"), dict):
            shot["setParams"] = s["setParams"]

        if look_name == "INTERIOR_NEUTRAL":
            shot["lookOverrides"] = {
                "lights": {
                    "hemi": {"sky": "#e6ddd2", "ground": "#8a7a6a", "intensity": 1.9},
                    "key": {"color": "#fff0dc", "intensity": 1.8, "from": [0.5, 0.8, 0.7], "shadow": True},
                }
            }
        elif look_name == "DAY_SUN" and set_name in ("fireStreet", "waterStreet"):
            shot["lookOverrides"] = {"fog": {"color": "#c4d2ec", "density": 0.0028}}

        if s.get("sound") in ("hit", "whoosh"):
            shot["sound"] = s["sound"]
        elif prev_set and prev_set != set_name:
            shot["sound"] = "whoosh"
        elif idx % 3 == 0:
            shot["sound"] = "hit"
        prev_set = set_name

        clean_sfx = []
        if isinstance(s.get("sfx"), list):
            for sx in s["sfx"]:
                if isinstance(sx, dict) and sx.get("type") in sfx_avail:
                    item = {"type": sx["type"]}
                    if isinstance(sx.get("word"), int) and cue <= sx["word"] < word_count:
                        item["word"] = sx["word"]
                    elif isinstance(sx.get("at"), (int, float)):
                        item["at"] = max(0, int(sx["at"]))
                    else:
                        item["at"] = 0
                    if sx.get("dur") == "shot" or isinstance(sx.get("dur"), (int, float)):
                        item["dur"] = sx["dur"]
                    if isinstance(sx.get("gain"), (int, float)):
                        item["gain"] = float(sx["gain"])
                    clean_sfx.append(item)
        if not clean_sfx and idx % 2 == 1:
            clean_sfx.append({"type": sfx_cycle[idx % len(sfx_cycle)], "at": 0})
        if clean_sfx:
            shot["sfx"] = clean_sfx

        if isinstance(s.get("vfx"), list):
            clean_vfx = [v for v in s["vfx"] if isinstance(v, dict) and v.get("type") in VALID_VFX]
            if clean_vfx:
                shot["vfx"] = clean_vfx

        if isinstance(s.get("crowds"), list) and set_name not in ("kitchen", "aerialKingdoms"):
            clean_crowds = []
            for cr in s["crowds"][:2]:
                if isinstance(cr, dict) and isinstance(cr.get("area"), list) and len(cr["area"]) == 4:
                    clean_crowds.append({
                        "palette": cr.get("palette") if cr.get("palette") in ("fire", "water") else "fire",
                        "count": max(4, min(80, int(cr.get("count", 24)))),
                        "area": [float(v) for v in cr["area"]],
                        **({"walk": float(cr["walk"])} if isinstance(cr.get("walk"), (int, float)) else {}),
                        **({"mood": cr["mood"]} if cr.get("mood") in VALID_FACES else {}),
                    })
            if clean_crowds:
                shot["crowds"] = clean_crowds

        # Actors (preserve real positions & walking paths while preventing collisions)
        clean_actors = []
        if set_name != "aerialKingdoms":
            raw_actors = s.get("actors") if isinstance(s.get("actors"), list) and s["actors"] else [{"character": cast_keys[0], "pos": [0, 0]}]
            for ai, a in enumerate(raw_actors):
                if not isinstance(a, dict):
                    continue
                ch = str(a.get("character", "")).lower()
                if ch not in cast:
                    ch = cast_keys[ai % len(cast_keys)]
                raw_pos = a.get("pos")
                if set_name == "kitchen":
                    pos = [-4.0 + ai * 3.8, -3.0]
                    yaw = 20.0
                elif isinstance(raw_pos, list) and len(raw_pos) == 2 and all(isinstance(v, (int, float)) for v in raw_pos):
                    pos = [round(max(-14.0, min(14.0, float(raw_pos[0]))), 2), round(max(-14.0, min(14.0, float(raw_pos[1]))), 2)]
                    yaw = float(a.get("yaw", 0.0)) if isinstance(a.get("yaw"), (int, float)) else 0.0
                    yaw = max(-60.0, min(60.0, yaw))
                else:
                    pos = [round((ai - (len(raw_actors) - 1) / 2.0) * 4.0, 2), 0.0]
                    yaw = float(a.get("yaw", 0.0)) if isinstance(a.get("yaw"), (int, float)) else 0.0
                    yaw = max(-60.0, min(60.0, yaw))

                actor = {"character": ch, "pos": pos, "yaw": yaw, "talk": bool(a.get("talk", ai == 0))}

                raw_to = a.get("to")
                if set_name != "kitchen" and isinstance(raw_to, list) and len(raw_to) == 2 and all(isinstance(v, (int, float)) for v in raw_to):
                    actor["to"] = [round(max(-16.0, min(16.0, float(raw_to[0]))), 2), round(max(-16.0, min(16.0, float(raw_to[1]))), 2)]

                clips = []
                for cl in a.get("clips", []):
                    if isinstance(cl, dict) and cl.get("clip") in VALID_CLIPS:
                        clips.append({"clip": cl["clip"], "at": max(0, int(cl.get("at", 0)))})
                if not clips:
                    clips = [{"clip": "rest", "at": 0}]
                actor["clips"] = clips

                faces = []
                for fc in a.get("faces", []):
                    if isinstance(fc, dict) and fc.get("v") in VALID_FACES:
                        faces.append({"f": max(0, int(fc.get("f", 0))), "v": fc["v"]})
                if not faces:
                    faces = [{"f": 0, "v": "neutralTalk"}]
                actor["faces"] = faces
                clean_actors.append(actor)

        shot["actors"] = clean_actors

        # Camera (preserve valid Gemini camera keys; fallback to varied framing recipes)
        cam = s.get("camera") if isinstance(s.get("camera"), dict) else {}
        fov = float(cam.get("fov", 47)) if isinstance(cam.get("fov"), (int, float)) else 47.0
        fov = max(20.0, min(85.0, fov))

        valid_keys = []
        for ck in cam.get("keys", []):
            if (
                isinstance(ck, dict)
                and isinstance(ck.get("pos"), list) and len(ck["pos"]) == 3
                and isinstance(ck.get("target"), list) and len(ck["target"]) == 3
                and all(isinstance(v, (int, float)) for v in ck["pos"] + ck["target"])
            ):
                k_out = {"pos": [float(v) for v in ck["pos"]], "target": [float(v) for v in ck["target"]]}
                if isinstance(ck.get("u"), (int, float)):
                    k_out["u"] = max(0.0, min(1.0, float(ck["u"])))
                elif isinstance(ck.get("f"), (int, float)):
                    k_out["f"] = float(ck["f"])
                else:
                    k_out["u"] = 0.0 if not valid_keys else 1.0
                if isinstance(ck.get("ease"), str):
                    k_out["ease"] = ck["ease"]
                valid_keys.append(k_out)

        if set_name == "aerialKingdoms":
            keys = [
                {"u": 0, "pos": [0, 180, 40], "target": [0, 0, -240]},
                {"u": 1, "pos": [0, 175, 20], "target": [0, 0, -260], "ease": "linear"},
            ]
            shot["shadow"] = {"focus": [0, 0, -600], "extent": 700}
        elif set_name == "kitchen":
            keys = valid_keys if len(valid_keys) >= 2 else [
                {"u": 0, "pos": [9, 4.5, 2.5], "target": [-3.0, 3.8, -3.0]},
                {"u": 1, "pos": [7.8, 4.4, 1.8], "target": [-3.0, 3.8, -3.0], "ease": "linear"},
            ]
        elif set_name == "volcano":
            keys = valid_keys if len(valid_keys) >= 2 else [
                {"u": 0, "pos": [0, 4.5, 13], "target": [0, 4.0, 0]},
                {"u": 1, "pos": [0, 4.4, 11.2], "target": [0, 4.0, 0], "ease": "linear"},
            ]
            shot["shadow"] = {"focus": [0, 0, -200], "extent": 260}
        elif len(valid_keys) >= 2:
            keys = valid_keys
        else:
            tx = clean_actors[0]["pos"][0] if clean_actors else 0.0
            tz = clean_actors[0]["pos"][1] if clean_actors else 0.0
            dist = 11.2 if idx % 3 != 1 else 8.0
            ty = 4.0 if dist > 9.5 else 4.6
            if len(clean_actors) >= 2 and idx % 4 == 2:
                tx = 0.0
                dist = 15.5
            # 3/4 side-angled orbit for rich background depth (never flat dead-on)
            x0 = 4.2 if idx % 2 == 0 else -4.2
            x1 = -2.2 if idx % 3 == 0 else x0 * 0.78
            keys = [
                {"u": 0, "pos": [round(tx + x0, 2), ty + 0.25, round(tz + dist, 2)], "target": [tx, ty, tz]},
                {"u": 1, "pos": [round(tx + x1, 2), ty + 0.15, round(tz + dist * 0.86, 2)], "target": [tx, ty, tz], "ease": "linear"},
            ]

        shot["camera"] = {"fov": fov, "keys": keys}
        clean_shots.append(shot)

    names = [str(n) for n in (gen.get("names") or []) if isinstance(n, str)]
    story = {
        "audio": f"audio/{project_name}.wav",
        "width": 720,
        "height": 1280,
        "names": names,
        "sfx": [],
        "shots": clean_shots,
    }
    return cast, story


def run_cmd(cmd, cwd=STUDIO_DIR, retries=1, delay=5):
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
    communicate = edge_tts.Communicate(text, "en-US-AndrewNeural", rate="+5%")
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
    samples, sr = tts.create(text, voice="am_adam", speed=1.05, lang="en-us")
    sf.write(wav_path, np.asarray(samples, dtype=np.float32), sr)


def main():
    if os.environ.get("CLIENT_SECRETS_JSON"):
        with open(os.path.join(BASE_DIR, "client_secrets.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["CLIENT_SECRETS_JSON"])
    if os.environ.get("TOKEN_JSON"):
        with open(os.path.join(BASE_DIR, "token.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["TOKEN_JSON"])

    used_topics = load_json(USED_PATH, [])
    npx_bin = shutil.which("npx") or "npx"

    try:
        gen = None
        proj_name = None
        proj_dir = None

        for attempt in range(1, 5):
            try:
                gen = generate_story(used_topics)
                shots_raw = gen.get("shots") or []
                lines = [s["line"].strip() for s in shots_raw if isinstance(s, dict) and isinstance(s.get("line"), str) and s["line"].strip()]
                script_text = " ".join(lines) if len(lines) == len(shots_raw) and lines else (gen.get("script") or "").strip()
                words = [w for w in script_text.split() if w.strip()]
                if len(words) < 70:
                    raise ValueError(f"Script too short ({len(words)} words)")
                if not gen.get("topic") or not isinstance(gen.get("youtube"), dict):
                    raise ValueError("Missing topic or youtube metadata")

                slug = re.sub(r"[^a-z0-9_]+", "_", gen.get("slug", "short").lower()).strip("_") or "short"
                date_str = datetime.now(timezone.utc).strftime("%Y%m%d")
                proj_name = f"{date_str}_{slug}"
                proj_dir = os.path.join(PROJECTS_DIR, proj_name)
                shutil.rmtree(proj_dir, ignore_errors=True)
                os.makedirs(os.path.join(proj_dir, "audio"), exist_ok=True)

                cast, story = sanitize_story(gen, len(words), proj_name)
                with open(os.path.join(proj_dir, "script.txt"), "w", encoding="utf-8") as f:
                    f.write(script_text)
                save_json(os.path.join(proj_dir, "cast.json"), cast)
                save_json(os.path.join(proj_dir, "story.json"), story)
                break
            except Exception as exc:
                print(f"Story attempt {attempt} failed: {exc}", flush=True)
                if attempt == 4:
                    raise
                time.sleep(4)

        # 1. Generate voiceover with Kokoro (am_adam), fallback to Edge-TTS, convert to 48kHz mono WAV
        raw_mp3 = os.path.join(proj_dir, "audio", "narration_raw.mp3")
        raw_koko = os.path.join(proj_dir, "audio", "narration_kokoro.wav")
        raw_wav = os.path.join(proj_dir, "audio", "narration_raw.wav")
        nar_wav = os.path.join(proj_dir, "audio", "narration.wav")
        try:
            synthesize_kokoro_adam(script_text, raw_koko)
            print("Voice generated using Kokoro (am_adam)", flush=True)
            run_cmd(["ffmpeg", "-v", "error", "-y", "-i", raw_koko, "-ac", "1", "-ar", "48000", raw_wav])
        except Exception as kexc:
            print(f"Kokoro voice failed ({kexc}), falling back to Edge-TTS...", flush=True)
            asyncio.run(synthesize_edge(script_text, raw_mp3))
            run_cmd(["ffmpeg", "-v", "error", "-y", "-i", raw_mp3, "-ac", "1", "-ar", "48000", raw_wav])

        # 2. Align with faster-whisper & tighten pauses
        words_json = os.path.join(proj_dir, "words.json")
        run_cmd([sys.executable, "scripts/align.py", raw_wav, os.path.join(proj_dir, "script.txt"), words_json])
        run_cmd([sys.executable, "scripts/tighten_pauses.py", raw_wav, words_json, nar_wav])
        run_cmd([sys.executable, "scripts/align.py", nar_wav, os.path.join(proj_dir, "script.txt"), words_json])

        # 3. Build final.json & sounds.json (validates Zod schema!)
        rel_proj = os.path.join("projects", proj_name)
        run_cmd([npx_bin, "tsx", "scripts/build-video.ts", rel_proj])

        # Set scale=1 on CPU cloud runner for 4x faster SwiftShader WebGL rendering
        final_json_path = os.path.join(proj_dir, "final.json")
        final_data = load_json(final_json_path)
        final_data["scale"] = 1
        save_json(final_json_path, final_data)

        # 4. Mix audio (voice + 28 SFX library + pad) into public/audio/<proj_name>.wav
        os.makedirs(PUBLIC_AUDIO_DIR, exist_ok=True)
        mixed_wav = os.path.join("public", "audio", f"{proj_name}.wav")
        run_cmd([
            sys.executable, "scripts/mix_audio.py",
            nar_wav, words_json, mixed_wav,
            "--sounds", os.path.join(proj_dir, "sounds.json"),
            "--sfx-dir", "sfx",
        ])

        # 5. Render Three.js + Remotion MP4 (zero Blender!) using CPU WebGL on headless Linux
        os.makedirs(OUT_DIR, exist_ok=True)
        rel_out = os.path.join("out", f"{proj_name}.mp4")
        rel_props = os.path.join("projects", proj_name, "final.json")
        gl_modes = ["swiftshader", "swangle", "angle-egl"]
        rendered_ok = False
        last_render_err = None
        for gl_mode in gl_modes:
            try:
                run_cmd(
                    [
                        npx_bin, "remotion", "render", "src/index.ts", "Final", rel_out,
                        f"--props={rel_props}", f"--gl={gl_mode}", "--crf=18",
                        "--concurrency=2", "--timeout=300000",
                    ],
                    retries=1,
                )
                rendered_ok = True
                break
            except Exception as exc:
                print(f"Remotion --gl={gl_mode} failed: {exc}", flush=True)
                last_render_err = exc
        if not rendered_ok:
            raise last_render_err

        final_mp4 = os.path.join(OUT_DIR, f"{proj_name}.mp4")
        if not os.path.exists(final_mp4):
            raise FileNotFoundError(f"Expected rendered video missing: {final_mp4}")

        # 6. Upload to YouTube scheduled for 4:00 AM PKT (23:00 UTC)
        from upload_youtube import upload_video

        now_utc = datetime.now(timezone.utc)
        pub_dt = now_utc.replace(hour=23, minute=0, second=0, microsecond=0)
        if pub_dt <= now_utc + timedelta(minutes=15):
            pub_dt += timedelta(days=1)
        publish_at = pub_dt.strftime("%Y-%m-%dT%H:%M:%SZ")

        yt = gen["youtube"]
        topic = gen["topic"]
        title = yt.get("title") or f"{topic[:55]} #Shorts"
        desc = yt.get("description") or "#Shorts #BlockyWeird #RobloxStory #3DAnimation #FunnyShorts"
        tags = yt.get("tags") or ["BlockyWeird", "in this town", "roblox story", "3d animation", "funny shorts"]

        vid_id = None
        for up_attempt in range(1, 4):
            try:
                vid_id = upload_video(
                    final_mp4,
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
