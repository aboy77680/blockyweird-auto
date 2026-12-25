"""Sketchfab Data API v3 low-poly GLB auto-fetcher for Bloxtown-Story-Maker.

Uses `SKETCHFAB_API_TOKEN` env var (never hardcoded!) to search free downloadable
low-poly CC0 / CC-BY `.glb` models and cache them in `bloxtown_maker/assets/models/`.
Always returns None cleanly if no token is set, API fails, or model is too heavy,
so Blender falls back safely to procedural prefabs.
"""
import json
import os
import re
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL_DIR = os.path.join(ROOT, "assets", "models")
UA = "BlockyWeird-Bloxtown/1.0 (https://github.com/aboy77680/blockyweird-auto)"

# Clean theme -> Sketchfab search queries matched to Movie-Explain stories
THEME_QUERIES = {
    "door": "low poly bunker door",
    "bunker": "low poly bunker interior",
    "vault": "low poly bank vault",
    "jail": "low poly prison cell interior",
    "prison": "low poly prison cell interior",
    "police": "low poly police station",
    "portal": "low poly sci fi portal room",
    "gate": "low poly sci fi gate",
    "time": "low poly clock tower",
    "clock": "low poly clock room",
    "camera": "low poly retro camera",
    "school": "low poly stylized classroom",
    "classroom": "low poly stylized classroom",
    "kitchen": "low poly modern kitchen",
    "store": "low poly convenience store",
    "mall": "low poly convenience store",
    "living": "low poly cozy living room",
    "house": "low poly farmhouse",
    "money": "low poly bag of money",
    "cash": "low poly bag of money",
    "robot": "low poly robot",
    "drone": "low poly sci fi drone",
    "default": "low poly sci fi room",
}


def _slug(text):
    return re.sub(r"[^a-z0-9]+", "_", str(text or "prop").lower()).strip("_")[:32] or "prop"


def _get_json(url, token=None, timeout=15):
    headers = {"User-Agent": UA}
    if token:
        headers["Authorization"] = f"Token {token}"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _download(url, dst, timeout=45, max_bytes=16 * 1024 * 1024):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = resp.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise RuntimeError(f"Sketchfab GLB exceeds {max_bytes // (1024 * 1024)} MB cap")
    if len(data) < 2048:
        raise RuntimeError(f"Sketchfab GLB too small: {len(data)} bytes")
    tmp = dst + ".part"
    with open(tmp, "wb") as f:
        f.write(data)
    os.replace(tmp, dst)


def pick_query_for_story(story_blob):
    blob = str(story_blob or "").lower()
    for kw, q in THEME_QUERIES.items():
        if kw != "default" and kw in blob:
            return kw, q
    return "default", THEME_QUERIES["default"]


def fetch_model_glb(query, cache_name=None, max_faces=25000):
    """Search & download a free CC0/CC-BY downloadable GLB from Sketchfab -> local path or None."""
    token = os.environ.get("SKETCHFAB_API_TOKEN", "").strip()
    if not token:
        print("Sketchfab: SKETCHFAB_API_TOKEN env var missing/empty (using procedural fallback)", flush=True)
        return None
    slug = _slug(cache_name or query)
    dst = os.path.join(MODEL_DIR, f"sf_{slug}.glb")
    if os.path.exists(dst) and os.path.getsize(dst) > 2048:
        return dst
    try:
        params = urllib.parse.urlencode({
            "type": "models",
            "downloadable": "true",
            "q": query,
            "sort_by": "-likeCount",
            "count": 12,
        })
        res = _get_json(f"https://api.sketchfab.com/v3/search?{params}", token=token)
        candidates = res.get("results") or []
        picked = None
        for item in candidates:
            fc = int(item.get("faceCount") or 0)
            lic = ((item.get("license") or {}).get("slug") or "").lower()
            if fc <= 0 or fc > max_faces:
                continue
            if lic and not any(k in lic for k in ("cc0", "by", "free")):
                continue
            picked = item
            break
        if not picked and candidates:
            for item in candidates:
                if int(item.get("faceCount") or 0) <= max_faces:
                    picked = item
                    break
        if not picked:
            print(f"Sketchfab: no low-poly model found for {query!r}", flush=True)
            return None
        uid = picked.get("uid")
        if not uid:
            return None
        dl = _get_json(f"https://api.sketchfab.com/v3/models/{uid}/download", token=token)
        glb_url = (dl.get("glb") or {}).get("url")
        if not glb_url:
            print(f"Sketchfab: no GLB format available for {uid} ({picked.get('name')})", flush=True)
            return None
        _download(glb_url, dst)
        print(
            f"Sketchfab CC GLB cached: {os.path.basename(dst)} "
            f"({picked.get('name')}, faces={picked.get('faceCount')})",
            flush=True,
        )
        return dst
    except Exception as exc:
        print(f"Sketchfab fetch skipped for {query!r}: {exc}", flush=True)
        return None
