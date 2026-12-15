# Script writing — tone, pacing, structure

The narration is a **first-person storytime told by a kid who lives in the strange world**, read by one energetic narrator voice. It sounds like a friend telling you the craziest thing that happened to them — fast, vivid, a little funny, then genuinely tense, then warm.

## Length
Fish Audio's "In this town" voice reads about **2.8–3.1 words per second**.
| target | words |
|---|---|
| 60 s (minimum) | 180–190 |
| **75–90 s (default)** | **220–270** |
| 2 min | 340–370 |
| 2.5–3 min (only if the user asks) | 430–540 |
Default to ~80 s (≈ 240 words) unless the user asked for a length. Never go under 60 s.

## Structure (beats with rough share of the runtime)
1. **Hook (0–5 %)** — `In this town/world, <rule>.` + the scary consequence in the very next sentence. No intro, no "hey guys".
   > In this town, being smart is banned. Anyone caught getting the top score is taken to the academy… and never comes back.
2. **World-building (5–20 %)** — 2–4 quick, concrete, funny details of how people live with the rule. Show, don't explain.
   > So at my school, everyone fails on purpose. When our teacher asks what two plus two is, the whole class yells "Five!" — and she claps.
3. **The narrator + the person they love (20–30 %)** — who "I" am, why I'm different, and the family member / best friend / object that matters (plant it; it pays off later).
4. **Inciting incident (30–40 %)** — "But one day…" the rule catches someone. A decision: the narrator sacrifices / sneaks / breaks the rule.
5. **Discovery + escalation (40–70 %)** — new place (lab, academy, tower, under the sea), the hidden truth behind the rule, things get worse (whole town turns, chase, captured).
6. **Climax with the loophole (70–90 %)** — the planted detail beats the villain/rule in a clever, slightly absurd way. Repeat it for a mini-montage ("Spaghetti!" Boom. "Purple!" Boom.).
7. **Resolution + callback (90–100 %)** — warm or funny last image that mirrors the opening. Optional woven CTA as the very last line, in-world: "And if you can hear me too… like and subscribe."

## Sentence style
- Short sentences: 4–12 words. One idea per sentence. Many fragments are fine ("Hours early.").
- Concrete nouns the viewer can *see* (each becomes a shot): glass tubes, a black car, a helmet, a red switch.
- Past tense for the story, present tense for world rules ("In this town, everyone *is*…", "That night, I *ran*…").
- Dialogue in quotes, short (≤ 10 words), with clear speakers: `"We're here for Leo," one of them said.`
- Sound words as their own sentence for punch: "Boom." "Silence." "Click."
- Names: short and friendly (Leo, Mia, Jake, Max, Ava, Sam, Mr. Finch). Narrator is usually "I" with a name mentioned once.
- Kid-safe: danger is cartoonish (taken away, frozen, turned into a robot, "never came back") — no gore, no real brands, no real people.

## Emphasis marks (only in script.txt — never in what the user pastes into Fish Audio)
- `*word*` → caption word in yellow (key nouns, the rule's keyword, names of powers, numbers).
- `**word**` → caption word in red (danger words: banned, deadly, never, taken, run).
- Use 1 mark every ~2 sentences. Never more than one marked word per caption chunk.
- Lines starting with `#` and anything in `[brackets]` are notes for you; they are removed before the voice-over text.

## Checklist before showing the script
- [ ] First sentence starts with "In this town," or "In this world," and states the rule.
- [ ] Stakes stated by sentence 2.
- [ ] A planted detail that pays off in the climax.
- [ ] At least one twist the viewer didn't see coming.
- [ ] Last line calls back to the first scene.
- [ ] Word count matches the target length.
- [ ] Every sentence can be shown with the engine's sets (library.md §1).

## How to present it to the user
Show the **clean narration** (no `*marks*`, no notes) in one block they can copy, the word count and estimated length, then the Fish Audio instruction (see `voiceover.md`). Save the marked-up version to `<project>/script.txt`.

## Example (original, ~245 words, ≈ 82 s)
```
In this world, everyone is born with a *glowing number* above their head.
It shows how many **days** you have left.
So nobody wastes time here. Kids skip homework. Grandmas go skydiving.
My number is the biggest in town. *Thirty thousand.*
My little brother Max? His says *three.*
Mom cried for a week. I didn't. I started looking for a way to break the numbers.
Every night, I sneaked into the library and read the oldest books.
On the second night, I found it. A drawing of a tower… and a man turning a giant dial.
The numbers weren't magic. Someone was **choosing** them.
I climbed the hill behind the school. The tower was real.
Inside, a man in a white suit was spinning the dial and laughing.
"Who's next?" he whispered. Then he saw me.
"Ah. The boy with thirty thousand. You're my favourite."
He reached for the dial. My number started dropping. Twenty thousand. Ten.
I grabbed Max's little toy car from my pocket and threw it.
It hit the dial. **Clunk.** Everything stopped.
Then every number in town started spinning.
Mine went down. Max's went up. And up. And up.
The man screamed as his own number hit *zero* — and he vanished in a puff of glitter.
When I got home, Max was jumping on the couch.
Above his head, it just said *infinity.*
Above mine? A smiley face.
And if yours just went up… like and subscribe.
```
