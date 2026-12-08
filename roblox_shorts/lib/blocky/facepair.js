import GENERATED from './identities-gen.js'
// Face pairs (v3.8): a face is a pair of eyes + mouth (+ an optional decal: tears, blush, a bruise) from the face pack
// (faces/catalog.json, every piece tagged with a mood). Pure functions: the engine draws with them, plan-scene checks
// the story with them.
//   "face": "angry"                         a named face (faces/pack.json, the 47 the playbook uses)
//   "face": "AngrySquint+yellteeth"         eyes + mouth from the catalogue
//   "face": "Scared+Oooh+TearDrop"          eyes + mouth + decal
//   "face": "sideeye_left"                  eyes only: the engine picks the mouth that goes with them
// Rules: the mouth must suit the eyes (PAIR_OK, by mood: happy eyes never with a crying mouth); a face blinks with its
// own eyes' blink (an angry face blinks angry); a character talks with mouths of the face's mood (angry talk, happy talk).

export const MOODS_OF_FACE = ['calm', 'happy', 'sad', 'angry', 'scared', 'smug', 'tired', 'cute', 'confused', 'crazy', 'dead', 'love']

/** Which mouth moods suit eyes of each mood (the first is the default when only the eyes are given). */
export const PAIR_OK = {
  calm: ['calm', 'happy', 'smug', 'scared', 'sad', 'crazy'],
  happy: ['happy', 'love', 'cute', 'calm', 'smug'],
  sad: ['sad', 'scared', 'calm'],
  angry: ['angry', 'calm', 'sad', 'smug', 'happy'],   // an evil grin, a stern smile: the eyes keep the character
  scared: ['scared', 'sad', 'angry', 'calm', 'happy'],
  smug: ['smug', 'happy', 'calm', 'angry', 'love', 'scared'],
  tired: ['calm', 'sad', 'happy', 'crazy', 'smug', 'scared', 'angry', 'love'],
  cute: ['cute', 'happy', 'love', 'sad'],
  confused: ['calm', 'crazy', 'scared', 'smug', 'sad', 'happy', 'angry'],
  crazy: ['crazy', 'happy', 'angry', 'scared'],
  dead: ['crazy', 'scared', 'calm', 'sad'],
}

const pick = (list, seed = 0) => list[Math.abs(Math.floor(seed)) % list.length]

/**
 * Resolve a face to pieces. spec: a pair string ("Eyes+mouth[+decal]") or eyes only. Returns
 * { eyes, mouth, decal, mood, blink } (files) or { error } explaining what is wrong and what would fit.
 */
export function resolvePair(spec, cat, seed = 0) {
  if (!cat || typeof spec !== 'string') return { error: 'no face catalogue' }
  const [en, mn, dn] = spec.split('+').map((x) => x.trim())
  const E = cat.eyes[en]; if (!E) return { error: `no eyes "${en}" in the face pack` }
  let M = mn ? cat.mouths[mn] : null
  if (mn && !M) return { error: `no mouth "${mn}" in the face pack` }
  const ok = PAIR_OK[E.mood] ?? PAIR_OK.calm
  if (M && !ok.includes(M.mood)) {
    const fits = Object.entries(cat.mouths).filter(([, v]) => ok.includes(v.mood)).map(([k]) => k)
    return { error: `mouth "${mn}" (${M.mood}) does not go with eyes "${en}" (${E.mood}). Mouths that fit: ${fits.slice(0, 12).join(', ')}` }
  }
  if (!M) { const cands = Object.entries(cat.mouths).filter(([k, v]) => v.mood === ok[0] && !/iv$|\d$/.test(k)); M = (pick(cands, seed) ?? [])[1] ?? cat.mouths.Normal }   // eyes only: a plain mouth of the eyes' own mood
  const D = dn ? cat.decals[dn] : null; if (dn && !D) return { error: `no decal "${dn}" (decals: ${Object.keys(cat.decals).join(', ')})` }
  return { eyes: E.file, mouth: M.file, decal: D?.file ?? null, mood: M.mood, eyesMood: E.mood, blink: E.blink }
}

/** True when spec is a face pair or eyes the catalogue knows (named faces are checked against pack.json elsewhere). */
export const isPair = (spec, cat) => typeof spec === 'string' && !!cat?.eyes?.[spec.split('+')[0].trim()]

