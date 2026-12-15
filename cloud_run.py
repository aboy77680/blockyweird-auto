import argparse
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
KIT_DIR = os.path.join(BASE_DIR, "shane_kit")
USED_PATH = os.path.join(BASE_DIR, "used_topics.json")
NTFY_TOPIC = "blockyweird-ammar-alerts"

VALID_RIGS = {"guy", "pal", "mayor", "bot", "drg", "grf", "cat", "owl", "fox", "bun", "ham", "dwayne", "ex0", "ex1", "ex2", "ex3"}
VALID_ACTS = {"idle", "walk", "run", "wave", "cheer", "panic", "point", "think", "sit", "throw", "jump"}
VALID_EYES = {"normal", "happy", "closed", "wide", "half"}
VALID_MOUTHS = {"smile", "frown", "flat", "wavy", "o", "talk", "grin", "laugh", "open"}
VALID_BROWS = {"up", "angry", "sad", "flat"}
VALID_MOODS = {"day", "gold", "atk"}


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


def run_cmd(cmd, cwd=KIT_DIR, env=None, retries=1, delay=5):
    merged_env = os.environ.copy()
    if env:
        merged_env.update(env)
    for attempt in range(1, retries + 1):
        print(">>", " ".join(cmd), flush=True)
        res = subprocess.run(cmd, cwd=cwd, env=merged_env)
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
        for m in ("gemini-2.5-pro", "gemini-2.5-flash", "gemini-2.0-flash"):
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


def generate_shane_script(used_topics, run_mode="short"):
    """Stage 1: Write a 60s comedy Short (or 3-min 16:9 film) in Shane Toon-3D format."""
    is_film = (run_mode == "film")
    used_list = "\n".join(f"- {t}" for t in used_topics[-25:])
    word_range = "320-400" if is_film else "140-175"
    phrase_range = "32-40" if is_film else "18-24"
    yt_hint = (
        'Title like "In This Town, My Pet Saved Everyone | Roblox 3D Movie" (NO #Shorts).'
        if is_film
        else 'Title with 1 emoji + "#Shorts", e.g. "My Pet Rock Beat A Giant Robot 😳 #Shorts".'
    )

    prompt = f"""You write viral "Coded 3D Toon Short" comedy stories (like "Death Is My Roommate" & "In This Town, Mine Is a Rock") in AI-with-Shane style.

DO NOT REPEAT THESE USED TOPICS:
{used_list}

AVAILABLE CHARACTERS IN OUR TOWN SQUARE:
- Narrator lead: `guy` (blue hoodie hero)
- Co-star options (pick 1 main co-star): `bot` (giant killer robot), `drg` (dragon), `grf` (griffin), `cat` (flying cat), `fox`, `bun` (bunny), `owl`, `dwayne` (talking pet rock), `mayor` (pompous mayor), `pal` (best friend).
- Supporting crowd: `ex0..ex7` (townspeople).

STRUCTURE ({phrase_range} phrases, {word_range} words TOTAL):
1. HOOK (0-3s): Shocking/absurd first-person hook ("In this town, ...").
2. RULE OF THREE (3-25s): Escalating comedic mishaps with your absurd co-star while everyone else (`pal`, `ex0..ex3`) has something cooler.
3. TURNING POINT (25-50s): Conflict erupts (`bot` attacks town, `mayor` tries to ban you, race or showdown!).
4. IRONIC TWIST (50s-end): The absurd weak co-star accidentally wins/saves the day in a dry, deadpan twist!

RULES:
- Output `phrases` as a JSON array of `["N" | "C", "spoken sentence"]` (`"N"` = narrator, `"C"` = co-star's short quoted reply).
- Use straight ASCII quotes/apostrophes only, write numbers as words ("five", "twenty"), NO dashes/hyphens (use spaces).
- {yt_hint}

Return ONLY valid JSON:
{{
  "topic": "Short 5-7 word premise",
  "co_star": "drg",
  "phrases": [
    ["N", "In this town, everyone gets matched with a guardian monster."],
    ["C", "Technically I am fun sized."],
    ["N", "Everyone got dragons. I got a coughing pigeon."]
  ],
  "youtube": {{
    "title": "...",
    "description": "...",
    "tags": ["roblox story", "3d animation", "in this town", "funny shorts"]
  }}
}}"""

    res = _call_llm_json(prompt, temperature=0.88, max_tokens=2200)
    raw_phrases = res.get("phrases") or []
    clean_phrases = []
    for item in raw_phrases:
        if not isinstance(item, list) or len(item) < 2:
            continue
        sp = "C" if str(item[0]).upper() == "C" else "N"
        txt = str(item[1]).replace("\u2018", "'").replace("\u2019", "'").replace("\u201c", '"').replace("\u201d", '"')
        txt = re.sub(r"[\u2010-\u2015\u2212-]+", " ", txt)
        txt = re.sub(r"\s+", " ", txt).strip().strip('"')
        if txt:
            clean_phrases.append([sp, txt])
    total_w = sum(len(p[1].split()) for p in clean_phrases)
    min_w = 220 if is_film else 105
    if total_w < min_w or len(clean_phrases) < 10:
        raise ValueError(f"Shane Stage 1 too short ({total_w} words, {len(clean_phrases)} phrases)")
    res["phrases"] = clean_phrases
    if res.get("co_star") not in VALID_RIGS:
        res["co_star"] = "pal"
    return res


