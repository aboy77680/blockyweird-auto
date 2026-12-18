"""mall: inside a two-floor shopping mall (saved set; metadata in mall.json).

Actors on the glossy tiled concourse around the origin. Back wall (y -14): four lit shop fronts (SHOES, TOYS, GAME
ZONE, CANDY) with display windows and coloured sign bands; above them a balcony (z 8) with a glass railing and
four more shops (BOOKS, FASHION, PETS, PHONES). Screen-right an escalator climbing along the left wall to the
balcony; screen-left a round fountain (x 20, y -2). Planters with trees and benches around the edges, a skylight
ceiling, and the FOOD COURT and the entrance doors on the front wall (y +16) for reverse angles. Indoor: every
wall and the ceiling are cutaways. Built 2026-12-14.
"""
import math

import sets as S
import sets_school as K
from sets import Batch, mat, emit_mat, plane, cutaway

X0, X1, Y0, Y1, H, FL2 = -34.0, 34.0, -14.0, 16.0, 18.0, 8.0
FACE = {"+y": (math.radians(90), 0, math.radians(180)), "-y": (math.radians(90), 0, 0),
        "+x": (math.radians(90), 0, math.radians(90)), "-x": (math.radians(90), 0, math.radians(-90))}


def _shop(B, x0, x1, y, zb, face, frame, glass, door, band, goods, rng):
    """A shop front on a wall at y, facing face (+1 toward +y, -1 toward -y); ground level zb."""
    cx, w = (x0 + x1) / 2, x1 - x0
    d = 0.12 * face
    B.box((x0 + 0.3, y + d, zb + 3.2), (0.6, 0.3, 6.4), frame)                   # pillars
    B.box((x1 - 0.3, y + d, zb + 3.2), (0.6, 0.3, 6.4), frame)
    B.box((cx, y + d, zb + 0.25), (w, 0.3, 0.5), frame)                          # base
    B.box((cx, y + d * 1.5, zb + 5.6), (w, 0.4, 1.6), band)                       # sign band
    B.box((cx - w * 0.18, y + d, zb + 2.6), (w * 0.52, 0.12, 4.2), glass)         # display window (lit)
    B.box((x1 - w * 0.2, y + d, zb + 2.2), (w * 0.22, 0.14, 3.6), door)           # open doorway
    for k in range(4):                                                            # goods in the window
        gx = x0 + 1.4 + k * (w * 0.5 - 1.6) / 3
        gh = rng.uniform(0.8, 1.8)
        B.box((gx, y + d * 3, zb + 0.9 + gh / 2), (0.9, 0.4, gh), goods[k % len(goods)])
    B.box((cx - w * 0.18, y + d * 3, zb + 0.75), (w * 0.52, 0.6, 0.3), frame)      # window ledge


