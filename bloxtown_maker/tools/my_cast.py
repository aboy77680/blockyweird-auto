"""The cast: every character's own design (clothes drawn by tools/clothes.py, hair recoloured), built without
needing Roblox installed.

    python tools/my_cast.py              build everyone  -> assets/avatars_classic/<name>/ + avatars_classic/<name>.json
    python tools/my_cast.py finn luna    build just these

Each entry: role, height, skin, top (shirt design), bottom (pants design), hair = [(accessory id, recolour or None)].
Hair/hat meshes come from assets/hair/ (a library of accessory meshes); clothes pictures are saved to assets/clothes/.
To change someone, edit their entry here and run the script again.
"""
import json
import os
import shutil
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import clothes  # noqa: E402
import paint_body  # noqa: E402

SPECS = os.path.join(ROOT, "avatars_classic")
BUILT = os.path.join(ROOT, "assets", "avatars_classic")
HAIR = os.path.join(ROOT, "assets", "hair")          # <id>.json (mesh + attachment) + <id>.png (texture)
BODY = os.path.join(ROOT, "assets", "body", "r6_parts.json")
CLOTHES = os.path.join(ROOT, "assets", "clothes")
FACE = os.path.join(ROOT, "assets", "generated", "faces_classic", "neutral.png")

LIGHT, FAIR, TAN, MEDIUM, BROWN, DEEP, DARK = "#F5CDB0", "#EAB892", "#E0AC86", "#C68A5E", "#A0704B", "#8D5A3B", "#6B4430"
PEACH = "#F2C6A8"

