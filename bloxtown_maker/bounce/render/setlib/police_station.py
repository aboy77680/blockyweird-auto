"""police_station: outside the town police station (saved set; metadata in police_station.json).

Actors on the concrete plaza around the origin. Behind them (-y) the station: a two-storey navy-and-stone building
(front at y -20) with a white-columned entrance, steps, glass doors, two blue lamps, a big POLICE sign with a gold
star, and a flag pole. Police cars parked on screen-right (x -15) and screen-left (x 16) with red/blue light bars,
hedges and trees along the front. Behind the camera (+y) a street (y 22..34) and shops and houses across it, so
reverse angles see a full background. Built 2026-12-14.
"""
import math

import sets as S
import sets_school as K
from sets import Batch, mat, emit_mat, plane


def _car(B, x, y, yaw, black, white, glass, tyre, red, blue, light=True):
    """Blocky police car centred at (x, y), nose toward yaw (deg, 0 = +y)."""
    c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))

    def put(lx, ly, z, size, m):          # local (lx across, ly along the nose) -> world
        B.box((x + lx * c - ly * s, y + lx * s + ly * c, z), size, m, yaw=yaw)
    put(0, 0, 0.95, (3.4, 7.6, 1.1), black)            # lower body
    put(0, 0, 1.25, (3.45, 3.6, 0.7), white)           # white doors
    put(0, -0.4, 2.15, (3.0, 3.8, 1.3), white)         # cabin
    put(0, -0.4, 2.2, (3.05, 3.4, 0.8), glass)         # side windows
    put(0, 1.6, 2.15, (2.8, 0.15, 1.0), glass)         # windscreen
    put(0, 3.85, 0.95, (3.0, 0.1, 0.5), mat("pc_grille", "#111827", 0.4))
    for lx in (-1.0, 1.0):
        put(lx, 3.84, 1.25, (0.7, 0.1, 0.35), emit_mat("pc_head", "#fff7d6", 2.0))
        put(lx, -3.84, 1.25, (0.7, 0.1, 0.35), emit_mat("pc_tail", "#ef4444", 1.5))
    put(-0.65, -0.4, 2.95, (1.2, 0.8, 0.35), red if light else mat("pc_off_r", "#7f1d1d", 0.4))
    put(0.65, -0.4, 2.95, (1.2, 0.8, 0.35), blue if light else mat("pc_off_b", "#1e3a8a", 0.4))
    for (lx, ly) in ((-1.6, 2.4), (1.6, 2.4), (-1.6, -2.4), (1.6, -2.4)):
        put(lx, ly, 0.55, (0.6, 1.3, 1.1), tyre)


