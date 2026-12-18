# Build setup (this machine)

Set up on 2026-12-14, Windows 11.

## Toolchain

| tool | version | where |
|---|---|---|
| Python | 3.12.10 | `%LOCALAPPDATA%\Programs\Python\Python312` |
| FFmpeg | (winget Gyan.FFmpeg) | on PATH |
| Blender | 5.3.1 | `C:\Program Files\Blender Foundation\` (installed via winget; found automatically) |
| Python packages | see `requirements.txt` | user site-packages |

Personal files made from the examples: `settings.json` (voice = free Microsoft "edge" voice, `render_jobs: 3`)
and `keys.env` (empty; no keys needed).

## Local change

`pocketsphinx` is pinned to `<5.1` in `requirements.txt` and `setup_check.py`. Version 5.1.1 only ships as source
and fails to build on Windows without Visual Studio's C compiler; 5.0.4 has a ready-made Windows wheel with the
same API.

## Verified

`python make_video.py demo` ran with no errors (voice made, staging check found 0 problems, quick render finished
in about 5 minutes) -> `bounce/clips/demo/out.mp4`, 540x960, 10.6 s, with sound.

## Own version (2026-12-14)

- **New cast (33):** every character has new clothes drawn by `tools/clothes.py` from designs in `tools/my_cast.py`,
  plus new skin, height, role and recoloured hair. The kids and named characters were renamed (finn, luna, blake,
  jayden, sadie, omar, poppy, toby, eli, hazel, wren, aria, dante, maple, kit, carmen, mr_beck, old_walt, pizza_pete,
  jingle, tinsel). Generic roles keep their names (mom, dad, teacher, principal, santa...). Characters are built
  without Roblox installed (`tools/paint_body.py` paints onto the body shape in `assets/body/`); hair pieces live in
  `assets/hair/`. The original cast is backed up in `..\original_cast_backup\` (not shipped).
- **New places:** `beach`, `mall`, `police_station` in `bounce/render/setlib/`.
- **Restyled places:** the school is now Sunny Town Elementary (cream walls, teal trim, clock tower, orange sign);
  hallway coral/orange with purple and yellow lockers; cafeteria blue/red; bedroom lavender; the park is in
  autumn (orange trees, fallen leaves); the house has blue siding, shutters and a basketball hoop; the baseplate
  world, dining room, doctor's office, map room, North Pole workshop, playground and maze have new colours.
- **Voice:** `en-US-AriaNeural` at speed 1.3 (about 270 words a minute after pause tightening), matched by
  measurement to a fast, bright storyteller style. New character: `officer` (police).
- **Sample video:** `bounce/clips/sneeze_jump/` (school, beach, mall, police station).
- **Credits kept:** `LICENSE` (MIT, original copyright line), `assets/sfx/LICENSES.md`, and a "Based on Town Story
  Engine" line in the README.

## Commands

```powershell
python setup_check.py                    # verify (should print ALL READY)
python setup_check.py --fix              # reinstall anything missing
python make_video.py demo                # test build -> bounce/clips/demo/out.mp4
python make_video.py demo --final        # same, full 1080x1920

python make_video.py new my_video --text "In this town, ..."
#   write bounce/clips/my_video/plan.json  (format: bounce/tools/plan_story.py, example: examples/demo)
python make_video.py voice my_video --target 30
python make_video.py check my_video
python make_video.py preview my_video
python make_video.py final my_video      # -> bounce/clips/my_video/out.mp4
```

If renders freeze the computer, set `"render_jobs": 1` in `settings.json`.
