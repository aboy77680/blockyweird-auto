# Library — everything the engine can build

Names are exact. Unknown names produce warnings in `render.mjs check` and fall back to defaults. "Front" of every set is +z (where the camera usually is); spot `yaw` 0 faces the camera.

## 1. Sets and spots
| set | what it is | spots |
|---|---|---|
| `suburb` | the default town: road, sidewalks, pastel houses with lit windows at night, lawns, trees, fences, mailboxes, parked cars, lamps, birds, butterflies, distant hills | center, sidewalk, sidewalk2, lawn, door, porch, mailbox, road, crosswalk, far (opposite sidewalk, faces away), left, right, car |
| `park` | lawn, cobble ring path, fountain statue, pond, playground (tower, slide, swings), benches, flower beds, lamps | center, path, fountain, bench *(seat)*, bench2 *(seat)*, pond, playground, slide, tree, lawn, far |
| `downtown` | shops with signs (`setOpts.shops: ["BAKERY",…]`), tall buildings, crosswalk, traffic lights, moving cars, lamps | center, sidewalk, door, shop, crosswalk, road, corner, far, bench *(seat)* |
| `plaza` | town square: cobblestones, animated fountain, ring of shops, benches, lamps. `setOpts.stage: true` adds a stage + lectern + flags (speeches) | center, front, left, right, fountain, bench *(seat)*, podium, far |
| `beach` | sand, animated sea and foam, palms, umbrellas, towels, sandcastle, rocks, boardwalk + beach houses behind camera | center, sand, shore, water, towel, umbrella, sandcastle, rocks, far |
| `forest` | dense trees, dirt path, rocks, bushes, log, mushrooms, light shafts, floating pollen (closer fog) | center, path, deep, clearing, log *(seat)*, tree |
| `school` | brick school exterior with sign (`setOpts.sign`), steps, clock, flagpole with waving flag, school bus, yard, benches | center, yard, steps, door, flag, bus, bench *(seat)*, far |
| `skyisland` | floating grass island above a sea of clouds, other islands bobbing in the distance, treasure chest | center, edge, chest, tree, far |
| `lab` | secret underground lab: dark metal, cyan light strips, 6 glowing glass tubes, consoles, big machine with screen (`setOpts.screen`) and red lever (default mood `dark`; `setOpts.color` changes the light colour) | center, tube1…tube6 (inside the tubes), console, switch, machine, door |
| `hallway` | school corridor with lockers (`setOpts.lockers` 0–3 colour), classroom doors, posters, ceiling lights, window at the end | center, locker, locker2, far, door, end |
| `classroom` | 6 desks, chalkboard behind the camera side (`setOpts.board: "2 + 2 = ?"`), bulletin board, windows | desk1…desk6 *(seat)*, teacher, board, center |
| `kitchen` | counters, fridge, stove, round table with fruit | center, counter, fridge, table, stove, door |
| `living_room` | sofa, TV, rug, coffee table, lamp, shelf, window | sofa *(seat)*, sofa2 *(seat)*, center, tv, window, door |
| `bedroom` | bed, nightstand with alarm clock, wardrobe, rug, poster, window | bed *(bed)*, bedside, center, window, door |
| `office` | desks with glowing monitors, city-view window, water cooler | desk1…desk6 *(seat)*, center, cooler, window |
| `clinic` | doctor/dentist room: reclining chair, lamp, cabinets | chair *(seat, reclined)*, doctor, center, door |
| `farm` | red barn, fence, hay bales, field, trees | barn, field, center, post (top of a fence post), fence |
| `studio` | seamless coloured backdrop (`setOpts.color`) for abstract moments / title beats | center, left, right |
Positions can always be given directly: `"at": [x, y, z]` (characters are ~5 units tall; a house is ~11 wide). Outdoor sets add background walkers automatically; interiors keep the camera inside the room.

## 2. Characters
### Presets (`"preset": "..."`)
`hero` `kid` `sister` `girl` `boy` `bestfriend` `bully` `dad` `mom` `grandma` `grandpa` `teacher` `principal` `mayor` `scientist` `boss` `villain` `guard` `worker` `chef` `doctor` `nurse` `cop` `farmer` `gamer` `noob` `king` `queen` `robot` `alien` `ghost` `zombie` `pirate` `knight` `wizard` `astronaut`
Any undefined cast name gets a random but consistent everyday outfit (good for extras: `"kid2"`, `"s1"`).

