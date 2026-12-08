# Directing a v3.8 story (agent guide)

You direct; the engine builds and executes. Put `"directed": true` in story.json and the engine stops reading meaning out
of the words: what you see is only what the structured fields say. The engine still owns every physical rule
(collisions, seating, z-fighting, no popping, camera speed and angles, people never inside each other, the readability
gate) and tells you when the plan breaks one. You never measure or tune; you read its reports and change the plan.

## The loop (chunk by chunk, redo any part)
1. **Ask for the world.** `cast` (name, why, outfit, acting.style) and `places` (name, build, and optionally
   `"pieces": ["fridge", "stove", "sink", "counter"]` with `"only": true` for just those, no random extras).
2. **See what was built.** `node plan-scene.mjs story --force` then `node render.mjs world` writes `world.txt` /
   `world.json`: per place a top-down map (back wall at the top, camera side at the bottom), every piece id
   (`chair#2` = the second chair) and every mark with its [x, z]. Pieces you asked for that did not fit are listed as missing.
3. **Direct a chunk of lines** (`beats`): blocking, shots, faces, acts, things. Run `node plan-scene.mjs story --force`.
   What cannot be drawn is refused; everything else comes back as director's notes, all at once, with the fix for each.
4. **Read `ledger.txt`**: after every line, who is where (pose, mark, facing) and every thing (HELD by, on the table,
   GONE). Direct the next chunk from it. Nothing changes unless a shot says so.
5. **Check**: `node render.mjs stills` (or `stills <seconds>` for one shot). Any `ISSUE` / `CLIP` line names the line and
   what a viewer would not understand. Change that shot only; then `node render.mjs video`.

