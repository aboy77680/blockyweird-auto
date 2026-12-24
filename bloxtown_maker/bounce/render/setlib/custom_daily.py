"""Auto-generated rich textured bespoke Blender set for this story."""
import math
import sets_school as K
from sets import Batch, mat, emit_mat, tex_mat, plane, cutaway

FACE_PY = (math.radians(90), 0, math.radians(180))

def build(rng, lk):
    plane("cd_floor", -70, -70, 70, 70, 0.0, tex_mat("cd_floor", 'ph_default_floor', tile=10.0, tint='#1e1b4b', tint_mix=0.45, rough=0.65, normal=0.9))
    wall_m = tex_mat("cd_wall", 'ph_default_wall', tile=8.0, tint='#0f172a', tint_mix=0.55, rough=0.80, normal=0.95)
    acc_m = mat("cd_acc", '#22d3ee', 0.42)
    win_m = emit_mat("cd_win", "#fef08a", 2.0)
    trim_m = tex_mat("cd_trim", 'ph_default_wall', tile=6.0, tint="#1e293b", tint_mix=0.72, rough=0.55, normal=0.75)
    # Outdoor skyline buildings with glowing windows + voxel trees + streetlamps
    BO = Batch("cd_skyline")
    trunk_m = mat("cd_trunk", "#78350f", 0.9)
    leaf_m = mat("cd_leaf", '#6366f1', 0.85)
    lamp_m = emit_mat("cd_lamp", "#fde047", 2.8)
    for bx, by, bw, bh in [(-18, -16, 8, 14), (-8, -18, 7, 18), (3, -17, 8, 16), (14, -15, 8, 13), (24, -18, 7, 15)]:
        BO.box((bx, by, bh / 2.0), (bw, 6.0, bh), wall_m)
        BO.box((bx, by, bh + 0.35), (bw + 0.6, 6.6, 0.7), acc_m)
        for wz in range(3, int(bh) - 1, 3):
            for wx in (-bw * 0.25, bw * 0.25):
                BO.box((bx + wx, by + 3.05, wz), (1.3, 0.15, 1.4), win_m)
    for tx, ty in [(-13.5, -6.8), (13.5, -6.8), (-16.5, -10.5), (16.5, -10.5)]:
        BO.box((tx, ty, 1.8), (1.1, 1.1, 3.6), trunk_m)
        BO.box((tx, ty, 4.3), (3.6, 3.6, 2.2), leaf_m)
        BO.box((tx, ty, 6.0), (2.4, 2.4, 1.6), leaf_m)
    for lx in (-9.5, 9.5):
        BO.box((lx, -6.2, 3.2), (0.35, 0.35, 6.4), trim_m)
        BO.box((lx, -6.0, 6.5), (1.2, 0.9, 0.6), lamp_m)
    BO.build()
    B = Batch("cd_props")
    B.box((-10.5, -8.5, 2.5), (3.5, 2.5, 5.0), mat("cd_m_0", '#22d3ee', 0.55), 0.0)
    B.box((10.5, -8.5, 2.5), (3.5, 2.5, 5.0), mat("cd_m_1", '#22d3ee', 0.55), 0.0)
    B.box((-5.5, -9.2, 1.5), (2.2, 1.8, 3.0), emit_mat("cd_em_2", '#0f172a', 2.0), 0.0)
    B.box((5.5, -9.2, 1.5), (2.2, 1.8, 3.0), emit_mat("cd_em_3", '#0f172a', 2.0), 0.0)
    # Looming giant blocky Guardian / Boss Robot silhouette behind actors
    bot_m = mat("cd_bot", "#334155", 0.5)
    bot_dark = mat("cd_bot_dark", "#0f172a", 0.4)
    eye_m = emit_mat("cd_bot_eye", "#38bdf8", 4.5)
    B.box((-1.8, -10.8, 2.0), (2.2, 2.0, 4.0), bot_dark)
    B.box((1.8, -10.8, 2.0), (2.2, 2.0, 4.0), bot_dark)
    B.box((0.0, -10.8, 5.8), (6.0, 2.8, 4.2), bot_m)
    B.box((0.0, -9.35, 5.9), (1.8, 0.25, 1.8), eye_m)
    B.box((-4.2, -10.8, 6.2), (2.4, 2.4, 3.2), bot_dark)
    B.box((4.2, -10.8, 6.2), (2.4, 2.4, 3.2), bot_dark)
    B.box((0.0, -10.7, 9.1), (3.8, 2.6, 2.6), bot_m)
    B.box((-0.95, -9.35, 9.25), (0.85, 0.2, 0.5), eye_m)
    B.box((0.95, -9.35, 9.25), (0.85, 0.2, 0.5), eye_m)
    B.box((0.0, -10.7, 10.6), (4.2, 1.0, 0.5), acc_m)
    B.build()
    # Practical 3-point colored lighting so characters match the background mood even in preview EEVEE
    import bpy as _bpy
    _acc_hex = '#22d3ee'.lstrip("#")
    _acc_rgb = tuple(int(_acc_hex[i:i+2], 16) / 255.0 for i in (0, 2, 4))
    def _add_light(name, ltype, loc, color, energy, size=4.0, rot=(0, 0, 0)):
        ld = _bpy.data.lights.new(name, type=ltype)
        ld.color = color
        ld.energy = energy
        if ltype == "AREA":
            ld.size = size
        lo = _bpy.data.objects.new(name, ld)
        _bpy.context.scene.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = rot
        return lo
    _add_light("cd_key", "AREA", (0.0, 6.5, 8.5), (1.0, 0.96, 0.92), 260.0 if False else 180.0, size=6.0, rot=(math.radians(52), 0, math.radians(180)))
    _add_light("cd_rim_l", "POINT", (-8.5, -5.5, 6.5), _acc_rgb, 420.0)
    _add_light("cd_rim_r", "POINT", (8.5, -5.5, 6.5), _acc_rgb, 420.0)
    _add_light("cd_fill", "POINT", (0.0, 4.0, 3.2), (0.85, 0.90, 1.0), 120.0)
