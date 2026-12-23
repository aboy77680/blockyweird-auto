"""After the Blender render: burn flashes + captions, contact sheets, MP4.

Caption look measured on the references (groceries f150, shower f60, at 540x960):
  title  white semibold (Builder Sans-like; we use Segoe UI Variable Semibold Display, tracked -3.5 %), black
         stroke 3 px, faint soft shadow; cap height 22.5 px (4.17 % of width), first baseline at 20 % of height,
         line pitch 39 px, wrapped at 72 % of width. Never animates.
  sub    speaker line "Name: two words": same style at 0.7x cap height, baseline 33.5 px under the title's last
         baseline (or at the single-line position when there is no title). Hard cuts.
  voice  spoken-word caption (slap video): bold grotesk (Arial Bold), white, pop-in 0.78 -> 1.0 in 3 frames
  scream same, red #e8303a
  big    large centre-low text (legacy)
Flash effects (S.effect(t, "flash", color="#ffffff", half=3, peak=1.0)): one full frame at t, then an exponential
fade with a half-life of `half` 30-fps frames (slap f278: 170 -> 157 -> 147 -> 131 ...).
"""
import glob
import math
import os
import subprocess

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WINF = os.environ.get("WINDIR", r"C:\Windows") + r"\Fonts"
TITLE_FONTS = [(os.path.join(WINF, "SegUIVar.ttf"), "Semibold Display"), (os.path.join(WINF, "seguisb.ttf"), None),
               (os.path.join(ROOT, "assets", "fonts", "Montserrat-800.ttf"), None)]
VOICE_FONTS = [(os.path.join(WINF, "arialbd.ttf"), None)] + TITLE_FONTS
# sizes relative to frame width (W) / height (H), from the 540x960 measurements
STYLES = {
    "title": dict(fonts=TITLE_FONTS, cap=22.5 / 540, base=192.5 / 960, pitch=39 / 960, stroke=3 / 540,
                  track=-0.035, wrap=0.72, color=(255, 255, 255)),
    "sub": dict(fonts=TITLE_FONTS, cap=16.0 / 540, base=226.0 / 960, below=33.5 / 960, pitch=30 / 960,
                stroke=2.6 / 540, track=-0.03, wrap=0.8, color=(255, 255, 255)),
    "voice": dict(fonts=VOICE_FONTS, cap=30.0 / 540, base=228 / 960, pitch=50 / 960, stroke=2.5 / 540, track=0.0,
                  wrap=0.8, color=(255, 255, 255), pop=True),
    "scream": dict(fonts=VOICE_FONTS, cap=34.0 / 540, base=230 / 960, pitch=54 / 960, stroke=2.5 / 540,
                   track=0.0, wrap=0.8, color=(232, 48, 58), pop=True),
    "big": dict(fonts=TITLE_FONTS, cap=30.0 / 540, base=0.64, pitch=56 / 960, stroke=4 / 540, track=-0.02,
                wrap=0.85, color=(255, 255, 255)),
}
# "word": one spoken word at a time, lowercase, rounded heavy (user reference "nobody", 2026-11-18):
# Fredoka Bold, white, thick black stroke, soft drop shadow, pops in.
WORD_FONTS = [(os.path.join(ROOT, "assets", "fonts", "Fredoka-var.ttf"), (700, 100))] + TITLE_FONTS
STYLES["word"] = dict(fonts=WORD_FONTS, cap=34.0 / 540, base=0.61, pitch=56 / 960, stroke=5.0 / 540, track=0.0,
                      wrap=0.9, color=(255, 255, 255), pop=True)
KINETIC_FONTS = [
    (os.path.join(ROOT, "assets", "fonts", "Montserrat-900.ttf"), None),
    (os.path.join(ROOT, "assets", "fonts", "Montserrat-800.ttf"), None),
] + WORD_FONTS
STYLES["kinetic"] = dict(fonts=KINETIC_FONTS, cap=24.0 / 540, base=0.73, pitch=44 / 960, stroke=4.2 / 540, track=0.0,
                         wrap=0.86, color=(255, 255, 255), pop=True)
_font_cache = {}


def _setvar(f, var):
    if isinstance(var, (list, tuple)):
        f.set_variation_by_axes(list(var))
    elif var:
        f.set_variation_by_name(var)


def _font(style, cap_px):
    """Font whose capital H is cap_px tall."""
    key = (style, cap_px)
    if key in _font_cache:
        return _font_cache[key]
    for path, var in STYLES[style]["fonts"]:
        if not os.path.exists(path):
            continue
        try:
            f = ImageFont.truetype(path, 100)
            _setvar(f, var)
            b = f.getbbox("H")
            size = max(6, int(round(100 * cap_px / (b[3] - b[1]))))
            f = ImageFont.truetype(path, size)
            _setvar(f, var)
            _font_cache[key] = f
            return f
        except Exception:
            continue
    raise RuntimeError("no caption font found")