CO_VOICES = {
    "cat": "af_bella",
    "bun": "af_bella",
    "fox": "af_bella",
    "owl": "af_sky",
    "ham": "af_sky",
    "bot": "am_fenrir",
    "drg": "am_fenrir",
    "grf": "am_fenrir",
    "pal": "am_michael",
    "dwayne": "am_michael",
    "mayor": "am_michael",
}
GIANT_RIGS = {"bot", "drg", "grf"}


def synthesize_and_align_shane(phrases, run_mode="short", co_star="pal"):
    """Synthesize Kokoro VO (distinct narrator & co-star voices), align words, and write data.js + vo.wav."""
    import numpy as np
    import soundfile as sf
    from kokoro_onnx import Kokoro
    from faster_whisper import WhisperModel

    is_film = (run_mode == "film")
    co_voice = CO_VOICES.get(co_star, "am_michael")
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

    sr_out = 24000
    pause_samples = np.zeros(int(sr_out * 0.16), dtype=np.float32)
    all_audio = []
    words_out = []   # [start, end, display_word, speaker]
    phrase_spans = []  # {"i", "sp", "t0", "t1", "text"}
    t = 0.0

    for idx, (sp, text) in enumerate(phrases):
        spd = 1.08 if sp == "C" else 1.04
        v_name = co_voice if sp == "C" else "am_adam"
        samples, sr = tts.create(text, voice=v_name, speed=spd, lang="en-us")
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
            samples = samples[max(0, int(nz[0]) - int(0.03 * sr_out)):min(len(samples), int(nz[-1]) + int(0.05 * sr_out))]
        dur = len(samples) / sr_out

        a16 = np.interp(
            np.linspace(0, len(samples) - 1, max(1, int(len(samples) * 16000 / sr_out))),
            np.arange(len(samples)),
            samples,
        ).astype(np.float32)
        segs, _ = whisper.transcribe(a16, word_timestamps=True, vad_filter=False, language="en")
        w_found = [
            (round(t + float(w.start), 2), round(t + float(w.end), 2), w.word.strip())
            for seg in segs for w in seg.words if w.word.strip()
        ]
        if not w_found:
            toks = text.split()
            step = dur / max(1, len(toks))
            w_found = [(round(t + k * step, 2), round(t + (k + 1) * step, 2), tk) for k, tk in enumerate(toks)]

        for w0, w1, wd in w_found:
            words_out.append([w0, max(w0 + 0.05, w1), wd, sp])

        phrase_spans.append({"i": idx, "sp": sp, "t0": round(t, 2), "t1": round(t + dur, 2), "text": text})
        all_audio.append(samples)
        t += dur
        if idx < len(phrases) - 1:
            all_audio.append(pause_samples)
            t += 0.16

    audio_dur = round(t, 2)
    total = round(audio_dur + 0.5, 2)

    # Caption chunks: <= 3 words, break on punctuation or speaker change (matches align.py)
    chunks = []
    cur = []
    for i, w in enumerate(words_out):
        cur.append(i)
        nx = words_out[i + 1] if i + 1 < len(words_out) else None
        if len(cur) == 3 or re.search(r"[.,?!…]$", w[2]) or not nx or nx[3] != w[3]:
            chunks.append([words_out[cur[0]][0], words_out[cur[-1]][1], cur])
            cur = []

    full = np.concatenate(all_audio)
    vo_wav = os.path.join(KIT_DIR, "vo.wav")
    sf.write(vo_wav, full, sr_out)

    # 30fps loudness envelope for talk(t) lip sync
    hop = int(sr_out / 30)
    n_env = int(total * 30) + 2
    env_vals = [
        float(np.sqrt(np.mean(full[f * hop:min(len(full), (f + 1) * hop)] ** 2))) if f * hop < len(full) else 0.0
        for f in range(n_env)
    ]
    arr = np.array(env_vals)
    pos_vals = arr[arr > 0.01]
    scale = float(np.percentile(pos_vals, 95)) if len(pos_vals) else 1.0
    env_norm = [round(float(x), 2) for x in np.clip(arr / max(1e-6, scale), 0, 1)]

    vw, vh = (854, 480) if is_film else (720, 1280)
    data_js = (
        f"export const WORDS={json.dumps(words_out)};\n"
        f"export const CHUNKS={json.dumps(chunks)};\n"
        f"export const ENV={json.dumps(env_norm)};\n"
        f"export const AUDIO_DUR={audio_dur:.2f};\n"
        f"export const VIDEO_W={vw};\n"
        f"export const VIDEO_H={vh};\n"
    )
    with open(os.path.join(KIT_DIR, "data.js"), "w", encoding="utf-8") as f:
        f.write(data_js)
    print(f"Aligned {len(words_out)} words, {len(chunks)} chunks, dur={audio_dur:.2f}s -> data.js, vo.wav", flush=True)
    return phrase_spans, audio_dur


