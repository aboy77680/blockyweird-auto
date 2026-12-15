# Worked example — "In This Town, LAUGHING is illegal...😭"

- `script.txt` — the marked-up narration (245 words ≈ 85 s). `*word*` = yellow caption word, `**word**` = red.
- `build/chunks.json` — the aligned timing (words + caption chunks). It was aligned to a stand-in voice, so the times are only illustrative; a real project always aligns its own Fish Audio voice-over.
- `story.json` — the full 53-shot storyboard covering chunks c0–c112: hook with stickers, world-building montage, family scenes, night flashback, school incident, arrest, the secret lab, the loophole climax, the warm callback ending.

Patterns worth copying: one or two chunks per shot; `talk: true` on whoever speaks a quoted line; expression changes on the exact word (`{ "expr": "shock", "at": "illegal" }`); `crash` zoom on the reveal ("snorted"); stickers on the rule word; pop words for names and time jumps; crowds for "the whole town"; music cues per act (mystery → funny → tension → chase → wonder); `"out": "fade"` on the last shot.

To try it without a voice-over (testing only): copy the folder, then `node scripts/render.mjs check <copy>` and `preview <copy>`.