### Look options (override any preset)
```json
"leo": { "preset": "hero", "skin": "#f5cd30", "faceStyle": "classic|googly", "head": "classic|block",
         "top": "tee|hoodie|plaid|jacket|varsity|stripes|polo|sweater|shirt|suit|labcoat|uniform|robe|dress|camo",
         "shirt": "#3a7bd5", "accent": "#ffffff", "third": "#1b1b22", "inner": "#ffffff", "shirtDesign": "logo:GG",
         "sleeves": "long|short|none", "pants": "#2b3a55", "legs": "jeans|track|plain", "bottom": "pants|shorts|skirt",
         "shoes": "#f2f2f2", "sole": "#ffffff",
         "hair": "messy|spiky|swept|wild|short|buzz|curly|bob|pony|long|pigtails|buns|bun|afro|mohawk|bald", "hairColor": "#5a3a1e",
         "hat": "cap|cap_back|beanie|top|fedora|hard|helmet|space|crown|tiara|chef|police|cowboy|pirate|wizard|party|bunny", "hatColor": "#e8352e",
         "extras": ["glasses", "shades", "stache", "blush", "freckles", "sweat", "scar"],
         "beard": "#3b2716", "bowtie": "#151515", "backpack": "#e8352e", "satchel": true, "necklace": "#f7d9c4",
         "goggles": "#3fd0ff", "headband": "#e8352e", "headphones": "#e8352e", "cape": "#b3132e", "mask": true, "antenna": true, "ghost": true,
         "expr": "smile" }
```
- **shirtDesign** (printed on the front): `plain` `stripe` `number:7` `letter:A` `logo:TEXT` `star` `heart` `suit` `hoodie` `jacket` `varsity:S` `overalls` `coat` `police` `guard:TEXT` `chef` `tie` `skull` `collar` `belt` `armor`
- Skin: classic yellow `#f5cd30`, or any tone (`#e9b98f`, `#c58c5c`, `#8a5a36`, `#f1c9a5`, `#5e3b24`); `#7ddc5a` alien, `#8fb56a` zombie.

### Expressions
`smile` `calm` `grin` `happy` `laugh` `smirk` `surprised` `shock` `scared` `terrified` `sad` `cry` `sob` `angry` `furious` (red face) `determined` `worried` `thinking` `confused` `sleepy` `asleep` `yawn` `strain` `sus` `love` `dead` `wink` `nervous` `blank` `empty` (hollow eyes — mind-controlled) `evil` `cool` `disgust` `proud` `embarrassed` `dizzy` `cringe` `talk` `glow` (glowing eyes) `robot` (visor)
Blinking and natural eye glances are automatic. Mouths move during `talk: true`, `talk`/`eat` actions and speech bubbles.

## 3. Actions (`{ "do": name, "at": ..., "dur": ... }`)
- **Moves**: `walk` `run` `sneak` `fly` `slide` (with `to`), `turn` (`to`), `appear`, `vanish`, `hide`, `show`, `sit` `stand` `lie` `float`
- **Gestures**: `wave` (`arm`: L/R) `point` (`dir`: forward/up/left/right/side) `clap` (`rate`, `high`, `burst`) `cheer` `dance` `bow` `salute` `flex` `shrug` `think` `facepalm` `armscross` `handsonhips` `pray` `hug` `reach` (`both`) `grab` `throw` `punch` `kick` `hold` `show` `type` `eat` `talk` `nod` `headshake` `look` (`yaw`, `down`)
- **Emotion/body**: `gasp` `flinch` `scared` `tremble` `shake` `panic` `cry` `laugh` `yawn` `stretch` `sleepy` `sleepstand` `crouch` `hide` `kneel` `climb` `swim` `jump` `spin` `fall` (`dir`) `faint` `slam` (`times`)
- `pose`: raw custom pose `{ "do": "pose", "pose": { "aR": [-2.6, 0, 0] } }`
- `hold: true` keeps the final pose; `fade` sets blend time.

## 4. Props (`"props": [{ "type": ..., "at"|"spot": ..., "yaw": ..., "scale": ..., "from": "word", "move": { "to": ..., "at": ..., "dur": ... }, "spin": 1, "bob": .3 }]`, or held with `"hold"`)
`bulb` `phone` `book` `paper` (`text`) `cup` `pizza` `trophy` `money` `gavel` `mic` `balloon` `cake` `alarm` `laptop` `sign` (`text`) `box` `ball` `car` `chicken` `rooster` `dog` `cat` `tv` `table` `chair` `podium` `bed` `tree` `rock` `sword` `chest` (`open`) `crystal` (`color`, glows) `portal` (`color`) `potion` `key` `lever` (`down`) `screen` (`text`, glowing) `whiteboard` (`text`) `flashlight` (real spotlight) `cage` `ufo` (`beam`) `meteor` `shell` `backpack`

