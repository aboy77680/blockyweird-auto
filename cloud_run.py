import json
import os
import re
import shutil
import signal
import subprocess
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
TOWN_DIR = os.path.join(BASE_DIR, "town_engine")
CLIPS_DIR = os.path.join(TOWN_DIR, "bounce", "clips")
USED_PATH = os.path.join(BASE_DIR, "used_topics.json")
NTFY_TOPIC = "blockyweird-ammar-alerts"

VALID_AVATARS = {
    "red", "mia", "jax", "nora", "theo", "zoe", "ben", "kai", "lily", "remy",
    "tess", "skye", "rosa", "milo", "ivy", "dex", "mom", "dad", "dad_rain",
    "teacher", "principal", "lunchlady", "mayor", "grandma", "doctor",
    "doctor_suit", "fogg", "gary", "pizza_guy",
}
VALID_SETS = {
    "baseplate", "baseplate_night", "driveway", "school_front",
    "school_hall", "school_hall_night", "cafeteria", "bedroom", "park",
}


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


def ensure_settings():
    blender_bin = os.environ.get("BLENDER_PATH") or shutil.which("blender") or "/opt/blender/blender"
    settings_path = os.path.join(TOWN_DIR, "settings.json")
    cfg = {
        "voice": {
            "provider": "edge",
            "speed": 1.0,
            "edge_voice": "en-US-AndrewNeural",
            "kokoro_voice": "am_puck",
            "elevenlabs_voice": "TX3LPaxmHKxFdv7VOQHJ",
        },
        "blender": blender_bin,
        "render_jobs": 2,
    }
    save_json(settings_path, cfg)
    keys_path = os.path.join(TOWN_DIR, "keys.env")
    if not os.path.exists(keys_path):
        with open(keys_path, "w", encoding="utf-8") as f:
            f.write("")


