"""Automated 3D Roblox Shorts Pipeline powered by Remotion + Three.js (`roblox_remotion/`).

Zero-budget end-to-end daily Short builder:
1. Picks an unused viral idea from `viral_ideas.json` (deduped against `used_topics.json` & `channel_learnings.json`).
2. Calls Gemini / Groq JSON to design a complete 35-42s story (`BEATS`, `CAST`, `SCENES`, `SFX`, `MUSIC`).
3. Compiles a guaranteed rule-clean `roblox_remotion/stories/daily.py` (>= 4.8 stud spacing, 1.2-3.0s cuts,
   contiguous scenes, Kokoro `af_heart` 1.18x narration + `am_michael` shouts + `fallen-down.mp3`).
4. Runs `make_short.py stories/daily.py --render --gl swangle` -> `roblox_remotion/out/daily.mp4`.
5. Renders a crisp cover frame thumbnail + uploads to YouTube via `upload_youtube.py`.
"""
import argparse
import glob
import json
import os
import random
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
REMOTION_DIR = os.path.join(BASE_DIR, "roblox_remotion")
USED_PATH = os.path.join(BASE_DIR, "used_topics.json")
IDEAS_PATH = os.path.join(BASE_DIR, "viral_ideas.json")
LEARNINGS_PATH = os.path.join(BASE_DIR, "channel_learnings.json")
NTFY_TOPIC = "blockyweird-ammar-alerts"

VALID_LOCATIONS = {
    "town_overview", "street", "crossroads", "school_exterior", "house",
    "shop", "playground", "classroom", "hallway", "living_room", "kitchen", "bedroom",
}
VALID_ANIMS = {
    "idle", "walk", "sprint", "jump", "wave", "point",
    "dance", "celebrate", "panting", "knocked", "sleep",
}
VALID_EXPRS = {
    "smile", "laugh", "shocked", "panic", "angry", "cool", "deadpan", "sleeping",
}
VALID_PROPS = {
    "none", "backpack", "bloxy_cola", "pointer", "pan", "clipboard",
    "hammer", "wood_plank", "binoculars", "mouth_tape", "halo_gold", "halo_red",
    "phone", "purse", "cash",
}
VALID_PRESETS = {
    "kid_boy", "kid_girl", "little_brother", "schoolboy", "schoolgirl", "nerd",
    "bully", "cool_kid", "teen_girl", "dad", "real_mom", "teacher_woman",
    "teacher_man", "principal", "grandpa", "grandma", "classic_noob",
    "noob", "bacon", "guest", "teacher", "builderman", "mom",
}
VALID_SFX = {
    "whoosh", "swish", "pop", "pop_down", "bubbles", "laugh", "sparkle",
    "ding_dong", "bell_low", "sad", "thud", "impact", "riser", "reveal", "twist",
}
VALID_HAIR_STYLES = {
    "bacon", "messyFringe", "sidePart", "fluffySwept", "slickBack", "spikyAnime",
    "curly", "buzz", "bob", "wavyLong", "ponytail", "bun", "pigtails", "grandpa", "none",
}
VALID_TOP_STYLES = {
    "tshirt", "hoodie", "pullover", "plaid", "polo", "blouse", "sweater",
    "vest", "jacket", "uniform", "suit", "dress", "tank",
}
VALID_SLEEVE_LENGTHS = {"long", "short", "none"}
VALID_BOTTOM_STYLES = {"pants", "jeans", "shorts", "skirt"}
VALID_SHOE_STYLES = {"sneakers", "boots", "formal"}
VALID_ACCESSORIES = {
    "cap", "backwardsCap", "beanie", "glasses", "sunglasses", "headphones", "bow", "crown",
}
VALID_FACIAL_HAIR = {"none", "mustache", "beard", "stubble"}


def load_json(path, default):
    if os.path.exists(path):
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return default


def save_json(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)


def _norm_topic(title):
    s = re.sub(r"#\w+", "", str(title or "").lower())
    s = re.sub(r"[^a-z0-9\s]", " ", s)
    stop = {"the", "a", "an", "in", "this", "town", "world", "every", "your", "you", "to", "of", "and", "is", "shorts"}
    return [w for w in s.split() if len(w) > 2 and w not in stop]


def _is_topic_used(title, used_norms):
    words = set(_norm_topic(title))
    if not words:
        return False
    for uw in used_norms:
        uw_set = set(uw)
        if not uw_set:
            continue
        overlap = len(words & uw_set) / max(1, min(len(words), len(uw_set)))
        if overlap >= 0.6:
            return True
    return False


def notify_ntfy(title, message, priority="default"):
    try:
        req = urllib.request.Request(
            f"https://ntfy.sh/{NTFY_TOPIC}",
            data=message.encode("utf-8"),
            headers={"Title": title, "Priority": priority},
            method="POST",
        )
        urllib.request.urlopen(req, timeout=8)
    except Exception:
        pass


def _call_llm_json(prompt, temperature=0.8, max_tokens=4200):
    """Reuse cloud_run's battle-tested live Gemini/Groq model discovery & fallback."""
    import cloud_run as _cr
    return _cr._call_llm_json(prompt, temperature=temperature, max_tokens=max_tokens)