def _advances(font, text, track_px):
    """x offset of every character (kerning from prefix lengths) plus tracking."""
    xs = []
    for i in range(len(text)):
        xs.append(font.getlength(text[:i]) + i * track_px)
    width = font.getlength(text) + max(0, len(text) - 1) * track_px
    return xs, width


def _wrap(font, text, track_px, max_w):
    lines = []
    for para in text.split("\n"):
        words, cur = para.split(" "), ""
        for w in words:
            t = (cur + " " + w).strip()
            if cur and _advances(font, t, track_px)[1] > max_w:
                lines.append(cur)
                cur = w
            else:
                cur = t
        lines.append(cur)
    return lines


def _layout(img, text, style, baseline_px=None, scale=1.0):
    """-> list of (line, x, baseline_y, font, track_px, stroke) and the last baseline."""
    W, H = img.size
    st = STYLES[style]
    cap = st["cap"] * W * scale
    font = _font(style, round(cap * 4) / 4)
    track = st["track"] * font.size
    sw = max(1, int(round(st["stroke"] * W * scale)))
    lines = _wrap(font, text, track, st["wrap"] * W)
    y = baseline_px if baseline_px is not None else st["base"] * H
    out = []
    for i, ln in enumerate(lines):
        w = _advances(font, ln, track)[1]
        out.append((ln, (W - w) / 2, y + i * st["pitch"] * H, font, track, sw))
    return out, out[-1][2] if out else y


def _render(img, items, color, shadow=True):
    W, H = img.size
    if shadow:
        sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(sh)
        for ln, x, y, font, track, sw in items:
            xs, _ = _advances(font, ln, track)
            for ch, cx in zip(ln, xs):
                d.text((x + cx + sw * 0.5, y + sw * 1.2), ch, font=font, anchor="ls", fill=(0, 0, 0, 110),
                       stroke_width=sw, stroke_fill=(0, 0, 0, 110))
        img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(max(1.0, sw * 1.1))))
    d = ImageDraw.Draw(img)
    for pass_ in ("stroke", "fill"):           # all strokes first so neighbouring letters' strokes never cover fills
        for ln, x, y, font, track, sw in items:
            xs, _ = _advances(font, ln, track)
            for ch, cx in zip(ln, xs):
                if pass_ == "stroke":
                    d.text((x + cx, y), ch, font=font, anchor="ls", fill=(0, 0, 0, 255), stroke_width=sw,
                           stroke_fill=(0, 0, 0, 255))
                else:
                    d.text((x + cx, y), ch, font=font, anchor="ls", fill=color + (255,))


def _draw_kinetic(img, text, t, t0, active_idx, is_power=False):
    """Draw 1-3 word CapCut/Shorts viral chunk with active word popped & highlighted."""
    W, H = img.size
    st = STYLES["kinetic"]
    is_landscape = W > H
    words = [w for w in text.split(" ") if w]
    if not words:
        return
    k = max(0.0, (t - t0) * 30.0)
    if is_landscape:
        # Subtle cinema bottom subtitles for 16:9 Long Films (never block the scene!)
        act_scale = 1.06 if k >= 2.0 else (1.0 + 0.06 * (k / 2.0))
        cap_base = min(st["cap"] * W, H * 0.046)
        sw_norm = max(2, int(round(cap_base * 0.11)))
        sw_act = max(2, int(round(cap_base * 0.11 * act_scale)))
        y_pos = H * 0.90
    else:
        if k < 2.0:
            act_scale = 0.85 + 0.35 * (k / 2.0)
        elif k < 4.0:
            act_scale = 1.20 - 0.06 * ((k - 2.0) / 2.0)
        else:
            act_scale = 1.14
        cap_base = st["cap"] * W
        sw_norm = max(2, int(round(st["stroke"] * W)))
        sw_act = max(2, int(round(st["stroke"] * W * act_scale)))
        y_pos = st["base"] * H
    f_norm = _font("kinetic", round(cap_base * 4) / 4)
    f_act = _font("kinetic", round(cap_base * act_scale * 4) / 4)
    space_w = f_norm.getlength(" ") * 0.95
    widths = [
        (f_act if idx == active_idx else f_norm).getlength(w)
        for idx, w in enumerate(words)
    ]
    total_w = sum(widths) + space_w * max(0, len(words) - 1)
    # If chunk is too wide for 88% of frame, shrink proportionally
    if total_w > W * 0.88:
        shrink = (W * 0.88) / max(1.0, total_w)
        f_norm = _font("kinetic", max(10, round(cap_base * shrink * 4) / 4))
        f_act = _font("kinetic", max(10, round(cap_base * act_scale * shrink * 4) / 4))
        space_w = f_norm.getlength(" ") * 0.95
        widths = [
            (f_act if idx == active_idx else f_norm).getlength(w)
            for idx, w in enumerate(words)
        ]
        total_w = sum(widths) + space_w * max(0, len(words) - 1)
    y = y_pos
    x = (W - total_w) / 2.0
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    cx = x
    placements = []
    for idx, w in enumerate(words):
        is_act = (idx == active_idx)
        f = f_act if is_act else f_norm
        sw = sw_act if is_act else sw_norm
        col = ((255, 59, 48) if is_power else (255, 230, 0)) if is_act else (255, 255, 255)
        placements.append((w, cx, y, f, sw, col))
        sd.text((cx + sw * 0.5, y + sw * 1.4), w, font=f, anchor="ls", fill=(0, 0, 0, 150),
                stroke_width=sw, stroke_fill=(0, 0, 0, 150))
        cx += widths[idx] + space_w
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(max(1.5, sw_norm * 1.1))))
    d = ImageDraw.Draw(img)
    for w, wx, wy, f, sw, col in placements:
        d.text((wx, wy), w, font=f, anchor="ls", fill=(0, 0, 0, 255), stroke_width=sw, stroke_fill=(0, 0, 0, 255))
    for w, wx, wy, f, sw, col in placements:
        d.text((wx, wy), w, font=f, anchor="ls", fill=col + (255,))


