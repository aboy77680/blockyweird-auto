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
V6_DIR = os.path.join(BASE_DIR, "v6_code")
VIDEO_ID = "auto_roblox"
STORY_JSON_PATH = os.path.join(V6_DIR, "src", "videos", VIDEO_ID, "story_data.json")
PUBLIC_AUTO_DIR = os.path.join(V6_DIR, "public", "auto")
USED_PATH = os.path.join(BASE_DIR, "used_topics.json")
NTFY_TOPIC = "blockyweird-ammar-alerts"

VALID_CHARS = {"kid", "mom", "dad", "leo", "maya", "sam", "nina", "ollie", "mrsgreen", "icecream"}
VALID_EXPRS = {"laugh", "smile", "grin", "wow", "neutral", "scared", "angry", "sad", "sleep", "worried", "trance"}
VALID_MOTIONS = {"idle", "walk", "run", "sleepwalk", "wave", "sit", "cover_ears", "look_hands", "sleep_bed"}
VALID_PROPS = {"cone", "notes", "umbrella", "paper", "book", "phone", "pizza", "box", "ball", "trophy", "alarm"}
VALID_FX = {"none", "float", "giant", "shrink", "spin", "jump"}
VALID_SCENES = {"street", "downtown", "grocery", "shops", "truck", "kitchen", "living", "bedroom"}
VALID_SIZES = {"ECU", "CU", "MS", "FS", "WS"}

