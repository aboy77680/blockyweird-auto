# Voice-over — Fish Audio hand-off, receiving the file, word-exact sync

Nothing is rendered before the voice-over exists. The voice-over is the clock: every cut, caption, expression and sound effect is placed on the real spoken words.

## 1. What to show the user (after the script)
Show the clean narration from `python3 scripts/studio.py script <PROJ>` (it is also saved to `<PROJ>/build/vo_script.txt`) in one copyable block, then this instruction **word for word**:

> To add narration, paste this into Fish Audio (Text to Speech). Use the "In this town Roblox" voiceover from Marvin, recommended by model Fish Audio Drama 3, download and upload the voiceover here.

Then add one short line on how to hand the file over in Claude Code: *drag the downloaded MP3 into this terminal (or paste its file path) and press Enter.* Then stop and wait.

## 2. Receiving the file
- The user's message will usually contain a file path (dragging a file into the terminal pastes its path; quotes or escaped spaces are common — strip them).
- Copy it into the project: `cp "<path>" "<PROJ>/audio/vo.mp3"` (keep the original extension if it isn't MP3: vo.wav / vo.m4a).
- If the user says they uploaded/downloaded it but gives no path, look for the newest audio file (mp3/wav/m4a, modified in the last few hours) in `<PROJ>/audio/`, the current folder, and `~/Downloads`. Use it if there's exactly one obvious candidate and say which file you used; otherwise ask for the path.
- Check it: `ffprobe -v error -show_entries format=duration -of csv=p=0 "<PROJ>/audio/vo.mp3"`. If it is shorter than 55 s for a ≥ 60 s target, or obviously not speech, tell the user before rendering.

## 3. Alignment (automatic)
```bash
python3 scripts/studio.py align "$PROJ"            # faster-whisper word timestamps, matched to script.txt
```
- Prints a **chunk table**: `c0 0.15 In this town,` … Each chunk is one on-screen caption (1–3 words). Shots are planned on these chunks.
- `script match` should be ≥ 90 %. Fish Audio sometimes reads numbers or symbols differently ("100" → "one hundred") — that's fine. If the match is < 70 % the narrator said something different: compare the printed "heard text" with `script.txt`, edit `script.txt` to what was actually said (keep the `*marks*`), and run align again.
- First run downloads the speech model (~140 MB) once. `--model small.en` is more accurate on unclear audio (slower).
- No faster-whisper? It falls back to energy-based timing (pause detection) — usable but less exact. Prefer installing it (`python3 -m pip install faster-whisper`).
- Exact timing from a subtitle file also works: `--srt file.srt`.

## 4. Why the sync is exact
- `build/chunks.json` holds every script word with its real start/end time in the audio.
- Shots start 0.06 s before the first word of their first chunk (cuts land on the word).
- Captions appear exactly when their first word is spoken and stay until the next chunk.
- Time references in `story.json` (`"at": "banned"`) resolve to the moment that exact word is spoken.
- Lip sync: an actor with `"talk": true` moves their mouth only while words are being spoken in that shot.
- The mixer lays the original voice-over file untouched at t = 0, so picture and sound can't drift.

## 5. Music & ambience (automatic)
- `story.json → "music"` lists mood cues (`mystery`, `tension`, `chase`, `sad`, `happy`, `funny`, `epic`, `spooky`, `wonder`, `calm`). Original music is generated per cue, crossfaded, and ducked under the voice.
- Every set has a matching ambience bed (birds, crickets, waves, city, lab hum, classroom murmur…), crossfaded at each cut.
- A user-supplied track at `<PROJ>/audio/music.mp3` replaces the generated music.
- Final mix is loudness-normalised to −14 LUFS (YouTube/TikTok standard).