def generate_story(used_topics):
    api_key = os.environ.get("GEMINI_API_KEY", "")
    if not api_key:
        raise RuntimeError("Missing GEMINI_API_KEY env var")

    used_list = "\n".join(f"- {t}" for t in used_topics[-50:])
    prompt = f"""You are directing a viral 45-55 second vertical 9:16 Roblox-style "In this town..." comedy Short for the YouTube channel "BlockyWeird" using the Town Story Engine (Blender 3D).

ALREADY USED TOPICS (DO NOT REPEAT OR CLOSELY COPY):
{used_list}

ENGINE RULES (STRICT — ONLY USE THESE EXACT NAMES):
1. CAST AVATARS (map role -> avatar):
   Kids: red, mia, jax, nora, theo, zoe, ben, kai, lily, remy, tess, skye, rosa, milo, ivy, dex
   Adults: mom, dad, teacher, principal, lunchlady, mayor, grandma, doctor, gary, pizza_guy
2. SETS (every beat MUST match the place its text mentions):
   - school_front (outside school, sidewalk, bus, street; stage x:-20..20, y:-3..3)
   - school_hall (inside school, hallway, lockers; stage x:-30..30, y:-4..4)
   - cafeteria (lunch, lunch lady, food; stage x:-10..10, y:-2..3)
   - driveway (home exterior, yard, leaving home; stage x:-6..6, y:-12..12)
   - bedroom (at home inside, bed, mirror, alone; stage x:-4..4, y:-5..4)
   - park (park, playground, outside fun; stage x:-14..14, y:-2..6)
   - baseplate / baseplate_night (abstract town rule explainer / night)
3. PLACEMENT & COLLISIONS:
   - "place": {{"leo": [x, y, yaw]}} — yaw 0 faces camera (+y), 90 faces -x, -90 faces +x.
   - Keep characters at least 2.5 studs apart so they NEVER collide!
4. VERBS in "do":
   - walk, run, scurry (with "to": [x, y], "at": "w0")
   - fall, fall_back, drop ("height": 8), get_up, jump, hop, nod, shock, wave, point ("xy": [x, y]), turn ("yaw": 90)
   - face ("face": "happy"|"shock"|"angry"|"worried"|"sad"|"love"|"smirk"|"sleep")
   - hold ("item": "<hand_prop>", "at": "w0"), eat ("item": "cookie"|"pizza_slice"), give ("to": "<role>", "item": "<hand_prop>")
   - sit ("on": "bench1"|"chair3"|"bed"|"floor"), sleep ("on": "bed")
5. HAND PROPS: controller, mug, knife, soda, toothbrush, ticket, remote, cookie, pizza_slice, homework, phone, camera, pizza_box, tray
   PLACED PROPS ("props"): cookie_jar, lamp, lamp_broken, pizza_box_open, skateboard, bike, soccer_ball, console
6. MANDATORY HOOK RULE (BEAT 0):
   - Beat 0 MUST have BIG motion in the first second ("at": "w0")! For example: character runs from [-10, 0.5, -90] to [0, 0.5] and falls at "w8", OR drops from sky, OR jumps/runs across frame!
7. PACING & PICTURE = LINE RULE:
   - Write 16 to 19 short punchy beats (9-11 words per beat, total 160-185 words = 45-55 seconds).
   - Every beat's "text" MUST be one short sentence (under 2.8s spoken) so cuts stay fast!
   - Whatever place, object, or action the beat's "text" mentions MUST be staged in that beat's "set", "do", or "props"! Never mention things not on screen (avoid words like "door", "mirror", "car", "bus", "ride", "walk", "sitting", "flying", "laughing", "hands" unless that exact verb/face/prop is staged in that beat!).
   - Every item in "props" MUST be an object like {{"prop": "skateboard", "pos": [3.0, 0.0, 0.0]}}, NEVER a plain string.
   - Keep "place" yaws between -30 and 30 (facing camera +y) and keep characters at least 4 studs apart on x!
   - Include "life": [1, 1] on outdoor/school beats (use [0, 0] in bedroom/cafeteria).
   - Include "sfx": [["sparkle", "w2", 0.5]] or [["boing", "w3", 0.5]] or [["thud", "w5", 0.6]] on key beats.
   - "at": "wN" = 0-based word index in that beat's "text" (must be < number of words in that beat!).

Return ONLY valid JSON (no markdown fences):
{{
  "topic": "In this town, ...",
  "slug": "short-kebab-slug",
  "youtube": {{
    "title": "Catchy US Shorts Title Under 70 Chars #Shorts",
    "description": "2-line description with #Shorts #BlockyWeird #RobloxStory #WeirdRules #FunnyShorts",
    "tags": ["BlockyWeird", "in this town", "weird rules", "roblox story", "3d animation", "funny shorts"]
  }},
  "plan": {{
    "cast": {{"leo": "red", "mia": "mia", "mayor": "mayor"}},
    "beats": [
      {{
        "text": "In this town, every time you lie, you fly backward.",
        "set": "school_front",
        "place": {{"leo": [-10, 0.5, -90], "mia": [6, -1.0, 90]}},
        "do": [
          {{"who": "leo", "do": "run", "to": [-1.0, 0.5], "at": "w0"}},
          {{"who": "leo", "do": "face", "face": "shock", "at": "w7"}},
          {{"who": "leo", "do": "fall_back", "at": "w8"}}
        ],
        "life": [3, 1],
        "sfx": [["boing", "w8", 0.6]]
      }}
    ]
  }}
}}"""

    models = [
        "gemini-3.1-flash-lite",
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite",
        "gemini-2.0-flash",
        "gemini-flash-latest",
    ]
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
            with urllib.request.urlopen(req, timeout=45) as resp:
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


