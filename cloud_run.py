import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone

import soundfile as sf
from kokoro_onnx import Kokoro

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ENGINE_DIR = os.path.join(BASE_DIR, "engine")
USED_PATH = os.path.join(BASE_DIR, "used_topics.json")
PROJECTS_DIR = os.path.join(BASE_DIR, "projects")
NTFY_TOPIC = "blockyweird-ammar-alerts"


def load_json(path, default=None):
    if not os.path.exists(path):
        return default
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def save_json(path, data):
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


def generate_story_and_seo(used_topics):
    api_key = os.environ.get("GEMINI_API_KEY", "")
    if not api_key:
        raise RuntimeError("Missing GEMINI_API_KEY env var")

    used_list = "\n".join(f"- {t}" for t in used_topics[-50:])
    prompt = f"""You are directing a cinematic, viral 45-55 second vertical 9:16 blocky 3D comedy Short for the US YouTube channel "BlockyWeird".

ALREADY USED TOPICS (DO NOT REPEAT OR CLOSELY COPY THESE):
{used_list}

MANDATORY 9-BEAT FILM FORMULA (20-24 crisp shots, 6-8 words per shot = 135-165 total words):
1. RULE HOOK (Shots 1-2): State the absurd town rule in ONE punchy sentence + immediate reaction ("In this town, when you *clap...* day instantly turns to *night.*" / "Every light dies. People freeze."). Use `walk` + `push` + `punch` + `mood` flip + `crane-up`.
2. THE EXPLOIT (Shots 3-4): One character spots a loophole ("One lazy kid smiled. He found the ultimate *loophole.*"). Medium shot, `bulb` + `sparkle` FX, `smirk` + `point` up.
3. RULE OF THREE (Shots 5-12, 8 shots across 3 DIFFERENT sets): 3 fast escalating mini-scenes in `classroom` (`setOpts: {{"board": "POP TEST"}}`), `clinic`, and `office` or `living_room`. Each scene has 2-3 crisp shots (setup + trigger + reaction, e.g. `"Hard pop quiz?" / "He claps *once.*" / "Instant darkness. Class dismissed!"`). Use `stamp` or `sign` + `punch` + `mood` flip!
4. THE TURN (Shots 13-14): "But he forgot *one* huge problem. Nobody could sleep." Close shot, `shock` face, `shake` + `punch`.
5. CHAOS (Shots 15-16): The side effect spreads town-wide! Use `plaza` or `street` with `extras: {{"walkers": 8}}` or `crowd`, animals (`rooster`/`dog`/`cat`), `establishing` high angle or `whip`.
6. AUTHORITY REACTS (Shots 17-18): `plaza` with `setOpts: {{"stage": true}}`, `mayor` at `podium` holding `gavel`, `angle: "low"`, `slam` action + `shake` + `sign` ("NO ...").
7. TENSION (Shot 19): Everyone obeys and suffers ("Nobody moved a muscle. They held it for *days.*"). `crowd` with `strain` + `tremble`, `move: "track-right"`.
8. TRIGGER (Shot 20): The most mundane thing breaks the ban ("Then a tiny alarm rang. One kid panicked."). Slow `push` + `shake`.
9. PAYOFF + CALLBACK BUTTON (Shots 21-22): Rule fires at maximum scale (`crowd` + `establishing`), ending with a dry, deadpan callback line to an earlier character/setting + `glint` or `crash` zoom.

WRITING & PACING RULES (CRITICAL — DO NOT VIOLATE):
- Deadpan, punchy, visual storytelling. ZERO boring filler.
- Generate **20 to 24 shots**. Each shot MUST have **3 to 5 caption chunks** in `"lines"` (1-3 words per chunk, totaling **6 to 9 words per shot**).
- Total spoken words across ALL shots MUST be **135 to 165 words** (so the video is 45-55 seconds long — NEVER under 120 words!).
- Wrap the punch word in `*...*` (about 1 highlight per shot).
- Visual richness: Put `extras` (`walkers` or `crowd`) in plaza/street shots. Sync `do` and `fx` to exact words using `"at": "<word>"`. Vary `camera` (`shot`, `angle`, `from`, `move`).

STRICT VISUAL-TO-NARRATION MATCHING (CRITICAL):
- What you SAY = what we SEE on screen! Never write about any object, transformation, or action that this 3D engine cannot visibly show:
  1. ONLY PICK 100% VISUALLY RENDERABLE RULES:
     - ALLOWED rules: day/night/sunset flips (`mood`), growing/shrinking (`scale` like 0.35 or 2.2), forced physical actions (`dance`, `jump`, `spin`, `fall`, `faint`, `yawn`, `clap`, `tremble`, `run`), color tinting (`tint`), or spawning/holding exact `Props` (`pizza`, `phone`, `money`, `car`, `rooster`, `dog`, `cat`, `alarm`, `cake`, `gavel`, `balloon`).
     - FORBIDDEN rules: NEVER pick "turn into an animal", "swap bodies/clothes", "read minds", "car keys", or any object/magic NOT in the exact `Props`/`Actions` list below! If the voice says it, the viewer MUST literally see it happen in that shot.
  2. MATCH THE SET: School/test -> `classroom` (with `setOpts: {{"board": "..."}}`); Doctor/dentist -> `clinic`; Work/boss -> `office`; Home/TV -> `living_room`; Bed/alarm -> `bedroom`; Animals/barn -> `farm`; Street/car -> `street`; Town/mayor -> `plaza`.
  3. MATCH THE OBJECT: Only mention objects/animals from `Props` below (`phone, pizza, gavel, alarm, laptop, car, rooster, dog, cat, cake, money, trophy, mic, cup, book, ball, balloon, box`, etc.) and put them in `hold` or `props` in that shot!
  4. MATCH THE ACTION & FACE: If the line says someone yawns/claps/runs/falls/panics/slams/laughs/cries/shrinks/grows, that actor MUST have that exact `do` action (or `scale`) and matching `expr` (`shock`, `angry`, `happy`, `scared`, `strain`, `smirk`).
  5. EXACT WORD TIMING: Every `"at"` value in `do` and `fx` MUST be an exact word/phrase from that shot's `"lines"` (e.g. if line is `"*Clap.*"`, use `"at": "Clap."`) so the animation hits on the exact spoken word!

ENGINE RULES (USE ONLY THESE EXACT NAMES):
- Sets & spots:
  - plaza: center, front, left, right, fountain, bench, podium (with setOpts {{"stage": true}}), far
  - street: sidewalk, center, road, left, right, door, crosswalk
  - living_room: sofa, sofa2, center, tv, window, door
  - bedroom: bed, bedside, center, window, door
  - classroom: desk1..desk6, teacher, board, center (setOpts {{"board": "TEXT"}})
  - office: desk1..desk6, center, cooler, window
  - farm: barn, field, center, post, fence
  - clinic: chair, doctor, center, door
- Cast presets: kid, girl, boy, dad, mom, grandma, grandpa, teacher, mayor, boss, worker, chef, doctor, dentist, cop, farmer, gamer, noob, king, robot, villain
- Expressions: smile, grin, happy, laugh, smirk, surprised, shock, scared, sad, cry, angry, furious, sleepy, yawn, strain, sus, love, nervous, blank, evil, cool, dizzy, cringe, talk
- Actions: walk, run, sneak, clap, wave, point, cheer, jump, dance, bow, slam, facepalm, shrug, think, salute, flex, yawn, tremble, shake, scared, cry, laugh, nod, headshake, look, talk, fall, faint, spin, panic, type, eat
  - Also supports animated scale in `do`: {{"scale": 0.4, "at": "word", "dur": 0.35}}
- Props: bulb, phone, book, paper, cup, pizza, trophy, money, gavel, mic, balloon, cake, alarm, laptop, sign, box, ball, car, chicken, rooster, dog, cat
- Camera: on, shot (close/medium/full/wide/establishing), angle (eye/low/high/worm), from (front/front-left/front-right), move (push/pull/track-right/orbit-left/crane-up), whip, crash
- FX: punch, shake, mood (day/sunset/night), bulb, sparkle, glint, stamp ({{"stamp": {{"text": "CLOSED"}}, "at": "..."}}), sign ({{"sign": {{"text": "NO\\nRULE"}}, "at": "..."}}), sfx (pop/boing/alert/riser/impact)

Return ONLY valid JSON (no markdown fences) with this exact structure:
{{
  "topic": "In this town, ...",
  "slug": "short-kebab-slug",
  "youtube": {{
    "title": "Catchy US Shorts Title Under 70 Chars #Shorts",
    "description": "2-line engaging description with #Shorts #BlockyWeird #WeirdRules #3DAnimation #FunnyShorts",
    "tags": ["BlockyWeird", "weird rules", "in this town", "3d animation", "funny shorts", "youtube shorts"]
  }},
  "story": {{
    "title": "...",
    "logline": "...",
    "fps": 15,
    "width": 540,
    "height": 960,
    "lead": 0.1,
    "tail": 0.6,
    "style": {{
      "caption": {{"size": 50, "y": 0.725, "anim": "pop", "color": "#ffffff", "highlight": "#ffdc1f", "stroke": 9}},
      "captions": true, "clapBursts": true, "saturate": 1.18, "contrast": 1.06, "vignette": 0.42
    }},
    "cast": {{
      "hero": {{"preset": "kid", "shirt": "#2b8cff", "hat": "cap", "hatColor": "#e8352e"}},
      "teacher": {{"preset": "teacher"}},
      "mayor": {{"preset": "mayor", "hold": "gavel"}}
    }},
    "shots": [
      {{
        "set": "plaza",
        "mood": "day",
        "lines": ["In this town,", "when you", "*clap...*"],
        "cast": {{
          "hero": {{"spot": "front", "face": "front", "expr": "smile", "do": [{{"do": "clap", "at": "clap...", "dur": 0.5}}]}}
        }},
        "extras": {{"walkers": 6}},
        "camera": {{"on": "hero", "shot": "full", "move": "push"}},
        "fx": [{{"punch": 0.18, "at": "clap..."}}, {{"shake": 0.08, "at": "clap...+0.05"}}]
      }}
    ]
  }}
}}
Do NOT use "camera": {{"on": "crowd"}} unless "extras": {{"crowd": ...}} is in that shot."""

    models = ["gemini-flash-latest", "gemini-3.1-flash-lite"]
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
            with urllib.request.urlopen(req, timeout=90) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            raw = data["candidates"][0]["content"]["parts"][0]["text"]
            raw = re.sub(r"^```json\s*|\s*```$", "", raw.strip())
            parsed = json.loads(raw)
            print(f"Generated story using model: {m}")
            return parsed
        except Exception as e:
            print(f"Model {m} failed: {e}")
            last_err = e
    raise last_err


