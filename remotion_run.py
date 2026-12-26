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


def _extract_json_block(text):
    text = text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        text = text[start:end + 1]
    return json.loads(text)


def _call_llm_json(prompt, temperature=0.8, max_tokens=4200):
    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    groq_key = os.environ.get("GROQ_API_KEY", "").strip()

    if gemini_key:
        for model in ("gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"):
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={gemini_key}"
            payload = json.dumps({
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {
                    "temperature": temperature,
                    "maxOutputTokens": max_tokens,
                    "responseMimeType": "application/json",
                },
            }).encode("utf-8")
            req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"})
            try:
                with urllib.request.urlopen(req, timeout=90) as resp:
                    data = json.loads(resp.read().decode("utf-8"))
                txt = data["candidates"][0]["content"]["parts"][0]["text"]
                print(f"LLM JSON via Gemini: {model}", flush=True)
                return _extract_json_block(txt)
            except Exception as exc:
                print(f"Gemini {model} notice: {exc}", flush=True)
                time.sleep(1.5)

    if groq_key:
        for g_model in ("llama-3.3-70b-versatile", "qwen/qwen3-32b"):
            payload = json.dumps({
                "model": g_model,
                "messages": [
                    {"role": "system", "content": "Return ONLY valid JSON matching the exact schema."},
                    {"role": "user", "content": prompt},
                ],
                "temperature": temperature,
                "max_tokens": max_tokens,
                "response_format": {"type": "json_object"},
            }).encode("utf-8")
            req = urllib.request.Request(
                "https://api.groq.com/openai/v1/chat/completions",
                data=payload,
                headers={"Content-Type": "application/json", "Authorization": f"Bearer {groq_key}"},
            )
            try:
                with urllib.request.urlopen(req, timeout=90) as resp:
                    data = json.loads(resp.read().decode("utf-8"))
                txt = data["choices"][0]["message"]["content"]
                print(f"LLM JSON via Groq: {g_model}", flush=True)
                return _extract_json_block(txt)
            except Exception as exc:
                print(f"Groq {g_model} notice: {exc}", flush=True)

    raise RuntimeError("All LLM providers failed (missing or rate-limited GEMINI_API_KEY / GROQ_API_KEY)")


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
1. `beats`: MUST have 11-12 normal story beats (`b1`..`b11`), THEN 3 single-word SHOUT beats (`w1`, `w2`, `w3` with `"shout": true`), THEN 2-3 payoff+twist beats (`b12`..`b14`).
   - `b1` MUST start with `"In this town, "` or `"In this world, "` followed by ONE absurd visual rule!
   - Each normal beat is 8-14 punchy English words.
   - Climax shouts `w1`, `w2`, `w3` are ONE uppercase word each with `!`, e.g. `"ZERO!"`, `"IS!"`, `"KING!"`.
   - Final beat ends with a chilling/funny twist (`"But last night..."`).
2. `cast`: 4-5 memorable characters (`hero`, `bully`, `cop`, `teacher`, `mom`, `principal`, etc.).
   - Use ONLY presets from: {sorted(VALID_PRESETS)} OR custom overrides with `"extends"`, `"hair": {{"style": "messyFringe"|"spikyAnime"|"ponytail"|"curly"|"bob"|"buzz", "color": "ginger"|"black"|"blonde"|"brown"|"blue"|"pink"}}`, `"top": {{"style": "hoodie"|"jacket"|"uniform"|"plaid"|"tshirt", "color": "green"|"red"|"blue"|"navy"|"orange"|"purple"}}`, `"bottom": {{"style": "jeans"|"pants"|"skirt", "color": "denim"|"navy"|"black"}}`, `"accessories": []`.
   - You can also include `"hero_reveal"` (same as hero + `"accessories": ["crown"]`) for the climax payoff!