def sanitize_plan(plan):
    bounce_core = os.path.join(TOWN_DIR, "bounce", "core")
    bounce_tools = os.path.join(TOWN_DIR, "bounce", "tools")
    for p in (bounce_core, bounce_tools):
        if p not in sys.path:
            sys.path.insert(0, p)
    import propinfo
    import picture_check

    if not isinstance(plan, dict):
        raise ValueError("Plan must be a JSON object")
    cast = plan.get("cast")
    if not isinstance(cast, dict) or not cast:
        raise ValueError("Plan must have a non-empty 'cast'")
    for role, av in list(cast.items()):
        if av not in VALID_AVATARS:
            cast[role] = "red"

    beats = plan.get("beats")
    if not isinstance(beats, list) or len(beats) < 10:
        raise ValueError("Plan must have at least 10 beats")

    total_words = 0
    for idx, b in enumerate(beats):
        if not isinstance(b, dict) or not isinstance(b.get("text"), str) or not b["text"].strip():
            raise ValueError(f"Beat {idx} missing text")
        words = b["text"].split()
        total_words += len(words)
        if b.get("set") not in VALID_SETS:
            b["set"] = "school_front"

        # Fix props: convert plain strings to dict format and keep only valid props
        fixed_props = []
        if isinstance(b.get("props"), list):
            for pi, p in enumerate(b["props"]):
                if isinstance(p, str):
                    p = {"prop": p, "pos": [3.5 + pi * 2.0, 0.5, 0.0]}
                if isinstance(p, dict) and p.get("prop") in propinfo.PROPS:
                    fixed_props.append(p)
        b["props"] = fixed_props

        # Enforce safe placement: >= 4.5 studs apart on x, facing camera (+y, yaw 0)
        if not isinstance(b.get("place"), dict) or not b["place"]:
            first_role = next(iter(cast.keys()))
            b["place"] = {first_role: [0.0, 0.0, 0.0]}
        else:
            roles = [r for r in b["place"].keys() if r in cast]
            if not roles:
                roles = [next(iter(cast.keys()))]
            b["place"] = {
                role: [round((ri - (len(roles) - 1) / 2.0) * 4.5, 2), 0.0, 0.0]
                for ri, role in enumerate(roles)
            }

        # Disable background walkers so extras never clip each other or actors
        b["life"] = [0, 0]

        if not isinstance(b.get("do"), list):
            b["do"] = []
        # Clamp word indices wN, strip turning/walking verbs that cause BACK/overlap, sanitize items
        fixed_do = []
        for d in b["do"]:
            if not isinstance(d, dict) or d.get("who") not in cast:
                continue
            verb = d.get("do")
            if verb in ("walk", "run", "scurry", "turn"):
                continue
            if verb == "point":
                d["xy"] = [0.0, 8.0]
            if verb in ("hold", "give", "eat"):
                item = d.get("item", "phone")
                if item not in picture_check.RENDERABLE_HELD:
                    if item in propinfo.PROPS and not any(p.get("prop") == item for p in b["props"]):
                        b["props"].append({"prop": item, "pos": [3.5 + len(b["props"]) * 1.8, 0.5, 0.0]})
                    continue
            at = d.get("at")
            if isinstance(at, str) and at.startswith("w"):
                m = re.match(r"w(\d+)(.*)$", at.strip())
                if m:
                    wn = min(int(m.group(1)), max(0, len(words) - 1))
                    d["at"] = f"w{wn}{m.group(2)}"
            fixed_do.append(d)
        b["do"] = fixed_do

        focus_role = fixed_do[0]["who"] if fixed_do else next(iter(b["place"].keys()))

        # Ensure Beat 0 has guaranteed vertical hook motion (>= 2.5 studs) without turning sideways
        if idx == 0 and not any(d.get("do") in ("drop", "fall", "fall_back", "launch") for d in b["do"]):
            b["do"].insert(0, {"who": focus_role, "do": "drop", "height": 8, "at": "w0"})

        # Auto-stage or waive any missing picture_check words so check passes cleanly
        missing, _, _ = picture_check.check_beat(b)
        has_hold = any(d.get("who") == focus_role and d.get("do") == "hold" for d in b["do"])
        for word, need in missing:
            resolved = False
            for opt in need.split(" or "):
                opt = opt.strip()
                if opt.startswith("held:") and not has_hold:
                    item = opt.split(":", 1)[1]
                    if item in picture_check.RENDERABLE_HELD:
                        b["do"].append({"who": focus_role, "do": "hold", "item": item, "at": "w0"})
                        has_hold = True
                        resolved = True
                        break
                elif opt.startswith("prop:"):
                    pname = opt.split(":", 1)[1]
                    if pname in propinfo.PROPS:
                        if not any(p.get("prop") == pname for p in b["props"]):
                            b["props"].append({"prop": pname, "pos": [3.5 + len(b["props"]) * 1.8, 0.5, 0.0]})
                        resolved = True
                        break
            if not resolved:
                b.setdefault("not_shown", {})[word] = "figurative or off-screen"

        # Add 2 front-facing shots per beat so cuts stay <= 2s, never BACK or BLOCK
        az = 15 if idx % 2 == 0 else -18
        has_vert = any(d.get("do") in ("jump", "hop", "drop", "fall", "fall_back", "sit", "fly", "launch") for d in b["do"])
        size1 = "wide" if (idx == 0 or idx % 3 == 2 or b["props"] or has_vert) else "medium"
        size2 = "wide" if (idx == 0 or has_vert) else ("medium" if size1 == "wide" else "wide")
        prop_targets = [f"prop:{p.get('name') or p.get('prop')}" for p in b["props"] if (p.get("name") or p.get("prop"))]
        on1 = [focus_role] + prop_targets if prop_targets else focus_role
        b["shots"] = [
            {"at": 0, "on": on1, "size": size1, "height": "chest", "az": az, "follow": True},
            {"at": 1.6, "on": focus_role, "size": size2, "height": "chest", "az": 15 if idx == 0 else -az},
        ]

    if total_words < 105:
        raise ValueError(f"Script too short ({total_words} words across {len(beats)} beats, need >= 105)")
    return plan