def sanitize_story(story):
    if not isinstance(story, dict):
        raise ValueError("Story must be a JSON object")
    shots = story.get("shots")
    if not isinstance(shots, list) or len(shots) < 8:
        raise ValueError("Story must have at least 8 shots")
    valid_moves = {"push", "pull", "track-right", "track-left", "orbit-left", "orbit-right", "crane-up", "crane-down", "none"}
    total_words = 0
    for sh in shots:
        if not isinstance(sh, dict) or not sh.get("set"):
            raise ValueError("Each shot must have a valid 'set'")
        lines = sh.get("lines")
        if not isinstance(lines, list) or not any(isinstance(x, str) and x.strip() for x in lines):
            raise ValueError("Each shot must have non-empty string 'lines'")
        total_words += sum(len(x.split()) for x in lines if isinstance(x, str))
        if not isinstance(sh.get("fx"), list):
            sh["fx"] = [sh["fx"]] if isinstance(sh.get("fx"), dict) else []
        if "props" in sh and not isinstance(sh["props"], list):
            sh["props"] = [sh["props"]] if isinstance(sh["props"], dict) else []
        cast = sh.get("cast")
        first_actor = next(iter(cast.keys()), None) if isinstance(cast, dict) and cast else None
        if isinstance(cast, dict):
            for actor in cast.values():
                if isinstance(actor, dict) and "do" in actor and not isinstance(actor["do"], list):
                    actor["do"] = [actor["do"]] if isinstance(actor["do"], dict) else []

        # Auto-fix common camera quirks
        cam = sh.get("camera")
        if isinstance(cam, dict):
            on = cam.get("on")
            has_crowd = isinstance(sh.get("extras"), dict) and "crowd" in sh["extras"]
            if on and (not isinstance(cast, dict) or on not in cast) and not (on == "crowd" and has_crowd):
                if first_actor:
                    cam["on"] = first_actor
                else:
                    cam.pop("on", None)
            mv = cam.get("move")
            if mv and mv not in valid_moves:
                cam.pop("move", None)
                if mv == "shake":
                    sh["fx"].append({"shake": 0.12, "at": "start"})

        # Auto-fix bulb/sparkle/glint targets in fx (handles true, 1, dict, or missing actor)
        cleaned_fx = []
        lines_joined = " ".join(x for x in lines if isinstance(x, str)).lower()
        for fx_item in sh["fx"]:
            if not isinstance(fx_item, dict):
                continue
            drop = False
            for key in ("bulb", "sparkle", "glint"):
                if key in fx_item:
                    val = fx_item[key]
                    if not isinstance(val, str) or (not isinstance(cast, dict) or val not in cast):
                        if first_actor:
                            fx_item[key] = first_actor
                        else:
                            drop = True
            if drop:
                continue
            at_val = fx_item.get("at")
            if isinstance(at_val, str) and not at_val.startswith("#") and at_val not in ("start", "mid", "end"):
                base_ref = re.split(r"[+-]\d", at_val, maxsplit=1)[0].strip().lower()
                if base_ref and base_ref not in lines_joined:
                    fx_item["at"] = "start"
            cleaned_fx.append(fx_item)
        sh["fx"] = cleaned_fx

        # Auto-fix bad 'at' time refs in actor 'do' lists
        if isinstance(cast, dict):
            for actor in cast.values():
                if isinstance(actor, dict) and isinstance(actor.get("do"), list):
                    for d in actor["do"]:
                        if isinstance(d, dict):
                            at_val = d.get("at")
                            if isinstance(at_val, str) and not at_val.startswith("#") and at_val not in ("start", "mid", "end"):
                                base_ref = re.split(r"[+-]\d", at_val, maxsplit=1)[0].strip().lower()
                                if base_ref and base_ref not in lines_joined:
                                    d["at"] = 0

    if total_words < 95:
        raise ValueError(f"Story too short ({total_words} words across {len(shots)} shots, need >= 95 for 45-58s)")
    return story