/** The talk mouths [closed, open, wide, round] for a mouth mood (angry people talk angry). */
export const talkFor = (cat, mood) => cat?.talk?.[{ love: 'happy', cute: 'happy', smug: 'happy', crazy: 'calm', tired: 'calm', dead: 'scared' }[mood] ?? mood] ?? cat?.talk?.calm

// ---------------------------------------------------------------------------------------------------------------------
// Face identities (v3.8): each character keeps ONE face identity for the whole video (the same eyes, brows and mouth
// style in every shot); the story only says the emotion ("face": "angry" on a shot or a word) and the engine draws that
// character's own angry face. Faces change only when the story says so (no drift, no timed blink).
// An identity maps every emotion to a pair from one pack; *_big is the loud version (shout, scream, laugh).

/** The emotion a named face means (the 47 names the playbook and the acting use). */
export const EMOTION_OF = {
  neutral: 'calm', talk: 'calm', blank: 'calm', glasses: 'calm', determined: 'smug', squint: 'calm',
  smile: 'happy', happy: 'happy', grin: 'happy', star: 'happy', shine: 'happy', cat: 'happy', laugh: 'happy_big', epic: 'happy_big', xd: 'happy_big',
  smirk: 'smug', cool: 'smug', wink: 'smug', tongue: 'smug',
  sad: 'sad', frown: 'sad', cry: 'sad', tear: 'sad',
  angry: 'angry', mad: 'angry', teeth: 'angry', sharp: 'angry', fang: 'angry', fangs: 'angry', shout: 'angry_big',
  oh: 'shock', shock: 'shock', scared: 'shock', freezing: 'shock', stare: 'shock', scream: 'shock_big',
  worried: 'worried', sweat: 'worried', shy: 'worried',
  love: 'love', cute: 'love', lash: 'love',
  dizzy: 'crazy', spiral: 'crazy', buck: 'crazy',
  sleep: 'sleep', bored: 'sleep',
}
export const EMOTIONS = ['calm', 'happy', 'happy_big', 'smug', 'sad', 'angry', 'angry_big', 'shock', 'shock_big', 'worried', 'love', 'crazy', 'sleep']