def _draw_chapter(img, text, t, t0, t1):
    """Draw a sleek Movie-Explain chapter badge near the top of the frame."""
    W, H = img.size
    font = _font("kinetic", round(W * 0.036 * 4) / 4)
    txt = str(text).upper().strip()
    tw = font.getlength(txt)
    pad_x = max(18, int(W * 0.03))
    pad_y = max(10, int(H * 0.014))
    bh = font.size + pad_y * 2
    bw = tw + pad_x * 2
    x0 = (W - bw) / 2.0
    y0 = H * 0.075
    ov = Image.new("RGBA", img.size, (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    od.rounded_rectangle([x0, y0, x0 + bw, y0 + bh], radius=max(8, int(bh * 0.28)),
                         fill=(15, 23, 42, 215), outline=(255, 230, 0, 240), width=max(2, int(W * 0.004)))
    od.text((W / 2.0, y0 + bh * 0.56), txt, font=font, anchor="mm", fill=(255, 230, 0, 255))
    img.alpha_composite(ov)


def _draw_caps(img, live, t, fps):
    """live: [(t0, t1, text, style, ...)] -> draws title(s) first, then subs under the last title line."""
    last_title_base = None
    order = {"title": 0, "chapter": 0, "big": 1, "voice": 2, "scream": 2, "kinetic": 2, "sub": 3}
    for cap_item in sorted(live, key=lambda c: order.get(c[3], 9)):
        t0, t1, text, style = cap_item[:4]
        if style == "chapter":
            _draw_chapter(img, text, t, t0, t1)
            continue
        if style == "kinetic":
            active_idx = cap_item[4] if len(cap_item) > 4 else 0
            is_power = bool(cap_item[5]) if len(cap_item) > 5 else False
            _draw_kinetic(img, text, t, t0, active_idx, is_power)
            continue
        style = style if style in STYLES else "title"
        st = STYLES[style]
        scale = 1.0
        if st.get("pop"):
            k = (t - t0) * 30.0                    # 30-fps frames since the caption appeared
            if k < 3:
                u = min(1.0, max(0.0, k / 3.0))
                scale = 0.78 + 0.22 * (1 - (1 - u) ** 2)
        base = None
        if style == "sub" and last_title_base is not None:
            base = last_title_base + st["below"] * img.size[1]
        items, lb = _layout(img, text, style, base, scale)
        if style == "title":
            last_title_base = lb
        _render(img, items, st["color"])


def _flash_alpha(effects, t):
    a, col = 0.0, (255, 255, 255)
    for e in effects:
        if e.get("kind") != "flash":
            continue
        dt = (t - e["t"]) * 30.0
        if dt < -1e-6:
            continue
        v = e.get("peak", 1.0) * 0.5 ** (dt / max(0.1, e.get("half", 3.0)))
        if dt > e.get("frames", 30):
            v = 0.0
        if v > a:
            a, c = v, e.get("color", "#ffffff").lstrip("#")
            col = tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))
    return (a if a >= 0.02 else 0.0), col


