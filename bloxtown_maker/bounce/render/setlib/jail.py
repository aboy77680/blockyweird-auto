"""jail: inside the town police station, with a jail cell (saved set; metadata in jail.json).

The cell is screen-right of centre (x -13 .. 1) at the back: steel bars along y -3.5 and x 1 with a barred door, a bench
and a cot inside, a small barred window high on the back wall and a "JAIL" sign over it. Screen-left (x 4 .. 15)
the front desk with a lamp and a stack of yellow tickets, a "POLICE" sign and a board covered in tickets. Grey-blue
lower walls, cream upper walls, grey checker floor. Indoor: every wall and the ceiling are cutaways.
Put a prisoner inside the cell at about (-6, -7); visitors stand outside the bars at y -1 .. 3. Built 2026-12-14.
"""
import math

import sets as S
import sets_school as K
from sets import Batch, mat, emit_mat, plane, cutaway

FACE_PY = (math.radians(90), 0, math.radians(180))      # text facing +y (toward the default camera)


def build(rng, lk):
    X0, X1, Y0, Y1, H = -16.0, 16.0, -11.0, 10.0, 11.0
    YB = -3.5                                            # line of the cell bars
    plane("jl_floor", X0 - 30, Y0 - 30, X1 + 30, Y1 + 30, 0.0, K.checker_mat("jl_floor", "#c7ccd4", "#a9b0ba", 3.0))
    wall, low = mat("jl_wall", "#f1ead9", 0.8), mat("jl_low", "#5c7590", 0.6)
    trim = mat("jl_trim", "#2d3a4a", 0.5)
    steel = mat("jl_steel", "#4b5563", 0.3)
    sky = emit_mat("jl_window", "#cfeaff", 1.4)

    def wall_group(name, center, size, p, n, extra=None):
        B = Batch(name)
        cx, cy = center
        B.box((cx, cy, 2.0), (size[0], size[1], 4.0), low)
        B.box((cx, cy, 4.0 + (H - 4.0) / 2), (size[0], size[1], H - 4.0), wall)
        if extra:
            extra(B)
        return cutaway(B.build(), p, n)

    def back(B):
        # barred window inside the cell
        B.box((-6.0, Y0 + 0.3, 8.0), (3.6, 0.2, 2.4), trim)
        B.box((-6.0, Y0 + 0.42, 8.0), (3.0, 0.1, 1.8), sky)
        for k in range(5):
            B.box((-7.2 + k * 0.6, Y0 + 0.55, 8.0), (0.12, 0.12, 1.9), steel)
        # board of tickets behind the desk
        B.box((9.5, Y0 + 0.3, 6.0), (6.0, 0.2, 3.6), mat("jl_cork", "#b98a5a", 0.85))
        tk = mat("jl_ticket", "#fde047", 0.6)
        for i in range(14):
            B.box((9.5 + rng.uniform(-2.5, 2.5), Y0 + 0.45, 6.0 + rng.uniform(-1.4, 1.4)),
                  (0.7, 0.04, 0.45), tk, rng.uniform(-15, 15))
        B.box((9.5, Y0 + 0.3, 9.3), (7.0, 0.2, 1.4), mat("jl_sign", "#1e3a8a", 0.5))

    def left(B):                                         # x = X1 (screen-left): a door and a water cooler
        B.box((X1 - 0.3, 6.0, 3.9), (0.2, 3.8, 7.8), mat("jl_door", "#7c4a2d", 0.6))
        B.box((X1 - 0.45, 4.6, 3.8), (0.2, 0.25, 0.25), mat("jl_knob", "#d4a017", 0.3))

    wall_group("jl_back", (0, Y0 - 0.25), (X1 - X0, 0.5), (0, Y0, 0), (0, 1, 0), back)
    wall_group("jl_front", (0, Y1 + 0.25), (X1 - X0, 0.5), (0, Y1, 0), (0, -1, 0))
    wall_group("jl_right", (X0 - 0.25, (Y0 + Y1) / 2), (0.5, Y1 - Y0), (X0, 0, 0), (1, 0, 0))
    wall_group("jl_left", (X1 + 0.25, (Y0 + Y1) / 2), (0.5, Y1 - Y0), (X1, 0, 0), (-1, 0, 0), left)
    cutaway([K.text("POLICE", (9.5, Y0 + 0.45, 9.3), 0.9, "#ffffff", rot=FACE_PY)], (0, Y0, 0), (0, 1, 0))

    # ---- the cell: side wall at x 1, bars along y = YB from x -13 to 1, a barred door
    C = Batch("jl_cell")
    for rz in (0.15, 3.8, 7.6):                                            # bars on the office side too (x = 1)
        C.box((1.0, (Y0 + YB) / 2, rz), (0.3, YB - Y0, 0.3), steel)
    yy = Y0 + 0.4
    while yy < YB:
        C.box((1.0, yy, 3.85), (0.16, 0.16, 7.5), steel)
        yy += 0.75
    C.box((-6.0, YB, 7.6), (14.4, 0.35, 0.35), steel)                      # top rail
    C.box((-6.0, YB, 3.8), (14.4, 0.25, 0.25), steel)                      # middle rail
    C.box((-6.0, YB, 0.15), (14.4, 0.35, 0.3), steel)                      # bottom rail
    x = -12.9
    while x < 0.9:
        if not (-3.6 < x < -0.6):                                          # the door gap is filled by the door
            C.box((x, YB, 3.85), (0.16, 0.16, 7.5), steel)
        x += 0.75
    door = mat("jl_doorbars", "#374151", 0.3)
    for k in range(4):                                                     # the barred door, a little open
        C.box((-3.2 + k * 0.75, YB + 0.5 + k * 0.25, 3.85), (0.16, 0.16, 7.4), door)
    C.box((-2.1, YB + 0.85, 7.5), (2.6, 0.2, 0.25), door, -18)
    C.box((-2.1, YB + 0.85, 1.0), (2.6, 0.2, 0.25), door, -18)
    C.box((-0.6, YB + 0.25, 4.0), (0.35, 0.5, 0.9), mat("jl_lock", "#facc15", 0.3))
    # inside: bench along the back, a cot on the right wall
    wood = mat("jl_bench", "#8b5a2b", 0.7)
    C.box((-4.0, Y0 + 1.0, 1.6), (6.0, 1.6, 0.35), wood)
    for bx in (-6.6, -1.4):
        C.box((bx, Y0 + 1.0, 0.75), (0.3, 1.2, 1.5), steel)
    C.box((-12.0, -7.0, 1.4), (3.4, 7.0, 0.5), mat("jl_cot", "#94a3b8", 0.6))
    C.box((-12.0, -7.0, 1.75), (3.0, 6.6, 0.25), mat("jl_blanket", "#f97316", 0.8))
    C.box((-12.0, -9.6, 2.0), (2.4, 1.2, 0.4), mat("jl_pillow", "#f8fafc", 0.8))
    C.build()
    K.text("JAIL", (-6.0, YB + 0.25, 8.6), 0.9, "#facc15", rot=FACE_PY)
    S.box("jl_jail_sign", (-6.0, YB, 8.65), (3.4, 0.2, 1.1), mat("jl_jail_plate", "#111827", 0.5), bevel=0.05)

    # ---- the front desk (screen-left) with a lamp and a giant stack of tickets
    D = Batch("jl_desk")
    D.box((8.0, -4.5, 1.8), (7.0, 2.4, 3.6), mat("jl_desk", "#1f2937", 0.5))
    D.box((8.0, -4.5, 3.7), (7.4, 2.8, 0.25), mat("jl_desktop", "#9ca3af", 0.35))
    for k in range(9):
        D.box((6.0 + rng.uniform(-0.06, 0.06), -4.6, 3.9 + k * 0.18), (1.4, 0.9, 0.16), mat("jl_ticket", "#fde047", 0.6),
              rng.uniform(-8, 8))
    D.box((10.4, -4.6, 4.3), (0.3, 0.3, 1.0), steel)
    D.box((10.4, -4.6, 4.9), (1.0, 1.0, 0.5), mat("jl_lamp", "#2563eb", 0.4))
    objs = D.build()
    S.occluder(objs)
    K.place("bin", (14.0, -1.0, 0.0), yaw=0, scale=1.0, occ=True)

    # ---- ceiling + lights
    CE = Batch("jl_ceiling")
    CE.box((0, 0, H + 0.2), (X1 - X0 + 60, Y1 - Y0 + 60, 0.4), mat("jl_ceiling", "#e5e7eb", 0.8))
    for gx in (-7.0, 7.0):
        CE.box((gx, -1.0, H - 0.15), (6.0, 2.0, 0.2), emit_mat("jl_panel", "#f8fbff", 2.0))
    cutaway(CE.build(shadows=False), (0, 0, H), (0, 0, -1))
    for gx in (-7.0, 7.0):
        K.area_light((gx, -1.0, H - 0.4), (6.0, 4.0), 600.0, "#f4f8ff", shadow=(gx < 0))
    S.point((0, 4.0, 7.0), "#ffffff", 120.0, 1.0)