def mix_shane_audio(story_data, audio_dur):
    """Mix vo.wav with background music (bg.mp3) and shot-synced SFX into shane_kit/mix.wav."""
    total = round(audio_dur + 0.5, 2)
    vo_wav = os.path.join(KIT_DIR, "vo.wav")
    mix_wav = os.path.join(KIT_DIR, "mix.wav")
    bg_mp3 = os.path.join(BASE_DIR, "roblox_shorts", "audio", "bg.mp3")
    sfx_dir = os.path.join(BASE_DIR, "in-this-town-3d", "assets", "sfx")

    inputs = ["-i", vo_wav]
    filters = [f"[0:a]aformat=channel_layouts=stereo,aresample=44100,apad=whole_dur={total},volume=1.05[vo]"]
    mix_labels = ["[vo]"]

    if os.path.exists(bg_mp3):
        fade_st = max(0.2, total - 1.2)
        inputs.extend(["-stream_loop", "-1", "-i", bg_mp3])
        filters.append(
            f"[1:a]aformat=channel_layouts=stereo,aresample=44100,atrim=0:{total},"
            f"afade=t=in:st=0:d=0.4,afade=t=out:st={fade_st:.2f}:d=1.2,volume=0.14[bg]"
        )
        mix_labels.append("[bg]")

    sfx_events = []
    for idx, sh in enumerate(story_data.get("shots") or []):
        t_ms = max(0, int(round(sh.get("t0", 0) * 1000)))
        fx = sh.get("fx") or {}
        if fx.get("impact"):
            sfx_events.append((t_ms, "impact.wav", 0.45))
        elif fx.get("flash"):
            sfx_events.append((t_ms, "flash.wav", 0.35))
        elif fx.get("confetti"):
            sfx_events.append((t_ms, "cheer.wav", 0.35))
        elif any((a or {}).get("act") == "jump" for a in (sh.get("actors") or {}).values()):
            sfx_events.append((t_ms, "boing.wav", 0.32))
        elif any((a or {}).get("act") == "panic" for a in (sh.get("actors") or {}).values()):
            sfx_events.append((t_ms, "gasp_hit.wav", 0.32))
        elif idx > 0 and idx % 3 == 0:
            sfx_events.append((t_ms, "whoosh.wav", 0.25))

    sfx_idx = len(inputs) // 2
    for t_ms, fname, vol in sfx_events[:18]:
        fpath = os.path.join(sfx_dir, fname)
        if not os.path.exists(fpath):
            continue
        inputs.extend(["-i", fpath])
        lbl = f"[s{sfx_idx}]"
        filters.append(
            f"[{sfx_idx}:a]aformat=channel_layouts=stereo,aresample=44100,"
            f"adelay={t_ms}|{t_ms},volume={vol}[{lbl[1:-1]}]"
        )
        mix_labels.append(lbl)
        sfx_idx += 1

    if len(mix_labels) == 1:
        run_cmd([
            "ffmpeg", "-y", "-loglevel", "error", "-i", vo_wav,
            "-af", f"aformat=channel_layouts=stereo,apad=whole_dur={total},loudnorm=I=-14:TP=-1.5:LRA=11",
            "-ar", "44100", "-t", str(total), mix_wav,
        ])
    else:
        n_mix = len(mix_labels)
        fc = ";".join(filters) + f";{''.join(mix_labels)}amix=inputs={n_mix}:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[out]"
        run_cmd([
            "ffmpeg", "-y", "-loglevel", "error", *inputs,
            "-filter_complex", fc, "-map", "[out]", "-ar", "44100", "-t", str(total), mix_wav,
        ])
    print(f"Mixed audio -> mix.wav ({len(mix_labels) - 1} music/sfx layers)", flush=True)