export const IDENTITIES = {
  classic: { why: 'plain round eyes: the everyday kid, a parent',
    calm: 'Normal+Normal', happy: 'Happy+HappyOpened', happy_big: 'DefaultHappyFaceEyes+happyyellingteeth', smug: 'RaisedEyebrow+smirk', sad: 'sadsquint+Sad',
    angry: 'AngryEyes+angryteeth', angry_big: 'AngryEyes+yellteeth', shock: 'Scared+Oooh', shock_big: 'Scared+yell', worried: 'concerned+SadHalf',
    love: 'Cute2+kiss+Blush', crazy: 'crazyiv+derp', sleep: 'ClosedEyes+Normal' },
  brow: { why: 'eyebrows that do the talking: the know-it-all, the sassy one',
    calm: 'Normaleyebrow+HappyHalf', happy: 'happyeyebrow+HappyOpened', happy_big: 'happyeyebrow+happyyellingteeth', smug: 'RaisedEyebrow+smirk', sad: 'eyebrowconfused+sadclosed',
    angry: 'AngryEyesBEST+angryteeth', angry_big: 'AngryEyesBEST+yellteeth', shock: 'eyebrowscared+Oooh', shock_big: 'eyebrowscared+yell', worried: 'eyebrowconfusedraised+SadHalf',
    love: 'Cute1+cutermouth+Blush', crazy: 'devestoahh+derp', sleep: 'Blinkeyebrow+neutral' },
  sleepy: { why: 'heavy lids, unimpressed: grandparents, the lazy one, the deadpan narrator',
    calm: 'Tired+neutral', happy: 'originaltired+happyclosed', happy_big: 'DefaultHappyFaceEyes+happyyelling', smug: 'nonchalant+smirk', sad: 'tired+sadclosed',
    angry: 'AngrySquint+teeth', angry_big: 'AngrySquintBetter+yellteeth', shock: 'Scared+o', shock_big: 'Scared+yell', worried: 'stressed+SadHalf',
    love: 'Cute1+kiss', crazy: 'twitch+confusedmouth', sleep: 'ClosedEyes+neutral' },
  cute: { why: 'big shiny eyes: the baby sister, the sweet one',
    calm: 'Cute1+cutemouth', happy: 'Cute2+cutermouth+Blush', happy_big: 'Excited+happyyelling', smug: 'wink_left+smirk', sad: 'Cute1iv+cutermouthsad',
    angry: 'AngryEyesiv+agressivef', angry_big: 'AngryEyesiv+yell', shock: 'Scared+Oooh2', shock_big: 'Scared+yellingsad', worried: 'Cute1iv+cutermouthsad',
    love: 'Cute2+kiss+Blush', crazy: 'crazyiv+derpiv', sleep: 'ClosedEyes+Normal' },
  sharp: { why: 'narrow cool eyes: the bully, the rival, the tough one',
    calm: 'blockysideeye+smirk', happy: 'RaisedEyebrow+happyteethmouth', happy_big: 'Excited+yellhappyteeth', smug: 'nonchalant+smirk', sad: 'sadsquint+smirksad',
    angry: 'evil+agressivef', angry_big: 'AngryEyesBEST+yellteeth', shock: 'ScaredSquint+Oooh', shock_big: 'ScaredSquint+yell', worried: 'focusedsquintscared+SadHalf',
    love: 'wink_right+smirk', crazy: 'devestoahhiv+derp', sleep: 'HardBlink+neutral' },
  wide: { why: 'round nervous eyes: the shy one, the scaredy-cat, the new kid',
    calm: 'Normal2+Normal2', happy: 'Happy2+HappyOpened2', happy_big: 'DefaultHappyFaceEyes+happyyellingteeth', smug: 'wink_right+smirk', sad: 'worried_sad+Sad2',
    angry: 'Grumpy+gr', angry_big: 'AngryEyes+yell', shock: 'Scared+Oooh', shock_big: 'Scared+yellingsad', worried: 'stressed+SadHalf2',
    love: 'Cute2+craving', crazy: 'twitchiv+munching', sleep: 'ClosedEyes+Normal2' },
}
Object.assign(IDENTITIES, GENERATED)   // + the generated identities (tools/gen-identities.mjs): eye theme x mouth style
export const IDENTITY_NAMES = Object.keys(IDENTITIES)
/** The eye themes that suit each movement style (an identity's theme is its name before the dash). */
export const THEMES_FOR_STYLE = { swagger: ['side', 'evil', 'stern', 'sharp'], tough: ['stern', 'focused', 'sharp', 'evil'], sassy: ['brows', 'thinker', 'brow', 'side'],
  sneaky: ['peek', 'side', 'evil', 'thinker'], bouncy: ['cute', 'dots', 'wonder', 'squint'], shy: ['wide', 'peek', 'cute', 'wonder'], old: ['tired', 'sleepy', 'squint', 'dots'],
  proper: ['stern', 'classic', 'thinker', 'focused'], normal: ['dots', 'classic', 'wonder', 'brows'] }
export const IDENTITY_FOR_STYLE = Object.fromEntries(Object.entries(THEMES_FOR_STYLE).map(([k, v]) => [k, v[0]]))
const themeOf = (id) => id.split('-')[0]
const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) } return h >>> 0 }

/** The face to draw for a character with identity id when the story asks for face name (a named face or a pair). A pair
 * the story spells out wins (an exception the story wants); a named face goes through the identity. */
// the big moments: the strongest face in the whole pack, whoever the character is (owner's choice: identity as a home style,
// like the references, where shock / screams / laughs / crying use the pack's loudest faces)
export const BIG_FACES = { shock_big: 'Scared+yell', angry_big: 'AngryEyesBEST+yellteeth', happy_big: 'DefaultHappyFaceEyes+happyyellingteeth', cry: 'sadsquint+yellingsad+TearDrops' }
/** v3.8 expressions (the references: 8-11 clearly different faces per character, eyes AND mouth swap): every face name
 * draws its own eyes and mouth. Per name: eye choices, and mouths by the identity's mouth flavour [plain, teeth, cute].
 * A character always gets the same variant of a name (their identity picks it), so a grin is their grin, never their smirk. */
