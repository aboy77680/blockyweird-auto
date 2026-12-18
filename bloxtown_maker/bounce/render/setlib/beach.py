"""beach: a sunny sand beach (saved set; metadata in beach.json).

Actors on the sand around the origin. Behind them (-y) the shoreline at y -12: a turquoise shallow band, white foam
lines, then deep blue sea out to the horizon. Screen-left a lifeguard tower
(x 9.5, y -10); screen-right a striped umbrella, towels, a sandcastle and a wooden pier; an island and sailboats out
at sea; palm trees on both sides. Free-standing pieces hide when they would block the shot. Behind the camera
(+y, around y 30) a wooden boardwalk with a snack shack, a surf shop and palm trees, so reverse angles see a full
background. Built 2026-12-14.
"""
import math

import sets as S
import sets_school as K
from sets import Batch, mat, emit_mat, plane, _noise_mat


def _palm(B, x, y, s, lean, trunk, ring, leaf, nut):
    """Blocky palm: a leaning stack of trunk blocks, fronds radiating from the top, coconuts."""
    n = 7
    for k in range(n):
        u = k / (n - 1)
        ox = lean * (u ** 1.6) * 3.0 * s
        B.box((x + ox, y, (0.6 + k * 1.15) * s), (1.0 * s, 1.0 * s, 1.15 * s), trunk if k % 2 else ring,
              yaw=k * 9)
    tx, tz = x + lean * 3.0 * s, (0.6 + n * 1.15) * s
    for k in range(8):                                     # each frond: inner flat piece + drooping outer piece
        a = k * 45 + 12
        c, sn = math.cos(math.radians(a)), math.sin(math.radians(a))
        B.box((tx + c * 1.7 * s, y + sn * 1.7 * s, tz + 0.1 * s), (3.4 * s, 1.1 * s, 0.25 * s), leaf, yaw=a)
        B.box((tx + c * 3.9 * s, y + sn * 3.9 * s, tz - 0.55 * s), (2.4 * s, 0.9 * s, 0.25 * s), leaf, yaw=a)
    for (dx, dy) in ((0.5, 0.3), (-0.4, 0.4), (0.1, -0.5)):
        B.box((tx + dx * s, y + dy * s, tz - 0.6 * s), (0.6 * s, 0.6 * s, 0.6 * s), nut)


def _umbrella(B, x, y, h, r, cols, pole):
    B.box((x, y, h / 2), (0.25, 0.25, h), pole)
    for k in range(8):                                     # striped canopy: 8 tilted-looking wedges as steps
        a = k * 45 + 22.5
        c, sn = math.cos(math.radians(a)), math.sin(math.radians(a))
        B.box((x + c * r * 0.55, y + sn * r * 0.55, h - 0.15), (r * 0.9, r * 0.75, 0.3), cols[k % 2], yaw=a)
        B.box((x + c * r * 0.2, y + sn * r * 0.2, h + 0.2), (r * 0.45, r * 0.4, 0.3), cols[k % 2], yaw=a)
    B.box((x, y, h + 0.45), (0.4, 0.4, 0.4), cols[0])


def _towel(B, x, y, yaw, c1, c2):
    for k in range(5):
        B.box((x + math.cos(math.radians(yaw)) * (k - 2) * 0.8, y + math.sin(math.radians(yaw)) * (k - 2) * 0.8, 0.05),
              (0.8, 2.6, 0.06), c1 if k % 2 else c2, yaw=yaw)


def _sandcastle(B, x, y, sand):
    B.box((x, y, 0.5), (3.2, 3.2, 1.0), sand)
    B.box((x, y, 1.4), (2.0, 2.0, 0.8), sand)
    B.box((x, y, 2.1), (1.0, 1.0, 0.6), sand)
    for (dx, dy) in ((-1.4, -1.4), (1.4, -1.4), (-1.4, 1.4), (1.4, 1.4)):
        B.box((x + dx, y + dy, 1.2), (0.7, 0.7, 2.4), sand)
        B.box((x + dx, y + dy, 2.55), (0.9, 0.9, 0.3), sand)


