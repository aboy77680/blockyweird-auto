"""Paint a character's body texture (body.png, 2048x1024) from classic shirt / pants templates, without needing
Roblox installed: it uses the R6 body meshes already stored in any built character's avatar.json.

Every texel of the torso, arms and legs is traced back to its 3D spot on the part, which picks the template face
(front / back / left / right / top / bottom) and the pixel on it, the same way Roblox wraps classic clothing.
Layers: skin colour, then pants, then shirt.
"""
import numpy as np
from PIL import Image

import clothes as C

AW, AH = 2048, 1024
SIZE = {"Torso": (2.0, 2.0, 1.0)}           # part size in studs (x, y, z); arms and legs are 1 x 2 x 1
REGION = {"Torso": C.TORSO, "Right Arm": C.RARM, "Left Arm": C.LARM, "Right Leg": C.RARM, "Left Leg": C.LARM}


def _face_uv(p, n, size, front=-1):
    """3D point p (part space) with normal n -> (face key, u, v) in 0..1, Roblox classic clothing wrap."""
    sx, sy, sz = size
    x, y, z = p[:, 0] / sx + 0.5, p[:, 1] / sy + 0.5, p[:, 2] / sz + 0.5      # 0..1 across the part
    ax = np.argmax(np.abs(n), axis=1)
    key = np.empty(len(p), dtype="<U1")
    u = np.zeros(len(p))
    v = np.zeros(len(p))
    side = ax == 0
    up = ax == 1
    fb = ax == 2
    # front is -z (viewer sees +x on their left), back +z
    if front > 0:                                                          # mesh front is +z: mirror z
        z = 1 - z
        n = n * np.array([1, 1, -1])
        x = 1 - x
    m = fb & (n[:, 2] < 0); key[m] = "F"; u[m] = 1 - x[m]; v[m] = 1 - y[m]
    m = fb & (n[:, 2] > 0); key[m] = "B"; u[m] = x[m]; v[m] = 1 - y[m]
    m = side & (n[:, 0] > 0); key[m] = "R"; u[m] = 1 - z[m]; v[m] = 1 - y[m]
    m = side & (n[:, 0] < 0); key[m] = "L"; u[m] = z[m]; v[m] = 1 - y[m]
    m = up & (n[:, 1] > 0); key[m] = "U"; u[m] = 1 - x[m]; v[m] = 1 - z[m]
    m = up & (n[:, 1] < 0); key[m] = "D"; u[m] = 1 - x[m]; v[m] = z[m]
    return key, np.clip(u, 0, 0.9999), np.clip(v, 0, 0.9999)


def _sample(tpl, region, key, u, v):
    out = np.zeros((len(u), 4))
    for k, (rx, ry, rw, rh) in region.items():
        m = key == k
        if m.any():
            out[m] = tpl[(ry + v[m] * rh).astype(int), (rx + u[m] * rw).astype(int)]
    return out


def paint_atlas(parts, skin, shirt=None, pants=None, flip_v=False, front=-1):
    """parts: avatar.json "parts"; skin: "#rrggbb"; shirt / pants: PIL images (585x559) or None."""
    atlas = np.zeros((AH, AW, 4))
    sk = np.array(C.rgb(skin), dtype=float) / 255.0
    st = np.asarray(shirt.convert("RGBA"), dtype=float) / 255.0 if shirt is not None else None
    pt = np.asarray(pants.convert("RGBA"), dtype=float) / 255.0 if pants is not None else None
    for name, part in parts.items():
        if name not in REGION:
            continue
        V, T, Fc = np.array(part["verts"]), np.array(part["uvs"]), part["faces"]
        size = SIZE.get(name, (1.0, 2.0, 1.0))
        for f in Fc:
            a, b, c = V[f[0]], V[f[1]], V[f[2]]
            n = np.cross(b - a, c - a)
            if np.linalg.norm(n) < 1e-9:
                continue
            n = n / np.linalg.norm(n)
            P = np.array([[T[i][0] * AW, ((1 - T[i][1]) if flip_v else T[i][1]) * AH] for i in f])
            (x0, y0), (x1, y1), (x2, y2) = P
            area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
            if abs(area) < 1e-9:
                continue
            xa, xb = max(int(np.floor(P[:, 0].min())) - 1, 0), min(int(np.ceil(P[:, 0].max())) + 1, AW)
            ya, yb = max(int(np.floor(P[:, 1].min())) - 1, 0), min(int(np.ceil(P[:, 1].max())) + 1, AH)
            gx, gy = np.meshgrid(np.arange(xa, xb) + 0.5, np.arange(ya, yb) + 0.5)
            w1 = ((gx - x0) * (y2 - y0) - (x2 - x0) * (gy - y0)) / area
            w2 = ((x1 - x0) * (gy - y0) - (gx - x0) * (y1 - y0)) / area
            w0 = 1 - w1 - w2
            e = -0.02                                                    # a little bleed past the edges
            m = (w0 >= e) & (w1 >= e) & (w2 >= e)
            if not m.any():
                continue
            yy, xx = np.nonzero(m)
            pos = w0[m][:, None] * a + w1[m][:, None] * b + w2[m][:, None] * c
            key, u, v = _face_uv(pos, np.tile(n, (len(pos), 1)), size, front)
            col = np.tile(sk, (len(pos), 1))
            for tpl, ok in ((pt, "Arm" not in name), (st, "Leg" not in name)):   # pants: torso+legs, shirt: torso+arms
                if tpl is None or not ok:
                    continue
                s = _sample(tpl, REGION[name], key, u, v)
                al = s[:, 3:4]
                col[:, :3] = s[:, :3] * al + col[:, :3] * (1 - al)
            col[:, 3] = 1.0
            atlas[yy + ya, xx + xa] = col
    # fill untouched texels with the nearest painted colour (no dark seams when the texture is filtered)
    filled = atlas[:, :, 3] > 0.5
    rgb = atlas[:, :, :3]
    for _ in range(8):
        if filled.all():
            break
        acc, cnt = np.zeros_like(rgb), np.zeros(filled.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            sh = np.roll(filled, (dy, dx), (0, 1))
            acc += np.roll(rgb, (dy, dx), (0, 1)) * sh[:, :, None]
            cnt += sh
        new = (~filled) & (cnt > 0)
        rgb[new] = acc[new] / cnt[new][:, None]
        filled |= new
    rgb[~filled] = sk[:3]
    out = np.dstack([rgb, np.ones(filled.shape)])
    return Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA")
