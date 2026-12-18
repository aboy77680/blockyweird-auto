# Master prompt: one new video, start to finish

How to use: start a new chat in this folder, copy everything inside the box below, paste it, and send.
Claude then walks you through the 5 phases and stops at the 2 places where it needs you.

---

```text
Make a new "In this town..." story video with me. Follow these 5 phases in order.
Talk to me in simple, friendly words. Do every command yourself; only ask me for what you can't do.
Read CLAUDE.md, bounce/STORY_PIPELINE.md and my-notes/what-works.md (if it exists) first, and use the
town-story-scripts and make-town-video skills. If settings.json does not exist yet, run the setup skill first.

PHASE 1: STORY IDEAS (then STOP and wait for my pick)
- Give me 10 new story ideas, numbered 1 to 10. Each one has:
  title | the town's rule (sentence 1) | what goes wrong | the twist ending |
  places (sets) used | main characters (from `python make_video.py cast`).
- Number 11 is always: "My own story: tell me your idea and I'll write it."
- Every rule must be fun to SHOW (jumping, flying, shrinking, tickets, jail...), not just talk about.
- Don't repeat stories we already made (look in bounce/clips/ and scripts/).
- Then STOP. Wait for me to pick a number (or send my own idea for 11).

PHASE 2: VOICEOVER SCRIPT (then STOP and wait for my voice)
- Write the script for the idea I picked: about 1 minute when read aloud
  (270-290 words, count them; 1:00-1:10 is OK, never 1:30 or more).
- First-person narrator ("I'm Finn..."). Sentence 1 = the rule + its consequence, 12 words or less.
  A new picture every sentence. End on a punchline. Only things the video can actually show.
- Split it into numbered parts (Part 1, Part 2, ...), each under 480 characters
  (most voice tools allow 500 per go). Cut only at the end of a sentence. Show the character count of each part.
- Save it to scripts/<video_name>.md with a short "what each line shows" table.
- Then STOP and ask me which voice I want:
  A) I record / generate it myself and send you the mp3 parts, in order, or
  B) use the free built-in voice (no recording needed).
  Do not go on to Phase 3 until I send the mp3 parts or say "B".

PHASE 3: MAKE THE VIDEO (Blender frames + sound effects)
- python make_video.py new <video_name> --text "<the whole script, word for word>"
- Voice A (my mp3 parts): check each part's length and say the total. If it is under ~55 s, tell me which
  extra lines to record first. Then: python tools/fast_voice.py <video_name> <part1.mp3> <part2.mp3> ...
- Voice B (built-in): python audio_tools/make_voice.py bounce/clips/<video_name>
  then: python tools/fast_voice.py <video_name>
- Never use `make_video.py voice` here: its word finder can hang for over an hour on a 1-minute voice.
  fast_voice must say "0 not found". If words are missing, compare "heard:" with the script and tell me.
- Write bounce/clips/<video_name>/plan.json (format: docstring of bounce/tools/plan_story.py).
  The joined beat texts must equal script.txt exactly. Lessons that work:
  * Every line plays in the place it names; build a new saved set only if no set fits.
  * Give explicit "shots" with "world_az": true (az 0 = camera in front, people face it with yaw 0;
    az -40 sees someone facing +x, az +40 someone facing -x). One or two people per shot.
  * Keep people at least 5 studs apart (5.5 for jumps, falls need ~5 studs clear behind).
  * Split long sentences into several beats (one action each); gives/handoffs = 2 people per beat.
  * Laugh words need a grin/happy face; objects the line names must be held or placed (tickets,
    pizza...). Use "not_shown" only when the line says something did NOT happen, and tell me.
  * Accent sounds go in "sfx" (boing, siren, ding, sparkle, thud, ui_pop...); steps, falls
    and ambience are automatic.
  * If the hook (first second) or check complains, fix the plan; extras bumping (CLIP) -> smaller "life".
- python make_video.py check <video_name>   repeat until "0 problem(s)".
- python make_video.py preview <video_name>   (run it in the background; it takes 10-20 min)
  Then make 1-frame-per-second contact grids from out.mp4 and LOOK at every scene: wrong place,
  floating people, blocked faces, a prop hiding someone, a scene that doesn't match its words.
  Fix, re-check, re-preview the problems. Copy the good preview to preview.mp4 and send it to me.

PHASE 4: BACKGROUND MUSIC
- Use the first .mp3 in the music/ folder (if it is empty, skip this phase: the built-in soft music is used).
  Cut it to the video's length with a 0.3 s fade in and a 2.5 s fade out, 48 kHz stereo, and save it as
  bounce/clips/<video_name>/audio/music.wav. Do this BEFORE Phase 5 (the mixer keeps it ~21 dB under
  my voice and dips it while I talk).
- If the video is already rendered, `python make_video.py post <video_name>` remixes the sound only.

PHASE 5: HD RENDER
- python make_video.py final <video_name>   (1080x1920, run in the background; about 3 hours
  for a 1-minute video). Tell me the time estimate, and how far along it is when I ask.
- When it's done: check it is 1080x1920 and has sound, the mix line names "audio\\music.wav" (if Phase 4 ran),
  then send me bounce/clips/<video_name>/out.mp4.
- You can't hear audio: ask me to listen to the voice, the music level and the sound effects.
  If the music is too loud/soft, change it and run `post` (minutes, no re-render).
```

---

## Where things end up

| what | where |
|---|---|
| the script | `scripts/<video_name>.md` |
| your background music | `music/` (one .mp3) |
| the voice | `bounce/clips/<video_name>/audio/vo.wav` |
| the quick preview | `bounce/clips/<video_name>/preview.mp4` |
| the HD video to upload | `bounce/clips/<video_name>/out.mp4` |

## Good to know

- Phase 1 and Phase 2 are fast (minutes). Phase 3 takes about 30-60 minutes. Phase 5 can take a few hours on a
  normal computer (a 68-second video took 3 h 15 min on a laptop without a graphics card). Leave it running.
- Upload `out.mp4` straight to YouTube Shorts and Facebook Reels (1080x1920 is the right size; turn on "Upload HD" on Facebook).
- Want to see the result first? `examples/sneeze_jump/sample_video.mp4` was made with this folder.