def _shack(B, x0, x1, y, depth, wall, roof, trim, glow, counter):
    """Small open-front shop facing -y (toward the actors) on the boardwalk."""
    h = 7.5
    cx = (x0 + x1) / 2
    B.box((cx, y + depth, h / 2), (x1 - x0, 0.5, h), wall)                    # back wall
    for x in (x0 + 0.25, x1 - 0.25):
        B.box((x, y + depth / 2, h / 2), (0.5, depth, h), wall)
    B.box((cx, y, h - 1.0), (x1 - x0, 0.5, 2.0), wall)                        # header over the opening
    B.box((cx, y + 0.2, 1.4), (x1 - x0 - 1.0, 1.0, 2.8), counter)             # front counter
    B.box((cx, y - 0.1, 2.9), (x1 - x0 - 0.6, 1.5, 0.2), trim)
    B.box((cx, y + depth / 2, h + 0.3), (x1 - x0 + 1.6, depth + 2.4, 0.6), roof)
    B.box((cx, y + depth - 0.4, 5.0), (x1 - x0 - 1.4, 0.2, 1.6), glow)        # lit menu inside


def build(rng, lk):
    sand = _noise_mat("bc_sand", "#f1d9a7", "#e8cb92", scale=14.0, rough=0.9, bump=0.2, detail=5)
    plane("bc_sand", -900, -900, 900, 900, 0.0, sand)
    wet = _noise_mat("bc_wet", "#d3b47c", "#c9a86f", scale=18.0, rough=0.35, bump=0.1)
    shallow = mat("bc_shallow", "#5fe0d6", 0.08)
    sea = mat("bc_sea", "#1f8fd6", 0.06)
    deep = mat("bc_deep", "#16649f", 0.08)
    foam = mat("bc_foam", "#ffffff", 0.4)
    G = Batch("bc_ground")
    G.box((0, -11.0, 0.02), (1800, 3.0, 0.04), wet)                           # wet sand at the waterline
    G.box((0, -15.0, 0.06), (1800, 5.0, 0.04), shallow)
    G.box((0, -60.0, 0.05), (1800, 85.0, 0.04), sea)
    G.box((0, -500.0, 0.04), (1800, 800.0, 0.04), deep)
    for k, y in enumerate((-12.6, -16.5, -21.0, -27.0)):                       # foam lines, broken into pieces
        x = -300.0
        while x < 300:
            w = rng.uniform(3, 9)
            G.box((x + w / 2, y + rng.uniform(-0.3, 0.3), 0.1), (w, 0.35 if k else 0.6, 0.05), foam)
            x += w + rng.uniform(0.5, 3.5)
    G.build(shadows=False)

    trunk, ring = mat("bc_trunk", "#a0703f", 0.85), mat("bc_ring", "#8a5d33", 0.85)
    leaf, nut = mat("bc_leaf", "#2fa84f", 0.7), mat("bc_nut", "#5b3a1e", 0.7)
    pole = mat("bc_pole", "#f8fafc", 0.4)
    red, white = mat("bc_red", "#ef4444", 0.5), mat("bc_white", "#ffffff", 0.5)
    yel, teal = mat("bc_yel", "#facc15", 0.5), mat("bc_teal", "#14b8a6", 0.5)
    pink, blue = mat("bc_pink", "#f472b6", 0.5), mat("bc_blue", "#3b82f6", 0.5)
    sandm = mat("bc_castle", "#e3c48a", 0.9)
    rock = mat("bc_rock", "#7c8592", 0.85)
    wood, plank = mat("bc_wood", "#a16a3d", 0.75), mat("bc_plank", "#c08a55", 0.8)

    def own(name, fn, occ=True):
        """One free-standing piece in its own batch; occ: hidden on frames where it would block the subject."""
        b = Batch(name)
        fn(b)
        obs = b.build()
        if occ:
            S.occluder(obs)
        return obs

    # lifeguard tower at the waterline, screen-right
    tx, ty = 9.5, -10.0

    def tower(B):
        for (dx, dy) in ((-1.6, -1.6), (1.6, -1.6), (-1.6, 1.6), (1.6, 1.6)):
            B.box((tx + dx, ty + dy, 2.5), (0.4, 0.4, 5.0), white)
        B.box((tx, ty, 5.1), (4.6, 4.6, 0.3), wood)
        B.box((tx, ty - 0.3, 6.8), (3.6, 3.0, 3.2), white)
        B.box((tx, ty + 1.25, 6.8), (2.4, 0.15, 1.6), mat("bc_win", "#7dd3fc", 0.1))
        B.box((tx, ty - 0.3, 8.6), (4.4, 3.8, 0.4), red)
        B.box((tx, ty + 2.4, 5.6), (4.6, 0.2, 0.8), red)                      # front rail
        for k in range(6):                                                      # ladder toward the camera
            B.box((tx, ty + 3.0 + k * 0.05, 0.6 + k * 0.8), (1.6, 0.25, 0.2), wood)
        B.box((tx - 0.85, ty + 3.1, 2.4), (0.2, 0.25, 4.8), wood)
        B.box((tx + 0.85, ty + 3.1, 2.4), (0.2, 0.25, 4.8), wood)
        B.box((tx + 2.6, ty, 9.8), (0.15, 0.15, 3.2), pole)                   # flag
        B.box((tx + 3.3, ty, 10.9), (1.3, 0.1, 0.9), red)
    tb = Batch("bc_tower")
    tower(tb)
    tob = tb.build()
    tob.append(K.text("LIFEGUARD", (tx, ty + 1.35, 7.9), 0.55, "#ef4444"))   # sign hides with the tower
    S.occluder(tob)
    # umbrellas, towels, sandcastle, beach ball, cooler, surfboards
    own("bc_umb1", lambda B: _umbrella(B, -8.0, -8.0, 5.2, 3.2, (red, white), pole))
    own("bc_umb2", lambda B: _umbrella(B, -21.0, -4.0, 5.0, 3.0, (teal, white), pole))
    own("bc_umb3", lambda B: _umbrella(B, 22.0, -3.0, 5.0, 3.0, (yel, white), pole))
    own("bc_castle", lambda B: _sandcastle(B, -3.5, -10.0, sandm))

    def ball(B):
        B.cone((4.5, -7.0, 0.0), 0.6, 0.9, 0.7, red, 10)                     # beach ball (two stacked frustums)
        B.cone((4.5, -7.0, 0.7), 0.9, 0.6, 0.7, white, 10)
    own("bc_ball", ball)

    def boards(B):
        for k, c in enumerate((yel, teal, pink)):                              # surfboards stuck in the sand
            B.box((15.0 + k * 1.4, -8.5, 2.6), (1.0, 0.25, 5.2), c, yaw=8 * (k - 1))
    own("bc_boards", boards)
    B = Batch("bc_beach")
    _towel(B, -8.0, -6.0, 0, pink, white)
    _towel(B, -12.5, -8.5, 15, blue, white)
    _towel(B, -21.5, -2.0, -10, yel, red)

    def cooler(b):
        b.box((-11.5, -5.0, 0.6), (1.8, 1.2, 1.2), blue)
        b.box((-11.5, -5.0, 1.3), (1.9, 1.3, 0.25), white)
    own("bc_cooler", cooler)
    # a wooden pier out into the sea on screen-left
    for y in range(-12, -64, -4):
        for x in (-17.0, -13.0):
            B.box((x, y, 0.9), (0.6, 0.6, 2.4), wood)
    B.box((-15.0, -38.0, 2.2), (5.0, 52.0, 0.4), plank)
    for y in range(-14, -64, -6):
        B.box((-17.3, y, 3.0), (0.25, 0.25, 1.4), wood)
        B.box((-12.7, y, 3.0), (0.25, 0.25, 1.4), wood)
    B.box((-17.3, -38.0, 3.6), (0.2, 52.0, 0.2), wood)
    B.box((-12.7, -38.0, 3.6), (0.2, 52.0, 0.2), wood)
    # rocks, an island with palms, a green headland and sailboats out at sea
    for (x, y, r) in ((-30.0, -20.0, 2.6), (-26.0, -22.0, 1.6), (28.0, -24.0, 3.0), (33.0, -21.0, 1.8)):
        B.cone((x, y, 0.0), r, r * 0.45, r * 0.9, rock, 7, rng.uniform(0, 1))
    hill = mat("bc_hill", "#3f9a4a", 0.9)
    B.cone((14.0, -95.0, 0.0), 16.0, 9.0, 3.0, sandm, 12)
    B.cone((14.0, -95.0, 3.0), 10.0, 3.0, 9.0, hill, 10)
    for (x, y, s, ln) in ((6.0, -90.0, 1.5, 0.7), (20.0, -92.0, 1.7, -0.6), (12.0, -84.0, 1.3, 0.3)):
        _palm(B, x, y, s, ln, trunk, ring, leaf, nut)
    B.cone((-140.0, -160.0, 0.0), 70.0, 20.0, 34.0, hill, 12)
    B.cone((-70.0, -190.0, 0.0), 50.0, 14.0, 22.0, mat("bc_hill2", "#5aa95a", 0.9), 12)
    for (x, y, sc, sail) in ((-4.0, -60.0, 1.0, "#fef3c7"), (34.0, -130.0, 1.3, "#fca5a5"), (-60.0, -110.0, 1.2, "#bfdbfe")):
        B.box((x, y, 0.8 * sc), (7.0 * sc, 2.4 * sc, 1.6 * sc), white)
        B.box((x, y, 5.0 * sc), (0.3, 0.3, 7.0 * sc), wood)
        B.box((x + 1.6 * sc, y, 4.8 * sc), (2.8 * sc, 0.15, 5.6 * sc), mat("bc_sail_" + sail[1:], sail, 0.6))
    # palm trees left and right of the action, and along the boardwalk
    for (x, y, s, ln) in ((-27.0, -9.0, 1.25, 0.8), (-34.0, 3.0, 1.1, -0.6), (27.0, -9.0, 1.3, -0.9),
                          (34.0, 4.0, 1.05, 0.7), (-20.0, 24.0, 1.0, 0.4), (20.0, 25.0, 1.1, -0.5),
                          (-48.0, 22.0, 1.2, 0.6), (50.0, 23.0, 1.15, -0.6)):
        own("bc_palm", lambda b, x=x, y=y, s=s, ln=ln: _palm(b, x, y, s, ln, trunk, ring, leaf, nut), occ=abs(y) < 15)
    B.build()

    # boardwalk behind the camera (+y), shops face the actors
    W = Batch("bc_walk")
    W.box((0, 32.0, 0.6), (200.0, 12.0, 1.2), plank)
    for x in range(-98, 100, 4):
        W.box((x, 26.0, 0.65), (0.15, 0.1, 1.15), wood)                       # plank seams on the front edge
    for x in range(-96, 100, 8):
        W.box((x, 26.1, 2.0), (0.3, 0.3, 1.6), wood)                          # railing posts
    W.box((0, 26.1, 2.7), (200.0, 0.3, 0.3), wood)
    glow = emit_mat("bc_menu", "#fff3c4", 1.4)
    _shack(W, -14.0, -2.0, 30.0, 6.0, mat("bc_shack1", "#38bdf8", 0.7), red, white, glow, wood)
    _shack(W, 4.0, 16.0, 30.0, 6.0, mat("bc_shack2", "#fb923c", 0.7), teal, white, glow, wood)
    for k, x in enumerate(range(-80, 81, 16)):                                 # far beach houses
        if -20 < x < 20:
            continue
        W.box((x, 44.0, 5.0), (12.0, 9.0, 10.0), [pink, yel, teal, white][k % 4])
        W.box((x, 44.0, 10.4), (13.0, 10.0, 0.8), red if k % 2 else blue)
    W.build()
    K.text("SNACKS", (-8.0, 29.7, 6.5), 1.3, "#ffffff", rot=(math.radians(90), 0, 0))
    K.text("SURF SHOP", (10.0, 29.7, 6.5), 1.1, "#ffffff", rot=(math.radians(90), 0, 0))
    K.place("park_bench", (-30.0, 24.0, 1.2), yaw=0, scale=1.0, occ=True)
    K.place("bin", (26.0, 24.0, 1.2), yaw=0, scale=1.0, occ=True)
