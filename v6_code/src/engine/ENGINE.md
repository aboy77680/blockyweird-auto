# ENGINE v1 (2026-11-20) — built from video 2 (04 parking meter) v9

One engine, many videos. A video = only its story files. Improvements go INTO the engine, so every later video gets them.

## Folders (Three JS/Studio/)
```
render.command          double-click: pick video -> GATES -> render (preview / full) -> Projects/<id>/out/<version>_*.mp4
src/engine/             THE ENGINE (never copy it into a video)
  core/clock.ts         time: shotAt, W(shot,word) frames, T(shot,word) seconds, oldF/realOf, ease/pop/cl
  core/staging.ts       pathAt, carOn, seatOf, autoGaze, velocities
  chars/                charparts.ts (13 characters, faces, line weight) + rig.tsx (actions, IK grips, gaze, visemes)
  look/                 look.ts (ALL light/colour values, todAt), premium.ts (AO, cookie, macro, ColourEffect), ink.ts, draw.ts (textures)
  camera/               camera.ts (framing solver + continuous takes runtime), takes_api.ts (K(), Setup, Take types)
  kits/downtown/        1930s street block (town.tsx, townData.ts) + cars, meters, placards/table/horse (street.tsx)
  kits/grocery/         corner grocery interior + shopping cart + small extras
  render/Video.tsx      the composition: lights, FX, post chain (AO > bloom > ink > lens DOF > tone > colour > grade > grain), captions
  check/                check_logic.ts, check_framing.ts, gates.ts (hard gates)
  tools/                timeline.py (voice -> timeline.ts), sheet.py (contact sheets + motion), stills.mjs (cloud stills), music/
src/videos/<id>/        ONE STORY = these files only
  timeline.ts  (generated)  words, captions, shot starts
  stage.ts     who/what is where per frame
  takes.ts     camera takes (subject + size + angle per key), kicks, whips, flashes, PROPS
  look.ts      TOD schedule + practical interior
  set.tsx      which kits + story props, AUDIO files
  solids.ts    checker geometry + GATE_WAIVERS (each with a reason)
  VERSION (v1, v2...), ENGINE (engine version it was finished with), tsconfig.json (maps @story)
src/videos/_template/   start here for a new video (copy to src/videos/NN_name)
```
`@story` = src/videos/$VIDEO (remotion.config.ts / webpack.mjs alias, tsconfig paths for the checkers).

## New video (target: 2-3 versions)
1. `cp -R src/videos/_template src/videos/NN_name`, fix the folder name in its tsconfig.json.
2. script.txt with [shot] markers -> Mahdi's ElevenLabs voice -> loudnorm -14 -> public/NN_name/voice.wav -> Whisper words.json ->
   `python3 src/engine/tools/timeline.py script.txt words.json public/NN_name/voice.wav src/videos/NN_name/timeline.ts`
3. stage.ts, takes.ts, set.tsx (kits), look.ts. New set pieces / characters / moves = ENGINE work (kits/, chars/), not story work.
4. Gates: `VIDEO=NN_name npx tsx --tsconfig src/videos/NN_name/tsconfig.json src/engine/check/gates.ts` must PASS.
5. Stills (cloud: `VIDEO=NN_name node src/engine/tools/stills.mjs <studio> src/index.ts Preview <out> f1,f2..`).
6. Mahdi renders preview (render.command) -> Claude pulls the mp4 -> `python3 src/engine/tools/sheet.py v.mp4 out/` -> watch every sheet + motion.txt -> only then send.

## Gates (render.command refuses to render if one fails)
LOGIC (people through people/cars/buildings/meters/tables) · FLOOR (people/carts/cars not on the floor, basket sinking) ·
CAMIN (camera inside geometry/car/cart/under floor) · CAMFACE (camera < 0.5 m from a head in view) · CROP (subject face cut) ·
OCCL (subject hidden >= 5 frames) · FGBLOCK (foreground person covers subject). Warnings only: EDGE OFFC SIZE HANDS FEET HEADROOM CAPT SIGN.
Waive only what Mahdi accepted (solids.ts GATE_WAIVERS, with why).

## Rules
- Never fork engine files into a video. If a video needs something new, add it to the engine generally (a parameter, a kit, an action).
- Engine change that alters look/camera/characters -> bump src/engine/VERSION and note it below; re-run gates for every open video.
- Finished video: write the engine version into its ENGINE file and archive `src/engine` as Engine/_snapshots/engine_vN.tgz, so it can be re-rendered exactly.
- Old videos are frozen (video 1 = Projects/03_shopping_cart v6 stays in its own render/ folder; do NOT port).
- Proof v1: 04 parking meter rendered by the engine == v9 (11 stills, max pixel diff 3/255 = grain), checkers identical.

## Engine log
- v1 2026-11-20: split from 04 v9 (look Colour v2, faces v6, camera takes v9, premium post). New: gates.ts (FLOOR, CAMFACE, waivers), sheet.py, timeline.py, _template.
- v1.1 2026-11-20: video 1 (03 shopping cart) rebuilt on the engine as v8. Engine gains: CARRY IK (basket never in the floor),
  CART_K 0.65 (cart sized to the short-legged cast; rig grip, camera, checkers, kit all use it), logic PC/CK (person through cart, cart through cart),
  'indoor' time of day (daylight interior, calmer colour: highlight sat p90 0.92 -> ~0.8 like v6), MOOD (night) from '@story/look'.
  Takes can be single-key (each = hard cut) for cut-heavy videos.
- Known v1 debt: look.ts still carries the V4/V5 A/B branches; street.tsx mixes generic cars with story props (meter, horse, placards);
  walkers/traffic (background life) still live in the 04 story; CAPS rule in timeline.py is new (not the one used for 04).
- v2 2026-11-25: LOOK from parking-meter v20 (Teaching video 2). Two tiers, picked in render.command (REMOTION_LOOK):
  LITE (default, generic, light/colour only): grade mids darker + highlight roll-off + less-blue shadows + richer saturation (day/golden),
  golden fog pushed back + deeper orange sun + less pastel fill + richer sky, day sun -12 %, soft PCF shadows (shadows="percentage", radius 12),
  warm asphalt + 2x2 paving sidewalk texture, AO skipped on paper-white faces (no purple half-faces in crowds). chars/faceLight.ts = no-op stub.
  FULL: LITE + engine/chars_full (per-frame sun-following ball face shading faceLight.ts, soft chin, brim shadow, warm-grey shade, neutral night,
  mirrored-rig fix, line weight heavy at screen lower-right (RC 34/38 heads), warm ink, wedge brows, solid black glasses). Swapped in by
  remotion.config.ts / webpack.mjs NormalModuleReplacementPlugin (engine/chars/* -> engine/chars_full/*). v1 archived: src_engine_v1_archive/ (outside src).
- 2026-11-29: NEW chars/roblox.tsx (Roblox-style 3D characters kid/dad/mom: lathe heads + curved face decal, clumped hair, canvas fabric textures, walk/wave/look). Used from a story's set.tsx (SetAfter), not via stage people[] -> camera uses 'pos:' subjects and the gates do NOT see these characters yet (TODO). Story 05_roblox_test. Cloud stills without network: tools/cloud_thumb/ (esbuild + @remotion/player Thumbnail + headless Chrome).