## 5. Camera
Sizes `extreme` `close` `medium` `cowboy` `full` `wide` `establishing` · angles `eye` `low` `high` `top` `worm` `drone` · sides `front` `front-left` `front-right` `left` `right` `behind` `behind-left` `behind-right` · moves `push` `pull` `static` `zoom-in` `zoom-out` `crane-up` `crane-down` `rise` `track-left` `track-right` `orbit-left` `orbit-right` `follow` `handheld` · extras `whip`, `crash`, `dutch`, `fov`, `dof`, `look`, `offset`, `raw`. Depth of field focuses on the subject automatically (stronger on close shots). A tiny handheld drift keeps every frame alive (`style.drift: 0` disables).

## 6. Moods & transitions
Moods: `day` `golden` `sunset` `overcast` `storm` `night` `dark` (shot `mood`, or `{ "mood": "night", "at": ... }`, or `{ "flicker": ["day","night"], "every": 0.2 }`). Windows, street lamps and screens react to night automatically.
Transitions: `cut` (default) `whip` `zoom` `flash` `glitch` `fade`; `"out": "fade"`.

## 7. Overlays
- **Stickers** (glowing 2D graphics): `cross` `check` `skull` `smiley` `sad` `angry` `cool` `shocked` `heart` `broken` `money` `coin` `brain` `clock` `warning` `lock` `key` `crown` `bolt` `fire` `question` `exclaim` `eye` `ghost` `moon` `sun` `star` `trophy` `paper` (`text`: "A+") `phone` `bomb` `gift` `house` `drop` `shield` `potion` `arrow` (`dir` degrees) `number` (`text`) `no` `pizza` `music` `sparkles` `target` `calendar` (`text`) `chip`
- **Pop words**: any text (`\n` for 2 lines), `color`, `size`, `pos`, `tilt`.
- **Icons above heads** (`icon` + `on`): `exclaim` `question` `interrobang` `zzz` `anger` `heart` `sweat` `dots` `note` `dollar` `star` `skull` `check` `cross` `fire` `bulb` `clap` `clock` `phone` `stop` or any emoji.
- `sign`, `stamp`, `title`, `say`, `bulb`, `sparkle`, `glint`, `burst`, `punch`, `shake`, `flash`, `fade`.

## 8. Sound (automatic from the storyboard; override with `"sfx"`, mute with `"sfx": false`)
Effects: `whoosh` `whoosh_long` `swish` `swish_soft` `pop` `pop_small` `poof` `ding` `sparkle` `clap` `applause` `cheer` `crowd_gasp` `gasp_hit` `impact` `thud` `punch` `stamp` `boom_low` `buzzer` `cash` `zap` `night_hit` `day_chime` `flash` `flicker` `boing` `blip` `alert` `boop` `snore` `grr` `tick` `glitch` `riser` `step`
Footsteps follow `walk`/`run`; stickers and pop words make their own sounds; whips, crashes, crowds and moods too. Drop a file with the same name into `<PROJ>/sfx/` to replace any sound.
Music moods (`"music": [{ "at": "c0", "mood": ... }]`): `mystery` `tension` `chase` `sad` `happy` `funny` `epic` `spooky` `wonder` `calm`.
Ambience (automatic per set; override per shot with `"ambience"`): `birds` `crickets` `waves` `city` `city_night` `forest` `room` `night_room` `classroom` `office` `lab` `wind` `plaza` `schoolyard` `farm` `rain`.

## 9. Extending the engine
When a story needs something that doesn't exist, add it and keep it:
- **Set**: add a builder to `engine/js/sets.js` → `SETS.name(opts)` returning `{ group, spots, interior, walkZones, autoWalkers, crowd, setMood(mood), update(t), ambience(mood) }`. Reuse the kit in `engine/js/world.js` (`tree`, `pine`, `palm`, `bush`, `house`, `shopFront`, `road`, `sidewalk`, `streetLamp`, `car`, `fence`, `grassField`, `water`, `birds`, `butterflies`, `motes`, `backdrop`). Interiors: call `room(g, {...})` (adds walls, ceiling and camera bounds).
- **Prop**: add to `PROPS` in `engine/js/props.js` → `name(o) { …; return { obj, hold?, update?(t) } }`.
- **Action**: add to `ACTIONS` in `engine/js/poses.js` → `(lt, u, params) => partialPose` (joints: `up`, `neck`, `aL`, `aR` as [x,y,z] radians; `lL`, `lR`; `hipY`, `hipDY`; `body`, `bodyY`).
- **Expression**: add to `EXPRESSIONS` in `engine/js/faces.js` (combine existing eyes/brows/mouth parts or add a new drawing case).
- **Sticker**: add a `case` to `stickerShape` in `engine/js/overlays.js` (draw in a 200×200 box around 0,0) and its name to `STICKERS`.
Always preview after extending.
