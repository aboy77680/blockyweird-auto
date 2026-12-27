"""Pure Gemini + Untouched Roblox-Remotion Engine Experiment Runner.

Unlike `remotion_run.py` (which uses a fixed JSON compiler), this script feeds
the engine's own `SKILL.md` directly to Gemini so Gemini itself picks the topic,
designs the cast, and writes native `stories/daily.py` from scratch, then
renders and uploads to YouTube.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ENGINE_DIR = os.path.join(BASE_DIR, "roblox_engine_exp")
SKILL_PATH = os.path.join(ENGINE_DIR, ".agents", "skills", "roblox-shorts-director", "SKILL.md")
USED_PATH = os.path.join(BASE_DIR, "used_topics.json")
NTFY_TOPIC = "blockyweird-ammar-alerts"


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


def notify_ntfy(title, msg, priority="default"):
    try:
        req = urllib.request.Request(
            f"https://ntfy.sh/{NTFY_TOPIC}",
            data=msg.encode("utf-8"),
            headers={"Title": title, "Priority": priority},
            method="POST",
        )
        urllib.request.urlopen(req, timeout=8)
    except Exception:
        pass


def ensure_kokoro_models():
    mdir = os.path.join(ENGINE_DIR, "models")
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


def call_gemini_story_code(used_topics, prev_error=None):
    import cloud_run as _cr

    with open(SKILL_PATH, "r", encoding="utf-8") as f:
        skill_doc = f.read()

    avoid = ", ".join(str(t) for t in used_topics[-15:]) or "none"
    fix_note = f"\n\nPREVIOUS ATTEMPT FAILED WITH THIS EXACT ERROR — FIX IT:\n{prev_error}\n" if prev_error else ""

    prompt = f"""You are an expert 3D Roblox Shorts Director.
Read and strictly follow ALL rules, helpers, locations, props, presets, SFX, and spacing rules in this engine manual:

--- SKILL.MD ---
{skill_doc}
--- END SKILL.MD ---

TASK:
1. Pick a brand-new viral Roblox Short premise (avoid repeating: {avoid}).
2. Write a complete, self-contained Python story module `stories/daily.py` for `make_short.py` that passes ALL rule checks (`check_spacing`, `check_shots`, contiguous scenes, >= 4.5 stud actor spacing, 1.0-3.5s camera shots).
3. Use `MUSIC = {{"file": "music/fallen-down.mp3", "under_voice": 0.022, "gaps": 0.05, "dropouts": [...]}}`.
4. Also return YouTube metadata.
{fix_note}
Return ONLY valid JSON with these exact keys:
{{
  "youtube": {{
    "title": "Catchy 5-8 word title + emoji #Shorts",
    "description": "2-3 sentence hook + #Roblox #Shorts",
    "tags": ["roblox", "roblox story", "3d animation", "shorts"]
  }},
  "story_py": "<full valid Python source code for stories/daily.py>"
}}"""
    res = _cr._call_llm_json(prompt, temperature=0.85, max_tokens=6500)
    if isinstance(res, list) and res and isinstance(res[0], dict):
        res = res[0]
    if not isinstance(res, dict) or not str(res.get("story_py") or "").strip():
        raise ValueError(f"Gemini did not return story_py: {list(res.keys()) if isinstance(res, dict) else type(res)}")
    return res


def run_cmd(cmd, cwd):
    print(f">> {' '.join(cmd)}", flush=True)
    res = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True)
    if res.stdout:
        print(res.stdout, flush=True)
    if res.stderr:
        print(res.stderr, file=sys.stderr, flush=True)
    if res.returncode != 0:
        tail = (res.stdout + "\n" + res.stderr)[-1800:]
        raise RuntimeError(f"Command failed ({res.returncode}):\n{tail}")


def main():
    parser = argparse.ArgumentParser(description="Pure Gemini + Untouched Roblox-Remotion Experiment")
    parser.add_argument("--gl", default=os.environ.get("REMOTION_GL", "swangle"))
    parser.add_argument("--no-upload", action="store_true")
    args = parser.parse_args()

    print("=== BlockyWeird Pure Gemini Engine Experiment ===", flush=True)
    if os.environ.get("CLIENT_SECRETS_JSON"):
        with open(os.path.join(BASE_DIR, "client_secrets.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["CLIENT_SECRETS_JSON"])
    if os.environ.get("TOKEN_JSON"):
        with open(os.path.join(BASE_DIR, "token.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["TOKEN_JSON"])

    ensure_kokoro_models()
    used_topics = load_json(USED_PATH, [])
    story_py = os.path.join(ENGINE_DIR, "stories", "daily.py")

    try:
        meta = None
        last_err = None
        for attempt in range(1, 4):
            try:
                res = call_gemini_story_code(used_topics, prev_error=last_err)
                code = str(res["story_py"]).strip()
                if code.startswith("```"):
                    code = re.sub(r"^```[a-zA-Z]*\n|\n```$", "", code).strip()
                with open(story_py, "w", encoding="utf-8") as f:
                    f.write(code + "\n")
                compile(code, story_py, "exec")
                run_cmd([
                    sys.executable, "scripts/make_short.py", "stories/daily.py",
                    "--render", "--gl", args.gl, "--scale", "0.5", "--concurrency", "2", "--timeout", "120000",
                ], cwd=ENGINE_DIR)
                meta = res.get("youtube") or {}
                break
            except Exception as exc:
                last_err = str(exc)
                print(f"Attempt {attempt} failed: {last_err[:600]}", flush=True)
                if attempt == 3:
                    raise
                time.sleep(3)

        final_mp4 = os.path.join(ENGINE_DIR, "out", "daily.mp4")
        if not os.path.exists(final_mp4):
            raise RuntimeError(f"Rendered MP4 missing: {final_mp4}")

        title = str(meta.get("title") or "Weird Roblox Rule #Shorts")[:95]
        if "#shorts" not in title.lower():
            title = f"{title[:87]} #Shorts"
        desc = str(meta.get("description") or "Watch until the twist! #roblox #shorts")
        tags = meta.get("tags") or ["roblox", "roblox story", "3d animation", "shorts"]

        if not args.no_upload:
            from upload_youtube import upload_video
            now_utc = datetime.now(timezone.utc)
            slots = [
                now_utc.replace(hour=19, minute=0, second=0, microsecond=0),
                now_utc.replace(hour=23, minute=0, second=0, microsecond=0),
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
            )
            used_topics.append(title)
            save_json(USED_PATH, used_topics)
            notify_ntfy("BlockyWeird EXP Short Uploaded", f"{title}\nhttps://youtu.be/{video_id}")
        print("=== PURE GEMINI EXPERIMENT DONE ===", flush=True)
    except Exception as exc:
        notify_ntfy("BlockyWeird EXP FAILED", str(exc)[:300], priority="high")
        raise


if __name__ == "__main__":
    main()