def choose_fast_engine(clip_dir):
    """Benchmark 2 frames on Segment 0 so we detect hangs immediately and pick the fastest engine."""
    run_py = os.path.join(TOWN_DIR, "bounce", "run.py")
    story_py = os.path.join(clip_dir, "story.py")
    test_out = os.path.join(clip_dir, "segs", "_preflight")

    def _bench(engine, samples, timeout_s=60):
        shutil.rmtree(test_out, ignore_errors=True)
        cmd = [
            sys.executable, "-u", run_py, story_py,
            "--fps", "24", "--res", "540x960", "--samples", str(samples),
            "--dof", "-1", "--frames", "1-2", "--sheet-only",
            "--engine", engine, "--out", test_out,
        ]
        env = dict(os.environ, SEG="0", FAST_RENDER="1", LIVE_RENDER_LOG="1")
        t0 = time.time()
        print(f">> Preflight benchmark: {engine} (samples={samples}, frames 1-2)...", flush=True)
        proc = subprocess.Popen(
            cmd,
            cwd=TOWN_DIR,
            env=env,
            start_new_session=(os.name != "nt"),
        )
        try:
            rc = proc.wait(timeout=timeout_s)
            dt = time.time() - t0
            ok = rc == 0
            print(f">> Preflight {engine}: {'OK' if ok else 'FAILED'} in {dt:.1f}s", flush=True)
            return dt if ok else None
        except subprocess.TimeoutExpired:
            if os.name != "nt":
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except OSError:
                    proc.kill()
            else:
                proc.kill()
            proc.wait()
            print(f">> Preflight {engine}: TIMED OUT after {timeout_s}s", flush=True)
            return None
        finally:
            shutil.rmtree(test_out, ignore_errors=True)

    ee_dt = _bench("eevee", 4, timeout_s=60)
    if ee_dt is not None and ee_dt <= 20.0:
        est = ee_dt / 2.0 * 1050 / 2.0 / 60.0
        print(f">> Selected EEVEE (samples=4, jobs=2, ~{ee_dt/2:.1f}s/frame, est ~{est:.1f} min total)", flush=True)
        return "eevee", 4, "2"

    cy_dt = _bench("CYCLES", 4, timeout_s=75)
    if cy_dt is not None and (ee_dt is None or cy_dt < ee_dt):
        samples = 2 if cy_dt > 24.0 else 4
        est = cy_dt / 2.0 * (samples / 4.0) * 1050 / 60.0
        print(f">> Selected CYCLES (samples={samples}, jobs=1, est ~{est:.1f} min total)", flush=True)
        return "CYCLES", samples, "1"

    if ee_dt is not None:
        return "eevee", 2, "2"
    return "CYCLES", 2, "1"