export const EXPR = {
  smile:      { eyes: ['Happy2', 'happyeyebrow'], mouth: [['HappyHalf', 'happycloser'], ['happyteethcloser'], ['cutemouth']] },
  happy:      { eyes: ['Happy', 'relived'], mouth: [['HappyOpened', 'Happy'], ['happyteethmouth'], ['cutermouth']] },
  grin:       { eyes: ['DefaultHappyFaceEyes', 'Excited'], mouth: [['happygr', 'HappyOpened2'], ['happyrteeth', 'yellhappyteeth'], ['cutermouthright']] },
  smirk:      { eyes: ['RaisedEyebrow', 'sideeye_right', 'raisedeyebrowblink'], mouth: [['smirk'], ['smirk'], ['smiriiv']] },
  wink:       { eyes: ['wink_left', 'wink_right'], mouth: [['smirk'], ['smirk'], ['smiriiv']] },
  squint:     { eyes: ['focusedsquint', 'SquintEyebrow', 'superfocusedsquint'], mouth: [['Normal2', 'f'], ['teethcloser'], ['Normal2', 'f']] },
  determined: { eyes: ['AngrySquint', 'AngrySquintBetter'], mouth: [['gr'], ['teethcloser'], ['gr']] },
  stare:      { eyes: ['Grumpy', 'nonchalant'], mouth: [['f', 'neutral'], ['teethcloser'], ['f', 'neutral']] },
  bored:      { eyes: ['Tired', 'Tired2', 'originaltired'], mouth: [['neutral', 'f'], ['neutral'], ['neutral', 'f']] },
  sleep:      { eyes: ['HardBlink', 'ClosedEyes'], mouth: [['neutral'], ['neutral'], ['neutral']] },
  oh:         { eyes: ['Scared', 'eyebrowscared'], mouth: [['Oooh', 'o'], ['Oooh2'], ['Oooh', 'o']] },
  shock:      { eyes: ['ScaredSquint', 'stressed'], mouth: [['Oooh2', 'oh'], ['Oooh2'], ['Oooh2', 'oh']] },
  scared:     { eyes: ['sadscaredsquint', 'focusedsquintscared'], mouth: [['o', 'Oooh'], ['Oooh2'], ['o', 'Oooh']] },
  worried:    { eyes: ['worried_sad', 'concerned'], mouth: [['SadHalf', 'sad'], ['sadrteeth'], ['SadHalf', 'sad']] },
  nervous:    { eyes: ['wonderingscared', 'wonderingraisedscared'], mouth: [['SadHalf2', 'smirksad'], ['sadeeeeeeee'], ['SadHalf2', 'smirksad']] },
  sad:        { eyes: ['sadsquint'], mouth: [['Sad', 'Sad2'], ['sadrteeth'], ['Sad', 'Sad2']], decal: 'TearDrop' },
  frown:      { eyes: ['concernedgrumpy', 'Grumpy'], mouth: [['sadclosed', 'SadHalf3'], ['sadrteeth'], ['sadclosed', 'SadHalf3']] },
  angry:      { eyes: ['AngryEyes', 'angry_eyes'], mouth: [['AngryOpened', 'agressivef'], ['angryteeth'], ['agressivefiv']] },
  mad:        { eyes: ['AngrySquintBetter', 'AngryEyesiv'], mouth: [['gr', 'AngryOpened2'], ['teeth'], ['gr']] },
  confused:   { eyes: ['confused', 'eyebrowconfused', 'wondering'], mouth: [['confusedmouth'], ['confusedmouthiv'], ['confusedmouth']] },
  sideeye:    { eyes: ['sideeye_left', 'sideeye_browleft'], mouth: [['Normal', 'f'], ['teethcloser'], ['Normal', 'f']] },
  peek:       { eyes: ['peek', 'peekiv'], mouth: [['Normal2'], ['teethcloser'], ['Normal2']] },
  love:       { eyes: ['Cute2', 'Cute1'], mouth: [['kiss', 'craving'], ['craving'], ['kissiv']], decal: 'Blush' },
  cute:       { eyes: ['Cute1', 'Cute2iv'], mouth: [['cutemouth'], ['happyteethcloser'], ['cutermouth']], decal: 'Blush' },
  crazy:      { eyes: ['crazyiv', 'twitch'], mouth: [['derp', 'munching'], ['derpiv'], ['derp']] },
  dizzy:      { eyes: ['devestoahh', 'devestoahhiv'], mouth: [['derp'], ['derpiv'], ['derp']] },
  hungry:     { eyes: ['Cute2', 'Cute1'], mouth: [['craving'], ['craving'], ['cravingiv']] },
  dead:       { eyes: ['Dead', 'Dead2'], mouth: [['neutral'], ['neutral'], ['neutral']] },
}
const ALIAS = { glasses: 'smile', star: 'grin', shine: 'grin', cat: 'happy', cool: 'smirk', tongue: 'smirk', tear: 'sad', teeth: 'angry', sharp: 'angry', fang: 'angry', fangs: 'angry', freezing: 'scared', sweat: 'nervous', shy: 'nervous', lash: 'love', spiral: 'dizzy', buck: 'crazy', drool: 'hungry', think: 'confused', thinking: 'confused', blank: 'stare' }
const flavourOf = (id) => /-teeth$|^sharp$/.test(id) ? 1 : /-cute$|^cute$/.test(id) ? 2 : 0
export function faceFor(id, name) {
  const I = IDENTITIES[id]; if (!I || typeof name !== 'string' || name.includes('+')) return name
  if (name === 'cry') return BIG_FACES.cry
  if (['neutral', 'talk', 'calm'].includes(name)) return I.calm   // the resting face is the identity (how they look when nothing happens)
  if (name === 'smirk' && I.smug) return I.smug                    // and their own smug look
  const emo = EMOTION_OF[name]; if (emo && BIG_FACES[emo]) return BIG_FACES[emo]
  const X = EXPR[name] ?? EXPR[ALIAS[name]]; if (!X) return emo ? (I[emo] ?? I.calm) : name
  const h = hash(`${id}|${name}`), mouths = X.mouth[flavourOf(id)] ?? X.mouth[0]
  return [X.eyes[h % X.eyes.length], mouths[(h >>> 3) % mouths.length], X.decal].filter(Boolean).join('+')
}

