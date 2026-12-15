# story.json — the storyboard (written AFTER the voice-over is aligned)

One JSON file drives the video. The engine renders it deterministically against `build/chunks.json` (the aligned voice-over). Read `library.md` for every name you can use — unknown names only produce warnings and fall back to defaults.

## Workflow for writing it
1. Run `python3 scripts/studio.py chunks "$PROJ"` and read the chunk table (index, start time, text).
2. Split the story into **scenes** (a place + time): hook montage, home, school, the discovery, the climax, the ending. Pick a set and mood for each.
3. Inside each scene cut a **shot every 1–2 chunks (≈ 1–2.5 s)**. 80 s of narration ≈ 40–55 shots. Never leave a shot longer than ~3 s; check prints a warning.
4. For each shot answer: *what is the narrator saying right now, and what picture shows it?* Literal illustration wins ("everyone fails on purpose" → a class holding up F papers).
5. Shots must cover every chunk exactly once, in order: shot 1 `"c": [0, 1]`, shot 2 `"c": [2, 3]`, …, last shot ends on the last chunk.
6. Validate: `node scripts/render.mjs check "$PROJ"` → fix every warning.

## Top level
```jsonc
{
  "title": "Smart Is Banned",            // also the output file name
  "fps": 30, "width": 720, "height": 1280, // 9:16 is locked
  "seed": 0,                               // changes the random extras' looks
  "tail": 1.0,                             // seconds after the last word
  "style": {
    "caption": { "preset": "bold", "colors": { "academy": "#3fe0ff" } },  // bold = ALL CAPS white + black outline; "clean" = lowercase soft-shadow
    "faceStyle": "classic",                // "classic" Roblox faces or "googly" (big white eyes) for the whole cast
    "head": "classic",                     // "classic" cylinder head or "block" head
    "dof": 1, "saturate": 1.25, "contrast": 1.08, "vignette": 0.3, "drift": 1, "cutSfx": false
  },
  "cast": { "leo": { "preset": "hero" }, "mia": { "preset": "sister", "hairColor": "#2a1a0e" } },
  "music": [ { "at": "c0", "mood": "mystery" }, { "at": "c18", "mood": "tension" }, { "at": "c40", "mood": "chase" }, { "at": "c55", "mood": "wonder" } ],
  "shots": [ ... ]
}
```

## Shot
```jsonc
{
  "c": [12, 13],                     // chunk range (inclusive) this shot covers — REQUIRED
  "set": "classroom", "setOpts": { "board": "2 + 2 = ?" }, "mood": "day",
  "cast": {
    "teacher": { "spot": "board", "face": "front", "expr": "smile",
                 "do": [ { "do": "point", "at": "two", "dur": 1.0 }, { "expr": "happy", "at": "claps" } ] },
    "leo":     { "spot": "desk2", "face": "back", "talk": true }
  },
  "extras": { "walkers": 0, "crowd": { "n": 12, "rows": 3, "center": [0, 0, -1], "yaw": 180, "do": [ { "do": "cheer", "at": "Five" } ] } },
  "props": [ { "type": "whiteboard", "at": [0, 3, -6], "text": "BIG TEST" } ],
  "camera": { "on": "teacher", "shot": "medium", "angle": "low", "from": "front-left", "move": "push" },
  "fx": [ { "sticker": "cross", "at": "banned", "pos": [0.5, 0.38] }, { "punch": 0.15, "at": "Five" } ],
  "in": "cut", "ambience": "classroom", "tint": null, "captions": true
}
```

### Time references (`at`, `until`, `talk: [from, to]`)
| form | meaning |
|---|---|
| `"banned"` | the moment that **word** is spoken (first match inside the shot) |
| `"banned+0.1"`, `"banned-0.2"` | offset from the word |
| `"#1"` | the 2nd chunk of the shot |
| `"c42"` | chunk 42 (absolute) |
| `0.4` | 0.4 s after the shot starts |
| `"start"`, `"mid"`, `"end"`, `"end-0.3"` | shot boundaries |

### cast entry
| key | meaning |
|---|---|
| `spot` / `at` / `offset` | stand on a set spot, at `[x,y,z]`, and/or shift by `[dx,dy,dz]` |
| `face` | `front` (toward camera), `back`, `left`, `right`, degrees, another actor's name, or a spot name |
| `base` | `idle` (default) / `sit` / `lie` / `float` — seat/bed spots set it automatically |
| `expr` | starting expression; change later with `{ "expr": "shock", "at": "word" }` |
| `eyes` | `left` / `right` / `up` / `down` glance (default: natural random glances) |
| `talk` | `true` → lip-sync to the spoken words of this shot (use for the speaker of a quoted line); or `[from, to]` |
| `hold` | held prop: `"phone"` or `{ "type": "crystal", "arm": "L" }` |
| `hidden` | start invisible, then `{ "do": "appear", "at": ... }` |
| `scale` | 1 = normal; 0.6 small kid; 3 giant |
| `tint` | tint the skin, e.g. `"#7fdcff"` for a glowing/possessed look |
| `do` | timeline: `{ "do": "<action>", "at": ..., "dur": ..., ...params }` or `{ "expr": ..., "at": ... }` or `{ "eyes": "left", "at": ... }` |
Moves: `{ "do": "walk"|"run"|"sneak"|"fly"|"slide", "to": "spot" | [x,y,z] | "otherActor" | {"dx":..,"dz":..}, "at": ..., "dur": ..., "face": ... }`.

