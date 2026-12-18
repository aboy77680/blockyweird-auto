---
name: new-character
description: Make a new character for town story videos in simple steps: design their clothes, hair and skin in tools/my_cast.py (no account and no Roblox install needed), or use real Roblox catalog items with new_character.py (needs Roblox installed and a free API key). Use when the user wants a new character, different clothes, a coach/robot/etc. that isn't in the cast, or to change how someone looks.
---

# Make a new character

Everything is explained for beginners in `CHARACTERS.md`. You do the work; the user just describes who they want.

## 1. See who exists

`python make_video.py cast` lists names. The picture is `assets/cast_lineup.jpg` (look at it yourself, and show the
user if they want to choose).

## 2. Design them (the normal way: always works, offline)

Add or edit an entry in `tools/my_cast.py` (`CAST`): role, height, skin, `top` and `bottom` designs, and `hair`
(pieces from `assets/hair/<id>.json`, each with a new colour or None). Styles and options are listed in the
docstring of `tools/clothes.py` and in CHARACTERS.md. To pick hair, look at the textures `assets/hair/<id>.png` or
at who wears which piece in `tools/my_cast.py`.

```
python tools/my_cast.py coach
python tools/cast_picture.py coach
```

`cast_picture.py` saves `cast_lineup.png` in the main folder. Look at it yourself and show the user. Fix anything
odd (hair covering the face, a logo on a seam) and build again. When they're happy, refresh the full cast picture:
`python tools/cast_picture.py` then copy it over `assets/cast_lineup.jpg` (convert with PIL: RGB, half size, JPEG
quality 85). If you add a character other stories should use as an extra, add them to `EXTRAS` in
`bounce/moves/crowd.py`.

## 3. Real Roblox catalog items (only if they ask for a specific Roblox item)

Needs Roblox installed (free, roblox.com/download) and, for items that aren't bundled, a free Roblox API key in
`keys.env` (`ROBLOX_API_KEY=`; walk them through CHARACTERS.md one step at a time; they paste the key into keys.env
themselves, never into the chat):

```
python new_character.py sam --like toby --shirt <catalog id> --pants <id> --hair <id>
python new_character.py sam --copy-user <RobloxUsername>
```

Never ask for a Roblox password or a browser cookie, and refuse if someone offers one. The API key is the safe way.

## If it fails

- "No design called ...": the name isn't in `CAST` in `tools/my_cast.py` yet.
- "Roblox install not found" (new_character.py only): use way 2 instead, or install Roblox.
- "Roblox refused the API key": the key needs **legacy-asset:manage**, may be expired, or its IP allowlist doesn't
  include their computer. See CHARACTERS.md.
