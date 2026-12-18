"""Draw original Roblox classic clothing templates (585x559 shirt / pants pictures) from a short description.

    from tools.clothes import shirt, pants
    shirt(dict(style="hoodie", color="#14b8a6", trim="#0f766e", logo="star", logo_color="#ffffff")).save("s.png")
    pants(dict(style="joggers", color="#6b7280", shoes="#111827")).save("p.png")

Top styles:    tee, longsleeve, hoodie, zip_hoodie, jacket, varsity, raglan, stripes, flannel, sweater, polo, crop,
               dress, suit, labcoat, uniform, apron, vest, overalls_top, robe
Bottom styles: jeans, joggers, shorts, skirt, slacks, cargo, plaid_skirt, overalls
Options (top):    color, trim, inner (shirt under an open jacket), tie, logo (star, bolt, heart, circle, stripe,
                  number:<n>, text:<WORD>, leaf, badge), logo_color, sleeve ("short" | "long" | "none"), stripe_color
Options (bottom): color, trim, shoes, sole, cuff (rolled cuffs), belt
"""
import math
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H = 585, 559
# template regions (x, y, w, h)
TORSO = dict(U=(231, 8, 128, 64), F=(231, 74, 128, 128), D=(231, 204, 128, 64),
             R=(165, 74, 64, 128), L=(361, 74, 64, 128), B=(427, 74, 128, 128))
RARM = dict(U=(217, 289, 64, 64), D=(217, 485, 64, 64),
            L=(19, 355, 64, 128), B=(85, 355, 64, 128), R=(151, 355, 64, 128), F=(217, 355, 64, 128))
LARM = dict(U=(308, 289, 64, 64), D=(308, 485, 64, 64),
            F=(308, 355, 64, 128), L=(374, 355, 64, 128), B=(440, 355, 64, 128), R=(506, 355, 64, 128))
LIMB_SIDES = ("F", "B", "L", "R")