/** Give every cast member a face identity for this story: their own ("face" in story.json) first; else, picked by the
 * story's seed from the identities whose eye theme suits their movement style. In one video no two people share an
 * identity or even an eye theme; different stories (different seeds) get different faces. */
// v3.8 faces that fit the person: the outfit's role sets the range of eye themes and mouth styles, the agent's one-word
// personality narrows it, the story's seed picks inside it (so two moms in two stories still differ). Evil eyes only
// for a tough or boss role or a sly / villain personality. A cast "face" pins an identity (a recurring character).
export const ROLE_THEMES = {
  kid: ['classic', 'dots', 'wonder', 'cute', 'wide', 'squint'], teen: ['brows', 'side', 'focused', 'dots', 'classic', 'squint', 'brow'],
  parent: ['classic', 'stern', 'thinker', 'brow', 'dots', 'focused'], elder: ['sleepy', 'tired', 'squint', 'classic', 'thinker'],
  worker: ['classic', 'focused', 'thinker', 'brow', 'stern', 'dots'], boss: ['stern', 'sharp', 'side', 'brow', 'thinker', 'evil'],
  tough: ['sharp', 'stern', 'focused', 'evil', 'brows'], cute: ['cute', 'wonder', 'dots', 'wide', 'classic'],
  costume: ['dots', 'wonder', 'cute', 'classic', 'squint', 'wide'], adventurer: ['focused', 'stern', 'sharp', 'brows', 'classic'],
  star: ['brows', 'side', 'cute', 'brow', 'wonder'], casual: ['classic', 'dots', 'brows', 'side', 'focused', 'wonder', 'thinker', 'squint', 'brow', 'peek'],
}
export const ROLE_MOUTHS = { kid: ['plain', 'cute', 'half'], cute: ['cute', 'half', 'plain'], tough: ['teeth', 'plain'], boss: ['teeth', 'plain'], elder: ['plain', 'half'], star: ['teeth', 'cute'] }
export const PERSONALITY_THEMES = {
  kind: ['classic', 'cute', 'dots', 'wonder'], sweet: ['cute', 'wonder', 'dots', 'classic'], cheerful: ['dots', 'wonder', 'cute', 'squint', 'classic'], silly: ['dots', 'wonder', 'squint', 'peek'],
  calm: ['classic', 'thinker', 'dots', 'sleepy'], smart: ['thinker', 'focused', 'brow'], nerdy: ['thinker', 'focused', 'wide'],
  sly: ['side', 'peek', 'evil', 'brow'], sneaky: ['peek', 'side', 'evil'], scheming: ['evil', 'side', 'brow'],
  grumpy: ['stern', 'squint', 'tired', 'focused'], strict: ['stern', 'focused', 'brow'], stern: ['stern', 'focused'],
  shy: ['wide', 'peek', 'wonder'], nervous: ['wide', 'peek', 'wonder'], cocky: ['brow', 'brows', 'side', 'sharp'], smug: ['brow', 'side', 'brows'],
  lazy: ['sleepy', 'tired'], sleepy: ['sleepy', 'tired'], bored: ['tired', 'sleepy', 'squint'],
  tough: ['sharp', 'stern', 'focused'], mean: ['sharp', 'evil', 'stern'], villain: ['evil', 'sharp'], brave: ['focused', 'stern', 'brows'],
}
const ROLE_RULES = [['costume', /\b(animal|onesie|costume|food)\b/], ['elder', /\b(grandpa|grandma|old|elder)\b/], ['kid', /\b(kid|student|child)\b/],
  ['adventurer', /\b(knight|samurai|viking|astronaut|ninja|hiker|scuba|cowboy|medieval|history|adventurer|armour|space)\b/], ['boss', /\b(boss|rich|mafia|business|tuxedo|white suit|three piece)\b/],
  ['tough', /\b(soldier|military|army|biker|tough|bully|jock|warrior)\b/], ['parent', /\b(dad|mom|grown-up|parent)\b/],
  ['worker', /\b(job|uniform|chef|doctor|nurse|mechanic|pilot|ranger|firefighter|secretary|office|teacher)\b/], ['star', /\b(star|singer|celebrity|diva)\b/],
  ['cute', /\b(cute|ballet|bow)\b/], ['teen', /\b(teen|street|cool|stylish|varsity|goth|emo)\b/]]