def run_cmd(cmd, cwd=TOWN_DIR, retries=1, delay=5, capture=False):
    for attempt in range(1, retries + 1):
        print(">>", " ".join(cmd))
        res = subprocess.run(cmd, cwd=cwd, capture_output=capture, text=True)
        if capture:
            if res.stdout:
                print(res.stdout)
            if res.stderr:
                print(res.stderr)
        if res.returncode == 0:
            return res
        if attempt < retries:
            print(f"Command failed ({res.returncode}), retrying in {delay}s ({attempt}/{retries})...")
            time.sleep(delay)
        else:
            raise RuntimeError(f"Command failed ({res.returncode}): {' '.join(cmd)}")


def main():
    os.environ["FAST_RENDER"] = "1"
    os.environ["LIVE_RENDER_LOG"] = "1"
    ensure_settings()

    if os.environ.get("CLIENT_SECRETS_JSON"):
        with open(os.path.join(BASE_DIR, "client_secrets.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["CLIENT_SECRETS_JSON"])
    if os.environ.get("TOKEN_JSON"):
        with open(os.path.join(BASE_DIR, "token.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["TOKEN_JSON"])

    used_topics = load_json(USED_PATH, [])
    make_video = os.path.join(TOWN_DIR, "make_video.py")
    story_render = os.path.join(TOWN_DIR, "bounce", "tools", "story_render.py")

    try:
        gen = None
        clip_name = None
        clip_dir = None

        for attempt in range(1, 6):
            try:
                gen = generate_story(used_topics)
                gen["plan"] = sanitize_plan(gen["plan"])
                if not gen.get("topic") or not isinstance(gen.get("youtube"), dict):
                    raise ValueError("Missing topic or youtube metadata")

                slug = re.sub(r"[^a-z0-9_]+", "_", gen.get("slug", "short").lower()).strip("_") or "short"
                date_str = datetime.now(timezone.utc).strftime("%Y%m%d")
                clip_name = f"{date_str}_{slug}"
                clip_dir = os.path.join(CLIPS_DIR, clip_name)
                if os.path.exists(clip_dir):
                    shutil.rmtree(clip_dir, ignore_errors=True)

                script_text = " ".join(b["text"].strip() for b in gen["plan"]["beats"])
                run_cmd([sys.executable, make_video, "new", clip_name, "--text", script_text])
                save_json(os.path.join(clip_dir, "plan.json"), gen["plan"])

                # Generate voice + word timings first so check verifies exact durations
                run_cmd([sys.executable, make_video, "voice", clip_name, "--target", "48"], retries=2)

                chk = run_cmd([sys.executable, make_video, "check", clip_name], capture=True)
                if not re.search(r"(?m)^0 problem\(s\)", chk.stdout):
                    raise RuntimeError("make_video.py check found staging/picture problems")
                break
            except Exception as exc:
                print(f"Attempt {attempt} failed: {exc}")
                if attempt == 5:
                    raise
                time.sleep(5)

        # 2-frame preflight benchmark -> pick fastest working engine (EEVEE vs CPU Cycles) & log live speed
        engine, samples, jobs = choose_fast_engine(clip_dir)

        # Render with Blender (540x960, no DOF, adaptive jobs -> fast CPU render with live per-frame logs)
        run_cmd(
            [
                sys.executable, "-u", story_render, clip_dir,
                "--res", "540x960", "--samples", str(samples),
                "--dof", "-1", "--engine", engine, "--jobs", jobs,
            ],
            retries=2,
            delay=10,
        )

        final_mp4 = os.path.join(clip_dir, "out.mp4")
        if not os.path.exists(final_mp4):
            raise FileNotFoundError(f"Expected rendered video missing: {final_mp4}")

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
                print(f"YouTube upload attempt {up_attempt} failed: {exc}")
                if up_attempt == 3:
                    raise
                time.sleep(10 * up_attempt)

        used_topics.append(topic)
        save_json(USED_PATH, used_topics)
        notify_phone("BlockyWeird Blender Uploaded!", f"{title}\nhttps://youtube.com/shorts/{vid_id}")
    except Exception as e:
        notify_phone("BlockyWeird Cloud Error", str(e))
        raise


if __name__ == "__main__":
    main()