def direct_shane_shots(stage1, phrase_spans):
    """Stage 2: Choreograph every phrase using Shane Toon-3D characters, camera mv(box), and FX."""
    co = stage1["co_star"]
    batch_size = 15
    raw_shots = []
    for start_i in range(0, len(phrase_spans), batch_size):
        if start_i > 0:
            time.sleep(3)
        batch = phrase_spans[start_i:start_i + batch_size]
        prompt = f"""You choreograph 3D Toon Roblox shots in `shane_kit` for phrases {batch[0]['i']}..{batch[-1]['i']}.
Main lead: `guy`. Co-star: `{co}`. Townspeople: `pal`, `mayor`, `ex0`, `ex1`, `ex2`, `ex3`.

PHRASES:
{json.dumps(batch, separators=(",", ":"), ensure_ascii=False)}

VALID OPTIONS:
- `act`: {sorted(VALID_ACTS)} (use `walk`/`run` with `[x,z]` -> `[toX,toZ]`, `panic`, `cheer`, `jump`, `wave`, `throw`!)
- `eyes`: {sorted(VALID_EYES)} | `mouth`: {sorted(VALID_MOUTHS)} | `brow`: {sorted(VALID_BROWS)}
- `mood`: `day` | `gold` | `atk` (attack/danger)
- `cam`: `{{"on":["guy","{co}"], "head": "guy" (optional closeup), "wideTown": true (optional), "from":{{"yaw":-0.4,"pitch":0.1,"zoom":1.15,"fov":36,"roll":0}}, "to":{{"yaw":0.3,"pitch":0.2,"zoom":1.05}}, "shake":0.1}}`
  * NEVER repeat the same `yaw` sign/angle in consecutive shots! Vary close-ups (`head`), two-shots, low angles (`pitch: -0.25`), high angles (`pitch: 0.55`).
- `fx`: `{{"confetti": true, "speed": true, "flash": true, "dust": true, "impact": "BOOM!"}}` (use sparingly on big moments!).

Return ONLY valid JSON:
{{
  "shots": [
    {{
      "i": {batch[0]['i']},
      "mood": "day",
      "actors": {{
        "guy": {{"x": 0, "z": 2, "ry": 0.1, "act": "walk", "toX": 1.2, "toZ": 2.4, "eyes": "wide", "mouth": "open", "brow": "up"}},
        "{co}": {{"x": -1.6, "z": 2.2, "ry": -0.2, "act": "idle", "talk": true}}
      }},
      "extras": [[-3, 0.5, 0.3], [3, -0.5, -0.4]],
      "cam": {{"on": ["guy", "{co}"], "from": {{"yaw": -0.45, "pitch": -0.15, "zoom": 1.15, "fov": 38}}, "to": {{"yaw": 0.2, "zoom": 1.02}}}},
      "fx": {{"impact": "WHAT?!"}}
    }}
  ]
}}"""
        res = _call_llm_json(prompt, temperature=0.68, max_tokens=2100)
        raw_shots.extend(res.get("shots") or [])
    return raw_shots