def build(rng, lk):
    plane("ps_grass", -900, -900, 900, 900, 0.0, S.grass_mat("ps_grass"))
    G = Batch("ps_ground")
    G.box((0, -6.0, 0.04), (90.0, 30.0, 0.08), S.concrete_mat("ps_plaza", "#c9c5bf"))
    G.box((0, 28.0, 0.03), (900.0, 12.0, 0.06), S.asphalt_mat("ps_road"))
    G.box((0, 21.2, 0.12), (900.0, 1.6, 0.24), S.concrete_mat("ps_curb", "#d6d3d1"))
    G.box((0, 34.8, 0.12), (900.0, 1.6, 0.24), S.concrete_mat("ps_curb2", "#d6d3d1"))
    stripe = mat("ps_stripe", "#facc15", 0.5)
    for x in range(-200, 201, 8):
        G.box((x, 28.0, 0.07), (4.0, 0.3, 0.02), stripe)
    pline = mat("ps_pline", "#f8fafc", 0.5)
    for x in (-21.0, -17.5, -12.5, 12.5, 17.5, 21.0):                          # parking bay lines
        G.box((x, -10.0, 0.09), (0.25, 8.0, 0.02), pline)
    G.build(shadows=False)

    navy, stone = mat("ps_navy", "#1e3a5f", 0.7), mat("ps_stone", "#e7e2d8", 0.8)
    trim, gold = mat("ps_trim", "#f8fafc", 0.5), mat("ps_gold", "#fbbf24", 0.3)
    win = emit_mat("ps_win", "#bfe0ff", 0.7)
    dark = mat("ps_dark", "#0f172a", 0.2)
    Y0, W, D, Hh = -20.0, 54.0, 18.0, 16.0
    B = Batch("ps_station")
    B.box((0, Y0 - D / 2, Hh / 2), (W, D, Hh), stone)                          # main block
    B.box((0, Y0 + 0.05, 4.0), (W, 0.3, 8.0), navy)                            # navy ground floor band
    B.box((0, Y0 - D / 2, Hh + 0.5), (W + 1.2, D + 1.2, 1.0), navy)            # roof edge
    B.box((0, Y0 + 0.1, 8.2), (W, 0.5, 0.5), trim)
    for row, z in enumerate((4.2, 11.8)):                                      # windows, both floors
        for k in range(-3, 4):
            if row == 0 and abs(k) < 1:
                continue
            x = k * 7.0
            B.box((x, Y0 + 0.25, z), (3.6, 0.2, 3.4), trim)
            B.box((x, Y0 + 0.36, z), (3.0, 0.1, 2.8), win)
            B.box((x, Y0 + 0.42, z), (0.15, 0.1, 2.8), trim)
    # entrance: portico with columns, steps, glass doors, blue lamps
    B.box((0, Y0 + 3.0, 9.4), (14.0, 6.4, 1.0), trim)                          # portico roof
    B.box((0, Y0 + 3.0, 10.2), (14.6, 6.8, 0.6), navy)
    for x in (-5.8, -2.0, 2.0, 5.8):
        B.cone((x, Y0 + 5.6, 0.9), 0.55, 0.5, 8.0, trim, 12)
    for k in range(3):
        B.box((0, Y0 + 6.6 - k * 1.0, 0.3 + k * 0.3), (14.0, 2.4 - k * 0.4, 0.6 + k * 0.6), stone)
    B.box((0, Y0 + 0.3, 3.6), (5.0, 0.2, 5.6), trim)
    B.box((-1.25, Y0 + 0.42, 3.4), (2.3, 0.1, 5.0), dark)
    B.box((1.25, Y0 + 0.42, 3.4), (2.3, 0.1, 5.0), dark)
    lampb = emit_mat("ps_lamp", "#60a5fa", 3.0)
    for x in (-3.6, 3.6):
        B.box((x, Y0 + 0.6, 5.0), (0.8, 0.8, 1.4), lampb)
        B.box((x, Y0 + 0.6, 5.8), (1.0, 1.0, 0.25), navy)
    B.box((0, Y0 + 0.35, 13.8), (22.0, 0.4, 3.2), navy)                        # sign board
    for (sz, m, dy) in ((2.0, gold, 0.6), (1.4, navy, 0.72), (0.8, gold, 0.84)):   # badge on the sign board
        bd = S.box("ps_badge", (-8.6, Y0 + dy, 13.8), (sz, 0.12, sz), m, bevel=0.05)
        bd.rotation_euler[1] = math.radians(45)
    B.build()
    K.text("POLICE", (1.5, Y0 + 0.6, 13.8), 2.2, "#ffffff")
    K.text("TOWN POLICE DEPARTMENT", (0, Y0 + 0.35, 7.2), 0.7, "#ffffff")
    # flag pole
    F = Batch("ps_flag")
    F.cone((-22.0, Y0 + 4.0, 0.0), 0.7, 0.6, 0.6, stone, 8)
    F.box((-22.0, Y0 + 4.0, 7.5), (0.25, 0.25, 15.0), mat("ps_pole", "#cbd5e1", 0.3))
    F.box((-20.6, Y0 + 4.0, 13.6), (2.8, 0.1, 1.8), mat("ps_flagc", "#2563eb", 0.6))
    F.box((-20.6, Y0 + 4.0, 13.6), (1.2, 0.12, 0.8), trim)
    F.build()
    # police cars: free-standing, hidden when they would block the shot
    black, white = mat("pc_black", "#111827", 0.35), mat("pc_white", "#f8fafc", 0.35)
    glass, tyre = mat("pc_glass", "#1e293b", 0.1), mat("pc_tyre", "#18181b", 0.8)
    red, blue = emit_mat("pc_red", "#ef4444", 4.0), emit_mat("pc_blue", "#3b82f6", 4.0)
    for (x, y, yaw, on) in ((-15.0, -10.0, 0.0, True), (16.0, -10.5, 0.0, False), (19.3, -10.0, 0.0, False)):
        if x == 19.3:
            continue
        b = Batch("ps_car")
        _car(b, x, y, yaw, black, white, glass, tyre, red, blue, light=on)
        S.occluder(b.build())
    b = Batch("ps_car_street")                                                 # one more on the street behind camera
    _car(b, -26.0, 25.5, 90.0, black, white, glass, tyre, red, blue, light=False)
    b.build()
    # hedges, trees and lamps along the front
    leaf, trunk = mat("ps_leaf", "#3f9a3a", 0.85), mat("ps_trunk", "#7a4f2c", 0.8)
    T = Batch("ps_green")
    for x in (-26.0, -12.0, 12.0, 26.0):
        T.box((x, Y0 + 1.5, 1.0), (9.0, 2.0, 2.0), mat("ps_hedge", "#2f7d32", 0.9))
    for (x, y, s) in ((-34.0, -14.0, 1.3), (34.0, -14.0, 1.2), (-40.0, 4.0, 1.4), (40.0, 6.0, 1.3)):
        K._round_tree(T, x, y, s, leaf, trunk, rng)
    T.build()
    for x in (-28.0, 28.0):
        K.place("lamp", (x, 2.0, 0.05), yaw=180, scale=0.9, occ=True)
    K.place("bin", (-9.0, -12.0, 0.05), yaw=0, scale=0.9, occ=True)
    K.place("park_bench", (24.0, 3.0, 0.05), yaw=-90, scale=0.9, occ=True)
    # across the street (+y): shops and houses facing the station
    A = Batch("ps_across")
    cols = ["#f59e0b", "#ef4444", "#10b981", "#8b5cf6", "#0ea5e9", "#f472b6"]
    for k, x in enumerate(range(-60, 61, 15)):
        h = 9.0 + (k % 3) * 3.0
        c = mat("ps_shop%d" % k, cols[k % len(cols)], 0.7)
        A.box((x, 44.0, h / 2), (13.0, 10.0, h), c)
        A.box((x, 38.9, 3.0), (8.0, 0.2, 3.6), emit_mat("ps_shopwin", "#fff1c4", 0.8))
        A.box((x, 38.6, h - 1.2), (11.0, 0.5, 1.6), trim)
        A.box((x, 44.0, h + 0.3), (13.6, 10.6, 0.6), navy if k % 2 else mat("ps_roof", "#57534e", 0.8))
    A.build()
