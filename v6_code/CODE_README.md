# Reference code — one mini studio for both styles (Three.js + @react-three/fiber + Remotion, TypeScript)
Tested: installs, type-checks, passes the checks and renders all four example videos.

## Run it
1. Install Node.js (LTS) from nodejs.org (and ffmpeg + Python 3 for the voice / caption / lip-sync tools).
2. Mac: double-click `render.command` → pick a video → checks → (Ricks Clips only: LIGHT Lite / Full / Both) → Preview or Full HD → `out/`.
   Any OS (terminal): `npm install`, then `VIDEO=02_roblox_midnight npm run gates`, `VIDEO=02_roblox_midnight npm run preview`
   (Windows: `set VIDEO=02_roblox_midnight` first). Edit live: `VIDEO=03_roblox_10s npm run studio`.
Render on your own computer (fast). A cloud sandbox is fine for single stills, not for whole videos.

## The example videos (src/videos/)
| folder | style | what |
|---|---|---|
| `01_example` | Ricks Clips | grocery / downtown example (no voice) |
| `02_roblox_midnight` | Roblox | **our final film "Midnight Ice Cream"** (33 s, night street, truck, small rooms, voice, captions, lip sync) |
| `03_roblox_10s` | Roblox | **start here**: 10 s, two characters meet on the day street and wave (no voice) |
| `04_roblox_day_house` | Roblox | the same story in daylight in the FULL house (kitchen, kid's room) + shops |
| `_template` | Ricks Clips | empty template |

## Make your own video
Copy the closest example to `src/videos/05_my_story` (Roblox: copy `03_roblox_10s` for the first 10 s, `02`/`04` to see a full story), then edit:
- `timeline.ts` — words + shots (generated from your voice with `src/engine/tools/timeline.py`)
- `stage.ts` — who stands / walks where per frame (Roblox: `ROBLOX(f)` returns the characters)
- `takes.ts` — the camera, one take per shot (`K(...)`, see references/roblox/R2_DIRECTING.md)
- `set.tsx` — which sets / props / characters are on screen, AUDIO files, face lights, lip sync
- `look.ts` — light per time (`TOD`)
- `solids.ts` — collision boxes for the checks · `VERSION` — v1, v2… (bump it for every new render)
Then run render.command and pick it.

## Tools (src/engine/tools/)
| tool | what |
|---|---|
| `voice_roblox.sh in.wav out.wav [1.36] [1.25]` | the Roblox voice trick (pitch ×1.36, speed ×1.25) |
| `timeline.py script.txt words.json voice.wav timeline.ts` | real voice word timings (Whisper) → timeline + captions |
| `mouth.py voice.wav mouth.ts` | voice loudness per frame → lip sync |
| `sheet.py`, `sbs.py` | contact sheets / side-by-side compare (watch the WHOLE video) |
| `stills.mjs` | render single frames headless (cloud) |

## Engine map (src/engine/) — read ENGINE.md
| path | what |
|---|---|
| chars/roblox.tsx | 10 Roblox characters, 12 expressions, IK walk / run / sleepwalk, IK hands, wave, sit, talk |
| kits/suburb/* | Roblox town: suburb street, shops, full house, small rooms, ice-cream truck, props, materials |
| chars/charparts.ts, rig.tsx (+ chars_full/) | 20 Ricks Clips characters, rig, faces (Full light swaps in chars_full) |
| kits/grocery/*, kits/downtown/* | Ricks Clips sets: grocery store, 1930s street, cars, parking meters |
| look/look.ts, premium.ts, ink.ts, draw.ts | all light + colour (Ricks Clips day/golden… and Roblox rbx* looks), textures |
| render/Video.tsx | the composition: lights, post chain, captions |
| core/*, camera/*, check/* | clock, staging, camera takes, logic + framing checks, gates |