def run_cmd(cmd, retries=1, delay=5):
    for attempt in range(1, retries + 1):
        print(">>", " ".join(cmd))
        res = subprocess.run(cmd)
        if res.returncode == 0:
            return
        if attempt < retries:
            print(f"Command failed ({res.returncode}), retrying in {delay}s ({attempt}/{retries})...")
            time.sleep(delay)
        else:
            raise RuntimeError(f"Command failed ({res.returncode}): {' '.join(cmd)}")


def main():
    # Materialize YouTube secrets from GitHub Secrets env vars
    if os.environ.get("CLIENT_SECRETS_JSON"):
        with open(os.path.join(BASE_DIR, "client_secrets.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["CLIENT_SECRETS_JSON"])
    if os.environ.get("TOKEN_JSON"):
        with open(os.path.join(BASE_DIR, "token.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["TOKEN_JSON"])

    used_topics = load_json(USED_PATH, [])
    bs_py = os.path.join(ENGINE_DIR, "scripts", "bs.py")
    render_mjs = os.path.join(ENGINE_DIR, "scripts", "render.mjs")
    try:
        gen = None
        proj_dir = None
        for attempt in range(1, 6):
            try:
                gen = generate_story_and_seo(used_topics)
                gen["story"] = sanitize_story(gen["story"])
                if not gen.get("topic") or not isinstance(gen.get("youtube"), dict):
                    raise ValueError("Missing topic or youtube metadata")

                slug = re.sub(r"[^a-z0-9-]+", "-", gen.get("slug", "short").lower()).strip("-") or "short"
                date_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
                proj_dir = os.path.join(PROJECTS_DIR, f"{date_str}_{slug}")
                if os.path.exists(proj_dir):
                    shutil.rmtree(proj_dir, ignore_errors=True)
                os.makedirs(proj_dir, exist_ok=True)

                run_cmd([sys.executable, bs_py, "init", proj_dir])
                save_json(os.path.join(proj_dir, "story.json"), gen["story"])
                chk = subprocess.run(["node", render_mjs, "check", proj_dir], capture_output=True, text=True)
                print(chk.stdout)
                if chk.stderr:
                    print(chk.stderr)
                if chk.returncode != 0:
                    raise RuntimeError(f"render.mjs check failed ({chk.returncode})")
                if "WARNINGS:" in chk.stdout:
                    raise RuntimeError("render.mjs check reported warnings (mismatched timing/asset)")
                break
            except Exception as exc:
                print(f"Story/Check attempt {attempt} failed: {exc}")
                if attempt == 5:
                    raise
                time.sleep(5)

        topic = gen["topic"]
        run_cmd([sys.executable, bs_py, "script", proj_dir])

        vo_txt = os.path.join(proj_dir, "build", "vo_script.txt")
        vo_wav = os.path.join(proj_dir, "audio", "vo.wav")
        vo_mp3 = os.path.join(proj_dir, "audio", "vo.mp3")
        with open(vo_txt, "r", encoding="utf-8") as f:
            text = f.read().strip()
        kokoro = Kokoro("/tmp/kokoro/kokoro-v1.0.int8.onnx", "/tmp/kokoro/voices-v1.0.bin")
        samples, sr = kokoro.create(text, voice="am_adam", speed=1.0, lang="en-us")
        sf.write(vo_wav, samples, sr)
        run_cmd(["ffmpeg", "-y", "-i", vo_wav, "-b:a", "192k", vo_mp3], retries=2)

        run_cmd([sys.executable, bs_py, "align", proj_dir], retries=2)
        run_cmd(["node", render_mjs, "frames", proj_dir, "--fps", "15"], retries=3, delay=5)
        run_cmd([sys.executable, bs_py, "mix", proj_dir], retries=2)
        final_mp4 = os.path.join(proj_dir, "out", "final.mp4")
        run_cmd([sys.executable, bs_py, "encode", proj_dir, "--out", final_mp4], retries=2)

        from upload_youtube import upload_video

        now_utc = datetime.now(timezone.utc)
        pub_dt = now_utc.replace(hour=23, minute=0, second=0, microsecond=0)
        if pub_dt <= now_utc + timedelta(minutes=15):
            pub_dt += timedelta(days=1)
        publish_at = pub_dt.strftime("%Y-%m-%dT%H:%M:%SZ")

        yt = gen["youtube"]
        title = yt.get("title") or f"{topic[:55]} #Shorts"
        desc = yt.get("description") or "#Shorts #BlockyWeird #3DAnimation #FunnyShorts"
        tags = yt.get("tags") or ["BlockyWeird", "shorts", "3d animation", "funny shorts"]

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
                print(f"YouTube upload attempt {up_attempt} failed: {exc}")
                if up_attempt == 3:
                    raise
                time.sleep(10 * up_attempt)

        used_topics.append(topic)
        save_json(USED_PATH, used_topics)
        notify_phone("BlockyWeird Cloud Uploaded!", f"{title}\nhttps://youtube.com/shorts/{vid_id}")
    except Exception as e:
        notify_phone("BlockyWeird Cloud Error", str(e))
        raise


if __name__ == "__main__":
    main()
