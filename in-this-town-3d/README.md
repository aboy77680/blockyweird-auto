# In This Town 3D — Claude Code skill

Makes finished vertical (9:16) "In this town / In this world" story shorts with blocky Roblox-style 3D characters — ideas, script, Fish Audio voice-over hand-off, then a fully rendered MP4 synced to the voice-over. Everything is generated locally with code (Three.js in headless Chrome, ffmpeg, numpy); no image or video AI models are used.

## Install
1. Unzip so the folder sits at `~/.claude/skills/in-this-town-3d/` (all projects) or `<your-project>/.claude/skills/in-this-town-3d/` (one project). `SKILL.md` must be directly inside that folder.
2. Start Claude Code in the folder where you want your videos saved and say: **"Make an In this town video."**

## What happens
1. Claude checks Node.js, ffmpeg, Python + numpy, Chrome (and faster-whisper for exact sync). If something is missing it asks whether to install it for you or whether you'll do it.
2. You get 10 ideas (title, summary, virality score). Pick one.
3. You get the full script plus Fish Audio instructions. Generate the voice-over there, then drag the MP3 into the terminal.
4. Claude aligns the voice-over word by word, storyboards every shot, checks its own preview frames, renders, mixes music/effects/ambience and hands you `in-this-town/<name>/out/<Title>.mp4`.

Rendering takes roughly 15–40 minutes for an 80-second video depending on the computer.

## Requirements
Node.js 18+ · ffmpeg · Python 3 with numpy · Google Chrome or Chromium · (recommended) `pip install faster-whisper` + internet once for its ~140 MB speech model.

Fonts: Inter, Montserrat, Lilita One (SIL Open Font License). three.js (MIT). All sounds and music are synthesized by the included scripts.