def _to_float(val, default):
    """Safely coerce an LLM JSON value to float, rejecting booleans and non-numeric strings."""
    if isinstance(val, bool) or val is None:
        return default
    try:
        return float(val)
    except (TypeError, ValueError):
        return default


def sanitize_shane_shots(stage1, raw_shots, phrase_spans, audio_dur):
    """Guarantee continuous t0..t1 coverage across all phrases with safe varied camera angles & lively motion."""
    co = stage1["co_star"]
    by_i = {s.get("i"): s for s in raw_shots if isinstance(s, dict) and isinstance(s.get("i"), int)}

    shots = []
    yaw_presets = [(-0.45, 0.15), (0.5, -0.1), (-0.25, 0.35), (0.35, -0.35), (-0.7, 0.1)]
    pitch_presets = [0.12, -0.18, 0.42, 0.05, 0.25]

    for idx, ph in enumerate(phrase_spans):
        t0 = 0.0 if idx == 0 else round(max(0.0, ph["t0"] - 0.05), 2)
        if idx < len(phrase_spans) - 1:
            t1 = round(max(t0 + 0.35, phrase_spans[idx + 1]["t0"] - 0.05), 2)
        else:
            t1 = round(audio_dur + 0.5, 2)

        rs = by_i.get(idx, {})
        mood = rs.get("mood") if rs.get("mood") in VALID_MOODS else ("atk" if "danger" in ph["text"].lower() else "day")

        actors = {}
        raw_actors = rs.get("actors") if isinstance(rs.get("actors"), dict) else {}
        for k_i, (nm, cfg) in enumerate(raw_actors.items()):
            if nm not in VALID_RIGS or not isinstance(cfg, dict):
                continue
            act_name = cfg.get("act") if cfg.get("act") in VALID_ACTS else "idle"
            x = max(-9.0, min(9.0, _to_float(cfg.get("x"), (-1.4 if k_i else 0.9))))
            z = max(-4.0, min(9.0, _to_float(cfg.get("z"), 2.0)))
            if abs(x) < 3.1 and -9.1 < z < -2.9:
                z = -2.3
            is_move = act_name in {"walk", "run"}
            a_obj = {
                "x": round(x, 2),
                "z": round(z, 2),
                "act": act_name,
                "eyes": cfg.get("eyes") if cfg.get("eyes") in VALID_EYES else "normal",
                "mouth": cfg.get("mouth") if cfg.get("mouth") in VALID_MOUTHS else ("open" if ph["sp"] == "C" else "smile"),
            }
            if not is_move:
                default_ry = -0.32 if nm == "guy" else (0.32 if k_i else 0.0)
                a_obj["ry"] = round(_to_float(cfg.get("ry"), default_ry), 2)
            if cfg.get("brow") in VALID_BROWS:
                a_obj["brow"] = cfg["brow"]
            if cfg.get("sweat"):
                a_obj["sweat"] = True
            if cfg.get("blush"):
                a_obj["blush"] = True
            if (ph["sp"] == "C" and nm == co) or (ph["sp"] == "N" and nm == "guy"):
                a_obj["talk"] = True
            elif cfg.get("talk") and ph["sp"] == "C":
                a_obj["talk"] = True
            if is_move:
                tx = max(-9.0, min(9.0, _to_float(cfg.get("toX"), x + (1.8 if k_i == 0 else -1.4))))
                tz = max(-3.5, min(9.0, _to_float(cfg.get("toZ"), z + 0.6)))
                if abs(tx) < 3.1 and -9.1 < tz < -2.9:
                    tz = -2.2
                a_obj["toX"] = round(tx, 2)
                a_obj["toZ"] = round(tz, 2)
            actors[nm] = a_obj

        if not actors:
            acts_cycle = ["walk", "point", "panic", "wave", "cheer", "jump"]
            actors["guy"] = {
                "x": 1.0, "z": 2.2, "act": acts_cycle[idx % len(acts_cycle)],
                "toX": 2.2, "toZ": 2.6, "talk": ph["sp"] == "N",
                "eyes": "wide" if idx % 3 == 0 else "normal",
                "mouth": "open" if idx % 2 == 0 else "grin", "brow": "up" if idx % 2 == 0 else "flat",
            }
            actors[co] = {
                "x": -1.3, "z": 2.0, "ry": 0.32, "act": "jump" if idx % 3 == 1 else "idle",
                "talk": ph["sp"] == "C", "eyes": "normal", "mouth": "smile",
            }

        # Enforce minimum 1.6 stud separation so actors never clip into each other
        placed = []
        for nm, a_obj in actors.items():
            for px, pz in placed:
                dx, dz = a_obj["x"] - px, a_obj["z"] - pz
                dist = math.hypot(dx, dz)
                if dist < 1.6:
                    a_obj["x"] = round(max(-9.0, min(9.0, px + (1.8 if dx >= 0 else -1.8))), 2)
            placed.append((a_obj["x"], a_obj["z"]))

        actor_keys = list(actors.keys())
        rc = rs.get("cam") if isinstance(rs.get("cam"), dict) else {}
        y0, y1 = yaw_presets[idx % len(yaw_presets)]
        p0 = pitch_presets[idx % len(pitch_presets)]
        rc_from = rc.get("from") if isinstance(rc.get("from"), dict) else {}
        rc_to = rc.get("to") if isinstance(rc.get("to"), dict) else {}
        cam_on = [a for a in (rc.get("on") or actor_keys) if a in actor_keys] or actor_keys
        if ph["sp"] == "N" and "guy" in actor_keys and any(g in cam_on for g in GIANT_RIGS) and idx % 3 != 0:
            cam_on = ["guy"]
        z_start, z_end = (1.04, 1.18) if idx % 2 == 0 else (1.16, 1.03)
        cam_obj = {
            "on": cam_on,
            "from": {
                "yaw": round(_to_float(rc_from.get("yaw"), y0), 2),
                "pitch": round(max(-0.35, min(1.2, _to_float(rc_from.get("pitch"), p0))), 2),
                "zoom": round(max(1.0, min(2.0, _to_float(rc_from.get("zoom"), z_start))), 2),
                "fov": round(max(24, min(55, _to_float(rc_from.get("fov"), 35))), 1),
            },
            "to": {
                "yaw": round(_to_float(rc_to.get("yaw"), y1), 2),
                "pitch": round(max(-0.35, min(1.2, _to_float(rc_to.get("pitch"), p0 + 0.06))), 2),
                "zoom": round(max(1.0, min(2.0, _to_float(rc_to.get("zoom"), z_end))), 2),
            },
            "hand": 1,
        }
        if rc.get("head") in actor_keys:
            cam_obj["head"] = rc["head"]
        elif idx % 4 == 2:
            cam_obj["head"] = co if (ph["sp"] == "C" and co in actor_keys) else ("guy" if "guy" in actor_keys else actor_keys[0])
        if idx == 0 or (rc.get("wideTown") and idx % 5 == 0):
            cam_obj["wideTown"] = True
        shake_val = _to_float(rc.get("shake"), 0.0)
        if 0 < shake_val <= 0.3:
            cam_obj["shake"] = round(shake_val, 2)

        sh = {"t0": t0, "t1": t1, "mood": mood, "actors": actors, "cam": cam_obj}
        if isinstance(rs.get("extras"), list) and idx % 2 == 0:
            ex_clean = []
            for ex in rs["extras"][:4]:
                if isinstance(ex, list) and len(ex) >= 2:
                    ex_x = _to_float(ex[0], None)
                    ex_z = _to_float(ex[1], None)
                    ex_ry = _to_float(ex[2] if len(ex) > 2 else 0.0, 0.0)
                    if ex_x is not None and ex_z is not None:
                        ex_clean.append([round(ex_x, 2), round(ex_z, 2), round(ex_ry, 2)])
            if ex_clean:
                sh["extras"] = ex_clean
        rfx = rs.get("fx") if isinstance(rs.get("fx"), dict) else {}
        fx_out = {}
        for k_fx in ("confetti", "speed", "flash", "dust"):
            if rfx.get(k_fx):
                fx_out[k_fx] = True
        if isinstance(rfx.get("impact"), str) and rfx["impact"].strip():
            fx_out["impact"] = rfx["impact"].strip()[:16].upper()
        if fx_out:
            sh["fx"] = fx_out
        shots.append(sh)

    return {"shots": shots}