def rgb(h, a=255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def shade(h, k):
    r, g, b, a = rgb(h) if isinstance(h, str) else h
    if k < 0:
        return (int(r * (1 + k)), int(g * (1 + k)), int(b * (1 + k)), a)
    return (int(r + (255 - r) * k), int(g + (255 - g) * k), int(b + (255 - b) * k), a)


class Canvas:
    def __init__(self, seed=1):
        self.im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)
        self.rng = random.Random(seed)

    def rect(self, box, col, x0=0, y0=0, x1=None, y1=None):
        """Fill part of a region: box = (x, y, w, h); x0..x1 / y0..y1 are pixels inside the region."""
        x, y, w, h = box
        x1 = w if x1 is None else x1
        y1 = h if y1 is None else y1
        if x1 > x0 and y1 > y0:
            self.d.rectangle((x + x0, y + y0, x + x1 - 1, y + y1 - 1), fill=col)

    def poly(self, box, pts, col):
        x, y = box[0], box[1]
        self.d.polygon([(x + px, y + py) for px, py in pts], fill=col)

    def ellipse(self, box, x0, y0, x1, y1, col):
        self.d.ellipse((box[0] + x0, box[1] + y0, box[0] + x1, box[1] + y1), fill=col)

    def text(self, box, cx, cy, s, col, size):
        try:
            f = ImageFont.truetype("arialbd.ttf", size)
        except Exception:
            f = ImageFont.load_default()
        tw, th = self.d.textbbox((0, 0), s, font=f)[2:]
        self.d.text((box[0] + cx - tw / 2, box[1] + cy - th / 2 - 2), s, font=f, fill=col)

    def fabric(self, strength=10):
        """Soft fabric noise + a gentle top-to-bottom shade on every painted pixel."""
        a = np.asarray(self.im).astype(np.int16)
        mask = a[:, :, 3] > 0
        n = np.random.default_rng(self.rng.randint(0, 1 << 30)).integers(-strength, strength + 1, a.shape[:2])
        for c in range(3):
            a[:, :, c] = np.where(mask, np.clip(a[:, :, c] + n // 2, 0, 255), a[:, :, c])
        self.im = Image.fromarray(a.astype(np.uint8), "RGBA")
        self.d = ImageDraw.Draw(self.im)


def _logo(c, box, kind, col, cx=64, cy=62, s=1.0):
    if not kind:
        return
    if kind == "star":
        pts = []
        for k in range(10):
            r = (22 if k % 2 == 0 else 9) * s
            a = math.radians(-90 + k * 36)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
        c.poly(box, pts, col)
    elif kind == "bolt":
        pts = [(cx + 6, cy - 24), (cx - 12, cy + 3), (cx - 1, cy + 3), (cx - 7, cy + 24), (cx + 13, cy - 4),
               (cx + 2, cy - 4)]
        c.poly(box, [(cx + (px - cx) * s, cy + (py - cy) * s) for px, py in pts], col)
    elif kind == "heart":
        r = 9 * s
        c.ellipse(box, cx - 2 * r, cy - r, cx, cy + r * 0.8, col)
        c.ellipse(box, cx, cy - r, cx + 2 * r, cy + r * 0.8, col)
        c.poly(box, [(cx - 2 * r + 1, cy + 2), (cx + 2 * r - 1, cy + 2), (cx, cy + 2.4 * r)], col)
    elif kind == "circle":
        c.ellipse(box, cx - 18 * s, cy - 18 * s, cx + 18 * s, cy + 18 * s, col)
        c.ellipse(box, cx - 11 * s, cy - 11 * s, cx + 11 * s, cy + 11 * s, (0, 0, 0, 0))
        c.ellipse(box, cx - 6 * s, cy - 6 * s, cx + 6 * s, cy + 6 * s, col)
    elif kind == "stripe":
        c.rect(box, col, 0, int(cy - 7), box[2], int(cy + 7))
    elif kind == "leaf":
        c.ellipse(box, cx - 10 * s, cy - 22 * s, cx + 10 * s, cy + 18 * s, col)
        c.rect(box, shade(col, -0.4), int(cx - 1), int(cy - 18 * s), int(cx + 2), int(cy + 26 * s))
    elif kind == "badge":
        c.poly(box, [(cx + 30, cy - 34), (cx + 44, cy - 30), (cx + 44, cy - 16), (cx + 37, cy - 8), (cx + 30, cy - 16)],
               col)
    elif kind.startswith("number:"):
        c.text(box, cx, cy, kind.split(":", 1)[1], col, int(46 * s))
    elif kind.startswith("text:"):
        word = kind.split(":", 1)[1]
        c.text(box, cx, cy, word, col, int(max(14, min(30, 150 / max(1, len(word)))) * s))


def shirt(t, seed=1):
    c = Canvas(seed)
    style = t.get("style", "tee")
    base = rgb(t["color"])
    trim = rgb(t["trim"]) if t.get("trim") else shade(base, -0.25)
    inner = rgb(t.get("inner", "#f8fafc"))
    sleeve = t.get("sleeve") or ("short" if style in ("tee", "polo", "crop", "vest", "apron", "overalls_top") else
                                 "none" if style == "dress_sleeveless" else "long")
    sc = rgb(t["stripe_color"]) if t.get("stripe_color") else trim
    if style in ("apron", "overalls_top"):
        # an apron / bib over a plain shirt: the shirt colour is "inner"
        under = inner
        for k in TORSO:
            c.rect(TORSO[k], under)
    else:
        for k in TORSO:
            c.rect(TORSO[k], base)
    F, B = TORSO["F"], TORSO["B"]
    # sleeves
    slen = {"short": 44, "long": 128, "none": 0}[sleeve]
    arm_col = inner if style in ("apron", "overalls_top") else base
    if style == "varsity":
        arm_col = rgb(t.get("sleeve_color", "#f8fafc"))
    if style == "raglan":
        arm_col = trim
    for arm in (RARM, LARM):
        for s in LIMB_SIDES:
            c.rect(arm[s], arm_col, 0, 0, None, slen)
            if slen == 128 and style not in ("suit", "labcoat", "robe"):
                c.rect(arm[s], trim, 0, 116, None, 128)                         # cuff
            elif 0 < slen < 128:
                c.rect(arm[s], trim, 0, slen - 6, None, slen)                   # sleeve hem
            if style in ("stripes",) and slen:
                for yy in range(0, slen, 16):
                    c.rect(arm[s], sc, 0, yy, None, min(slen, yy + 8))
            if style == "flannel" and slen:
                for xx in (8, 40):
                    c.rect(arm[s], (*sc[:3], 150), xx, 0, xx + 10, slen)
                for yy in range(10, slen, 32):
                    c.rect(arm[s], (*sc[:3], 150), 0, yy, None, yy + 10)
        if slen:
            c.rect(arm["U"], arm_col)
        if slen == 128:
            c.rect(arm["D"], trim)
    # whole-body patterns
    if style == "stripes":
        for k in ("F", "B", "L", "R"):
            for yy in range(0, 128, 18):
                c.rect(TORSO[k], sc, 0, yy, None, yy + 9)
    if style == "flannel":
        for k in ("F", "B", "L", "R"):
            w = TORSO[k][2]
            for xx in range(6, w, 30):
                c.rect(TORSO[k], (*sc[:3], 150), xx, 0, xx + 10, 128)
            for yy in range(8, 128, 30):
                c.rect(TORSO[k], (*sc[:3], 150), 0, yy, None, yy + 10)
    if style == "sweater":
        for k in ("F", "B"):
            for xx in range(4, 128, 12):
                c.rect(TORSO[k], shade(base, -0.08), xx, 0, xx + 3, 128)        # ribbed knit
            c.rect(TORSO[k], trim, 0, 116, None, 128)
        for xx in range(10, 128, 20):                                           # knitted band across the chest
            c.poly(F, [(xx, 40), (xx + 8, 32), (xx + 16, 40), (xx + 8, 48)], sc)
    if style == "raglan":
        c.poly(F, [(0, 0), (26, 0), (0, 40)], trim)
        c.poly(F, [(128, 0), (102, 0), (128, 40)], trim)
    if style == "varsity":
        for k in ("F", "B"):
            c.rect(TORSO[k], trim, 0, 118, None, 128)
        c.rect(F, rgb("#f8fafc"), 62, 0, 66, 118)
        for yy in range(20, 110, 18):
            c.ellipse(F, 66, yy, 72, yy + 6, rgb("#f8fafc"))
    if style == "crop":
        for k in ("F", "B", "L", "R"):
            c.rect(TORSO[k], (0, 0, 0, 0), 0, 96, None, 128)                    # belly shows
    if style == "dress":
        for k in ("F", "B", "L", "R"):
            c.rect(TORSO[k], trim, 0, 70, None, 76)                             # waist band
    # front details
    if style in ("tee", "longsleeve", "stripes", "raglan", "sweater", "crop", "dress", "flannel", "polo"):
        c.ellipse(F, 40, -14, 88, 14, rgb(t.get("skin", "#00000000")) if t.get("skin") else trim)
        c.ellipse(F, 44, -14, 84, 9, (0, 0, 0, 0))                               # neck opening shows skin
    if style == "polo":
        c.poly(F, [(42, 0), (64, 0), (52, 18)], shade(base, 0.2))
        c.poly(F, [(86, 0), (64, 0), (76, 18)], shade(base, 0.2))
        for yy in (14, 26):
            c.ellipse(F, 61, yy, 67, yy + 6, trim)
    if style == "flannel":
        c.rect(F, shade(base, -0.35), 62, 0, 66, 128)
        for yy in range(12, 120, 22):
            c.ellipse(F, 66, yy, 71, yy + 5, rgb("#f8fafc"))
        c.poly(F, [(40, 0), (63, 0), (52, 20)], shade(base, 0.15))
        c.poly(F, [(88, 0), (65, 0), (76, 20)], shade(base, 0.15))
    if style in ("hoodie", "zip_hoodie"):
        c.ellipse(F, 30, -30, 98, 26, trim)                                      # hood rim
        c.ellipse(F, 38, -30, 90, 16, shade(base, -0.4))
        c.rect(F, rgb("#f8fafc"), 52, 14, 55, 50)                                 # drawstrings
        c.rect(F, rgb("#f8fafc"), 73, 14, 76, 50)
        if style == "hoodie":
            c.poly(F, [(26, 82), (102, 82), (112, 120), (16, 120)], shade(base, -0.12))   # kangaroo pocket
            c.rect(F, trim, 16, 120, 112, 122)
        else:
            c.rect(F, shade(base, -0.4), 62, 16, 66, 128)
            c.rect(F, rgb("#e5e7eb"), 63, 16, 65, 128)
        for k in ("F", "B", "L", "R"):
            c.rect(TORSO[k], trim, 0, 116, None, 128)
        c.ellipse(B, 24, -40, 104, 36, shade(base, -0.15))                        # hood on the back
    if style in ("jacket", "suit", "labcoat", "uniform", "robe", "vest"):
        coat = base
        if style == "vest":
            c.rect(F, inner, 0, 0)
            for arm in (RARM, LARM):
                for s in LIMB_SIDES:
                    c.rect(arm[s], inner, 0, 0, None, slen)
                c.rect(arm["U"], inner)
        open_w = 0 if style == "uniform" else 22
        if open_w:
            c.poly(F, [(64 - open_w, 0), (64 + open_w, 0), (64, 70)], inner)       # open front, V of the shirt
        if style in ("suit", "jacket", "labcoat", "robe", "vest"):
            c.poly(F, [(64 - open_w, 0), (64 - open_w - 14, 0), (58, 74), (62, 74)], shade(coat, -0.18))  # lapels
            c.poly(F, [(64 + open_w, 0), (64 + open_w + 14, 0), (70, 74), (66, 74)], shade(coat, -0.18))
        if t.get("tie"):
            c.poly(F, [(60, 4), (68, 4), (72, 60), (64, 70), (56, 60)], rgb(t["tie"]))
        if style in ("suit", "jacket", "labcoat"):
            c.rect(F, shade(coat, -0.3), 63, 70, 65, 128)
            for yy in (84, 102):
                c.ellipse(F, 57, yy, 63, yy + 6, shade(coat, -0.4))
        if style == "labcoat":
            c.rect(F, shade(coat, -0.08), 12, 86, 40, 112)                         # pockets
            c.rect(F, shade(coat, -0.08), 88, 86, 116, 112)
            c.rect(F, rgb("#3b82f6"), 94, 40, 97, 60)                              # pen in the chest pocket
        if style == "uniform":
            c.rect(F, shade(coat, -0.3), 63, 0, 65, 128)
            for yy in range(14, 120, 20):
                c.ellipse(F, 66, yy, 72, yy + 6, rgb("#facc15"))
            c.rect(F, shade(coat, -0.12), 14, 26, 46, 48)                          # chest pockets
            c.rect(F, shade(coat, -0.12), 82, 26, 114, 48)
            c.poly(F, [(40, 0), (63, 0), (54, 16)], shade(coat, 0.2))
            c.poly(F, [(88, 0), (65, 0), (74, 16)], shade(coat, 0.2))
            for arm in (RARM, LARM):                                               # shoulder patches
                c.ellipse(arm["F"], 14, 10, 50, 40, rgb(t.get("patch", "#facc15")))
        if style == "robe":
            c.rect(F, trim, 0, 60, None, 70)
    if style == "apron":
        c.rect(F, base, 20, 30, 108, 128)
        c.rect(F, base, 34, 0, 94, 30)
        c.rect(F, trim, 20, 30, 108, 34)
        c.rect(F, shade(base, -0.1), 40, 78, 88, 104)                             # apron pocket
        for k in ("R", "L"):
            c.rect(TORSO[k], base, 0, 52, None, 58)                                # apron strings
        c.rect(B, base, 0, 52, None, 58)
    if style == "overalls_top":
        c.rect(F, base, 26, 44, 102, 128)
        c.rect(F, base, 30, 0, 44, 44)
        c.rect(F, base, 84, 0, 98, 44)
        c.ellipse(F, 32, 40, 42, 50, rgb("#facc15"))
        c.ellipse(F, 86, 40, 96, 50, rgb("#facc15"))
        c.rect(F, shade(base, -0.12), 44, 62, 84, 90)
        c.rect(B, base, 26, 44, 102, 128)
        c.poly(B, [(30, 0), (44, 0), (80, 44), (66, 44)], base)
        c.poly(B, [(98, 0), (84, 0), (48, 44), (62, 44)], base)
    if t.get("logo"):
        cy = 58 if style not in ("crop",) else 50
        cx = 34 if style == "varsity" else 64                                # varsity letter sits on the chest
        _logo(c, F, t["logo"], rgb(t.get("logo_color", "#ffffff")), cx=cx, cy=cy)
    if t.get("back_logo"):
        _logo(c, B, t["back_logo"], rgb(t.get("logo_color", "#ffffff")), cy=56)
    c.fabric(6)
    return c.im


def pants(b, seed=2):
    c = Canvas(seed)
    style = b.get("style", "jeans")
    base = rgb(b["color"])
    trim = rgb(b["trim"]) if b.get("trim") else shade(base, -0.25)
    shoes = rgb(b.get("shoes", "#1f2937"))
    sole = rgb(b.get("sole", "#f8fafc"))
    length = {"shorts": 58, "skirt": 52, "plaid_skirt": 56}.get(style, 128)
    # hips on the torso: the lower part of the torso
    hip = 26 if style not in ("overalls",) else 128
    for k in ("F", "B", "L", "R"):
        c.rect(TORSO[k], base, 0, 128 - hip, None, 128)
        if style not in ("skirt", "plaid_skirt", "overalls") and b.get("belt", True):
            c.rect(TORSO[k], rgb(b.get("belt_color", "#3f2a1d")), 0, 128 - hip, None, 128 - hip + 6)
    c.rect(TORSO["D"], base)
    if b.get("belt", True) and style not in ("skirt", "plaid_skirt", "overalls"):
        c.rect(TORSO["F"], rgb("#d1d5db"), 56, 128 - hip - 1, 72, 128 - hip + 7)       # buckle
    if style == "overalls":
        F = TORSO["F"]
        c.rect(F, (0, 0, 0, 0), 0, 0, None, 44)
        c.rect(F, (0, 0, 0, 0), 0, 44, 26, 128 - 26)
        c.rect(F, (0, 0, 0, 0), 102, 44, 128, 128 - 26)
        c.rect(F, base, 30, 0, 44, 44)
        c.rect(F, base, 84, 0, 98, 44)
        c.ellipse(F, 32, 40, 42, 50, rgb("#facc15"))
        c.ellipse(F, 86, 40, 96, 50, rgb("#facc15"))
        for k in ("B", "L", "R"):
            c.rect(TORSO[k], (0, 0, 0, 0), 0, 0, None, 128 - 40)
    for leg in (RARM, LARM):
        for s in LIMB_SIDES:
            col = base
            c.rect(leg[s], col, 0, 0, None, length)
            if style == "jeans":
                c.rect(leg[s], shade(base, 0.12), 4, 0, 8, length)                        # seam highlight
                if s == "F":
                    c.poly(leg[s], [(6, 4), (30, 4), (26, 26), (8, 22)], shade(base, -0.1))   # pocket
            if style == "joggers":
                c.rect(leg[s], trim, 0, 104, None, 116)                                   # cuffed ankle
                if s in ("L", "R"):
                    c.rect(leg[s], rgb(b.get("stripe", "#f8fafc")), 28, 0, 36, 104)
            if style == "cargo" and s in ("L", "R"):
                c.rect(leg[s], shade(base, -0.12), 10, 48, 54, 80)
                c.rect(leg[s], shade(base, -0.25), 10, 48, 54, 52)
            if style == "slacks" and s == "F":
                c.rect(leg[s], shade(base, -0.15), 31, 0, 33, length)                     # crease
            if style in ("skirt", "plaid_skirt"):
                c.rect(leg[s], trim, 0, length - 6, None, length)
                if style == "plaid_skirt":
                    for xx in range(0, 64, 16):
                        c.rect(leg[s], (*rgb(b.get("stripe", "#f8fafc"))[:3], 120), xx, 0, xx + 5, length)
                    for yy in range(4, length, 16):
                        c.rect(leg[s], (*rgb(b.get("stripe", "#f8fafc"))[:3], 120), 0, yy, None, yy + 5)
            if style == "shorts":
                c.rect(leg[s], trim, 0, length - 6, None, length)
            if b.get("cuff") and length == 128:
                c.rect(leg[s], shade(base, 0.2), 0, 100, None, 108)
            # shoes
            c.rect(leg[s], shoes, 0, 110, None, 128)
            c.rect(leg[s], sole, 0, 122, None, 128)
            if b.get("socks") and length < 128:
                c.rect(leg[s], rgb(b["socks"]), 0, 92, None, 110)
        c.rect(leg["U"], base)
        c.rect(leg["D"], sole)
    c.fabric(6)
    return c.im


def debug_templates():
    """Colour every face differently (to check the layout on a built character)."""
    cols = dict(F="#ef4444", B="#3b82f6", L="#22c55e", R="#eab308", U="#a855f7", D="#f97316")
    out = []
    for parts in ((TORSO, RARM, LARM),):
        c = Canvas()
        for reg in parts:
            for k, box in reg.items():
                c.rect(box, rgb(cols[k]))
                c.rect(box, rgb("#000000"), 0, 0, None, 6)          # black bar marks the TOP of each face
        out.append(c.im)
    return out[0]