3. `scenes`: 6-7 scenes covering ALL beats from `b1` through the last beat:
   - Scene 1 MUST start at `"b1"` with `"location": "town_overview"` and `"actors": []` (aerial hook).
   - Pick varied locations from: `street`, `crossroads`, `school_exterior`, `house`, `shop`, `playground`, `classroom`, `hallway`, `living_room`, `kitchen`, `bedroom`.
   - Each scene has:
     - `"id"`: short unique slug
     - `"start_beat"`: beat id where this scene begins (e.g. `"b1"`, `"b3"`, `"b5"`, `"b7"`, `"b9"`, `"b11"`, `"b12"`)
     - `"location"`: valid location id
     - `"isNight"`: boolean (true only if night/dark)
     - `"boardText"`: optional array of up to 4 short uppercase strings (only when location is `classroom`)
     - `"sfx"`: list of 1-2 SFX names from {sorted(VALID_SFX)}
     - `"actors"`: list of 1-3 actors `{{"id": "hero", "x": -2.5, "z": 0.0, "face_center": true, "anim": "walk"|"idle"|"point"|"wave"|"celebrate"|"panting"|"knocked", "expr": "smile"|"laugh"|"shocked"|"panic"|"angry"|"cool"|"deadpan", "prop": "none"|"clipboard"|"bloxy_cola"|"backpack"|"halo_gold"|"halo_red"|"pan"|"hammer", "walk_to_x": optional}}`
4. `youtube`: `{{"title": "Catchy 5-8 word title + emoji #Shorts", "description": "2-3 sentence hook + #Roblox #Shorts", "tags": ["roblox", "roblox story", "3d animation", "shorts"]}}`