CAST = {
    # ------------------------------------------------------------------ kids
    "finn": dict(role="main kid", height=1.0, skin=FAIR,
                 top=dict(style="hoodie", color="#14b8a6", trim="#0f766e", logo="bolt", logo_color="#facc15"),
                 bottom=dict(style="joggers", color="#374151", shoes="#f97316"),
                 hair=[(10376960504, "#3b2314")]),
    "luna": dict(role="main kid's best friend (girl)", height=1.0, skin=BROWN,
                 top=dict(style="raglan", color="#ddd6fe", trim="#7c3aed", logo="heart", logo_color="#7c3aed"),
                 bottom=dict(style="skirt", color="#3b5b9a", shoes="#f8fafc", socks="#f8fafc"),
                 hair=[(10154313766, "#1c1917")]),
    "blake": dict(role="popular rival", height=1.0, skin=LIGHT,
                  top=dict(style="varsity", color="#b91c1c", trim="#7f1d1d", sleeve_color="#f8fafc", logo="text:B",
                           logo_color="#f8fafc"),
                  bottom=dict(style="jeans", color="#1f2937", shoes="#f8fafc"),
                  hair=[(14603381296, "#1e293b")]),
    "sadie": dict(role="classmate (girl)", height=1.0, skin=LIGHT,
                  top=dict(style="sweater", color="#fb7185", stripe_color="#fff1f2"),
                  bottom=dict(style="jeans", color="#6b8cc7", shoes="#f8fafc", cuff=True),
                  hair=[(6794704014, "#b45309")]),
    "omar": dict(role="shy kid", height=1.0, skin=DARK,
                 top=dict(style="tee", color="#eab308", logo="circle", logo_color="#ffffff"),
                 bottom=dict(style="cargo", color="#8a8a5c", shoes="#1f2937"),
                 hair=[(78195816190825, "#1c1917")]),
    "poppy": dict(role="classmate (girl)", height=1.0, skin=FAIR,
                  top=dict(style="overalls_top", color="#34d399", inner="#fde68a"),
                  bottom=dict(style="jeans", color="#34d399", shoes="#f472b6", belt=False),
                  hair=[(82563746282309, "#a78bfa")]),
    "toby": dict(role="classmate", height=1.0, skin=LIGHT,
                 top=dict(style="stripes", color="#1e3a8a", stripe_color="#f8fafc"),
                 bottom=dict(style="shorts", color="#dc2626", shoes="#1f2937", socks="#f8fafc"),
                 hair=[(119537025570923, "#d9a84e")]),
    "eli": dict(role="classmate", height=1.0, skin=MEDIUM,
                top=dict(style="flannel", color="#15803d", stripe_color="#052e16"),
                bottom=dict(style="jeans", color="#1e40af", shoes="#78350f"),
                hair=[(106533599599015, "#4a2c17")]),
    "hazel": dict(role="classmate (girl)", height=1.0, skin=LIGHT,
                  top=dict(style="hoodie", color="#f9a8d4", trim="#db2777", logo="heart", logo_color="#be185d"),
                  bottom=dict(style="skirt", color="#f8fafc", trim="#f9a8d4", shoes="#db2777", socks="#fdf2f8"),
                  hair=[(76933646020995, "#6b3f1d")]),
    "jayden": dict(role="main kid (always filming selfies)", height=1.0, skin=DEEP,
                   top=dict(style="tee", color="#111827", logo="bolt", logo_color="#facc15"),
                   bottom=dict(style="cargo", color="#4d5d2b", shoes="#f8fafc"),
                   hair=[(139952763739095, "#5b3a1e")]),
    "wren": dict(role="quiet girl with a camera", height=1.0, skin=FAIR,
                 top=dict(style="jacket", color="#65712f", inner="#f8fafc"),
                 bottom=dict(style="plaid_skirt", color="#7f1d1d", stripe="#fca5a5", shoes="#1f2937", socks="#1f2937"),
                 hair=[(74692916709346, "#111827"), (114139072462798, None)]),
    "aria": dict(role="influencer girl", height=1.0, skin=MEDIUM,
                 top=dict(style="crop", color="#a855f7", logo="star", logo_color="#ffffff"),
                 bottom=dict(style="skirt", color="#f0abfc", trim="#c026d3", shoes="#f8fafc"),
                 hair=[(5645317235, "#f472b6"), (13395037201, None)]),
    "dante": dict(role="classmate", height=1.0, skin=BROWN,
                  top=dict(style="raglan", color="#f8fafc", trim="#dc2626", logo="number:23", logo_color="#dc2626"),
                  bottom=dict(style="jeans", color="#1e3a8a", shoes="#dc2626"),
                  hair=[(15069727041, "#4a2c17")]),
    "maple": dict(role="classmate (girl)", height=1.0, skin=LIGHT,
                  top=dict(style="sweater", color="#f97316", stripe_color="#fde68a"),
                  bottom=dict(style="jeans", color="#1f2937", shoes="#a16207"),
                  hair=[(17844708555, "#c2410c")]),
    "kit": dict(role="classmate", height=1.0, skin=TAN,
                top=dict(style="polo", color="#38bdf8", trim="#0369a1"),
                bottom=dict(style="shorts", color="#d6c08a", shoes="#1f2937", socks="#f8fafc"),
                hair=[(71242032892085, "#22c55e")]),
    # ------------------------------------------------------------------ grown-ups
    "mom": dict(role="mom", height=1.16, skin=TAN,
                top=dict(style="jacket", color="#4b6cb7", inner="#fde68a"),
                bottom=dict(style="slacks", color="#374151", shoes="#7c2d12"),
                hair=[(112754742554681, "#7c4a24")]),
    "carmen": dict(role="jayden's mom", height=1.16, skin=DEEP,
                   top=dict(style="dress", color="#0d9488", trim="#f59e0b", sleeve="short"),
                   bottom=dict(style="slacks", color="#0d9488", shoes="#f59e0b", belt=False),
                   hair=[(14770789212, "#1c1917")]),
    "dad": dict(role="dad", height=1.2, skin=MEDIUM,
                top=dict(style="polo", color="#1e3a8a", trim="#f8fafc"),
                bottom=dict(style="slacks", color="#b8a37a", shoes="#5b3a1e"),
                hair=[(63690008, "#111827")]),
    "dad_rain": dict(role="dad in a raincoat", height=1.2, skin=MEDIUM,
                     top=dict(style="zip_hoodie", color="#f97316", trim="#c2410c"),
                     bottom=dict(style="slacks", color="#b8a37a", shoes="#5b3a1e"),
                     hair=[(10934249985, "#f97316")]),
    "teacher": dict(role="teacher", height=1.2, skin=DARK,
                    top=dict(style="vest", color="#7c2d12", inner="#fef3c7", tie="#1d4ed8"),
                    bottom=dict(style="slacks", color="#57534e", shoes="#1f2937"),
                    hair=[(15280099803, "#1c1917"), (82104552249669, None)]),
    "principal": dict(role="principal", height=1.25, skin=LIGHT,
                      top=dict(style="suit", color="#1e293b", inner="#f8fafc", tie="#dc2626"),
                      bottom=dict(style="slacks", color="#1e293b", shoes="#111827"),
                      hair=[(14921100234, "#d6d3d1"), (129917196677493, "#d6d3d1")]),
    "lunchlady": dict(role="lunch lady", height=1.15, skin=BROWN,
                      top=dict(style="apron", color="#f472b6", trim="#be185d", inner="#f8fafc"),
                      bottom=dict(style="slacks", color="#6b7280", shoes="#f8fafc"),
                      hair=[(91787485086383, "#4b5563")]),
    "mayor": dict(role="mayor", height=1.2, skin=TAN,
                  top=dict(style="suit", color="#7f1d1d", inner="#f8fafc", tie="#facc15"),
                  bottom=dict(style="slacks", color="#7f1d1d", shoes="#111827"),
                  hair=[(90827338006970, "#1e3a8a")]),
    "grandma": dict(role="grandma", height=1.1, skin=LIGHT,
                    top=dict(style="sweater", color="#c4b5fd", stripe_color="#f9a8d4"),
                    bottom=dict(style="skirt", color="#475569", shoes="#7c2d12", socks="#e7e5e4"),
                    hair=[(101712749746998, "#c7c2e0"), (114139072462798, None)]),
    "doctor": dict(role="doctor", height=1.2, skin=FAIR,
                   top=dict(style="labcoat", color="#f8fafc", inner="#93c5fd"),
                   bottom=dict(style="slacks", color="#1f2937", shoes="#111827"),
                   hair=[(11111488248, "#a16207")]),
    "doctor_suit": dict(role="the doctor in a space suit", height=1.2, skin=FAIR,
                        top=dict(style="uniform", color="#f1f5f9", patch="#ef4444", logo="circle", logo_color="#2563eb"),
                        bottom=dict(style="slacks", color="#f1f5f9", shoes="#9ca3af", belt=False),
                        hair=[(1081366, None)]),
    "mr_beck": dict(role="mailman Mr. Beck", height=1.2, skin=BROWN,
                    top=dict(style="uniform", color="#7dd3fc", patch="#1e3a8a"),
                    bottom=dict(style="slacks", color="#1e3a8a", shoes="#111827"),
                    hair=[(95848089772705, "#1e3a8a"), (120285082486114, "#8b5a2b")]),
    "officer": dict(role="police officer Officer Reyes", height=1.2, skin=TAN,
                    top=dict(style="uniform", color="#1f2a44", patch="#94a3b8", logo="badge", logo_color="#facc15"),
                    bottom=dict(style="slacks", color="#111827", shoes="#0b0b0b", belt="#111111"),
                    hair=[(95848089772705, "#111827")]),
    "little_reyes": dict(role="Officer Reyes as a kid (flashbacks)", height=0.95, skin=TAN,
                         top=dict(style="tee", color="#1f2a44", logo="badge", logo_color="#facc15"),
                         bottom=dict(style="shorts", color="#64748b", shoes="#f8fafc", socks="#f8fafc"),
                         hair=[(95848089772705, "#111827")]),
    "old_walt": dict(role="Old Walt, hiding in the maze for years (old man, long white beard)", height=1.15, skin=PEACH,
                     top=dict(style="sweater", color="#4d5d2b", stripe_color="#a3a380"),
                     bottom=dict(style="slacks", color="#5b3a1e", shoes="#292524"),
                     hair=[(74671705389941, "#e5e7eb")]),
    "pizza_pete": dict(role="pizza delivery guy with a long beard (the maze)", height=1.2, skin=MEDIUM,
                       top=dict(style="tee", color="#16a34a", logo="text:PIZZA", logo_color="#fde047"),
                       bottom=dict(style="slacks", color="#111827", shoes="#f8fafc"),
                       hair=[(95848089772705, "#16a34a"), (18612807700, "#1c1917")]),
    # ------------------------------------------------------------------ christmas
    "santa": dict(role="santa", height=1.2, skin=PEACH,
                  top=dict(style="robe", color="#b91c1c", trim="#111827", inner="#f8fafc"),
                  bottom=dict(style="slacks", color="#b91c1c", shoes="#111827", belt=False),
                  hair=[(5919566275, "#b91c1c"), (9343077757, None)]),
    "mrsclaus": dict(role="mrs claus", height=1.15, skin=PEACH,
                     top=dict(style="dress", color="#b91c1c", trim="#f8fafc", sleeve="long"),
                     bottom=dict(style="skirt", color="#b91c1c", trim="#f8fafc", shoes="#111827", socks="#f8fafc"),
                     hair=[(14770789212, "#f1f5f9"), (84479358119746, None)]),
    "jingle": dict(role="elf (boy)", height=0.85, skin=LIGHT,
                   top=dict(style="robe", color="#15803d", trim="#dc2626", inner="#15803d"),
                   bottom=dict(style="joggers", color="#dc2626", stripe="#f8fafc", shoes="#15803d"),
                   hair=[(89711929575333, "#dc2626")]),
    "tinsel": dict(role="elf (girl)", height=0.85, skin=MEDIUM,
                   top=dict(style="dress", color="#dc2626", trim="#15803d", sleeve="long"),
                   bottom=dict(style="plaid_skirt", color="#166534", stripe="#facc15", shoes="#dc2626",
                               socks="#f8fafc"),
                   hair=[(16768366082, "#facc15"), (115390884320053, "#15803d")]),
}


