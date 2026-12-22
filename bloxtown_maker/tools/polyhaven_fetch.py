"""Zero-key Poly Haven API (https://api.polyhaven.com) CC0 PBR texture & HDRI auto-fetcher.

Downloads lightweight 1K JPG Diffuse/Normal maps into `assets/textures/ph_<name>_col.jpg` & `_nrm.jpg`
so Bloxtown's existing `sets.tex_mat()` can use real studio-grade CC0 textures with zero API keys
and safe offline fallback.
"""
import json
import os
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEX_DIR = os.path.join(ROOT, "assets", "textures")
UA = "BlockyWeird-Bloxtown/1.0 (https://github.com/aboy77680/blockyweird-auto)"

# Curated verified CC0 Poly Haven texture IDs matched to Movie-Explain themes
THEME_TEXTURES = {
    "bunker": ("concrete_wall_006", "floor_tiles_06"),
    "city": ("red_brick_03", "asphalt_02"),
    "neon": ("metal_plate", "concrete_floor_worn_001"),
    "dusk": ("concrete_wall_008", "concrete_floor_worn_001"),
    "default": ("concrete_wall_006", "asphalt_02"),
}


def _get_json(url, timeout=15):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _download(url, dst, timeout=25):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = resp.read()
    if len(data) < 2048:
        raise RuntimeError(f"Poly Haven file too small: {len(data)} bytes")
    tmp = dst + ".part"
    with open(tmp, "wb") as f:
        f.write(data)
    os.replace(tmp, dst)


def fetch_texture_pair(asset_id, kind_name=None, res="1k"):
    """Download Diffuse + Normal 1K JPG maps for `asset_id` -> returns tex_mat `kind` name or None."""
    kind = kind_name or f"ph_{asset_id}"
    col_dst = os.path.join(TEX_DIR, f"{kind}_col.jpg")
    nrm_dst = os.path.join(TEX_DIR, f"{kind}_nrm.jpg")
    if os.path.exists(col_dst) and os.path.exists(nrm_dst):
        return kind
    try:
        files = _get_json(f"https://api.polyhaven.com/files/{asset_id}")
        diff_url = ((files.get("Diffuse") or {}).get(res) or {}).get("jpg", {}).get("url")
        if not diff_url:
            diff_url = ((files.get("diff") or {}).get(res) or {}).get("jpg", {}).get("url")
        nrm_url = ((files.get("nor_gl") or {}).get(res) or {}).get("jpg", {}).get("url")
        if not diff_url or not nrm_url:
            print(f"Poly Haven missing 1k jpg maps for {asset_id}", flush=True)
            return None
        _download(diff_url, col_dst)
        _download(nrm_url, nrm_dst)
        print(f"Poly Haven CC0 texture cached: {kind} ({asset_id})", flush=True)
        return kind
    except Exception as exc:
        print(f"Poly Haven fetch warning for {asset_id} (using built-in fallback): {exc}", flush=True)
        return None


def get_theme_textures(theme_key="default", indoor=False):
    """Return (wall_kind, floor_kind) usable directly by `sets.tex_mat(...)`."""
    wall_id, floor_id = THEME_TEXTURES.get(theme_key, THEME_TEXTURES["default"])
    wall_fallback = "concrete"
    floor_fallback = "concrete" if indoor else "asphalt"
    wall_kind = fetch_texture_pair(wall_id, kind_name=f"ph_{theme_key}_wall") or wall_fallback
    floor_kind = fetch_texture_pair(floor_id, kind_name=f"ph_{theme_key}_floor") or floor_fallback
    return wall_kind, floor_kind


if __name__ == "__main__":
    import sys
    tkey = sys.argv[1] if len(sys.argv) > 1 else "bunker"
    print(get_theme_textures(tkey, indoor=(tkey in ("bunker", "neon"))))
