---
name: in-this-town-3d
description: Makes complete vertical 9:16 "In this town / In this world" story shorts with blocky Roblox-style 3D characters in a bright, lively Roblox-Studio-looking world, rendered entirely with code (Three.js in headless Chrome + ffmpeg + numpy). Checks the tools, pitches 10 viral ideas, writes the full storytime script, hands the narration to Fish Audio, then builds every shot, caption, sound effect and music cue on the real voice-over and delivers a finished MP4 over a minute long. Use it whenever someone wants an "In this town" or "In this world" short, a Roblox-style or blocky-character animated story video, a storytime short with a strange rule about the world, or wants to fix or improve a video made with this skill.
---

# In This Town 3D

Turns a one-line idea into a finished vertical story short: a strange rule about the world, a kid narrator who is the exception, a hidden truth, a clever loophole ending. Blocky R6-style avatars with expressive faces, colourful lived-in sets, a cut every 1–2.5 s on the spoken words, moving cameras with depth of field, bold outlined captions, glowing sticker graphics, sound effects, music and ambience.

Everything is code: `story.json` (the storyboard) + `build/chunks.json` (the aligned voice-over) → the engine renders deterministic frames → the mixer and encoder build the MP4. The same files always give the same video.

## The user is asked exactly three things
1. **Tools** — only if something is missing: install it for them, or they install it themselves.
2. **Idea** — they pick one of 10 ideas (or type their own).
3. **Voice-over** — they paste the script into Fish Audio and drop the MP3 here.

Everything else is automatic. Ask anything else only when it is truly necessary (a broken file, a contradiction). **Never render anything before the voice-over arrives** — no draft videos, no previews shown, no story.json yet. The voice-over is the clock the whole video is built on.

## Hard rules
- **Never mention, name or link any channel, creator or video this style is modelled on.** Present the work as this skill's own style.
- 9:16 (720×1280, 30 fps) is locked. Length is **over 1 minute** (default ≈ 80 s) unless the user asks otherwise.
- Original stories, characters and jokes only. No real brands, logos, games' trademarks or real people. Kid-safe, cartoonish danger.
- Look at your own output (preview sheets, final frames) before saying it's done.