def _apply_vfx(img, effects, t, fn):
    """Apply dramatic Movie-Explain VFX: red_alert pulse, glitch RGB slices, and impact camera shake."""
    active = [e for e in effects if e.get("t", 0.0) <= t + 1e-6 <= e.get("t", 0.0) + e.get("dur", 0.4)]
    if not active:
        return img
    W, H = img.size
    arr = np.array(img)
    for e in active:
        kind = e.get("kind")
        dt = max(0.0, t - e.get("t", 0.0))
        dur = max(0.05, e.get("dur", 0.4))
        u = min(1.0, dt / dur)
        if kind == "shake":
            amp = int(round((1.0 - u) * e.get("amp", 10)))
            if amp > 0:
                dx = int(round(math.sin(fn * 2.7) * amp))
                dy = int(round(math.cos(fn * 3.3) * amp))
                arr = np.roll(arr, shift=(dy, dx), axis=(0, 1))
        elif kind == "glitch":
            shift = max(2, int(W * 0.008 * (1.0 - u)))
            arr[:, :, 0] = np.roll(arr[:, :, 0], shift, axis=1)
            arr[:, :, 2] = np.roll(arr[:, :, 2], -shift, axis=1)
            band_y = int((fn * 73) % max(1, H - H // 10))
            arr[band_y:band_y + H // 14] = np.roll(arr[band_y:band_y + H // 14], shift * 2, axis=1)
        elif kind == "red_alert":
            pulse = 0.45 + 0.55 * abs(math.sin(dt * 10.0))
            border = max(8, int(min(W, H) * 0.025))
            red = np.zeros_like(arr)
            red[:, :, 0] = 225
            red[:, :, 3] = 255
            mask = np.zeros((H, W, 1), dtype=np.float32)
            mask[:border, :] = 1.0
            mask[-border:, :] = 1.0
            mask[:, :border] = 1.0
            mask[:, -border:] = 1.0
            alpha = 0.28 * pulse
            arr = (arr * (1.0 - mask * alpha) + red * (mask * alpha)).clip(0, 255).astype(np.uint8)
    return Image.fromarray(arr, mode="RGBA")


def captions(fdir, data):
    """Burn flash/red_alert/glitch/shake VFX and captions into the rendered frames (in place)."""
    caps = data.get("captions") or []
    effects = data.get("effects") or []
    flashes = [e for e in effects if e.get("kind") == "flash"]
    vfx = [e for e in effects if e.get("kind") in ("red_alert", "glitch", "shake")]
    if not caps and not flashes and not vfx:
        return
    fps = data["fps"]
    for f in sorted(glob.glob(os.path.join(fdir, "*.png"))):
        fn = int(os.path.basename(f)[:-4])
        t = (fn - 1) / fps
        live = [c for c in caps if c[0] <= t + 1e-6 < c[1]]
        fa, fcol = _flash_alpha(flashes, t)
        has_vfx = any(e.get("t", 0.0) <= t + 1e-6 <= e.get("t", 0.0) + e.get("dur", 0.4) for e in vfx)
        if not live and fa <= 0 and not has_vfx:
            continue
        img = Image.open(f).convert("RGBA")
        if has_vfx:
            img = _apply_vfx(img, vfx, t, fn)
        if fa > 0:
            img = Image.blend(img, Image.new("RGBA", img.size, fcol + (255,)), min(1.0, fa))
        if live:
            _draw_caps(img, live, t, fps)
        img.convert("RGB").save(f)


def sheet(fdir, out, fps, per=None, cols=6, w=180):
    files = sorted(glob.glob(os.path.join(fdir, "*.png")))
    per = per or fps
    for s in range(0, len(files), per):
        chunk = files[s:s + per]
        tiles = []
        for f in chunk:
            im = cv2.imread(f)
            h = int(im.shape[0] * w / im.shape[1])
            im = cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA)
            n = int(os.path.basename(f)[:-4])
            bar = np.zeros((14, w, 3), np.uint8)
            cv2.putText(bar, "%d %.2fs" % (n, (n - 1) / fps), (2, 11), cv2.FONT_HERSHEY_PLAIN, 0.8, (80, 255, 255), 1)
            tiles.append(np.vstack([bar, im]))
        while len(tiles) % cols:
            tiles.append(np.zeros_like(tiles[0]))
        rows = [np.hstack(tiles[i:i + cols]) for i in range(0, len(tiles), cols)]
        cv2.imwrite(os.path.join(out, "sheet_%02d.jpg" % (s // per + 1)), np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 85])


def encode(fdir, mp4, fps):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", str(fps), "-i", os.path.join(fdir, "%04d.png"),
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "medium", mp4], check=True)