# Pre-validated safe world coordinates per scene (keep characters in open centers, away from walls/shelves)
SCENE_SPOTS = {
    "street": [[-1.6, 0.0, 6.8], [1.2, 0.0, 6.6], [-3.6, 0.0, 7.1], [3.2, 0.0, 6.4]],
    "downtown": [[-2.4, 0.0, 6.6], [0.8, 0.0, 6.8], [3.6, 0.0, 6.5], [-4.8, 0.0, 7.0]],
    "grocery": [[0.2, 0.0, -0.4], [-0.4, 0.0, -2.4], [0.8, 0.0, 1.0], [-0.2, 0.0, -4.2]],
    "shops": [[-4.0, 0.0, 6.4], [-1.8, 0.0, 6.8], [0.8, 0.0, 6.5], [2.8, 0.0, 6.9]],
    "truck": [[1.0, 0.0, 8.2], [-0.8, 0.0, 8.4], [2.4, 0.0, 8.1], [-2.2, 0.0, 8.3]],
    "kitchen": [[1.2, 0.0, 7.6], [2.5, 0.0, 7.6], [0.4, 0.0, 7.8]],
    "living": [[2.5, 0.0, 8.8], [3.6, 0.0, 8.8], [1.8, 0.0, 9.0]],
    "bedroom": [[-4.4, 0.0, 7.2], [-3.6, 0.0, 7.4]],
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


def run_cmd(cmd, cwd=V6_DIR, env=None, retries=1, delay=5, check=True):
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
        "gemini-3.5-flash",
        "gemini-3.5-flash-lite",
        "gemini-3.8-flash",
        "gemini-flash-latest",
        "gemini-3-flash-preview",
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
            ordered = [m for m in preferred if m in live] + [m for m in live if m not in preferred]
            return ordered[:6]
    except Exception as e:
        print(f"Gemini /models lookup warning: {e}", flush=True)
    return ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-flash-latest"]


def _get_groq_models(groq_key):
    preferred = [
        "qwen/qwen3.8-27b",
        "qwen/qwen3-32b",
        "llama-3.3-70b-versatile",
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
            for g_try in range(2):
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
                    break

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


def generate_v6_story(used_topics, run_mode="short"):
    """Stage 1: Pure Story Writer; Stage 2: Dedicated Visual Director planning every shot to match the script."""
    is_film = (run_mode == "film")
    used_list = "\n".join(f"- {t}" for t in used_topics[-25:])
    shot_target = "24-30" if is_film else "16-20"
    hook_styles = [
        "Start inside the 1930s Grocery Store (`grocery`) with a bizarre rule about groceries/shopping carts, then spill out to `downtown`!",
        "Start with a mysterious city rule ('In downtown, ...' or 'On Maple Street, ...') — set mainly in `downtown` & `shops`.",
        "Start with a family mystery inside the house ('Never touch the...' / 'My little brother opened...') — set in `bedroom`, `kitchen`, `living`.",
        "Start with a weird neighborhood rule ('In this town, ...') — set in `street`, `grocery`, & `truck`.",
        "Start with a midnight curfew/alarm warning ('At exactly midnight, ...') — set in `bedroom` -> `street` -> `downtown`.",
    ]
    chosen_style = random.choice(hook_styles)
    yt_hint = (
        'Title like "The Midnight Rule Nobody Should Break | Roblox 3D Movie" (NO #Shorts).'
        if is_film
        else 'Unique catchy title with 1 emoji + "#Shorts" (DO NOT always start with "In This Town" — vary titles for monetization!).'
    )

    writer_prompt = f"""You are a viral Roblox 3D Story Writer (61-short R1_STORY.md hit formula).
Focus 100% on writing an unforgettable, original story — DO NOT worry about 3D coordinates yet.

DO NOT REPEAT THESE USED TOPICS:
{used_list}

TODAY'S CREATIVE DIRECTION:
{chosen_style}

EXACT 10-STEP HIT SKELETON:
1. HOOK (Shot 1, 0-4s): Punchy 1-sentence premise (<= 12 words).
2. PRICE (Shot 2-3, by 10s): Concrete consequence of breaking it.
3. EXAMPLES (Shot 4-6): 2-3 vivid examples with townspeople.
4. ONLY ONE RULE (Shot 7): Clear warning/rule.
5. WEAK HERO (Shot 8-9): 11yo `kid` got the weirdest/lamest disadvantage.
6. PLANTED LINE (Shot 10): Mom / Dad / MrsGreen gives a specific clue.
7. CRISIS (Shot 11-15): "Then one day..." — `leo` or `maya` breaks the rule; `kid` rushes to save them! Narrate sound beats ("Knock. Knock. Knock.").
8. TWIST (Shot 16-18): `kid` wins BECAUSE of that weakness — SHOW it visually!
9. CALLBACK (Final shot): Short, punchy deadpan last line.

CONSTRAINTS:
- Kid-sized fears/wishes ONLY (no grief, aging, death).
- Central objects/actions MUST be visualizable using our 3D worlds (`grocery`, `downtown`, `street`, `shops`, `truck`, `kitchen`, `living`, `bedroom`) and props/FX (`umbrella`, `paper`, `book`, `phone`, `pizza`, `box`, `ball`, `trophy`, `alarm`, `cone`, `notes`, `float`, `giant`, `shrink`, `spin`, `jump`, `cover_ears`, `look_hands`, `sleep_bed`).
- Make Shot 1 (HOOK) genuinely shocking and specific (under 12 words), and make the TWIST visual (never over-explain in 3 sentences!).
- Generate {shot_target} fast, punchy shots (`spoken` + `visual_plan` describing what MUST be seen in that shot).
- Straight ASCII quotes/apostrophes only, numbers as words.
- {yt_hint}

Return ONLY valid JSON:
{{
  "title": "Short 3-5 word title",
  "logline": "One sentence summary",
  "shots": [
    {{
      "beat": "hook",
      "spoken": "At midnight, every alarm clock in downtown starts floating.",
      "visual_plan": "Nighttime downtown street; kid holds a ringing red alarm clock and floats upward looking scared."
    }}
  ],
  "youtube": {{
    "title": "...",
    "description": "...",
    "tags": ["roblox story", "3d animation", "shorts"]
  }}
}}"""

    s1 = _call_llm_json(writer_prompt, temperature=0.88, max_tokens=3000)
    raw_shots = s1.get("shots") or []
    if not isinstance(raw_shots, list) or len(raw_shots) < 10:
        raise ValueError(f"Story Stage 1 has too few shots ({len(raw_shots)})")

    numbered = [{"i": idx, **sh} for idx, sh in enumerate(raw_shots)]
    director_prompt = f"""You are the dedicated 3D Visual Director for Roblox `v6_code`.
Read EVERY shot's `spoken` line and `visual_plan`, and direct the exact 3D scene, lighting, characters, props, physical FX, and camera framing so the visuals LITERALLY match the script!

SCRIPT SHOTS:
{json.dumps(numbered, separators=(",", ":"), ensure_ascii=False)}

EXACT ENGINE VOCABULARY:
- `scene`: `grocery` (1930s corner grocery store & cart) | `downtown` (city buildings & clock) | `street` (suburban houses) | `shops` | `truck` (ice cream truck) | `kitchen` | `living` | `bedroom`
- `night`: `true` or `false` (keep continuity within the same sequence!)
- `who`: `kid` (main hero), `leo`, `mom`, `dad`, `maya`, `sam`, `nina`, `ollie`, `mrsgreen`, `icecream` (include 1-2 side actors reacting in key shots!)
- `expr`: `laugh`, `smile`, `grin`, `wow`, `neutral`, `scared`, `angry`, `sad`, `sleep`, `worried`, `trance`
- `expr2` (optional mid-shot flip on punch word): e.g. `worried` -> `scared`, `sleep` -> `wow`
- `motion`: `idle`, `walk`, `run`, `sleepwalk`, `wave`, `sit`, `cover_ears`, `look_hands`, `sleep_bed` (in `bedroom` only)
- `prop` (MUST match spoken/visual_plan!): `umbrella`, `paper`, `book`, `phone`, `pizza`, `box`, `ball`, `trophy`, `alarm`, `cone`, `notes`
- `fx` (physical visual gag): `none`, `float`, `giant`, `shrink`, `spin`, `jump`
- `customMeshes` (1-3 custom 3D primitives to visualize unique story objects like portals, glowing orbs, monster eyes, warning signs, pedestals):
  `{{"shape": "box"|"sphere"|"cylinder"|"cone"|"torus", "dx": 0.0, "y": 1.2, "dz": 0.8, "s": [0.6, 0.6, 0.6], "col": "#ff3b30", "emissive": "#ff0000", "anim": "float"|"spin"|"pulse"|"rise"}}`
- `size`: `WS`, `FS`, `MS`, `CU`, `ECU` (use `CU`/`ECU` on hook, price, and twist!)
- `kick`: `true` on shocking/impact beats (adds camera punch!). `arc`: `18` or `-18` on dramatic/reveal beats (orbits camera!).

Return ONLY valid JSON:
{{
  "shots": [
    {{
      "i": 0,
      "scene": "downtown",
      "night": true,
      "size": "CU",
      "actors": [
        {{"who": "kid", "expr": "worried", "expr2": "scared", "motion": "idle", "prop": "alarm", "fx": "float", "talk": true}}
      ],
      "customMeshes": [
        {{"shape": "torus", "dx": 0.0, "y": 1.6, "dz": -0.6, "s": [1.4, 1.4, 1.4], "col": "#7b2cbf", "emissive": "#9d4edd", "anim": "spin"}}
      ]
    }}
  ]
}}"""

    s2 = _call_llm_json(director_prompt, temperature=0.55, max_tokens=4096)
    by_i = {sh.get("i"): sh for sh in (s2.get("shots") or []) if isinstance(sh, dict)}
    merged_shots = []
    for item in numbered:
        sh = dict(item)
        if item["i"] in by_i:
            sh.update(by_i[item["i"]])
        sh["spoken"] = item.get("spoken") or "Watch closely."
        merged_shots.append(sh)

    s1["shots"] = merged_shots
    print(f"Stage 2 Visual Director planned {len(merged_shots)} shots", flush=True)
    return s1


def synthesize_and_build_v6_data(raw_story):
    """Synthesize Kokoro VO + apply Roblox voice trick (pitch x1.22, speed x1.14), align words, compute MOUTH, build story_data.json."""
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

    os.makedirs(PUBLIC_AUTO_DIR, exist_ok=True)
    sr_out = 24000
    pause_samples = np.zeros(int(sr_out * 0.14), dtype=np.float32)

    el_key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    el_voice = os.environ.get("ELEVENLABS_VOICE_ID", "pNInz6obpgDQGcFmaJgB").strip()
    shot_audio_parts = []
    shot_texts = []
    for sh in raw_story["shots"]:
        txt = str(sh.get("spoken") or "Watch closely.").replace("\u2018", "'").replace("\u2019", "'").replace("\u201c", '"').replace("\u201d", '"')
        txt = re.sub(r"[\u2010-\u2015\u2212-]+", " ", txt)
        txt = re.sub(r"\s+", " ", txt).strip().strip('"') or "Watch closely."
        shot_texts.append(txt)

        used_el = False
        if el_key:
            try:
                el_req = urllib.request.Request(
                    f"https://api.elevenlabs.io/v1/text-to-speech/{el_voice}?output_format=mp3_44100_128",
                    data=json.dumps({"text": txt, "model_id": "eleven_turbo_v2_5"}).encode("utf-8"),
                    headers={"xi-api-key": el_key, "Content-Type": "application/json"},
                    method="POST",
                )
                with urllib.request.urlopen(el_req, timeout=30) as resp:
                    mp3_bytes = resp.read()
                tmp_mp3 = os.path.join(PUBLIC_AUTO_DIR, "el_tmp.mp3")
                tmp_wav = os.path.join(PUBLIC_AUTO_DIR, "el_tmp.wav")
                with open(tmp_mp3, "wb") as f:
                    f.write(mp3_bytes)
                run_cmd(["ffmpeg", "-y", "-loglevel", "error", "-i", tmp_mp3, "-ar", str(sr_out), "-ac", "1", tmp_wav])
                samples, _ = sf.read(tmp_wav, dtype="float32")
                samples = np.asarray(samples, dtype=np.float32)
                for tf in (tmp_mp3, tmp_wav):
                    if os.path.exists(tf):
                        os.remove(tf)
                used_el = True
            except Exception as e:
                print(f"ElevenLabs fallback to Kokoro: {e}", flush=True)

        if not used_el:
            samples, sr = tts.create(txt, voice="am_adam", speed=1.02, lang="en-us")
            samples = np.asarray(samples, dtype=np.float32)
            if sr != sr_out:
                ratio = sr_out / sr
                samples = np.interp(np.linspace(0, len(samples) - 1, int(len(samples) * ratio)), np.arange(len(samples)), samples).astype(np.float32)
        nz = np.where(np.abs(samples) > 0.008)[0]
        if len(nz):
            samples = samples[max(0, int(nz[0]) - int(0.02 * sr_out)):min(len(samples), int(nz[-1]) + int(0.03 * sr_out))]
        shot_audio_parts.append(samples)

    # Concatenate raw VO, apply Version 6 Roblox voice trick (pitch x1.18, speed x1.14) cleanly with ffmpeg
    raw_wav = os.path.join(PUBLIC_AUTO_DIR, "vo_raw.wav")
    voice_mp3 = os.path.join(PUBLIC_AUTO_DIR, "voice.mp3")
    voice_wav = os.path.join(PUBLIC_AUTO_DIR, "voice_proc.wav")

    # Save individual shot raw clips, process each clip with Version 6 Roblox voice trick (pitch x1.36, speed x1.25)
    pitch, speed = 1.36, 1.25
    tempo = round(speed / pitch, 4)
    all_proc = []
    words_out = []
    caps_out = []
    shot_start = {}
    shot_real = {}
    tod_list = []
    shots_out = []
    t = 0.0
    az_cycle = [18, -28, 35, -18, 45, -42, 12]
    el_cycle = [6, 10, 4, 14, 8, 5]

    for si, (sh, samples, txt) in enumerate(zip(raw_story["shots"], shot_audio_parts, shot_texts)):
        clip_raw = os.path.join(PUBLIC_AUTO_DIR, f"c_{si}.wav")
        clip_proc = os.path.join(PUBLIC_AUTO_DIR, f"p_{si}.wav")
        sf.write(clip_raw, samples, sr_out)
        run_cmd([
            "ffmpeg", "-y", "-loglevel", "error", "-i", clip_raw,
            "-af", f"aresample=44100,asetrate=44100*{pitch},aresample=44100,atempo={tempo},loudnorm=I=-16:TP=-1.5:LRA=11",
            "-ar", "24000", "-ac", "1", clip_proc,
        ])
        proc_s, _ = sf.read(clip_proc, dtype="float32")
        proc_s = np.asarray(proc_s, dtype=np.float32)
        dur = len(proc_s) / 24000.0

        a16 = np.interp(np.linspace(0, len(proc_s) - 1, max(1, int(len(proc_s) * 16000 / 24000))), np.arange(len(proc_s)), proc_s).astype(np.float32)
        segs, _ = whisper.transcribe(a16, word_timestamps=True, vad_filter=False, language="en")
        w_found = [
            [w.word.strip(), round(t + float(w.start), 3), round(t + float(w.end), 3)]
            for seg in segs for w in seg.words if w.word.strip()
        ]
        if not w_found:
            toks = txt.split()
            step = dur / max(1, len(toks))
            w_found = [[tk, round(t + k * step, 3), round(t + (k + 1) * step, 3)] for k, tk in enumerate(toks)]

        w0_idx = len(words_out)
        words_out.extend(w_found)
        for ci in range(w0_idx, len(words_out), 2):
            caps_out.append([ci, min(len(words_out) - 1, ci + 1)])

        sname = f"s{si}"
        t0 = round(t, 3)
        t1 = round(t + dur + 0.14, 3)
        shot_start[sname] = round(t0 * 30)
        shot_real[sname] = t0

        scene = sh.get("scene") if sh.get("scene") in VALID_SCENES else "street"
        night = bool(sh.get("night", False))
        tod_val = (
            "rbxkitchen"
            if (scene in {"kitchen", "living", "bedroom"} and night)
            else ("rbxhouse" if scene in {"kitchen", "living", "bedroom"} else ("rbxnight" if night else "rbxsoft"))
        )
        if not tod_list or tod_list[-1][1] != tod_val:
            tod_list.append([t0, tod_val])

        spots = SCENE_SPOTS[scene]
        is_indoor_sc = scene in {"kitchen", "living", "bedroom", "grocery"}
        x_jitter = 0.0 if is_indoor_sc else round(random.uniform(-1.2, 1.2), 2)
        raw_actors = sh.get("actors") if isinstance(sh.get("actors"), list) else []
        actors_out = []
        for ai, a in enumerate(raw_actors[:3]):
            if not isinstance(a, dict):
                continue
            who = a.get("who") if a.get("who") in VALID_CHARS else ("kid" if ai == 0 else "leo")
            expr = a.get("expr") if a.get("expr") in VALID_EXPRS else "smile"
            motion = a.get("motion") if a.get("motion") in VALID_MOTIONS else "idle"
            if motion == "sleep_bed" and scene != "bedroom":
                motion = "idle"
            base_spot = spots[(ai + si) % len(spots)] if not is_indoor_sc else spots[ai % len(spots)]
            p0 = [round(base_spot[0] + x_jitter, 2), base_spot[1], base_spot[2]]
            a_obj = {
                "who": who,
                "p": p0,
                "ry": round(0.35 if ai == 0 else -0.45, 2),
                "expr": expr,
                "motion": motion,
                "talk": bool(a.get("talk", ai == 0)),
            }
            if a.get("expr2") in VALID_EXPRS and a.get("expr2") != expr:
                a_obj["expr2"] = a["expr2"]
            if a.get("prop") in VALID_PROPS:
                a_obj["prop"] = a["prop"]
            if a.get("fx") in VALID_FX and a["fx"] != "none":
                a_obj["fx"] = a["fx"]
            if motion in {"walk", "run", "sleepwalk"}:
                dx = 1.4 if ai % 2 == 0 else -1.4
                a_obj["to"] = [round(p0[0] + dx, 2), p0[1], p0[2]]
            actors_out.append(a_obj)
        if not actors_out:
            actors_out = [{"who": "kid", "p": list(spots[0]), "ry": 0.25, "expr": "worried", "motion": "idle", "talk": True}]

        lead_a = actors_out[0]
        lead_p = [-4.8, 0.78, 5.55] if lead_a.get("motion") == "sleep_bed" else lead_a["p"]
        is_indoor = scene in {"kitchen", "living", "bedroom", "grocery"}
        size = sh.get("size") if sh.get("size") in VALID_SIZES else ("CU" if si == len(raw_story["shots"]) - 1 else "MS")
        if is_indoor:
            size = "CU"
        if scene == "truck" and size == "WS":
            size = "FS"
        sub_h = 0.48 if size in {"CU", "ECU"} else 1.25
        sub_y = 0.78 if lead_a.get("motion") == "sleep_bed" else (1.15 if size in {"CU", "ECU"} else 0.85)
        indoor_az = -14 if scene == "living" else (10 if scene == "grocery" else 0)
        truck_az = [-15, 12, -8, 18][si % 4]
        shot_obj = {
            "name": sname,
            "why": txt[:60],
            "t0": t0,
            "t1": t1,
            "sub": [lead_p[0], sub_y, lead_p[2], sub_h],
            "size": size,
            "az": indoor_az if is_indoor else (truck_az if scene == "truck" else az_cycle[si % len(az_cycle)]),
            "el": 28 if lead_a.get("motion") == "sleep_bed" else (6 if (is_indoor or scene == "truck") else el_cycle[si % len(el_cycle)]),
            "fov": 54 if is_indoor else (44 if scene == "truck" else (42 if size in {"CU", "ECU"} else 40)),
            "push": 1.06 if size in {"CU", "ECU"} else 1.04,
            "kick": bool(sh.get("kick", False)),
            "flash": bool(sh.get("flash", False)),
            "scene": scene,
            "night": night,
            "actors": actors_out,
        }
        if isinstance(sh.get("arc"), (int, float)) and not is_indoor and not ("to" in lead_a):
            shot_obj["arc"] = max(-25, min(25, int(sh["arc"])))
        if "to" in lead_a and not is_indoor:
            shot_obj["trackTo"] = [lead_a["to"][0], sub_y, lead_a["to"][2], sub_h]

        cm_out = []
        for cm in (sh.get("customMeshes") if isinstance(sh.get("customMeshes"), list) else [])[:3]:
            if not isinstance(cm, dict):
                continue
            shape = cm.get("shape") if cm.get("shape") in {"box", "sphere", "cylinder", "cone", "torus"} else "box"
            dx = max(-2.5, min(2.5, float(cm.get("dx", 0.0)) if isinstance(cm.get("dx"), (int, float)) else 0.0))
            cy = max(0.2, min(3.5, float(cm.get("y", 1.2)) if isinstance(cm.get("y"), (int, float)) else 1.2))
            dz = max(-1.5, min(1.5, float(cm.get("dz", 0.6)) if isinstance(cm.get("dz"), (int, float)) else 0.6))
            raw_s = cm.get("s") if isinstance(cm.get("s"), list) and len(cm.get("s")) == 3 else [0.6, 0.6, 0.6]
            s_clean = [round(max(0.1, min(3.0, float(v) if isinstance(v, (int, float)) else 0.6)), 2) for v in raw_s]
            col = str(cm.get("col") or "#ffd166")
            if not re.match(r"^#[0-9a-fA-F]{6}$", col):
                col = "#ffd166"
            cm_obj = {
                "shape": shape,
                "p": [round(lead_p[0] + dx, 2), round(cy, 2), round(lead_p[2] + dz, 2)],
                "s": s_clean,
                "col": col,
                "anim": cm.get("anim") if cm.get("anim") in {"none", "float", "spin", "pulse", "rise"} else "float",
            }
            em = cm.get("emissive")
            if isinstance(em, str) and re.match(r"^#[0-9a-fA-F]{6}$", em):
                cm_obj["emissive"] = em
            cm_out.append(cm_obj)
        if cm_out:
            shot_obj["customMeshes"] = cm_out

        shots_out.append(shot_obj)

        all_proc.append(proc_s)
        all_proc.append(pause_samples)
        t += dur + 0.14
        for tmp_f in (clip_raw, clip_proc):
            if os.path.exists(tmp_f):
                os.remove(tmp_f)

    total_dur = round(t + 0.4, 3)
    full = np.concatenate(all_proc)
    sf.write(voice_wav, full, 24000)
    run_cmd(["ffmpeg", "-y", "-loglevel", "error", "-i", voice_wav, "-c:a", "libmp3lame", "-q:a", "2", voice_mp3])
    if os.path.exists(voice_wav):
        os.remove(voice_wav)

    bg_src = os.path.join(BASE_DIR, "roblox_shorts", "audio", "bg.mp3")
    bed_rel = None
    if os.path.exists(bg_src):
        shutil.copyfile(bg_src, os.path.join(PUBLIC_AUTO_DIR, "bed.mp3"))
        bed_rel = "auto/bed.mp3"

    # 30fps MOUTH loudness array
    hop = int(24000 / 30)
    n_m = int(total_dur * 30) + 5
    env = [
        float(np.sqrt(np.mean(full[f * hop:min(len(full), (f + 1) * hop)] ** 2))) if f * hop < len(full) else 0.0
        for f in range(n_m)
    ]
    arr = np.array(env)
    pos = arr[arr > 0.01]
    scale = float(np.percentile(pos, 95)) if len(pos) else 1.0
    mouth_arr = [round(float(x), 2) for x in np.clip(arr / max(1e-6, scale), 0, 1)]

    car_palette = random.sample(["#d23b32", "#2f6fc0", "#f1f1ee", "#e09f3e", "#3a86ff", "#4d908e", "#9b5de5"], 3)
    story_data = {
        "oldTotal": math.ceil(total_dur * 30),
        "endReal": total_dur,
        "voiceEnd": total_dur,
        "carColors": car_palette,
        "audio": {"voice": "auto/voice.mp3", "bed": bed_rel},
        "words": words_out,
        "caps": caps_out,
        "shotStart": shot_start,
        "shotReal": shot_real,
        "tod": tod_list or [[0, "rbxsoft"]],
        "mouth": mouth_arr,
        "shots": shots_out,
    }
    save_json(STORY_JSON_PATH, story_data)
    print(f"Built Version 6 story_data.json: {len(shots_out)} shots, {len(words_out)} words, dur={total_dur:.2f}s", flush=True)
    return story_data


def code_custom_v6_video(raw_story, story_data, npx_bin, env_v6):
    """True Version 6 style: Gemini writes custom set.tsx, takes.ts, and look.ts per story, verified with tsc + gates.ts."""
    vid_dir = os.path.join(V6_DIR, "src", "videos", VIDEO_ID)
    files_to_guard = ["set.tsx", "takes.ts", "look.ts"]
    backups = {}
    for fn in files_to_guard:
        with open(os.path.join(vid_dir, fn), "r", encoding="utf-8") as f:
            backups[fn] = f.read()

    shot_brief = [
        {"name": s["name"], "t0": s["t0"], "t1": s["t1"], "spoken": s["why"], "scene": s["scene"], "night": s["night"]}
        for s in story_data["shots"]
    ]

    coder_prompt = f"""You are a Version 6 Three.js + Remotion Roblox 3D animator (like `04_roblox_day_house`).
Write BESPOKE `set.tsx`, `takes.ts`, and `look.ts` for THIS specific story so every single shot has custom Three.js props/visuals, character acting, and camera choreography — NOT a generic template!

STORY:
Title: {raw_story.get('title')}
Logline: {raw_story.get('logline')}
End time: {story_data['endReal']}
Shots (exact `name`, `t0`, `t1`, `spoken`):
{json.dumps(shot_brief, separators=(",", ":"), ensure_ascii=False)}

EXACT ENGINE IMPORTS & RULES (COPY THESE IMPORTS VERBATIM):
1. `look.ts` MUST start with:
   ```ts
   import type {{Tod}} from '../../engine/look/look';
   ```
   and export `TOD: [number, Tod][]`, `INTERIOR`, and `MOOD = (_f: number) => 0`.
2. `takes.ts` MUST wrap every `K(...)` inside `{{name, why, keys: [K(...)]}}` — NEVER put `K(...)` directly in `TAKES`! Exact pattern:
   ```ts
   export const PROPS: Props = {{}};
   export const TAKES: Take[] = [
     {{name: 's0', why: 'hook', keys: [K(0.0, ['pos:-1.5,0.85,6.8,1.2'], 'CU', 12, 6, 42, {{push: 1.06}})]}},
   ];
   export const KICKS: Kick[] = [];
   export const WHIPS: Whip[] = [];
   export const FLASHES: Flash[] = [];
   ```
   - `K(...)` takes EXACTLY 6 or 7 arguments: `(time, ['pos:x,y,z,r'], size, az, el, fov, opts)`! Never pass 8 or 9 arguments.
   - Every shot name in `shot_brief` MUST have a matching entry in `TAKES` with `name`!
   - Keep indoor `house` cameras (`kitchen`: `x=0..3, z=7.5..8.5`; `living`: `x=2..3.5, z=8.8..9.5`; `bedroom`: `x=-4.5..-3.5, z=7.2..8.0`) at `CU` with `fov: 54`, `az: 0` (or `-14` in living) so they stay inside the room!
3. `set.tsx` MUST start with:
   ```tsx
   import React from 'react';
   import '@react-three/fiber';
   import * as THREE from 'three';
   import type {{Tod}} from '../../engine/look/look';
   import {{useMats, type Mats}} from '../../engine/kits/grocery/store';
   import {{Suburb, RCar}} from '../../engine/kits/suburb/suburb';
   import {{Town, StreetClock}} from '../../engine/kits/downtown/town';
   import {{IceCreamTruck}} from '../../engine/kits/suburb/icecream';
   import {{House, HOUSE}} from '../../engine/kits/suburb/house';
   import {{Lying, Duvet, Notes}} from '../../engine/kits/suburb/bedroom';
   import {{Roblox, robloxPoint, type RWho, type RExpr, type RobloxP}} from '../../engine/chars/roblox';
   import {{shotAt, SHOT_REAL}} from '../../engine/core/clock';
   import type {{Stage}} from './stage';
   import {{ROOM_P, TP}} from './solids';
   import {{TAKES}} from './takes';
   import {{MOUTH}} from './mouth';
   ```
   and export:
   - `AUDIO: {{voice: string | null; bed: string | null}} = {{voice: 'auto/voice.mp3', bed: {json.dumps(story_data['audio'].get('bed'))}}}`
   - `useSetData = () => useMats()`
   - `SetBefore: React.FC<{{d: Mats; f: number; st: Stage; cam: THREE.Vector3; vel: (THREE.Vector3 | null)[]; tod: Tod}}>`
   - `SetAfter: React.FC<{{d: Mats; f: number; st: Stage; cam: THREE.Vector3; vel: (THREE.Vector3 | null)[]; tod: Tod}}> = () => null`
   - Valid `who`: `'kid'|'leo'|'mom'|'dad'|'maya'|'sam'|'nina'|'ollie'|'mrsgreen'|'icecream'`.
   - Valid `expr`: `'laugh'|'smile'|'grin'|'wow'|'neutral'|'scared'|'angry'|'sad'|'sleep'|'worried'|'trance'`.
   - Use `SHOT_REAL` / `shotAt(f)` and `MOUTH` from `./mouth` for lip-sync, plus a `FaceKey` `<pointLight>` following the active subject!
   - Add **custom Three.js meshes/groups** (`<mesh>`, `<boxGeometry>`, `<sphereGeometry>`, `<cylinderGeometry>`, `<coneGeometry>`, etc.) directly in `SetBefore` for THIS story's unique objects/monsters/events!

Return ONLY valid JSON:
{{"look_ts": "...", "takes_ts": "...", "set_tsx": "..."}}"""

    merged_env = os.environ.copy()
    merged_env.update(env_v6)

    look_hdr = "import type {Tod} from '../../engine/look/look';\n"
    takes_hdr = "import {K, type Take, type Kick, type Whip, type Flash, type Props} from '../../engine/camera/takes_api';\n"
    set_hdr = (
        "import React from 'react';\n"
        "import '@react-three/fiber';\n"
        "import * as THREE from 'three';\n"
        "import type {Tod} from '../../engine/look/look';\n"
        "import {useMats, type Mats} from '../../engine/kits/grocery/store';\n"
        "import {Suburb, RCar} from '../../engine/kits/suburb/suburb';\n"
        "import {Town, StreetClock} from '../../engine/kits/downtown/town';\n"
        "import {IceCreamTruck} from '../../engine/kits/suburb/icecream';\n"
        "import {House, HOUSE} from '../../engine/kits/suburb/house';\n"
        "import {Lying, Duvet, Notes} from '../../engine/kits/suburb/bedroom';\n"
        "import {Roblox, robloxPoint, type RWho, type RExpr, type RobloxP} from '../../engine/chars/roblox';\n"
        "import {shotAt, SHOT_REAL} from '../../engine/core/clock';\n"
        "import type {Stage} from './stage';\n"
        "import {ROOM_P, TP} from './solids';\n"
        "import {TAKES} from './takes';\n"
        "import {MOUTH} from './mouth';\n"
    )

    def _strip_imports(src):
        lines = [ln for ln in src.splitlines() if not re.match(r"^\s*import\s+", ln)]
        return "\n".join(lines).lstrip()

    prompt = coder_prompt
    for attempt in range(1, 10):
        try:
            res = _call_llm_json(prompt, temperature=0.4, max_tokens=8192)
            look_ts = res.get("look_ts")
            takes_ts = res.get("takes_ts")
            set_tsx = res.get("set_tsx")
            if not (isinstance(look_ts, str) and isinstance(takes_ts, str) and isinstance(set_tsx, str)):
                raise ValueError("Missing look_ts / takes_ts / set_tsx strings")

            with open(os.path.join(vid_dir, "look.ts"), "w", encoding="utf-8") as f:
                f.write(look_hdr + _strip_imports(look_ts))
            with open(os.path.join(vid_dir, "takes.ts"), "w", encoding="utf-8") as f:
                f.write(takes_hdr + _strip_imports(takes_ts))
            with open(os.path.join(vid_dir, "set.tsx"), "w", encoding="utf-8") as f:
                f.write(set_hdr + _strip_imports(set_tsx))

            tsc_res = subprocess.run(
                [npx_bin, "tsc", "-p", f"src/videos/{VIDEO_ID}/tsconfig.json"],
                cwd=V6_DIR, env=merged_env, capture_output=True, text=True,
            )
            if tsc_res.returncode == 0:
                gate_probe = subprocess.run(
                    [npx_bin, "tsx", "--tsconfig", f"src/videos/{VIDEO_ID}/tsconfig.json", "src/engine/check/gates.ts"],
                    cwd=V6_DIR, env=merged_env, capture_output=True, text=True,
                )
                if "GATES:" in (gate_probe.stdout or "") or gate_probe.returncode == 0:
                    print(f"Custom Version 6 TypeScript + Gates probe PASSED (attempt {attempt})", flush=True)
                    return True
                err_msg = ((gate_probe.stdout or "") + "\n" + (gate_probe.stderr or ""))[-1500:]
                print(f"Custom V6 gates probe attempt {attempt} failed:\n{err_msg}", flush=True)
            else:
                err_msg = ((tsc_res.stdout or "") + "\n" + (tsc_res.stderr or ""))[-1500:]
                print(f"Custom V6 tsc attempt {attempt} failed:\n{err_msg}", flush=True)
            prompt = f"{coder_prompt}\n\nFIX THESE ERRORS FROM YOUR PREVIOUS ATTEMPT (do NOT write import lines, they are prepended automatically):\n{err_msg}"
            time.sleep(2)
        except Exception as exc:
            print(f"Custom V6 coder attempt {attempt} warning: {exc}", flush=True)
            time.sleep(2)

    print("Restoring safe auto_roblox fallback files...", flush=True)
    for fn, content in backups.items():
        with open(os.path.join(vid_dir, fn), "w", encoding="utf-8") as f:
            f.write(content)
    return False


def _call_gemini_vision_json(prompt, image_path):
    """Send a contact sheet image + prompt to Gemini Vision and return parsed JSON."""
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


def qa_and_autofix_v6(npx_bin, env_v6):
    """Run gates.ts auto-fix loop + fast Preview contact-sheet Vision QA before full render."""
    story_data = load_json(STORY_JSON_PATH)
    shots = story_data.get("shots") or []
    by_name = {s["name"]: s for s in shots}

    # 1. Gates check + deterministic camera/spacing auto-fix
    merged_env = os.environ.copy()
    merged_env.update(env_v6)
    for g_round in range(2):
        res = subprocess.run(
            [npx_bin, "tsx", "--tsconfig", f"src/videos/{VIDEO_ID}/tsconfig.json", "src/engine/check/gates.ts"],
            cwd=V6_DIR, env=merged_env, capture_output=True, text=True,
        )
        out_txt = (res.stdout or "") + "\n" + (res.stderr or "")
        print(out_txt.strip(), flush=True)
        bad_names = set(re.findall(r"(?:CAMIN|OCCL|CROP|CAMFACE|LOGIC)\s+(s\d+)", out_txt))
        if not bad_names or g_round == 1:
            break
        print(f"Auto-fixing gate issues on shots: {sorted(bad_names)}", flush=True)
        for sname in bad_names:
            sh = by_name.get(sname)
            if not sh:
                continue
            sh["size"] = "CU"
            sh["az"] = 0
            sh["el"] = 6
            sh["fov"] = 52
            sh["sub"][3] = 0.5
            if len(sh.get("actors") or []) > 1:
                sh["actors"][1]["p"][0] = round(sh["actors"][0]["p"][0] + 1.5, 2)
        save_json(STORY_JSON_PATH, story_data)

    # 2. Bundle once & run fast Preview contact-sheet Vision QA on 4 key shots (Hook, World, Crisis, Twist)
    bundle_dir = os.path.join(V6_DIR, "out", "bundle")
    shutil.rmtree(bundle_dir, ignore_errors=True)
    run_cmd([npx_bin, "remotion", "bundle", "src/index.ts", bundle_dir], env=env_v6, check=False)
    entry_src = bundle_dir if os.path.exists(bundle_dir) else "src/index.ts"

    qa_dir = os.path.join(PUBLIC_AUTO_DIR, "qa")
    os.makedirs(qa_dir, exist_ok=True)
    sample_shots = shots[:20]
    stills = []
    for idx, sh in enumerate(sample_shots):
        mid_f = max(0, int(round(((sh["t0"] + sh["t1"]) * 0.5) * 30)))
        out_img = os.path.join(qa_dir, f"q_{idx:02d}.jpg")
        print(f"QA still {idx + 1}/{len(sample_shots)} ({sh['name']} @ f={mid_f})...", flush=True)
        cmd = [
            npx_bin, "remotion", "still", entry_src, "Preview", out_img,
            f"--frame={mid_f}", "--image-format=jpeg", "--jpeg-quality=75", "--timeout=120000",
        ]
        if sys.platform.startswith("linux"):
            cmd.append("--gl=swangle")
        r_still = subprocess.run(cmd, cwd=V6_DIR, env=merged_env, capture_output=True, text=True)
        if r_still.returncode == 0 and os.path.exists(out_img):
            stills.append((sh["name"], out_img))

    if not stills:
        shutil.rmtree(qa_dir, ignore_errors=True)
        return

    sheet_path = os.path.join(qa_dir, "qa_sheet.jpg")
    cols = min(4, len(stills))
    rows = math.ceil(len(stills) / cols)
    run_cmd([
        "ffmpeg", "-y", "-loglevel", "error", "-i", os.path.join(qa_dir, "q_%02d.jpg"),
        "-vf", f"scale=270:-1,tile={cols}x{rows}:padding=4:color=white", "-frames:v", "1", sheet_path,
    ], cwd=V6_DIR, check=False)

    if os.path.exists(sheet_path):
        shot_summary = [{"name": nm, "scene": by_name[nm]["scene"], "night": by_name[nm]["night"], "line": by_name[nm]["why"]} for nm, _ in stills]
        qa_prompt = f"""You are the Visual QA Director inspecting this contact sheet (left-to-right, top-to-bottom) for these shots:
{json.dumps(shot_summary)}

Identify ONLY shots where:
- A wall, door, furniture, or object blocks the character
- The character is off-screen, cut off, or pitch-black unreadable

Return ONLY valid JSON:
{{"fixes": [{{"name": "s3", "size": "CU", "az": 0, "fov": 52, "night": false}}]}}
If all shots look clear and well-framed, return {{"fixes": []}}."""
        qa_res = _call_gemini_vision_json(qa_prompt, sheet_path)
        fixes = (qa_res or {}).get("fixes") or []
        if isinstance(fixes, list) and fixes:
            applied = []
            for fx in fixes:
                if not isinstance(fx, dict):
                    continue
                sh = by_name.get(fx.get("name"))
                if not sh:
                    continue
                if fx.get("size") in VALID_SIZES:
                    sh["size"] = fx["size"]
                    sh["sub"][3] = 0.5 if fx["size"] in {"CU", "ECU"} else 1.25
                if isinstance(fx.get("az"), (int, float)):
                    sh["az"] = max(-25, min(25, int(fx["az"])))
                if isinstance(fx.get("fov"), (int, float)):
                    sh["fov"] = max(36, min(55, int(fx["fov"])))
                if isinstance(fx.get("night"), bool):
                    sh["night"] = fx["night"]
                applied.append(sh["name"])
            if applied:
                save_json(STORY_JSON_PATH, story_data)
                print(f"Applied Gemini Vision QA fixes to shots: {applied}", flush=True)

    shutil.rmtree(qa_dir, ignore_errors=True)


def main():
    parser = argparse.ArgumentParser(description="BlockyWeird Version 6 Roblox Pipeline")
    parser.add_argument("--mode", choices=["short", "film"], default=os.environ.get("RUN_MODE", "short"))
    args = parser.parse_args()
    run_mode = args.mode
    is_film = (run_mode == "film")
    print(f"=== BlockyWeird Version 6 Roblox Mode: {run_mode.upper()} ===", flush=True)

    if os.environ.get("CLIENT_SECRETS_JSON"):
        with open(os.path.join(BASE_DIR, "client_secrets.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["CLIENT_SECRETS_JSON"])
    if os.environ.get("TOKEN_JSON"):
        with open(os.path.join(BASE_DIR, "token.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["TOKEN_JSON"])

    used_topics = load_json(USED_PATH, [])
    npx_bin = shutil.which("npx") or "npx"

    try:
        raw_story = None
        for attempt in range(1, 5):
            try:
                raw_story = generate_v6_story(used_topics, run_mode=run_mode)
                if not isinstance(raw_story.get("youtube"), dict):
                    raise ValueError("Missing youtube metadata")
                break
            except Exception as exc:
                print(f"Story generation attempt {attempt} failed: {exc}", flush=True)
                if attempt == 4:
                    raise
                time.sleep(4)

        shutil.rmtree(PUBLIC_AUTO_DIR, ignore_errors=True)
        story_data = synthesize_and_build_v6_data(raw_story)

        env_v6 = {
            "VIDEO": VIDEO_ID,
            "REMOTION_FAST": "1",
            "REMOTION_W": "1280" if is_film else "720",
            "REMOTION_H": "720" if is_film else "1280",
        }
        qa_and_autofix_v6(npx_bin, env_v6)

        out_dir = os.path.join(V6_DIR, "out")
        os.makedirs(out_dir, exist_ok=True)
        final_mp4 = os.path.join(out_dir, "final.mp4")
        if os.path.exists(final_mp4):
            os.remove(final_mp4)

        render_cmd = [npx_bin, "remotion", "render", "src/index.ts", "Video", final_mp4, "--concurrency=2", "--timeout=180000"]
        if sys.platform.startswith("linux"):
            render_cmd.append("--gl=swangle")
        run_cmd(render_cmd, env=env_v6, retries=2, delay=8)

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
        topic = str(raw_story.get("title") or "In This Town")[:60]
        if is_film:
            title = str(yt.get("title") or f"{topic} | Roblox 3D Movie").replace("#Shorts", "").strip()
            desc = str(yt.get("description") or f"{raw_story.get('logline', '')}\n\n#RobloxMovie #3DAnimation").replace("#Shorts", "").strip()
            tags = yt.get("tags") or ["roblox movie", "3d animation", "in this town"]
            cat_id = "1"
        else:
            title = yt.get("title") or f"{topic} #Shorts"
            desc = yt.get("description") or f"{raw_story.get('logline', '')}\n\n#Shorts #RobloxStory #3DAnimation"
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