def recolor(img, target):
    """Recolour a hair texture to target, keeping its light and dark strands."""
    a = np.asarray(img.convert("RGBA")).astype(float)
    lum = a[:, :, :3] @ np.array([0.299, 0.587, 0.114])
    op = a[:, :, 3] > 10
    mean = max(lum[op].mean() if op.any() else 128.0, 1.0)
    k = np.clip(0.45 + 0.55 * (lum / mean), 0.35, 1.6)[:, :, None]
    t = np.array(clothes.rgb(target)[:3], dtype=float)
    a[:, :, :3] = np.clip(t * k, 0, 255)
    return Image.fromarray(a.astype(np.uint8), "RGBA")


def build(name, d):
    out = os.path.join(BUILT, name)
    if os.path.isdir(out):
        shutil.rmtree(out)
    os.makedirs(out)
    os.makedirs(CLOTHES, exist_ok=True)
    seed = sum(map(ord, name))
    shirt = clothes.shirt(dict(d["top"], skin=d["skin"]), seed=seed)
    pants = clothes.pants(d["bottom"], seed=seed + 1)
    sp, pp = os.path.join(CLOTHES, name + "_shirt.png"), os.path.join(CLOTHES, name + "_pants.png")
    shirt.save(sp)
    pants.save(pp)
    parts = json.load(open(BODY, encoding="utf8"))
    parts["Head"]["color"] = [c / 255.0 for c in clothes.rgb(d["skin"])[:3]]
    paint_body.paint_atlas(parts, d["skin"], shirt, pants).save(os.path.join(out, "body.png"))
    shutil.copy(FACE, os.path.join(out, "face.png"))
    accs = []
    for aid, col in d.get("hair", []):
        acc = json.load(open(os.path.join(HAIR, "%d.json" % aid), encoding="utf8"))
        tex = Image.open(os.path.join(HAIR, "%d.png" % aid))
        (recolor(tex, col) if col else tex.convert("RGBA")).save(os.path.join(out, acc["texture"]))
        accs.append(acc)
    json.dump(dict(name=name, rig="R6", height=d["height"], parts=parts, accessories=accs),
              open(os.path.join(out, "avatar.json"), "w", encoding="utf8"))
    spec = dict(name=name, role=d["role"], height=d["height"], body_colors={p: d["skin"] for p in (
        "head", "torso", "left_arm", "right_arm", "left_leg", "right_leg")},
        face="assets/generated/faces_classic/neutral.png", accessories=[a for a, _ in d.get("hair", [])],
        shirt="assets/clothes/%s_shirt.png" % name, pants="assets/clothes/%s_pants.png" % name,
        design=dict(top=d["top"], bottom=d["bottom"], hair=[[a, c] for a, c in d.get("hair", [])]))
    json.dump(spec, open(os.path.join(SPECS, name + ".json"), "w", encoding="utf8"), indent=2)
    print("built", name)


def main():
    names = [n.lower() for n in sys.argv[1:]] or list(CAST)
    for n in names:
        if n not in CAST:
            sys.exit("No design called %r in tools/my_cast.py" % n)
        build(n, CAST[n])


if __name__ == "__main__":
    main()