def generate_story_spec(selected_idea, used_topics):
    idea_hint = ""
    if isinstance(selected_idea, dict) and selected_idea.get("title"):
        idea_hint = f'Base the Short on this viral premise: "{selected_idea["title"]}" — {selected_idea.get("hook", "")}'
    avoid = ", ".join(used_topics[-12:]) or "none"

    prompt = f"""You are a viral 3D Roblox Shorts director (like The Translator & Xenost).
{idea_hint}
Avoid repeating these recent topics: {avoid}

Create a complete 35-42 second Roblox Short story in JSON.
STRICT STORY RULES:
1. `beats`: Array of beat objects with `"id"` and `"text"` (NEVER just IDs — EVERY beat MUST have a full spoken English sentence in `"text"`!).
   Example:
   `"beats": [{{"id": "b1", "text": "Every time Leo checked his phone, someone in class vanished."}}, ..., {{"id": "w1", "text": "DROP!", "shout": true}}, {{"id": "w2", "text": "THE!", "shout": true}}, {{"id": "w3", "text": "PHONE!", "shout": true}}, {{"id": "b12", "text": "But last night, my own phone screen lit up by itself."}}]`
   - MUST have 9-10 normal story beats (`b1`..`b10`), THEN 3 single-word SHOUT beats (`w1`, `w2`, `w3` with `"shout": true`), THEN 2 payoff+twist beats (`b11`..`b12`).
   - `b1` can open with ANY punchy hook (direct action, rule, or shock — do NOT always repeat "In this town").
   - Each normal beat is 7-10 punchy English words (total video 35-42 seconds).
   - Write ONLY visual events our 3D engine can actually show: holding `phone`, `purse`, `cash`, `bloxy_cola`, `backpack`, `pan`, `hammer`, `clipboard`; losing an arm/leg; shrinking/growing; collapsing; running; or vanishing!
   - Final beat ends with a chilling/funny twist (`"But last night..."`).
2. `cast`: 4-5 custom characters tailored to THIS story's roles (don't reuse the same generic cast every video — invent distinct roles, outfits, hair, and accessories!).
   - Use presets from: {sorted(VALID_PRESETS)} OR custom overrides with `"extends"`, `"hair": {{"style": "messyFringe"|"spikyAnime"|"ponytail"|"curly"|"bob"|"buzz", "color": "ginger"|"black"|"blonde"|"brown"|"blue"|"pink"}}`, `"top": {{"style": "hoodie"|"jacket"|"uniform"|"plaid"|"tshirt", "color": "green"|"red"|"blue"|"navy"|"orange"|"purple"}}`, `"bottom": {{"style": "jeans"|"pants"|"skirt", "color": "denim"|"navy"|"black"}}`, `"accessories": []`.
   - You can also include `"hero_reveal"` (same as hero + `"accessories": ["crown"]`) for the climax payoff!
3. `scenes`: 6-7 scenes covering ALL beats from `b1` through the last beat:
   - Scene 1 starts at `"b1"` in the best matching location (`street`, `classroom`, `shop`, `bedroom`, `living_room`, `kitchen`, `hallway`, `playground`, `school_exterior`, `house`, `crossroads`, or `town_overview` if aerial hook truly fits).
   - ONLY set the story in those 12 real built-in places (NEVER write "police station", "jail", or "mall" in narration since those sets do not exist!).
   - Each scene has:
     - `"id"`: short unique slug
     - `"start_beat"`: beat id where this scene begins (e.g. `"b1"`, `"b3"`, `"b5"`, `"b7"`, `"b9"`, `"b11"`, `"b12"`)
     - `"location"`: valid location id
     - `"isNight"`: boolean (true only if night/dark)
     - `"boardText"`: optional array of up to 4 short uppercase strings (only when location is `classroom`)
     - `"sfx"`: list of 1-2 SFX names from {sorted(VALID_SFX)}
     - `"actors"`: list of 1-3 actors `{{"id": "...", "x": -2.5, "z": 0.0, "anim": "walk"|"idle"|"point"|"wave"|"celebrate"|"panting"|"knocked", "expr": "smile"|"laugh"|"shocked"|"panic"|"angry"|"cool"|"deadpan", "prop": "none"|"phone"|"purse"|"cash"|"clipboard"|"bloxy_cola"|"backpack"|"halo_gold"|"halo_red"|"pan"|"hammer", "walk_to_x": optional}}`
4. `youtube`: `{{"title": "Catchy 5-8 word title + emoji #Shorts", "description": "2-3 sentence hook + #Roblox #Shorts", "tags": ["roblox", "roblox story", "3d animation", "shorts"]}}`

Return ONLY valid JSON with keys: `title`, `beats`, `cast`, `scenes`, `youtube`."""
    res = _call_llm_json(prompt, temperature=0.85, max_tokens=4500)
    if isinstance(res, list) and res and isinstance(res[0], dict):
        res = res[0]
    if not isinstance(res, dict):
        raise ValueError(f"Expected dict from story LLM, got {type(res).__name__}")
    return res


def _normalize_cast_dict(raw_cast):
    """Accept cast as either a dict {id: spec} or a list [{id: ..., ...} / str]."""
    if isinstance(raw_cast, dict):
        return raw_cast
    out = {}
    if isinstance(raw_cast, list):
        for idx, item in enumerate(raw_cast):
            if isinstance(item, str):
                out[item] = item
            elif isinstance(item, dict):
                cid = item.get("id") or item.get("name") or f"char_{idx}"
                out[cid] = item
    return out


def direct_story_beats(spec):
    """AI Film Director pass: direct every beat's camera, focus actor, props, and physical state."""
    beats = spec.get("beats") or []
    scenes = spec.get("scenes") or []
    cast_ids = list(_normalize_cast_dict(spec.get("cast")).keys())
    prompt = f"""You are an AI Film Director for a 3D Roblox Short.
Given the story beats, cast, and scenes below, direct EVERY beat so the 3D visuals and camera match the spoken words 100%.

CAST: {json.dumps(cast_ids)}
BEATS: {json.dumps(beats, ensure_ascii=False)}
SCENES: {json.dumps(scenes, ensure_ascii=False)}

For EACH beat id in BEATS, output a JSON object inside `"beat_directions"` keyed by beat id:
{{
  "beat_directions": {{
    "b1": {{
      "camera": "wide" | "medium" | "close_up",
      "focus_actor": "<actor_id in that scene>",
      "actors": {{
        "<actor_id>": {{
          "anim": "idle"|"walk"|"sprint"|"jump"|"wave"|"point"|"dance"|"celebrate"|"panting"|"knocked",
          "expr": "smile"|"laugh"|"shocked"|"panic"|"angry"|"cool"|"deadpan",
          "prop": "none"|"phone"|"purse"|"cash"|"clipboard"|"bloxy_cola"|"backpack"|"halo_gold"|"halo_red"|"pan"|"hammer",
          "hide_parts": ["rightArm"|"leftArm"|"rightLeg"|"leftLeg"|"head"],
          "scale": 1.0,
          "vanish": false
        }}
      }}
    }}
  }}
}}
RULES:
- If the line mentions a phone/mobile/texting -> give that actor `"prop": "phone"`.
- If the line mentions a purse/bag/wallet -> `"prop": "purse"`.
- If the line mentions money/cash/rich/paying -> `"prop": "cash"`.
- If the line mentions shrinking/tiny -> `"scale": 0.55`; growing/giant -> `"scale": 1.55`.
- If the line mentions losing a limb -> put it in `"hide_parts"` (persists in later beats if still lost).
- If the line mentions vanishing / turning to dust -> `"vanish": true`.
- Use `"close_up"` on emotional/shock/shout beats (`w1`, `w2`, `w3`) and `"medium"` or `"wide"` on movement/dialogue beats.
Return ONLY valid JSON with `"beat_directions"`."""
    try:
        res = _call_llm_json(prompt, temperature=0.4, max_tokens=4500)
        bd = res.get("beat_directions") if isinstance(res, dict) else None
        return bd if isinstance(bd, dict) else {}
    except Exception as exc:
        print(f"Director pass skipped (using smart fallback): {exc}", flush=True)
        return {}