def build(rng, lk):
    floor = K.checker_mat("ml_floor", "#efe4d2", "#c9b79c", 3.0, rough=0.12)
    plane("ml_floor", X0 - 40, Y0 - 40, X1 + 40, Y1 + 40, 0.0, floor)
    wall, low = mat("ml_wall", "#f3dccb", 0.8), mat("ml_low", "#7c6a5c", 0.5)
    frame = mat("ml_frame", "#f8fafc", 0.35)
    metal = mat("ml_metal", "#94a3b8", 0.3)
    glass = emit_mat("ml_glass", "#ffe2b0", 0.45)
    door = mat("ml_door", "#1e293b", 0.15)
    rail = mat("ml_rail", "#bae6fd", 0.05)
    bands = [mat("ml_band%d" % i, c, 0.5) for i, c in enumerate(
        ("#ef4444", "#3b82f6", "#8b5cf6", "#ec4899", "#10b981", "#f59e0b", "#14b8a6", "#6366f1"))]
    goods = [mat("ml_good%d" % i, c, 0.5) for i, c in enumerate(
        ("#f87171", "#fbbf24", "#34d399", "#60a5fa", "#c084fc", "#fb7185"))]

    def wall_group(name, center, size, p, n, extra=None):
        B = Batch(name)
        cx, cy = center
        B.box((cx, cy, 0.6), (size[0], size[1], 1.2), low)
        B.box((cx, cy, 1.2 + (H - 1.2) / 2), (size[0], size[1], H - 1.2), wall)
        if extra:
            extra(B)
        cutaway(B.build(), p, n)

    down = ("SHOES", "TOYS", "GAME ZONE", "CANDY")
    up = ("BOOKS", "FASHION", "PETS", "PHONES")
    xs = (-30.0, -15.0, 0.0, 15.0, 30.0)

    def back(B):
        for i in range(4):
            _shop(B, xs[i] + 0.4, xs[i + 1] - 0.4, Y0, 0.0, 1, frame, glass, door, bands[i], goods, rng)
            _shop(B, xs[i] + 0.4, xs[i + 1] - 0.4, Y0, FL2 + 0.6, 1, frame, glass, door, bands[i + 4], goods, rng)
        B.box((0, Y0 + 2.4, FL2 + 0.3), (X1 - X0, 4.8, 0.6), frame)               # balcony floor
        B.box((0, Y0 + 4.8, FL2 + 0.2), (X1 - X0, 0.3, 0.9), bands[0])             # balcony edge stripe
        B.box((0, Y0 + 4.8, FL2 + 1.6), (X1 - X0, 0.12, 1.8), rail)                # glass railing
        B.box((0, Y0 + 4.8, FL2 + 2.55), (X1 - X0, 0.3, 0.2), metal)
        for x in (-22.5, -7.5, 7.5, 22.5):                                         # columns under the balcony
            B.box((x, Y0 + 4.4, FL2 / 2), (0.9, 0.9, FL2), frame)

    def front(B):
        _shop(B, 4.0, 18.0, Y1, 0.0, -1, frame, glass, door, bands[5], goods, rng)
        _shop(B, 18.6, 32.0, Y1, 0.0, -1, frame, glass, door, bands[2], goods, rng)
        B.box((-14.0, Y1 - 0.15, 3.6), (10.0, 0.2, 7.2), frame)                    # entrance: glass doors
        for k in range(4):
            B.box((-17.6 + k * 2.4, Y1 - 0.3, 3.2), (2.1, 0.1, 6.2), mat("ml_entry", "#bfe3ff", 0.05))
        B.box((-14.0, Y1 - 0.35, 7.8), (10.0, 0.3, 1.2), bands[1])
        B.box((-27.0, Y1 - 0.2, 5.6), (10.0, 0.4, 1.8), bands[5])                  # food court sign band

    def left(B):                                                                   # escalator up the left wall
        n, run = 20, 18.0
        for k in range(n):
            y = 10.0 - k * run / n
            z = (k + 1) * FL2 / n
            B.box((X0 + 3.5, y, z / 2), (2.6, run / n, z), metal)
            B.box((X0 + 3.5, y, z - 0.05), (2.4, run / n - 0.08, 0.1), mat("ml_step", "#334155", 0.4))
            B.box((X0 + 2.0, y, z + 1.0), (0.3, run / n, 1.6), rail)                # glass sides
            B.box((X0 + 5.0, y, z + 1.0), (0.3, run / n, 1.6), rail)
        B.box((X0 + 3.5, Y0 + 2.4, FL2 + 0.3), (6.0, 4.8, 0.6), frame)            # landing
        K_ = 0
        for y in (-6.0, 4.0):                                                      # wall posters
            B.box((X0 + 0.35, y + 12.0 if K_ else y, 13.0), (0.15, 5.0, 3.0), bands[6 + K_])
            K_ += 1

    def right(B):
        B.box((X1 - 0.35, 0.0, 12.0), (0.2, 16.0, 4.0), bands[7])                  # big banner

    wall_group("ml_back", (0, Y0 - 0.25), (X1 - X0, 0.5), (0, Y0, 0), (0, 1, 0), back)
    wall_group("ml_front", (0, Y1 + 0.25), (X1 - X0, 0.5), (0, Y1, 0), (0, -1, 0), front)
    wall_group("ml_left", (X0 - 0.25, (Y0 + Y1) / 2), (0.5, Y1 - Y0), (X0 + 5.5, 0, 0), (1, 0, 0), left)
    wall_group("ml_right", (X1 + 0.25, (Y0 + Y1) / 2), (0.5, Y1 - Y0), (X1, 0, 0), (-1, 0, 0), right)

    for i, name in enumerate(down):
        cx = (xs[i] + xs[i + 1]) / 2
        cutaway([K.text(name, (cx, Y0 + 0.5, 5.6), 1.0, "#ffffff")], (0, Y0, 0), (0, 1, 0))
    for i, name in enumerate(up):
        cx = (xs[i] + xs[i + 1]) / 2
        cutaway([K.text(name, (cx, Y0 + 0.5, FL2 + 6.2), 1.0, "#ffffff")], (0, Y0, 0), (0, 1, 0))
    for (txt, x, z, sz) in (("SPORTS", 11.0, 5.6, 1.0), ("ARCADE", 25.3, 5.6, 1.0), ("ENTRANCE", -14.0, 7.8, 0.8),
                            ("FOOD COURT", -27.0, 5.6, 1.0)):
        cutaway([K.text(txt, (x, Y1 - 0.65, z), sz, "#ffffff", rot=FACE["-y"])], (0, Y1, 0), (0, -1, 0))
    cutaway([K.text("SUNNY TOWN MALL", (X1 - 0.6, 0.0, 12.0), 1.6, "#ffffff", rot=FACE["-x"])],
            (X1, 0, 0), (-1, 0, 0))

    # fountain (screen-right), planters with trees, benches: free-standing, hidden when they block the shot
    def piece(name, fn):
        b = Batch(name)
        fn(b)
        S.occluder(b.build())

    stone, water = mat("ml_stone", "#d6d3d1", 0.5), emit_mat("ml_water", "#7dd3fc", 0.6)

    def fountain(b):
        b.cone((20.0, -2.0, 0.0), 4.6, 4.6, 1.4, stone, 16)
        b.cone((20.0, -2.0, 1.3), 4.1, 4.1, 0.15, water, 16)
        b.cone((20.0, -2.0, 0.0), 0.8, 0.6, 3.6, stone, 10)
        b.cone((20.0, -2.0, 3.6), 2.0, 2.0, 0.4, stone, 12)
        b.cone((20.0, -2.0, 3.95), 1.7, 1.7, 0.1, water, 12)
        b.cone((20.0, -2.0, 4.0), 0.3, 0.05, 2.2, water, 8)
    piece("ml_fountain", fountain)
    pot, leaf, trunk = mat("ml_pot", "#78716c", 0.6), mat("ml_leaf", "#22a85a", 0.8), mat("ml_trunk", "#7a4f2c", 0.8)
    for (x, y) in ((-20.0, -5.0), (-17.0, 11.0), (16.0, 11.0), (28.0, 8.0)):
        def planter(b, x=x, y=y):
            b.box((x, y, 0.8), (3.0, 3.0, 1.6), pot)
            b.box((x, y, 1.62), (2.6, 2.6, 0.1), mat("ml_soil", "#3f2a1d", 0.9))
            K._round_tree(b, x, y, 0.7, leaf, trunk, rng)
        piece("ml_planter", planter)
    for (x, y, yaw) in ((-17.0, -8.5, 0), (-24.0, 6.0, 90), (24.0, -8.5, 0)):
        K.place("park_bench", (x, y, 0.0), yaw=yaw, scale=0.9, occ=True)
    K.place("vending", (26.0, -11.0, 0.0), yaw=0, scale=1.0, occ=True)
    K.place("bin", (-9.0, -9.0, 0.0), yaw=0, scale=0.9, occ=True)

    # skylight ceiling + lights
    C = Batch("ml_ceiling")
    C.box((0, 0, H + 0.2), (X1 - X0 + 80, Y1 - Y0 + 80, 0.4), mat("ml_ceiling", "#d9dee7", 0.8))
    for x in (-21.0, 0.0, 21.0):
        C.box((x, 1.0, H - 0.1), (14.0, 8.0, 0.2), emit_mat("ml_sky", "#cfe8fb", 1.2))
    cutaway(C.build(shadows=False), (0, 0, H), (0, 0, -1))
    for x in (-18.0, 0.0, 18.0):
        K.area_light((x, 0.0, H - 0.6), (14.0, 14.0), 650.0, "#fff8ee", shadow=(x == 0.0), square=True)
    S.point((0, 6.0, 7.0), "#ffffff", 180.0, 1.5)