**Frame rate:** keep `"fps": 30` in story.json (the channel's look). 60 doubles the render time (a cheap laptop takes twice as long)
and plays heavy; use it only if the owner asks.

## Per line
```json
{ "line": "Dinner. Mom sat right next to him.", "place": "the kitchen",
  "blocking": { "dad": { "at": "dining:a", "pose": "sit" }, "mom": { "at": "dining:b", "pose": "sit", "facing": "dad" } },
  "shots": [ ... ] }
```
- **marks** (`at`): `center`, `[x, z]`, `<piece>` (in front of it), `<piece>:front|back|left|right`, tables
  `<table>:a|b|c|d` (a chair is brought, facing the table), `sofa|bed|bench:1|2|3`, `<piece>#n` for the n-th one.
- **pose**: `stand` | `sit` | `lie`. **facing**: a name, a piece, `"camera"`, or degrees in the place's own frame
  (`0` = toward the camera side, `180` = away from it: the back wall in a room, the building on a street that looks at the
  building, the road on a street that looks at the road; `90` / `-90` = along it). Prefer leaving it out: see smart facing.
- **Smart facing (leave `facing` out, or `"camera"`, and the engine decides):** in a shot where someone talks (`talk`),
  the talker and the one they talk to turn three-quarters to each other (faces still to the camera, like actors on a set);
  an act's `"look": "<name>"` does the same; two people together turn a little toward each other. After a walk, someone
  who stops at a door faces the door (going in, knocking) and anyone else keeps facing the way they walked. A facing you
  give always wins; give one only when you want something else.
- Blocking carries from line to line within a place (the ledger). A shot's own `blocking` moves people from that shot on.

## Per shot (every field is required unless marked optional)
```json
{ "on": "gone", "who": ["dad"], "subject": "dad", "camera": "right", "frame": "medium",
  "face": { "dad": "grin" },
  "act": { "dad": [{ "on": 0, "pose": "hold_up", "ease": "cut" }] },
  "has": [{ "thing": "bowl", "hold": true }, { "thing": "stew", "gone": true }],
  "move": { "mom": "leave" }, "sfx": "pop" }
```
- `on`: the word the cut lands on (0 for the line's start).
- `subject`: who the shot is about (their face is gated: toward the camera, big enough, nothing in front of it).
- `camera`: front | left | right | profile-left | profile-right | low | top | wide | two | over (with `"over": "<name>"`).
  `frame`: face | medium | wide.
- `face`: one emotion per person on screen (from their own face identity; big moments use the strongest faces).
- `act` (optional): poses, loops, look and ease per word (anim.js GESTURES/LOOPS).
- `has` (optional): things. `hold: true` in the hands, `at: "table"` on their table, `gone: true` removed for good,
  `owner: "<name>"` hands it over. **One held thing per person**: say what happens to the old one first.
  A thing the shot names must be in the picture (gated).
- `move` (optional): `{ "to": <mark>, "speed": "sneak|walk|hurry|run", "pose": "stand|sit", "facing": ..., "after": s }`
  walks them there in this shot on a path around the furniture (and sits when they arrive); or `leave`, `run off`,
  `faint`, `trip`, `hide`, `{ "approach": "<name>" }`. The ledger has them at the new mark from then on.
- `sfx` (optional): only the sounds you ask for.
- `does`: optional note for humans (directed mode doesn't read it; `see` is the sentence that matters).
- `has` entries take `"size": 0.6` to scale a held prop (a big gold star covering a face).
- Beats need no `style` or `scene`: the planner fills them in.

## Animation is open: invent what the story needs
Keys (`act`) take any built-in gesture/loop/sequence, raw joint angles, or something you define in story.json:
```json
"gestures":  { "chair_recoil": { "why": "recoils in the seat, shocked", "snap": true, "armL": [110, 45], "armR": [110, 45], "torso": [-14, 0, 0], "tilt": [-10, 0] } },
"loops":     { "tremble": { "ch": "torso", "axis": 2, "amp": 4, "hz": 9, "head": true, "why": "trembling with fear" } },
"sequences": { "sofa_flop": [ { "t": 0, "rise": 2.5, "pose": { "armL": [150, 30], "armR": [150, 30] } }, { "t": 0.3, "rise": 0, "ease": "snap" } ] }
```
- Whole body on any key or step: `rise` (studs up: jumps, floating), `drop` (crouch, kneel), `slide` [right, forward]
  (knocked back, a lunge), `tilt` [forward, side] degrees (falling, leaning), `spin` degrees.
- `reach`: `{ "armR": "<person | thing | piece>" }` aims the hand at it (a slap needs them close: put them within ~3 studs).
- `seq`: plays a sequence from the key's word (built-ins: jump, slap, knocked_back, sneak).
- New definitions are checked (limits: rise 0-14, drop 0-3, slide 12, tilt 95) and saved to the shared library
  `~/.roblox-shorts/library/anim.json`; every later story can use them by name. A name clash with a built-in is refused.
- In directed mode the engine adds no gestures of its own: people without keys hold their style's idle.

## Names you may use
`node lists.mjs` prints every name live from the engine: genres, place builds (`world:<kind>`, `building:<type>:<room>`,
`city:<type>`), room kinds, faces, acting styles, roles, personalities, gestures / loops / sequences (with the shared
library), sound effects, hairs, outfits. `node lists.mjs faces` prints one list. Check names there, not by guessing.

## Genre (story.json `"genre"`)
The pacing and the checks follow the genre: `comedy` (default), `horror`, `heartfelt`, `action` (sports, races, fights),
`adventure` (space, fantasy, other worlds), `heist`. Each has its own premise shape, beats, shot length, how long a face
may hold, whether one place may hold the whole story, and its ending (`node lists.mjs genres`; genre.mjs). Horror and
heartfelt hold shots and faces longer; action cuts faster; a match, a heist or one planet may stay in one venue; only
comedy, action, adventure and heist expect a comment question at the end.

## Storyboard first (before any shot)
A viewer once said of these videos: "animation is good but I don't understand anything". The cure is to plan pictures
before words are cut into shots, the way the reference shorts do (11 measured: research/directing-*.md).

**Order of decisions** (each one before the next):
1. **Premise** (`"premise"`): one rule or trait taken literally + its ironic reversal, sayable in 3 s. Choose it because
   its beats can be SEEN with the places, props, models and actions that exist. If the key event happens off screen,
   change the premise or plan how it is shown.
2. **Device** (`"device"`: a short name that also appears in the shots, e.g. the gesture or prop name `"hand_up"`, `"trophy"`): one repeatable on-screen mechanic the premise forces: a prop, a sign, a gesture that
   escalates, a counter. Use it in 3+ lines (the references: 6-9 times), bigger each time, and again in the last beat.
3. **Beats**: hook (line 1, over the hero's signature action) -> setup -> escalation in three steps, each bigger ->
   reversal -> payoff -> a callback gag -> a comment question.
4. **Places**: 2-4 with one hub; each opens on its place word.
5. **The board**: for EVERY line write, before its shots:
   - `"see"`: one plain sentence of what a viewer with the sound OFF sees (who, doing what, with what, where).
   - `"how"`: the picture type(s) that show it:

| type | what the references do |
|---|---|
| `establish` | a wide or two-shot landing on the place word (signs can label the place) |
| `action` | the subject does the verb; the pose snaps on the stressed word |
| `cause` + `result` | an interaction in two shots: who does it, then what it did. The contact itself is never shown |
| `reaction` | a separate close-up with a new face, held 0.8-1.5 s |
| `insert` | a close shot of a thing: the clock on a time jump, a window, the prop itself |
| `metaphor` | a one-shot visual gag that shows an idea (a CCTV camera on the snitch's head) |
| `sign` | words in the world: a held sign, a speech bubble, a counter ticking up |
| `whole` | "everyone / the whole class": the longest wide (1.5-2 s) |
| `empty` | alone: an emptied set, shot wider |
| `plant` / `payoff` | an object shown early returns later (a callback reuses the same camera) |
| `hold` | one long held picture for the line (dread, grief, the whole big play): one shot, `"holds": 1` |
| `scare` | after a held calm, a sudden cut to the threat or the scream face |
| `reveal` | the thing or person appears for the first time, framed whole (a wide or an insert) |
| `pov` | what someone sees, over their shoulder (camera `"over"`, `"over": "<who looks>"`) |
| `sightline` | who sees whom: both in one shot, one looking, one turned away (heists, hide and seek) |
| `chase` | someone runs after or away from someone (a move at `"run"` speed) |

```json
{ "line": "Mom gave him a medal. For crying.", "place": "the living room",
  "see": "Mom hangs a gold medal on Leo while he cries, then he stops and admires it",
  "how": ["cause", "result", "reaction"], "shots": [ ... ] }
```
6. **Cut it the way the references do** (measured on 6 viral shorts, `research/directing-*.md`; read one before you plan):
   - **One beat per shot, about 1 s each: one shot per 3-5 words of voice.** A shot shows ONE thing. "A Karen in a giant
     truck cut right in front of her and took the spot" is three shots: the truck from below, the truck swerving in from
     above, the truck parked in the spot.
   - **Whoever (or whatever) does the action is the subject of that shot.** Half the reference shots have no face: the
     truck, the blinker, the clock, the line of carts. "A red sports car zooms past": a shot of the car zooming
     (`"subject": "red car"`, `"who": []` or the kid tiny at the edge), THEN the kid's reaction close-up. Never a face shot
     with the action happening somewhere behind.
   - **Every new place opens on a map:** a wide (or camera `"top"`) where you can see where everyone and everything is,
     before any close shot.
   - **Time and stakes are objects you film:** a clock insert, a counter, a sign, the prop, each with its own shot.
   - **Act, then react:** the event shot, then a separate reaction close-up (new face), never both in one shot.
   - **Persistent state:** what was broken, dropped or squashed stays that way in every later shot.
   - **People in the way:** walking and running routes go round other people (never through a body), so "he weaves
     through the crowd" works; leave a gap between them for the route. A crowd blocking someone is filmed from that
     person's eye level (camera "front"/"low" on him, the wall of people filling the frame behind or in front), never only
     from high above where everyone is tiny.
   - **Camera "top" is a map, never an action.** Use it to show where a place's people and things are; any shot where
     someone runs, spins, dodges or does the verb is filmed at eye level (front / left / right, frame wide or medium).
   plan-scene prints `STORYBOARD` advice where a line has too few shots for its words, or names a thing doing something
   without giving it its own shot.
7. **Then the shots** film exactly the board. plan-scene writes `storyboard.txt` (every line, its picture and types) and
   notes where the shots don't contain what the board says.
8. **Sound-off review**: `node render.mjs stills` writes `stills/board.html`: every frame above its line and its `see`.
   Look at each frame alone: would someone who never read the script say that sentence? If not, re-direct that line.

## Notes, not walls
plan-scene refuses only what cannot be drawn (no subject or camera, someone with no position). Everything else
(storyboard, say-it-show-it, frozen faces, shot lengths, props in hands) comes as DIRECTOR'S NOTES: the plan is written
and renders, the notes are listed once, all together. The render likewise always makes the video and lists frame
problems at the end and in `out/problems.txt`. Fix the notes that matter in ONE pass, then render; don't loop on them.
`--strict` (both commands) turns notes into refusals for a final quality gate.

## Say it, show it (the rule viewers judge us by)
A viewer who never read the script must understand every shot. What the voice says, the picture shows, in that line:
- Pick a premise whose every beat can be filmed with what exists (places, props, models, actions). An event that
  happens elsewhere (a race, a party, a test) is shown: a quick flashback shot where it happens, a thought bubble, or a
  sign. Never only told.
- Every thing a line names is on screen in that line (in a shot's `has`, or furniture someone is blocked at).
- Every visible action a line names is performed on screen (cried: a crying face; clapped: a clap; walked: a walk;
  gave: the hand-over; sat: someone seated; ate: eating).
- The planner refuses a line that says but doesn't show, with what to add. `"unseen": ["word"]` on a line skips a word
  on purpose (an idiom, "gave it a speech", or a word a sign already shows).
- Frame the meaning: the subject big and facing us, the thing the line is about in the picture, nothing in front of them.

## Getting the models a scene needs
- Built-in props and the kit models resolve by name in `has`.
- Free models: `node sk.mjs search milk` / `node sk.mjs get <name>` (Shuriken, Roblox-style, ~1,300) and
  `node assets.mjs search chair` / `node assets.mjs get <slug>` (Polyfork, ~3,200). Downloaded into this story only.
  A Shuriken name used in `has` downloads by itself.
- Anything else from shapes: `"make": { "trophy": [ { "shape": "box|ball|stick|cone", "color": "#d4a017", "size": 1 } ] }`.
- Something animated or special (a portal, a clock, a phone screen): `custom/<name>.js` (see custom/clock.js).
- Never edit lib/ or the engine scripts; good models and components get promoted into the template later.
- A blocking mark inside furniture or a wall comes back as a note ("pick another mark"), never a silent move.

## Sound
- **Music is the owner's own track, `audio/bg.mp3`, in every story** (it is used even if story.json doesn't name it).
  Keep `"music": "audio/bg.mp3"`. Do not switch to the generated score (`"music": "score"`) unless the owner asks.
- **Sound effects: only the light per-shot sounds** (`"sfx": "<name>"` on a shot, from `node lists.mjs sfx`), used
  sparingly, the way the approved videos do. Do NOT add the synthesized line-level effects (`"sfx": [...]` on a line,
  `"hit"`): the owner finds them cringe.

## Street places: which way the shot looks (the storyboard decides)
- For each building on a street, the engine reads every line set there (`see`, the line, its things): lines about the
  building (a door, the step, the porch, a window, knocking, going in or out, a `door` command) keep the building behind
  the people; lines about the street (traffic, cars, a bus, crossing, the kerb, a car moving in a shot, a chase) put the
  road behind them. A tie keeps the building. Write the `see` sentences honestly and the right side follows.
- To force it anyway: `"view": "road"` or `"view": "building"` on the place.
- **Crossing lines** (the `see` says cross, the curb, looking both ways / left / right, waiting to cross): leave `facing`
  out and the engine stands them facing the road, filmed side-on, so their face and the road in front of them read as one
  picture. Put them at the kerb (`[x, -1]` on a road-view place). Don't turn people around to get the road in: the view does it.

## One take (no cuts)
- **Automatic:** two or more lines in a row at one place that are one continuous action (someone moves, a story vehicle
  drives, picture type action / chase) with the same main person become one take by themselves (plan-scene prints
  ONE TAKE). `"take": false` on a line keeps it cut.
- Give consecutive lines the same `"take": "<name>"` and they are filmed as one unbroken shot: one camera stays on the
  take's main person (the first line's first subject) and follows the action live, wide, with no cuts and no resets;
  everything the shots say (moves, faces, acts, a car driving past) still happens on cue. Use it for a continuous action
  moment (a crossing, a chase, a near miss), short cuts for the rest.

## Props: built-in first
- Before you `make` a thing, check `node lists.mjs` (and the built-in props): a built-in prop (trash bag, trophy, clock...)
  is designed to read at a glance. Make your own only for what doesn't exist; a home-made common object often reads as
  something else (a white bag read as a snowman). What a character holds is kept in frame in medium and wide shots.

## Doors
- Doors swing by themselves: a door opens as someone walks up to it and shuts after they pass (you never script that).
- To open or shut one for the story, put `"door": { "front": "open", "on": "<word>" }` on the shot (`"close"` to shut it,
  a room name instead of `"front"` for an inside door, `"on"` optional = from the shot's start). It stays that way for the
  rest of the story at that place until another shot changes it. "The door opened": open it on that word and have the
  person walk out (`move`).

## Things that act (pets, creatures, balls, robots)
A thing in `has` can stand and move like a person:
- `"at": [x, z]` or `"at": "<piece>:<side>"` / `"center"`: it stands there on the floor (`"facing": "<name>" | "camera"`).
- `"from": <mark>, "to": <mark>, "speed": "sneak" | "walk" | "run" | "fly"`: it travels in that shot on the route
  planner (around furniture), hopping a little; a custom component gets `moving` and `heading` to animate its legs.
- A ball or any thrown thing: `"speed": "kick" | "throw"` flies straight from `from` to `to` on an arc (`"arc": 5` for
  a higher lob) and lands there; `"roll"` rolls it along the ground, turning as it goes. Name the thing in the shot
  where it moves; in later shots it stays where it landed. Build a ball from shapes (`"make"`) if the built-in one doesn't
  show. Film the whole flight in one wide (the camera keeps both ends in frame).
- A vehicle (a car, van, truck, bus, taxi... model) on a street place (`city:<type>`) always drives on the road: give
  `from`/`to` marks for where along the street it starts and stops; the engine puts it in the lane for its direction
  (right-hand, like the traffic), facing along the street, and that lane's traffic sits the shot out, so nothing drives
  through it. Vehicle speeds are vehicle speeds: `"drive"` (the default: town speed, 20 studs/s), `"fast"` (30), `"run"` (14: brisk), `"walk"` (8: pulling away, parking), `"sneak"` (5: creeping). It pulls away and brakes smoothly by itself. It only leaves the road for a real jump
  (`"arc": 1` or more). Don't use `"fly"` to make a car go straight: it already does.
- One track per vehicle per place: a story vehicle is one thing living in the street, not a prop per shot. Once it
  drives at a place it is in every shot there (listed or not): a drive that is followed by another drive at that place
  stops at its `to` and waits there, the next drive starts from where it really is (plan-scene notes a `from` that
  doesn't match, and a drive that would turn it round), and only its last drive there may drive on and leave. So
  draw the street once: keep one direction, give each drive the previous `to` as its `from`, and stand people where
  it is.
- Getting in and out: a vehicle's name is a mark for people. `"move": { "sam": { "to": "van" } }` walks him to its
  kerb-side door and he gets in (hidden inside from when he arrives; the ledger keeps him in it, so when the van drives
  off he is gone with it). A later move from there climbs out of the door (`"from": "van"` by the ledger, or blocking
  `"from": "van"`). The vehicle must be standing still at that moment (a stopped drive). It waits for whoever gets in.
- Staging a vehicle so it reads (the camera does the rest, from the whole drive): someone watching it leave stands
  BEHIND its start (it drives away from them: the camera looks past them at it); someone it comes to stands PAST its
  end; never stand the person a shot is about inside its drive (it passes right behind them and fills the picture).
  A chase: the vehicle starts a few studs ahead and stays within ~25 (the take keeps it in the picture). Film the person
  with the vehicle, not the vehicle alone. A vehicle that drives off for good needs a `to` 40+ studs away.
- plan-scene times all of it against the voice (the same math as the render) and prints a STORYBOARD note when a drive
  is still moving when someone gets in or out, a chase catches the vehicle or loses it, a person walks to a vehicle too
  slowly, or a vehicle passes right behind the person filmed. Fix those notes before the first render.
- `"hold": "hug"` (both arms, at the chest: hugging a pet), `"hold": "lift"` (over the head), `"hold": "up"` / `true`.
- `"size": 2` (twice as big), `"height": 12` (12 studs tall: a flag as tall as a tower) win over the size caps.
- `"grip": "as-built"` holds it the way it was made (a flashlight pointing ahead) instead of standing flat things up.
- Any thing can be a shot's subject (`"subject": "<thing>"`, `"who": []`).
- For a creature with a face, write a custom component (custom/*.js) with moods; see the battle-test pets.

## Hair
- The engine picks hair that fits who they are (gender, age, role, personality, family) and never one that covers the
  face (each hair in hair/index.json carries its measured `face` share; `coversFace` ones are skipped). A new hair: add
  its file and entry, then run the hair lineup (`scenes/hairs.js`) to measure it.
Outfits that come bald (41 of 102) get a real Roblox hair automatically (girls' and women's styles for girl / mom /
woman outfits or `"gender": "girl"`), never two the same in a video. `"hair": "<id or name>"` picks one (hair/index.json),
`"hair": "bald"` keeps them bald. plan-scene prints `hair: leo = White-Spiky-Hair`.

## Cast: faces that fit who they are
- Each cast member's face identity comes from their **role** (read from the outfit: kid, teen, parent, elder, worker,
  boss, tough, cute, costume, adventurer, star, casual) and an optional one-word **personality** you give them:
  kind, sweet, cheerful, silly, calm, smart, nerdy, sly, sneaky, scheming, grumpy, strict, stern, shy, nervous, cocky,
  smug, lazy, sleepy, bored, tough, mean, villain, brave. The story's seed picks inside that range; no two people share
  eyes. Villain eyes only for a tough or boss role or a sly / villain personality.
  `{ "name": "grandma", "outfit": "...", "role": "elder", "personality": "kind" }` (`role` overrides the outfit's).
- `"face": "<identity>"` pins a face: a recurring character (the narrator in every video) keeps it everywhere.
- plan-scene prints `faces: dad = brow (parent, sly) ...`: check it reads right before you direct.

## Faces stay alive (measured from the references)
- Faces hold 0.4-1.5 s. Swap the face on the cut or on the emotional word; listeners react with a face of their own.
  A face unchanged for more than 2 s of screen time is refused with the word to react on.
- No blinks, no mouth flaps for narration: a narrator on screen during the voice-over keeps their mouth still unless the shot says `"talk"`. `"talk": "<name>"` on a shot makes that person's mouth follow the voice
  (their own quoted words: "honey, is that a spider?"); `"talk": ""` for nobody. Quotes in the line are not needed.

## Shots fit the voice, you decide them
Each line cuts about once a second, a shot at least 0.6 s. A plan that doesn't fit is refused with the words that fit;
the engine never adds, drops or rewrites shots in story.json. A line that should hold one shot says `"holds": 1`.

## Cameras that read
- Every shot pushes in slowly by itself (the references never hold a dead-still lens), never so far that a listed
  person or a named thing leaves the frame.
- Everything the shot names (people in `who`, things in `has`) is kept whole in the picture: the camera backs off and
  re-centres until it fits.
- A reach, a hand-over, a slap between two people reads from the side: `profile-left|right` (pick the side away from
  walls; a lens pushed out of a wall lands somewhere else and the readability gate will say who blocks whom).
- Everyone in `who` is kept in the picture: the camera backs off until they all fit.

## Time passing (make the jump felt)
- `"time": "morning" | "day" | "noon" | "evening" | "night"` on a line; it carries to later lines until one changes it.
  The engine sets the sky, the sun or moon, the windows, the rooms' lamps (warm and low at night) and the night grade.
- A clock insert on the time word: a shot about a thing (`"subject": "clock"`, `"who": []`) with
  `"has": [{ "thing": "clock", "at": "wall", "from": "8:00", "to": "12:30", "spin": 0.6 }]`. The hands sweep in that
  shot and the clock stays on the wall at the new time. Such an insert may open a new place; the wide comes right after.
- Any thing can be a shot's subject (a letter on the table, the empty bowl): the camera frames it square on.
- `"at": "wall"` hangs a thing on the room's back wall, clear of windows and doors.

## Re-rendering only what changed
- `node render.mjs line <n>`: line n alone as a short clip with its voice (540p, about 20 s), plus any frame problems.
  Use it after each fix to see the shot in motion before the full render.
- `node render.mjs video`: the video is drawn one piece per line. After an edit only the changed lines are re-checked
  and redrawn (about 50 s for a one-line fix); everything else is reused.
- Changes that touch every frame redraw everything: the engine (lib/), the cast, the places and their pieces, place
  blocking, or a new voice recording (later lines shift in time).