def compile_story_py(spec, dst_path, director_plan=None):
    """Compile validated LLM JSON into a rule-clean `stories/daily.py`."""
    director_plan = director_plan or {}
    raw_title = re.sub(r"[^A-Za-z0-9 !?'\-]", "", str(spec.get("title") or "THE TOWN RULE")).strip()[:48] or "THE TOWN RULE"

    # 1. Beats (accept dict with text/line/narration/sentence OR plain string)
    raw_beats = spec.get("beats") or []
    beats = []
    b_idx = 1
    w_idx = 1
    for b in raw_beats:
        if isinstance(b, str):
            txt = b.strip()
            shout_flag = False
        elif isinstance(b, dict):
            txt = ""
            for k in ("text", "line", "narration", "sentence", "script", "dialogue"):
                if str(b.get(k) or "").strip():
                    txt = str(b[k]).strip()
                    break
            shout_flag = bool(b.get("shout"))
        else:
            continue
        if not txt or re.fullmatch(r"[bw]\d+", txt, re.I):
            continue
        is_shout = shout_flag or (len(txt.split()) == 1 and txt.endswith("!"))
        if not is_shout and len(txt.split()) < 3:
            continue
        if is_shout:
            bid = f"w{w_idx}"
            w_idx += 1
            beats.append({"id": bid, "text": txt.upper(), "voice": "am_michael", "shout": True, "pause": 0.14})
        else:
            bid = f"b{b_idx}"
            b_idx += 1
            beats.append({"id": bid, "text": txt, "pause": 0.08})

    total_words = sum(len(b["text"].split()) for b in beats)
    if len(beats) < 8 or total_words < 60:
        raise ValueError(f"Story too short ({len(beats)} beats, {total_words} words) - retrying")
    beats[-1]["pause"] = 0.28

    beat_ids = [b["id"] for b in beats]
    shout_ids = [b["id"] for b in beats if b.get("shout")]

    # 2. Cast
    raw_cast = _normalize_cast_dict(spec.get("cast"))
    cast = {}
    for cid, cval in raw_cast.items():
        safe_id = re.sub(r"[^a-z0-9_]", "_", str(cid).lower()).strip("_") or "hero"
        if isinstance(cval, str) and cval in VALID_PRESETS:
            cast[safe_id] = cval
        elif isinstance(cval, dict):
            entry = {}
            if cval.get("extends") in VALID_PRESETS:
                entry["extends"] = cval["extends"]
            else:
                entry["extends"] = "kid_boy"
            if isinstance(cval.get("skin"), str) and cval["skin"].strip():
                entry["skin"] = cval["skin"].strip()
            if isinstance(cval.get("hair"), dict) and cval["hair"].get("style") in VALID_HAIR_STYLES:
                h_out = {"style": cval["hair"]["style"]}
                for hk in ("color", "highlight", "ombre"):
                    if isinstance(cval["hair"].get(hk), str) and cval["hair"][hk].strip():
                        h_out[hk] = cval["hair"][hk].strip()
                entry["hair"] = h_out
            if isinstance(cval.get("top"), dict) and cval["top"].get("style") in VALID_TOP_STYLES:
                t_out = {
                    "style": cval["top"]["style"],
                    "color": str(cval["top"].get("color") or "blue"),
                }
                if isinstance(cval["top"].get("secondary"), str) and cval["top"]["secondary"].strip():
                    t_out["secondary"] = cval["top"]["secondary"].strip()
                if cval["top"].get("sleeves") in VALID_SLEEVE_LENGTHS:
                    t_out["sleeves"] = cval["top"]["sleeves"]
                entry["top"] = t_out
            if isinstance(cval.get("bottom"), dict) and cval["bottom"].get("style") in VALID_BOTTOM_STYLES:
                b_out = {
                    "style": cval["bottom"]["style"],
                    "color": str(cval["bottom"].get("color") or "denim"),
                }
                if isinstance(cval["bottom"].get("legs"), str) and cval["bottom"]["legs"].strip():
                    b_out["legs"] = cval["bottom"]["legs"].strip()
                entry["bottom"] = b_out
            if isinstance(cval.get("shoes"), dict):
                sh_out = {"color": str(cval["shoes"].get("color") or "white")}
                if cval["shoes"].get("style") in VALID_SHOE_STYLES:
                    sh_out["style"] = cval["shoes"]["style"]
                if isinstance(cval["shoes"].get("sole"), str) and cval["shoes"]["sole"].strip():
                    sh_out["sole"] = cval["shoes"]["sole"].strip()
                entry["shoes"] = sh_out
            if isinstance(cval.get("accessories"), list):
                acc_clean = []
                for acc in cval["accessories"]:
                    if isinstance(acc, str) and acc in VALID_ACCESSORIES:
                        acc_clean.append(acc)
                    elif isinstance(acc, dict) and acc.get("type") in VALID_ACCESSORIES:
                        a_obj = {"type": acc["type"]}
                        if isinstance(acc.get("color"), str) and acc["color"].strip():
                            a_obj["color"] = acc["color"].strip()
                        if isinstance(acc.get("secondary"), str) and acc["secondary"].strip():
                            a_obj["secondary"] = acc["secondary"].strip()
                        acc_clean.append(a_obj)
                entry["accessories"] = acc_clean
            if cval.get("facialHair") in VALID_FACIAL_HAIR:
                entry["facialHair"] = cval["facialHair"]
            if isinstance(cval.get("freckles"), bool):
                entry["freckles"] = cval["freckles"]
            if isinstance(cval.get("blush"), bool):
                entry["blush"] = cval["blush"]
            if cval.get("scale") is not None:
                try:
                    entry["scale"] = max(0.4, min(1.8, float(cval["scale"])))
                except Exception:
                    pass
            cast[safe_id] = entry
    if "hero" not in cast:
        cast["hero"] = {"extends": "kid_boy", "hair": {"style": "messyFringe", "color": "ginger"}}
    cast_keys = list(cast.keys())

    # 3. Scenes
    raw_scenes = spec.get("scenes") if isinstance(spec.get("scenes"), list) else []
    scenes_clean = []
    used_starts = set()
    for si, sc in enumerate(raw_scenes):
        if not isinstance(sc, dict):
            continue
        sb = sc.get("start_beat")
        if sb not in beat_ids or sb in used_starts:
            continue
        used_starts.add(sb)
        loc = sc.get("location") if sc.get("location") in VALID_LOCATIONS else "street"
        if si == 0 and loc == "town_overview" and sc.get("actors"):
            loc = "street"
        # Location-safe X bounds (avoid classroom desks at x=+-5.5 & street traffic pole at x>=4)
        if loc == "classroom":
            x_min, x_max, max_actors = -2.6, 2.6, 2
        elif loc in ("street", "crossroads"):
            x_min, x_max, max_actors = -7.0, 0.5, 2
        else:
            x_min, x_max, max_actors = -6.0, 6.0, 3

        def _cast_scale(cid):
            e = cast.get(cid)
            try:
                return float(e.get("scale", 1.0)) if isinstance(e, dict) else 1.0
            except Exception:
                return 1.0

        def _min_gap(a_id, b_id):
            return max(5.0, 4.5 * (_cast_scale(a_id) + _cast_scale(b_id)) / 2.0 + 0.5)

        actors_clean = []
        raw_walk_targets = {}
        for ai, ac in enumerate((sc.get("actors") or [])[:max_actors]):
            if not isinstance(ac, dict):
                continue
            aid = re.sub(r"[^a-z0-9_]", "_", str(ac.get("id") or cast_keys[0]).lower()).strip("_")
            if aid not in cast:
                aid = cast_keys[ai % len(cast_keys)]
            if any(x["id"] == aid for x in actors_clean):
                continue
            if loc == "classroom" and max_actors == 2:
                x = -2.5 if len(actors_clean) == 0 else 2.5
            elif loc in ("street", "crossroads") and max_actors == 2:
                x = -6.2 if len(actors_clean) == 0 else -0.8
            else:
                try:
                    x = float(ac.get("x", -5.0 + len(actors_clean) * 5.0))
                except Exception:
                    x = -5.0 + len(actors_clean) * 5.0
                x = max(x_min, min(x_max, x))
            try:
                z = max(-1.5, min(2.5, float(ac.get("z", 0.0))))
            except Exception:
                z = 0.0
            anim = ac.get("anim") if ac.get("anim") in VALID_ANIMS else "idle"
            expr = ac.get("expr") if ac.get("expr") in VALID_EXPRS else "smile"
            prop = ac.get("prop") if ac.get("prop") in VALID_PROPS else None
            if prop == "none":
                prop = None
            if ac.get("walk_to_x") is not None:
                try:
                    raw_walk_targets[aid] = max(x_min, min(x_max, float(ac["walk_to_x"])))
                except Exception:
                    pass
            actors_clean.append({
                "id": aid,
                "x": round(x, 2),
                "z": round(z, 2),
                "anim": anim,
                "expr": expr,
                "prop": prop,
                "walk_to_x": None,
            })

        # Guaranteed collision-free left-to-right spacing pass (fixes 3-actor bounce-back to 0.00 apart
        # and accounts for character scale > 1.0)
        if len(actors_clean) >= 2:
            order = sorted(range(len(actors_clean)), key=lambda idx: (actors_clean[idx]["x"], idx))
            xs = [actors_clean[order[0]]["x"]]
            for k in range(1, len(order)):
                prev_id = actors_clean[order[k - 1]]["id"]
                cur_id = actors_clean[order[k]]["id"]
                gap = _min_gap(prev_id, cur_id)
                xs.append(max(actors_clean[order[k]]["x"], xs[-1] + gap))
            span = xs[-1] - xs[0]
            avail = x_max - x_min
            if span <= avail:
                # Shift minimally to stay within [x_min, x_max]
                if xs[0] < x_min:
                    shift = x_min - xs[0]
                    xs = [v + shift for v in xs]
                if xs[-1] > x_max:
                    shift = xs[-1] - x_max
                    xs = [v - shift for v in xs]
                # If shifting left still clipped left bound, center symmetrically
                if xs[0] < x_min:
                    center = 0.5 * (x_min + x_max)
                    mid = 0.5 * (xs[0] + xs[-1])
                    xs = [v + (center - mid) for v in xs]
            else:
                # Characters are too wide/scaled for location bounds; center symmetrically to prevent overlap
                center = 0.5 * (x_min + x_max)
                mid = 0.5 * (xs[0] + xs[-1])
                xs = [v + (center - mid) for v in xs]
            for pos_idx, orig_idx in enumerate(order):
                actors_clean[orig_idx]["x"] = round(xs[pos_idx], 2)

        # Validate walk_to_x only if the entire horizontal walk interval stays >= min_gap from all others
        for i_a, ac_a in enumerate(actors_clean):
            aid = ac_a["id"]
            if aid not in raw_walk_targets:
                continue
            wx = raw_walk_targets[aid]
            lo_a, hi_a = min(ac_a["x"], wx), max(ac_a["x"], wx)
            safe = True
            for i_b, ac_b in enumerate(actors_clean):
                if i_a == i_b:
                    continue
                bx = ac_b["x"]
                b_wx = ac_b["walk_to_x"] if ac_b["walk_to_x"] is not None else bx
                lo_b, hi_b = min(bx, b_wx), max(bx, b_wx)
                gap_need = _min_gap(aid, ac_b["id"])
                if hi_a + gap_need > lo_b and hi_b + gap_need > lo_a:
                    safe = False
                    break
            if safe:
                ac_a["walk_to_x"] = round(wx, 2)
        sfx_list = [s for s in (sc.get("sfx") or []) if s in VALID_SFX][:2]
        board_text = None
        if loc == "classroom" and isinstance(sc.get("boardText"), list):
            board_text = [str(ln)[:22].upper() for ln in sc["boardText"][:4] if str(ln).strip()]
        scenes_clean.append({
            "id": re.sub(r"[^a-z0-9_]", "_", str(sc.get("id") or f"sc{si}").lower()).strip("_") or f"sc{si}",
            "start_beat": sb,
            "location": loc,
            "isNight": bool(sc.get("isNight", False)),
            "boardText": board_text,
            "actors": [] if loc == "town_overview" else actors_clean,
            "sfx": sfx_list,
        })

    # Ensure scene 0 starts at b1 and scenes are sorted in beat order
    beat_pos = {bid: idx for idx, bid in enumerate(beat_ids)}
    scenes_clean.sort(key=lambda s: beat_pos[s["start_beat"]])
    if not scenes_clean or scenes_clean[0]["start_beat"] != beat_ids[0]:
        scenes_clean.insert(0, {
            "id": "hook",
            "start_beat": beat_ids[0],
            "location": "town_overview",
            "isNight": False,
            "boardText": None,
            "actors": [],
            "sfx": ["whoosh", "sparkle"],
        })
    if len(scenes_clean) < 2 and len(beat_ids) >= 3:
        scenes_clean.append({
            "id": "main_street",
            "start_beat": beat_ids[2],
            "location": "street",
            "isNight": False,
            "boardText": None,
            "actors": [{"id": cast_keys[0], "x": 0.0, "z": 0.0, "anim": "point", "expr": "shocked", "prop": None}],
            "sfx": ["pop"],
        })

    # 3b. Helper: infer beat-exact visual changes from Director pass + spoken narration
    def _infer_beat_reactions(sc_beats, actors):
        """Map each beat in a scene to actor state overrides (hide_parts, vanish, anim, expr, prop, scale)."""
        events_by_actor = {ac["id"]: [] for ac in actors}
        extra_sfx = []
        if not actors:
            return events_by_actor, extra_sfx

        def _target_actor_idx(txt_l):
            for idx_a, ac_a in enumerate(actors):
                aid_words = ac_a["id"].replace("_", " ").split()
                if any(w in txt_l for w in aid_words if len(w) >= 3):
                    return idx_a
            if len(actors) >= 2 and any(w in txt_l for w in ("he ", "his ", "she ", "her ", "bully", "rival", "friend", "teacher", "principal", "mayor", "man ", "kid ")):
                for idx_a, ac_a in enumerate(actors):
                    if ac_a["id"] != "hero":
                        return idx_a
            return 0

        acc_hide = {ac["id"]: [] for ac in actors}
        vanished = {ac["id"]: False for ac in actors}

        for b_obj in sc_beats:
            bid = b_obj["id"]
            txt_l = f" {b_obj['text'].lower()} "
            d_beat = director_plan.get(bid) if isinstance(director_plan.get(bid), dict) else {}
            d_actors = d_beat.get("actors") if isinstance(d_beat.get("actors"), dict) else {}

            t_idx = _target_actor_idx(txt_l)
            primary_aid = actors[t_idx]["id"]

            for ac_cur in actors:
                aid = ac_cur["id"]
                da = d_actors.get(aid) if isinstance(d_actors.get(aid), dict) else {}
                is_primary = (aid == primary_aid)

                new_hide = list(acc_hide[aid])
                if isinstance(da.get("hide_parts"), list):
                    for hp in da["hide_parts"]:
                        if hp in ("leftArm", "rightArm", "leftLeg", "rightLeg", "head") and hp not in new_hide:
                            new_hide.append(hp)

                is_vanish = vanished[aid] or bool(da.get("vanish"))
                anim_ov = da.get("anim") if da.get("anim") in VALID_ANIMS else None
                expr_ov = da.get("expr") if da.get("expr") in VALID_EXPRS else None
                prop_ov = da.get("prop") if da.get("prop") in VALID_PROPS else None
                if prop_ov == "none":
                    prop_ov = None
                scale_ov = None
                if da.get("scale") is not None:
                    try:
                        scale_ov = max(0.35, min(2.0, float(da["scale"])))
                    except Exception:
                        pass

                if is_primary:
                    lose_words = ("lose", "lost", "vanish", "vanished", "disappear", "disappeared", "missing", "gone", "took", "steal", "stole", "snap", "snapped", "erased")
                    has_lose = any(w in txt_l for w in lose_words)

                    if any(w in txt_l for w in ("turned to dust", "turns to dust", "vanished completely", "disappeared completely", "poof")):
                        is_vanish = True
                        extra_sfx.append((bid, "pop_down"))
                    else:
                        if has_lose and any(w in txt_l for w in ("arm", "arms", "hand", "hands")):
                            part = "leftArm" if "left" in txt_l else "rightArm"
                            if part not in new_hide:
                                new_hide.append(part)
                            anim_ov = anim_ov or "panting"
                            expr_ov = expr_ov or "panic"
                            extra_sfx.append((bid, "pop_down"))
                        if has_lose and any(w in txt_l for w in ("leg", "legs", "foot", "feet")):
                            part = "leftLeg" if "left" in txt_l else "rightLeg"
                            if part not in new_hide:
                                new_hide.append(part)
                            anim_ov = anim_ov or "knocked"
                            expr_ov = expr_ov or "panic"
                            extra_sfx.append((bid, "thud"))
                        if has_lose and "head" in txt_l:
                            if "head" not in new_hide:
                                new_hide.append("head")
                            anim_ov = anim_ov or "panting"
                            expr_ov = expr_ov or "panic"
                            extra_sfx.append((bid, "pop_down"))

                    if prop_ov is None:
                        if any(w in txt_l for w in ("phone", "mobile", "screen", "texted", "calling")):
                            prop_ov = "phone"
                        elif any(w in txt_l for w in ("purse", "handbag", "wallet", "bag")):
                            prop_ov = "purse"
                        elif any(w in txt_l for w in ("cash", "money", "dollar", "paid", "rich")):
                            prop_ov = "cash"
                        elif any(w in txt_l for w in ("soda", "cola", "drink")):
                            prop_ov = "bloxy_cola"

                    if scale_ov is None:
                        if any(w in txt_l for w in ("shrank", "shrink", "tiny", "miniature")):
                            scale_ov = 0.55
                        elif any(w in txt_l for w in ("giant", "huge", "enormous", "grew")):
                            scale_ov = 1.55

                    if not is_vanish and anim_ov is None:
                        if any(w in txt_l for w in ("collapse", "collapsed", "fell", "fall ", "faint", "fainted", "knocked", "crushed", "crush")):
                            anim_ov, expr_ov = "knocked", expr_ov or "panic"
                        elif any(w in txt_l for w in ("sprint", "sprinted", "ran ", "run ", "running", "chase", "chased", "fled")):
                            anim_ov, expr_ov = "sprint", expr_ov or "panic"
                        elif any(w in txt_l for w in ("celebrate", "won", "win", "mansion", "survived", "saved")):
                            anim_ov, expr_ov = "celebrate", expr_ov or "cool"
                        elif any(w in txt_l for w in ("laugh", "laughed", "giggle")):
                            anim_ov, expr_ov = "idle", expr_ov or "laugh"
                        elif any(w in txt_l for w in ("scream", "screamed", "horror", "terrified", "panic", "gasp")):
                            anim_ov, expr_ov = "panting", expr_ov or "shocked"
                        elif any(w in txt_l for w in ("point", "pointed", "lie", "lied", "warn", "accuse")):
                            anim_ov, expr_ov = "point", expr_ov or "angry"

                acc_hide[aid] = new_hide
                vanished[aid] = is_vanish

                if is_vanish or new_hide or anim_ov or expr_ov or prop_ov or scale_ov is not None:
                    events_by_actor[aid].append({
                        "bid": bid,
                        "vanish": is_vanish,
                        "hide_parts": list(new_hide),
                        "anim": anim_ov,
                        "expr": expr_ov,
                        "prop": prop_ov,
                        "scale": scale_ov,
                    })

        return events_by_actor, extra_sfx

    # 4. Build SFX list aligned to scenes + climax shouts + twist
    sfx_events = [("b1", "whoosh")]
    for sc in scenes_clean[1:]:
        sb = sc["start_beat"]
        for k_s, sname in enumerate(sc["sfx"]):
            t_ref = sb if k_s == 0 else f"{sb}+0.8"
            sfx_events.append((t_ref, sname))

    # Collect per-scene beat ranges & beat-exact SFX
    scene_beat_slices = []
    for i, sc in enumerate(scenes_clean):
        s_idx = beat_pos[sc["start_beat"]]
        e_idx = beat_pos[scenes_clean[i + 1]["start_beat"]] if i + 1 < len(scenes_clean) else len(beats)
        sc_beats = beats[s_idx:e_idx]
        ev_map, extra_sfx = _infer_beat_reactions(sc_beats, sc["actors"])
        scene_beat_slices.append((sc_beats, ev_map))
        sfx_events.extend(extra_sfx)
    if shout_ids:
        first_sh = shout_ids[0]
        last_sh = shout_ids[-1]
        sfx_events.append((f"{first_sh}-1.2", "riser", {"dur": 1.2}))
        for sh_id in shout_ids[:-1]:
            sfx_events.append((sh_id, "impact"))
        sfx_events.append((last_sh, "reveal"))
    sfx_events.append((f"{beat_ids[-1]}+0.8", "twist"))

    dropouts = []
    if shout_ids:
        dropouts = [(f"{shout_ids[0]}-1.0", f"{shout_ids[-1]}.end")]

    # 5. Write deterministic Python story file
    lines = [
        '"""Auto-generated daily Roblox Short for roblox-remotion."""',
        "from shorts.scene import HALF, OFF, close_up, cover, face, hold, kf, medium, shot, split_shots, wide  # noqa: F401",
        "",
        f"TITLE = {raw_title!r}",
        f"BEATS = {repr(beats)}",
        f"MUSIC = {repr({'file': 'music/fallen-down.mp3', 'under_voice': 0.022, 'gaps': 0.05, 'dropouts': dropouts})}",
        f"SFX = {repr(sfx_events)}",
        f"CAST = {repr(cast)}",
        "",
        "def scenes(T):",
        "    out = []",
    ]
    for i, sc in enumerate(scenes_clean):
        sb = sc["start_beat"]
        a_expr = "0" if i == 0 else f"T.B[{sb!r}] - 1"
        if i + 1 < len(scenes_clean):
            nb = scenes_clean[i + 1]["start_beat"]
            b_expr = f"T.B[{nb!r}] - 1"
        else:
            b_expr = "T.END"

        lines.append(f"    s{i}_a, s{i}_b = {a_expr}, {b_expr}")
        if sc["location"] == "town_overview":
            lines.append(f"    s{i}_cams = cover(s{i}_a, s{i}_b, [lambda x, y: shot(x, y, [-10, 62, 74], [-2, 48, 58], [8, 0, -6], [6, 2, -8], 55)], target_sec=2.4)")
            lines.append("    s%d_chars = {}" % i)
        else:
            actors = sc["actors"]
            _sc_beats, ev_map = scene_beat_slices[i]
            lines.append(f"    s{i}_chars = {{}}")
            lines.append(f"    s{i}_mid = s{i}_a + max(10, (s{i}_b - s{i}_a) // 2)")
            for ai_c, ac in enumerate(actors):
                aid = ac["id"]
                pos = [ac["x"], 0.0, ac["z"]]
                prop_arg = f", {ac['prop']!r}" if ac["prop"] else ""
                other_pos = [actors[1 - ai_c]["x"], 0.0, actors[1 - ai_c]["z"]] if len(actors) >= 2 else [0.0, 0.0, 2.0]
                ry_face = f"face({pos!r}, {other_pos!r}) * 0.35" if len(actors) >= 2 else "0.0"
                actor_evs = ev_map.get(aid, [])

                if actor_evs:
                    # Build beat-exact keyframes so visual changes happen at the exact spoken beat
                    kf_parts = [f"kf(s{i}_a, {pos!r}, {ry_face}, {ac['anim']!r}, {ac['expr']!r}{prop_arg})"]
                    last_pos = pos
                    last_ry = ry_face
                    last_anim = ac["anim"]
                    last_expr = ac["expr"]
                    last_prop = ac["prop"]
                    last_hide = []
                    last_scale = None
                    for ev in actor_evs:
                        b_expr = f"max(s{i}_a + 2, min(s{i}_b - 1, T.B[{ev['bid']!r}]))"
                        vanish_pos = [pos[0], -80.0, pos[2]]
                        just_vanished = ev["vanish"] and last_pos != "OFF"
                        if just_vanished:
                            # Hold visible position until 1 frame before vanish so x never drifts toward partner
                            pre_hide_kw = f", hide_parts={last_hide!r}" if last_hide else ""
                            pre_prop_kw = f", prop={last_prop!r}" if last_prop else ""
                            pre_scale_kw = f", scale={last_scale!r}" if last_scale is not None else ""
                            kf_parts.append(
                                f"kf({b_expr} - 1, {last_pos!r}, {last_ry}, {last_anim!r}, {last_expr!r}{pre_prop_kw}{pre_hide_kw}{pre_scale_kw})"
                            )
                        cur_pos = repr(vanish_pos) if (ev["vanish"] or last_pos == "OFF") else repr(last_pos)
                        cur_anim = ev["anim"] or last_anim
                        cur_expr = ev["expr"] or last_expr
                        cur_prop = ev["prop"] if ev.get("prop") is not None else last_prop
                        cur_hide = ev["hide_parts"]
                        cur_scale = ev["scale"] if ev.get("scale") is not None else last_scale
                        hide_kw = f", hide_parts={cur_hide!r}" if cur_hide else ""
                        prop_kw = f", prop={cur_prop!r}" if cur_prop else ""
                        scale_kw = f", scale={cur_scale!r}" if cur_scale is not None else ""
                        kf_parts.append(
                            f"kf({b_expr}, {cur_pos}, {last_ry}, {cur_anim!r}, {cur_expr!r}{prop_kw}{hide_kw}{scale_kw})"
                        )
                        last_anim, last_expr, last_prop, last_hide, last_scale = cur_anim, cur_expr, cur_prop, cur_hide, cur_scale
                        if ev["vanish"]:
                            last_pos = "OFF"
                    end_pos_expr = repr([pos[0], -80.0, pos[2]]) if last_pos == "OFF" else repr(last_pos)
                    hide_kw_end = f", hide_parts={last_hide!r}" if last_hide else ""
                    prop_kw_end = f", prop={last_prop!r}" if last_prop else ""
                    scale_kw_end = f", scale={last_scale!r}" if last_scale is not None else ""
                    kf_parts.append(
                        f"kf(s{i}_b, {end_pos_expr}, {last_ry}, {last_anim!r}, {last_expr!r}{prop_kw_end}{hide_kw_end}{scale_kw_end})"
                    )
                    lines.append(f"    s{i}_chars[{aid!r}] = [" + ", ".join(kf_parts) + "]")
                elif ac.get("walk_to_x") is not None and abs(ac["walk_to_x"] - ac["x"]) >= 0.8:
                    end_pos = [ac["walk_to_x"], 0.0, ac["z"]]
                    ry_walk = "HALF" if ac["walk_to_x"] > ac["x"] else "-HALF"
                    ry_end = f"face({end_pos!r}, {other_pos!r}) * 0.45"
                    lines.append(
                        f"    s{i}_chars[{aid!r}] = ["
                        f"kf(s{i}_a, {pos!r}, {ry_walk}, 'walk', {ac['expr']!r}{prop_arg}), "
                        f"kf(s{i}_mid, {end_pos!r}, {ry_walk}, 'walk', {ac['expr']!r}{prop_arg}), "
                        f"kf(s{i}_mid + 4, {end_pos!r}, {ry_end}, {ac['anim']!r}, {ac['expr']!r}{prop_arg}), "
                        f"kf(s{i}_b, {end_pos!r}, {ry_end}, {ac['anim']!r}, {ac['expr']!r}{prop_arg})]"
                    )
                elif len(actors) >= 2 and ai_c == 0 and ac["anim"] in ("walk", "sprint", "idle"):
                    # Subtle dynamic step-in toward partner + reaction switch at midpoint
                    step_z = round(min(2.2, ac["z"] + 1.2), 2)
                    end_pos = [ac["x"], 0.0, step_z]
                    ry_end = f"face({end_pos!r}, {other_pos!r}) * 0.35"
                    react_expr = "shocked" if ac["expr"] == "smile" else ac["expr"]
                    lines.append(
                        f"    s{i}_chars[{aid!r}] = ["
                        f"kf(s{i}_a, {pos!r}, 0.0, 'walk', {ac['expr']!r}{prop_arg}), "
                        f"kf(s{i}_mid, {end_pos!r}, {ry_end}, 'point', {react_expr!r}{prop_arg}), "
                        f"kf(s{i}_b, {end_pos!r}, {ry_end}, 'point', {react_expr!r}{prop_arg})]"
                    )
                else:
                    lines.append(f"    s{i}_chars[{aid!r}] = hold(s{i}_a, s{i}_b, {pos!r}, {ry_face}, {ac['anim']!r}, {ac['expr']!r}{prop_arg})")
            if len(actors) >= 2:
                actor_pos_map = {a_c["id"]: [a_c["x"], 0.0, a_c["z"]] for a_c in actors}
                p0 = [actors[0]["x"], 0.0, actors[0]["z"]]
                p1 = [actors[1]["x"], 0.0, actors[1]["z"]]
                mid_x = round(0.5 * (p0[0] + p1[0]), 2)
                dir_cam_fns = []
                for b_c in _sc_beats:
                    db_c = director_plan.get(b_c["id"]) if isinstance(director_plan.get(b_c["id"]), dict) else {}
                    cam_kind = db_c.get("camera")
                    fa_pos = actor_pos_map.get(db_c.get("focus_actor"), p0)
                    if cam_kind == "close_up":
                        dir_cam_fns.append(f"lambda x, y: close_up(x, y, {fa_pos!r})")
                    elif cam_kind == "medium":
                        dir_cam_fns.append(f"lambda x, y: medium(x, y, {fa_pos!r})")
                    elif cam_kind == "wide":
                        dir_cam_fns.append(f"lambda x, y: wide(x, y, ({mid_x}, 0, 0), dist=20.0, fov=58)")
                if not dir_cam_fns:
                    dir_cam_fns = [
                        f"lambda x, y: wide(x, y, ({mid_x}, 0, 0), dist=20.0, fov=58)",
                        f"lambda x, y: close_up(x, y, {p0!r})",
                        f"lambda x, y: medium(x, y, {p1!r})",
                        f"lambda x, y: close_up(x, y, {p1!r})",
                    ]
                lines.append(
                    f"    s{i}_cams = cover(s{i}_a, s{i}_b, [{', '.join(dir_cam_fns)}], target_sec=2.1)"
                )
            elif len(actors) == 1:
                p0 = [actors[0]["x"], 0.0, actors[0]["z"]]
                lines.append(
                    f"    s{i}_cams = cover(s{i}_a, s{i}_b, ["
                    f"lambda x, y: medium(x, y, {p0!r}), "
                    f"lambda x, y: close_up(x, y, {p0!r})"
                    f"], target_sec=2.2)"
                )
            else:
                lines.append(f"    s{i}_cams = cover(s{i}_a, s{i}_b, [lambda x, y: wide(x, y, (0, 0, 0))], target_sec=2.3)")

        sc_dict = {
            "id": sc["id"],
            "location": sc["location"],
            "startFrame": f"__S{i}_A__",
            "endFrame": f"__S{i}_B__",
            "cameraShots": f"__S{i}_CAMS__",
            "characters": f"__S{i}_CHARS__",
        }
        if sc["isNight"]:
            sc_dict["isNight"] = True
        if sc["boardText"]:
            sc_dict["boardText"] = sc["boardText"]
        dumped = repr(sc_dict)
        dumped = (
            dumped.replace(f"'__S{i}_A__'", f"s{i}_a")
            .replace(f"'__S{i}_B__'", f"s{i}_b")
            .replace(f"'__S{i}_CAMS__'", f"s{i}_cams")
            .replace(f"'__S{i}_CHARS__'", f"s{i}_chars")
        )
        lines.append(f"    out.append({dumped})")

    lines.append("    return out")
    with open(dst_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    print(f"Compiled rule-clean story -> {dst_path} ({len(beats)} beats, {len(scenes_clean)} scenes)", flush=True)


def build_thumbnail_from_still(still_path, title_text, out_jpg):
    from PIL import Image, ImageDraw, ImageFont
    im = Image.open(still_path).convert("RGB").resize((1080, 1920), Image.LANCZOS)
    draw = ImageDraw.Draw(im)
    # Dark gradient band at bottom for bold clean title text
    overlay = Image.new("RGBA", (1080, 420), (0, 0, 0, 165))
    im_rgba = im.convert("RGBA")
    im_rgba.paste(overlay, (0, 1460), overlay)
    im = im_rgba.convert("RGB")
    draw = ImageDraw.Draw(im)
    font = None
    for fp in (
        os.path.join(BASE_DIR, "bloxtown_maker", "assets", "fonts", "Montserrat-900.ttf"),
        os.path.join(BASE_DIR, "bloxtown_maker", "assets", "fonts", "Montserrat-800.ttf"),
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ):
        if os.path.exists(fp):
            font = ImageFont.truetype(fp, 74)
            break
    if font is None:
        font = ImageFont.load_default()
    words = str(title_text).upper().split()
    line1 = " ".join(words[:3])
    line2 = " ".join(words[3:6])
    for idx_l, ln in enumerate((line1, line2)):
        if not ln:
            continue
        y = 1520 + idx_l * 92
        draw.text((540, y), ln, font=font, fill=(250, 204, 21) if idx_l == 1 else (255, 255, 255),
                  anchor="mm", stroke_width=8, stroke_fill=(0, 0, 0))
    im.save(out_jpg, quality=92)
    return out_jpg


def run_cmd(cmd, cwd):
    print(f">> {' '.join(cmd)}", flush=True)
    res = subprocess.run(cmd, cwd=cwd)
    if res.returncode != 0:
        raise RuntimeError(f"Command failed ({res.returncode}): {' '.join(cmd)}")


def ensure_kokoro_models():
    """Auto-download Kokoro v1.0 ONNX & voices (~337 MB, cached in CI) if not present."""
    mdir = os.path.join(REMOTION_DIR, "models")
    os.makedirs(mdir, exist_ok=True)
    files = {
        "kokoro-v1.0.onnx": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx",
        "voices-v1.0.bin": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin",
    }
    for fname, url in files.items():
        dst = os.path.join(mdir, fname)
        if os.path.exists(dst) and os.path.getsize(dst) > 100000:
            continue
        print(f"Downloading {fname}...", flush=True)
        tmp = dst + ".part"
        urllib.request.urlretrieve(url, tmp)
        os.replace(tmp, dst)


def main():
    parser = argparse.ArgumentParser(description="BlockyWeird Remotion+Three.js Daily Short Pipeline")
    parser.add_argument("--gl", default=os.environ.get("REMOTION_GL", "swangle"))
    parser.add_argument("--no-upload", action="store_true")
    args = parser.parse_args()

    print("=== BlockyWeird Remotion+Three.js Shorts Pipeline ===", flush=True)
    if os.environ.get("CLIENT_SECRETS_JSON"):
        with open(os.path.join(BASE_DIR, "client_secrets.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["CLIENT_SECRETS_JSON"])
    if os.environ.get("TOKEN_JSON"):
        with open(os.path.join(BASE_DIR, "token.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["TOKEN_JSON"])
    ensure_kokoro_models()
    used_topics = load_json(USED_PATH, [])
    ideas_queue = load_json(IDEAS_PATH, [])
    learnings_data = load_json(LEARNINGS_PATH, {"videos": [], "winning_patterns": []})

    used_norms = {frozenset(_norm_topic(t)) for t in used_topics if _norm_topic(t)}
    for lv in (learnings_data.get("videos") or []):
        if isinstance(lv, dict) and lv.get("title") and _norm_topic(lv["title"]):
            used_norms.add(frozenset(_norm_topic(lv["title"])))
    unused_ideas = [
        it for it in ideas_queue
        if isinstance(it, dict) and not it.get("used") and not _is_topic_used(it.get("title", ""), used_norms)
    ]
    selected_idea = random.choice(unused_ideas[:min(4, len(unused_ideas))]) if unused_ideas else None
    if selected_idea:
        print(f"Using researched viral idea: {selected_idea.get('title')}", flush=True)

    try:
        story_py = os.path.join(REMOTION_DIR, "stories", "daily.py")
        spec = None
        for attempt in range(1, 4):
            try:
                spec = generate_story_spec(selected_idea, used_topics)
                if not isinstance(spec, dict) or not spec.get("beats") or not spec.get("scenes"):
                    keys_info = list(spec.keys()) if isinstance(spec, dict) else type(spec).__name__
                    raise ValueError(f"Missing beats/scenes in LLM JSON: {keys_info}")
                director_plan = direct_story_beats(spec)
                compile_story_py(spec, story_py, director_plan=director_plan)
                break
            except Exception as exc:
                print(f"Story generation attempt {attempt} failed: {exc}", flush=True)
                if attempt == 3:
                    raise
                time.sleep(3)

        py_bin = sys.executable
        run_cmd([
            py_bin, "scripts/make_short.py", "stories/daily.py",
            "--render", "--gl", args.gl, "--scale", "0.5", "--concurrency", "2", "--timeout", "120000",
        ], cwd=REMOTION_DIR)

        final_mp4 = os.path.join(REMOTION_DIR, "out", "daily.mp4")
        if not os.path.exists(final_mp4):
            raise RuntimeError(f"Rendered MP4 missing: {final_mp4}")

        yt_meta = spec.get("youtube") or {}
        title = str(yt_meta.get("title") or spec.get("title") or "In This Town... #Shorts")[:95]
        if "#shorts" not in title.lower():
            title = f"{title[:87]} #Shorts"
        desc = str(yt_meta.get("description") or "Watch until the final twist! #roblox #shorts")
        tags = yt_meta.get("tags") or ["roblox", "roblox story", "3d animation", "shorts"]

        thumb_jpg = None
        raw_still = os.path.join(REMOTION_DIR, "out", "daily_frame.png")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "5.0", "-i", final_mp4, "-vframes", "1", raw_still], check=False)
        if os.path.exists(raw_still):
            thumb_jpg = build_thumbnail_from_still(raw_still, spec.get("title") or title, os.path.join(REMOTION_DIR, "out", "daily_thumb.jpg"))

        if not args.no_upload:
            from upload_youtube import upload_video
            now_utc = datetime.now(timezone.utc)
            slots = [
                now_utc.replace(hour=19, minute=0, second=0, microsecond=0),  # 12:00 AM PKT (UTC+5)
                now_utc.replace(hour=23, minute=0, second=0, microsecond=0),  # 4:00 AM PKT (UTC+5)
            ]
            cand = sorted(slots + [s + timedelta(days=1) for s in slots])
            min_pub = now_utc + timedelta(minutes=25)
            chosen_pub = next((s for s in cand if s >= min_pub), now_utc + timedelta(hours=1))
            publish_at = chosen_pub.strftime("%Y-%m-%dT%H:%M:%SZ")
            print(f"Uploading {final_mp4} (publishAt={publish_at})...", flush=True)
            video_id = upload_video(
                final_mp4,
                title=title,
                description=desc,
                tags=tags,
                publish_at=publish_at,
                thumbnail_path=thumb_jpg,
            )
            used_topics.append(title)
            save_json(USED_PATH, used_topics)
            if selected_idea and isinstance(selected_idea, dict):
                selected_idea["used"] = True
                save_json(IDEAS_PATH, ideas_queue)
            notify_ntfy("BlockyWeird Remotion Short Uploaded", f"{title}\nhttps://youtu.be/{video_id}")
        print("=== REMOTION PIPELINE DONE ===", flush=True)
    except Exception as exc:
        notify_ntfy("BlockyWeird Remotion FAILED", str(exc)[:300], priority="high")
        raise


if __name__ == "__main__":
    main()