### extras
- `walkers: n` — background people strolling (outdoor sets add 5–8 automatically; `0` turns them off). Walkers that would block the subject are hidden automatically.
- `crowd` — a block of people: `n`, `rows`, `spacing`, `center`, `yaw`, `face` (actor name/spot to look at), `expr`, `tint`, `do` (shared actions with slight random offsets).

### camera
`on` (actor, `[x,y,z]`, list of actors, `"crowd"`), `shot` (`extreme` `close` `medium` `cowboy` `full` `wide` `establishing`), `angle` (`eye` `low` `high` `top` `worm` `drone`), `from` (`front` `front-left` `front-right` `left` `right` `behind` `behind-left` `behind-right` or degrees), `move` (`push` default, `pull`, `static`, `zoom-in`, `zoom-out`, `crane-up`, `crane-down`, `rise`, `track-left`, `track-right`, `orbit-left`, `orbit-right`, `follow`, `handheld`), `amount`, `dutch` (degrees of tilt, `true` = 9), `fov`, `dof` (0 = sharp background, 2 = extra blur), `whip: { "to": "mia", "at": "word" }`, `crash: { "at": "word", "on": "leo", "shot": "close" }`, `raw: { from:{pos,look,fov}, to:{...} }`.
Default (camera omitted): on the first actor, rotating sizes, slow push.

### fx (each can carry `"sfx"`, `"gain"`, `"sfxOffset"`)
- `sticker` — glowing 2D graphic: `{ "sticker": "cross", "at": "banned", "pos": [0.5, 0.4], "size": 0.45, "until": "end", "tilt": -8, "slam": true, "glow": "#ff2020", "on": "leo", "text": "A+" }` (`on` pins it above an actor's head).
- `pop` — big glowing word: `{ "pop": "RULE #1", "at": "#0", "color": "#ffd21f", "pos": [0.5, 0.3], "size": 0.16 }`.
- `sign` (card with icon + text), `stamp` (rubber stamp verdict), `title` (full-screen card or `"style": "banner"`), `icon` over a head, `say` speech bubble, `bulb` (3D lightbulb idea), `sparkle`, `glint`, `burst`.
- Camera/screen: `punch` (quick zoom 0.1–0.25), `shake` (0.05–0.2), `flash` (`color`), `fade: "in"|"out"`, `mood` (switch day→night etc.), `flicker: ["day","night"]` + `every`.

### Transitions
`"in": "cut"` (default — the style is almost all hard cuts), `"whip"`, `"zoom"`, `"flash"`, `"glitch"`, `"fade"`; `"out": "fade"` on the final shot.

## Shot-planning rules that make it look like the reference
- **Cut on the words**: 1–2 chunks per shot; never a static moment longer than 3 s.
- **Every shot moves**: default `push`; mix `orbit`, `crane-up`, `track`, a `whip` between two people, a `crash` zoom on a reveal.
- **Vary size every cut**: wide/establishing when a new place appears → full → medium → close on emotion → back out.
- **Angles carry meaning**: low angle for villains/authority/heroic moments; high angle for crowds, small or trapped characters; `dutch` for danger and panic.
- **Expressions change on the word**: shock on the reveal word, angry on threats, happy on wins. Use `scared`/`terrified` + `tremble`, `cry` + `sob` for emotion, `determined` before the climax.
- **Stickers on the rule word and key nouns** (≈ one every 3–5 shots): red `cross` over banned things, `check` for wins, `skull` for deadly, `paper` (`text`: "A+" / "F") for grades, `clock`, `money`, `brain`, `heart`… `slam: true` for the hook.
- **Pop words** for the rule in the hook ("SMART = BANNED"), time skips ("THAT NIGHT", "3 DAYS LATER"), and the final callback.
- **Crowds** whenever the narrator says "everyone/the whole town/kids"; `do` a shared action (`cheer`, `scared`, `point`, `panic`) with a shared `expr`.
- **Dialogue**: frame the speaker `medium`/`close` with `"talk": true`; reaction shot of the listener right after.
- **Moods**: `night` for "that night"; `dark` for labs/secret places; `flicker` when power fails; `storm` for danger; `golden`/`sunset` for emotional endings.
- **Continuity**: same `cast` names keep the same looks; keep a scene in one set; positions may be cheated between shots.
- **Opening**: the very first shot must already show the rule (sticker/pop word + strong expression) — no slow establishing.
- **Ending**: last shot is the callback image, a slow `push` or `crane-up`, `"out": "fade"`.

## Common mistakes
- A shot range that skips or repeats a chunk → check warns "gap or overlap".
- A time reference word that isn't spoken in that shot → warns and falls back to the shot start.
- Three people in a `medium` — 9:16 can't fit them; use `full`/`wide` or a `whip`.
- Actors inside furniture — use the set's spots or `offset`.
- Interiors framed `wide`/`establishing` — the camera is kept inside the room automatically, but `full`/`medium` look better indoors.
