# QA, rendering and delivery

## 1. Validate
```bash
node scripts/render.mjs check "$PROJ"     # prints every shot (time, chunks, set, text) + warnings; writes build/events.json
```
Fix every warning: chunk gaps/overlaps, unknown names, time refs not found, shots longer than 3.2 s.

## 2. Internal preview (not shown to the user unless something needs their decision)
```bash
node scripts/render.mjs preview "$PROJ"                 # build/preview/sheet.jpg — 3 frames per shot at half size
node scripts/render.mjs preview "$PROJ" --times 3.2,15 --scale 1 --cols 2 --thumb 360   # inspect specific moments at full size
```
Open the sheet with the Read tool and check **every** shot:
- [ ] The subject is in frame, not cut at the head, not hidden behind scenery or another actor.
- [ ] The picture shows what the caption says at that moment.
- [ ] Expression matches the words (shock on the reveal, angry on the threat…).
- [ ] Shot sizes and angles vary from cut to cut; nothing looks static.
- [ ] Captions sit on the frame's middle-lower area and are readable; stickers don't cover faces.
- [ ] No camera inside a wall or a character; no actor standing inside furniture.
- [ ] Night/dark scenes are readable (not pitch black); lab/neon scenes aren't blown out.
- [ ] The first frame already shows the rule; the last shot is the callback.
Fix in `story.json`, re-run check + preview until clean. Usually 1–3 passes.

## 3. Render frames (long — run it, don't wait idle)
```bash
node scripts/render.mjs frames "$PROJ" --budget 540        # resumable; repeat until it prints DONE
```
- Each call renders for up to `--budget` seconds then stops cleanly; re-run the same command until `DONE`. This fits within tool timeouts (use a 10-minute timeout per call).
- `--workers N` renders N frames in parallel (default: auto from CPU cores). `--gpu` uses the real GPU (much faster on Macs and gaming PCs; drop it if frames come out black).
- Speed guide: ~1–2 frames/s on a modern laptop CPU with 4 workers; an 80 s video (2,400 frames) ≈ 15–35 min.
- If `story.json` or the voice-over timing changed after rendering started, delete `build/frames` first.
- Tell the user once that rendering has started and roughly how long it will take; then keep going.

## 4. Sound + encode
```bash
node scripts/render.mjs check "$PROJ"      # refresh build/events.json if story.json changed
python3 scripts/studio.py mix "$PROJ"       # VO + SFX + generated music + ambience → build/mix.wav (−14 LUFS)
python3 scripts/studio.py encode "$PROJ"    # → $PROJ/out/<title>.mp4  (H.264, 720×1280, 30 fps, AAC)
```
Options: `--music-db -21` (louder/quieter music), `--amb-db -30`, `--sfx-db 0`, `--no-music`, `--no-amb`.

## 5. Verify before delivering
```bash
ffprobe -v error -show_entries format=duration:stream=codec_name,width,height -of compact "$PROJ/out/<title>.mp4"
ffmpeg -v error -y -ss 5 -i "$PROJ/out/<title>.mp4" -frames:v 1 "$PROJ/build/check.jpg"
```
Look at 2–3 extracted frames, check the duration matches the voice-over (+ ~1 s tail) and that there is an audio stream. Then deliver: the file path (and open the folder if helpful), the length, and 2–3 things the user could ask to change.

## 6. Iterating on feedback (map words → edits)
| feedback | edit |
|---|---|
| "too dark" / "too bright" | shot `mood`, `style.brightness`, or a set's `exposure` |
| "make X bigger / closer" | camera `shot` one size tighter, or `angle: "low"` |
| "more energy" | more cuts (1 chunk per shot), `punch`/`shake` on key words, `whip` between people, `dutch` |
| "character looks wrong" | cast look options (hair, top, colours, faceStyle, head) |
| "captions too big / different style" | `style.caption.size`, `preset: "clean"`, `colors` |
| "music too loud" | `mix --music-db -25` |
| "add a scene / sticker" | add/split shots on the right chunk range; re-check |
| "timing is off" | re-run `studio.py align` (try `--model small.en`), then delete `build/frames` and re-render |
After any change: check → preview the affected shots → delete only the affected frames (or all `build/frames` if timing changed) → frames → mix → encode.