def build_film_js(story_data):
    """Assemble shane_kit/film.js = engine.js + STORY_DATA + shots_auto.js."""
    with open(os.path.join(KIT_DIR, "engine.js"), "r", encoding="utf-8") as f:
        eng = f.read()
    with open(os.path.join(KIT_DIR, "shots_auto.js"), "r", encoding="utf-8") as f:
        runner = f.read()
    assembled = f"{eng}\n\nconst STORY_DATA = {json.dumps(story_data, ensure_ascii=False)};\n\n{runner}\n"
    with open(os.path.join(KIT_DIR, "film.js"), "w", encoding="utf-8") as f:
        f.write(assembled)


def main():
    parser = argparse.ArgumentParser(description="BlockyWeird AI-with-Shane Toon 3D Pipeline")
    parser.add_argument("--mode", choices=["short", "film"], default=os.environ.get("RUN_MODE", "short"))
    args = parser.parse_args()
    run_mode = args.mode
    is_film = (run_mode == "film")
    print(f"=== BlockyWeird Shane Toon-3D Mode: {run_mode.upper()} ===", flush=True)

    if os.environ.get("CLIENT_SECRETS_JSON"):
        with open(os.path.join(BASE_DIR, "client_secrets.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["CLIENT_SECRETS_JSON"])
    if os.environ.get("TOKEN_JSON"):
        with open(os.path.join(BASE_DIR, "token.json"), "w", encoding="utf-8") as f:
            f.write(os.environ["TOKEN_JSON"])

    used_topics = load_json(USED_PATH, [])
    node_bin = shutil.which("node") or "node"

    try:
        stage1 = None
        for attempt in range(1, 5):
            try:
                stage1 = generate_shane_script(used_topics, run_mode=run_mode)
                if not stage1.get("topic") or not isinstance(stage1.get("youtube"), dict):
                    raise ValueError("Missing topic or youtube metadata")
                break
            except Exception as exc:
                print(f"Stage 1 script attempt {attempt} failed: {exc}", flush=True)
                if attempt == 4:
                    raise
                time.sleep(4)

        for folder in ("parts", "board", "checks", "stills"):
            shutil.rmtree(os.path.join(KIT_DIR, folder), ignore_errors=True)
        final_mp4 = os.path.join(KIT_DIR, "final.mp4")
        if os.path.exists(final_mp4):
            os.remove(final_mp4)

        phrase_spans, audio_dur = synthesize_and_align_shane(
            stage1["phrases"], run_mode=run_mode, co_star=stage1.get("co_star", "pal")
        )

        raw_shots = []
        for d_attempt in range(1, 4):
            try:
                raw_shots = direct_shane_shots(stage1, phrase_spans)
                break
            except Exception as exc:
                print(f"Stage 2 directing attempt {d_attempt} failed: {exc}", flush=True)
                if d_attempt == 3:
                    raise
                time.sleep(4)

        story_data = sanitize_shane_shots(stage1, raw_shots, phrase_spans, audio_dur)
        mix_shane_audio(story_data, audio_dur)
        build_film_js(story_data)

        run_cmd([node_bin, "film-render.js", "board"], env={"CPU": "1"})
        run_cmd([node_bin, "film-render.js", "all"], env={"CPU": "1", "WORKERS": "3"}, retries=2, delay=5)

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

        yt = stage1["youtube"]
        topic = stage1["topic"]
        if is_film:
            title = str(yt.get("title") or f"{topic[:60]} | Roblox 3D Movie").replace("#Shorts", "").strip()
            desc = str(yt.get("description") or f"{topic}\n\n#RobloxMovie #RobloxAnimation #3DAnimation").replace("#Shorts", "").strip()
            tags = yt.get("tags") or ["roblox movie", "3d animation", "roblox story"]
            cat_id = "1"
        else:
            title = yt.get("title") or f"{topic[:55]} #Shorts"
            desc = yt.get("description") or "#Shorts #RobloxStory #3DAnimation #BlockyWeird"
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