## Paths
`SKILL_DIR` = the folder containing this file. Run everything from there: `cd "$SKILL_DIR"`. (On Windows use `python` if `python3` isn't found; run `.sh` scripts with Git Bash.)
`PROJ` = a writable project folder in the user's current working directory: `./in-this-town/<slug>` (slug from the idea title, e.g. `smart-is-banned`). Never write inside `SKILL_DIR` except to extend the engine.
- `bash scripts/setup.sh [--install]` — requirements check / installer
- `python3 scripts/studio.py <init|script|align|chunks|mix|encode> "$PROJ"` — timing, audio, encoding
- `node scripts/render.mjs <check|preview|frames|eval> "$PROJ"` — the 3D engine (headless Chrome)

## Workflow

### Step 0 — Tools (start of the session)
Run `bash scripts/setup.sh`.
- `READY` → say "All tools are ready." in one line and go straight to Step 1 in the same reply.
- `MISSING: …` → ask once (use the AskUserQuestion tool if available) listing exactly what's missing: **"Install them for me"** or **"I'll install them myself"**.
  - Install for them: `bash scripts/setup.sh --install` (may take a few minutes), then `bash scripts/setup.sh` again. If something still fails, show the manual command the script printed and wait.
  - They install: show the manual commands the script printed, wait for "done", re-check.
- Only `faster-whisper` missing (optional) → install it automatically with `python3 -m pip install faster-whisper` (exact sync); don't ask.

### Step 1 — 10 ideas (immediately, no questions)
Read `references/ideas.md`. Present 10 original ideas, numbered, sorted by virality, each with exactly:
- **Title** (e.g. `In This Town, SMART is banned...😭`)
- **Summary** — 1–2 sentences that **always start with "In this town" or "In this world"**
- **Virality: N/10**
End with one line: "Pick a number (or type your own idea) and I'll write the script."

### Step 2 — Script (as soon as they pick)
Read `references/script-writing.md`. Write the full narration for the chosen idea (default ≈ 240 words ≈ 80 s; follow any length they asked for; never under 60 s).
1. `python3 scripts/studio.py init "$PROJ"`; save the marked-up script (with `*highlight*` / `**alert**` marks) to `$PROJ/script.txt`.
2. `python3 scripts/studio.py script "$PROJ"` → clean text + word count + length estimate.
3. Show the user: the title, the clean narration in one copyable block (no marks, no notes), the word count and estimated length, then this instruction **word for word**:

> To add narration, paste this into Fish Audio (Text to Speech). Use the "In this town Roblox" voiceover from Marvin, recommended by model Fish Audio Drama 3, download and upload the voiceover here.

   Add one line: *drag the downloaded MP3 into this terminal (or paste its path) and press Enter.* Stop and wait.
- If they ask for script changes instead, revise, re-save, show it again with the same instruction.

### Step 3 — Build the video (fully automatic once the voice-over arrives)
Read `references/voiceover.md`, `references/storyboard.md`, `references/library.md`, `references/qa-and-render.md`. Tell the user in one line that you've got the voice-over and are building the video (and roughly how long rendering takes). Then, without further questions:
1. **Receive**: copy the file to `$PROJ/audio/vo.mp3` (keep its extension) and check its duration with ffprobe.
2. **Align**: `python3 scripts/studio.py align "$PROJ"` → word-exact timing + the chunk table. If the script match is < 70 %, edit `script.txt` to what was actually said and align again.
3. **Plan** (internal): split the story into scenes (set + mood), then shots of 1–2 chunks each (≈ 1–2.5 s). Illustrate each phrase literally; vary shot size and angle every cut; expressions change on the words; stickers on the rule word and key nouns; pop words for the rule and time jumps; crowds for "everyone"; `talk: true` on whoever speaks a quoted line; music cues per act (`mystery` → `tension` → `chase`/`epic` → `wonder`/`happy`).
4. **Write** `$PROJ/story.json` covering every chunk exactly once (copy patterns from `examples/laughing-is-illegal/story.json`).
5. **Check**: `node scripts/render.mjs check "$PROJ"` → fix every warning.
6. **Preview QA loop** (internal): `node scripts/render.mjs preview "$PROJ"`, open `build/preview/sheet.jpg` with Read, go through the checklist in `references/qa-and-render.md`, fix `story.json`, repeat until clean (usually 1–3 passes). Don't send previews to the user.
7. **Render**: `node scripts/render.mjs frames "$PROJ" --budget 540` with a 10-minute tool timeout; repeat until it prints `DONE` (add `--gpu` on machines with a real GPU if frames render correctly).
8. **Sound + encode**: `node scripts/render.mjs check "$PROJ"` (refresh events) → `python3 scripts/studio.py mix "$PROJ"` → `python3 scripts/studio.py encode "$PROJ"`.
9. **Verify**: ffprobe the MP4 (duration ≈ voice-over + 1 s, video + audio streams), extract 2–3 frames and look at them.
10. **Deliver**: the MP4 path (`$PROJ/out/<title>.mp4`), its length, one line on what's in it, and 2–3 specific things they could ask to change.

### Step 4 — Iterate (only if they ask)
Map feedback to edits with the table in `references/qa-and-render.md`, preview the affected shots, re-render only what changed (delete `build/frames` if timing changed), re-mix, re-encode.

## Improving the skill itself
If a story needs something the engine doesn't have (a set, prop, action, expression, sticker), extend the engine as described in `references/library.md` §9, preview it, and keep it. The user can ask to save those improvements back into the skill.

## Files
- `engine/` — renderer: `js/engine.js` (timeline on voice-over chunks, camera, depth of field, moods, compositor, sound events), `characters.js`, `faces.js`, `poses.js`, `sets.js` (18 sets), `world.js` (scenery kit), `props.js`, `overlays.js` (captions, stickers, pop words), `util.js`; vendored three.js r170; fonts (OFL)
- `scripts/` — `setup.sh`, `render.mjs`, `studio.py`, `audio_synth.py` (music + ambience), `sfx_synth.py`
- `assets/sfx/` — 40 original synthesized sound effects
- `references/` — `ideas.md`, `script-writing.md`, `voiceover.md`, `storyboard.md`, `library.md`, `qa-and-render.md`
- `examples/laughing-is-illegal/` — complete worked example (script, aligned chunks, 53-shot storyboard)