/** An outfit's role group from its catalogue tags and name (first match wins: a kid in a dinosaur onesie is a costume). */
export const roleOf = (tags = '', name = '') => { const t = `${tags} ${name}`.toLowerCase(); return (ROLE_RULES.find(([, rx]) => rx.test(t)) ?? ['casual'])[0] }
const mouthOf = (id) => /-teeth$|^sharp$/.test(id) ? 'teeth' : /-cute$|^cute$/.test(id) ? 'cute' : /-half$/.test(id) ? 'half' : 'plain'
/** The identities that fit a person: { role, personality, style } -> identity names (never empty). */
export function fittingIdentities({ role, personality, style } = {}) {
  const st = typeof style === 'string' ? style : style?.from, P = PERSONALITY_THEMES[String(personality ?? '').toLowerCase()], R = ROLE_THEMES[role], S0 = THEMES_FOR_STYLE[st]
  let themes = P && R ? P.filter((x) => R.includes(x)) : null; if (!themes?.length) themes = P ?? R ?? S0 ?? THEMES_FOR_STYLE.normal
  const evilOk = ['tough', 'boss'].includes(role) || ['sly', 'sneaky', 'scheming', 'mean', 'villain'].includes(String(personality ?? '').toLowerCase()); if (!evilOk) themes = themes.filter((x) => x !== 'evil')
  const mouths = ROLE_MOUTHS[role], all = IDENTITY_NAMES.filter((n) => themes.includes(themeOf(n)))
  const fit = mouths ? all.filter((n) => mouths.includes(mouthOf(n))) : all
  return fit.length ? fit : all.length ? all : IDENTITY_NAMES.filter((n) => themeOf(n) !== 'evil')
}
export function assignIdentities(cast, seed = 0) {
  const usedThemes = new Set(), out = {}
  for (const c of cast) if (c.face && IDENTITIES[c.face]) { out[c.name] = c.face; usedThemes.add(themeOf(c.face)) }
  for (const c of cast) { if (out[c.name]) continue
    const fits = fittingIdentities(c)   // role (from the outfit) + personality (the agent's word) + movement style
    let pool = fits.filter((n) => !usedThemes.has(themeOf(n)))   // never two people with the same eyes in one video
    if (!pool.length) pool = fits
    const id = pool[hash(`${seed}|${c.name}`) % pool.length]; out[c.name] = id; usedThemes.add(themeOf(id)) }
  return out
}