Return ONLY valid JSON with keys: `title`, `beats`, `cast`, `scenes`, `youtube`."""
    return _call_llm_json(prompt, temperature=0.82, max_tokens=4500)


def compile_story_py(spec, dst_path):
    """Compile validated LLM JSON into a rule-clean `stories/daily.py`."""
    raw_title = re.sub(r"[^A-Za-z0-9 !?'\-]", "", str(spec.get("title") or "THE TOWN RULE")).strip()[:48] or "THE TOWN RULE"

    # 1. Beats
    raw_beats = spec.get("beats") or []
    beats = []
    b_idx = 1
    w_idx = 1
    for b in raw_beats:
        if not isinstance(b, dict) or not str(b.get("text") or "").strip():
            continue
        txt = str(b["text"]).strip()
        is_shout = bool(b.get("shout")) or (len(txt.split()) == 1 and txt.endswith("!"))
        if is_shout:
            bid = f"w{w_idx}"
            w_idx += 1
            beats.append({"id": bid, "text": txt.upper(), "voice": "am_michael", "shout": True, "pause": 0.14})
        else:
            bid = f"b{b_idx}"
            b_idx += 1
            beats.append({"id": bid, "text": txt, "pause": 0.08})

    if not beats:
        raise ValueError("No beats generated")
    if not beats[0]["text"].lower().startswith(("in this town", "in this world")):
        beats[0]["text"] = "In this town, " + beats[0]["text"][0].lower() + beats[0]["text"][1:]
    beats[-1]["pause"] = 0.28

    beat_ids = [b["id"] for b in beats]
    shout_ids = [b["id"] for b in beats if b.get("shout")]

    # 2. Cast
    raw_cast = spec.get("cast") if isinstance(spec.get("cast"), dict) else {}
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
            for k in ("skin", "hair", "top", "bottom", "shoes", "accessories", "facialHair", "freckles", "blush", "scale"):
                if k in cval and cval[k] is not None:
                    entry[k] = cval[k]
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
        if si == 0:
            loc = "town_overview"
        actors_clean = []
        used_xs = []
        for ai, ac in enumerate((sc.get("actors") or [])[:3]):
            if not isinstance(ac, dict):
                continue
            aid = re.sub(r"[^a-z0-9_]", "_", str(ac.get("id") or cast_keys[0]).lower()).strip("_")
            if aid not in cast:
                aid = cast_keys[ai % len(cast_keys)]
            if any(x["id"] == aid for x in actors_clean):
                continue
            try:
                x = float(ac.get("x", -4.8 + ai * 4.8))
            except Exception:
                x = -4.8 + ai * 4.8
            x = max(-6.5, min(6.5, x))
            # Enforce >= 5.0 studs separation
            for ux in used_xs:
                if abs(x - ux) < 5.0:
                    x = ux + 5.0 if ux + 5.0 <= 7.5 else ux - 5.0
            used_xs.append(round(x, 2))
            try:
                z = max(-2.5, min(3.5, float(ac.get("z", 0.0))))
            except Exception:
                z = 0.0
            anim = ac.get("anim") if ac.get("anim") in VALID_ANIMS else "idle"
            expr = ac.get("expr") if ac.get("expr") in VALID_EXPRS else "smile"
            prop = ac.get("prop") if ac.get("prop") in VALID_PROPS else None
            if prop == "none":
                prop = None
            actors_clean.append({
                "id": aid,
                "x": round(x, 2),
                "z": round(z, 2),
                "anim": anim,
                "expr": expr,
                "prop": prop,
            })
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

    # 4. Build SFX list aligned to scenes + climax shouts + twist
    sfx_events = [("b1", "whoosh")]
    for sc in scenes_clean[1:]:
        sb = sc["start_beat"]
        for k_s, sname in enumerate(sc["sfx"]):
            t_ref = sb if k_s == 0 else f"{sb}+0.8"
            sfx_events.append((t_ref, sname))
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
        f"BEATS = {json.dumps(beats, indent=4, ensure_ascii=False)}",
        f"MUSIC = {json.dumps({'file': 'music/fallen-down.mp3', 'under_voice': 0.022, 'gaps': 0.05, 'dropouts': dropouts}, indent=4)}",
        f"SFX = {repr(sfx_events)}",
        f"CAST = {json.dumps(cast, indent=4, ensure_ascii=False)}",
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
            lines.append(f"    s{i}_chars = {{}}")
            for ac in actors:
                aid = ac["id"]
                pos = [ac["x"], 0.0, ac["z"]]
                prop_arg = f", {ac['prop']!r}" if ac["prop"] else ""
                lines.append(f"    s{i}_chars[{aid!r}] = hold(s{i}_a, s{i}_b, {pos!r}, 0.0, {ac['anim']!r}, {ac['expr']!r}{prop_arg})")
            if len(actors) >= 2:
                p0 = [actors[0]["x"], 0.0, actors[0]["z"]]
                p1 = [actors[1]["x"], 0.0, actors[1]["z"]]
                mid_x = round(0.5 * (p0[0] + p1[0]), 2)
                lines.append(
                    f"    s{i}_cams = cover(s{i}_a, s{i}_b, ["
                    f"lambda x, y: wide(x, y, ({mid_x}, 0, 0), dist=20.0, fov=58), "
                    f"lambda x, y: close_up(x, y, {p0!r}), "
                    f"lambda x, y: medium(x, y, {p1!r}), "
                    f"lambda x, y: close_up(x, y, {p1!r})"
                    f"], target_sec=2.2)"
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
        dumped = json.dumps(sc_dict, ensure_ascii=False)
        dumped = (
            dumped.replace(f'"__S{i}_A__"', f"s{i}_a")
            .replace(f'"__S{i}_B__"', f"s{i}_b")
            .replace(f'"__S{i}_CAMS__"', f"s{i}_cams")
            .replace(f'"__S{i}_CHARS__"', f"s{i}_chars")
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
        spec = None
        for attempt in range(1, 4):
            try:
                spec = generate_story_spec(selected_idea, used_topics)
                if spec.get("beats") and spec.get("scenes"):
                    break
            except Exception as exc:
                print(f"Story generation attempt {attempt} failed: {exc}", flush=True)
                if attempt == 3:
                    raise
                time.sleep(3)

        story_py = os.path.join(REMOTION_DIR, "stories", "daily.py")
        compile_story_py(spec, story_py)

        py_bin = sys.executable
        run_cmd([py_bin, "scripts/make_short.py", "stories/daily.py", "--stills", "--frames", "45,350,650", "--gl", args.gl], cwd=REMOTION_DIR)
        run_cmd([py_bin, "scripts/make_short.py", "stories/daily.py", "--skip-tts", "--render", "--gl", args.gl], cwd=REMOTION_DIR)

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
        stills = sorted(glob.glob(os.path.join(REMOTION_DIR, "out", "preview", "daily", "*.png")))
        if stills:
            thumb_jpg = build_thumbnail_from_still(stills[-1], spec.get("title") or title, os.path.join(REMOTION_DIR, "out", "daily_thumb.jpg"))

        if not args.no_upload:
            from upload_youtube import upload_video
            now_utc = datetime.now(timezone.utc)
            slots = [
                now_utc.replace(hour=19, minute=0, second=0, microsecond=0),
                now_utc.replace(hour=21, minute=15, second=0, microsecond=0),
                now_utc.replace(hour=23, minute=20, second=0, microsecond=0),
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
