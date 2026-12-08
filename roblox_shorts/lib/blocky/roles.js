// Every character has a purpose. A town feels real when the people in it belong where they are: nurses outside the
// hospital, kids and a teacher at the school, players at the sports ground, a mailman on his round. ROLES says, for each
// cast preset, what they do in town, where they belong, what they act out and a story hook the script can use.
// crowdFor(place) picks the extras for a place from the people who belong there, so a world's walkers are its own
// townspeople, never random strangers. The story's cast uses ROLES too (story.json cast: "why", their purpose).
//   import { ROLES, crowdFor } from './roles.js'
//   crowdFor('hospital', 6, seed)  ->  ['nurse', 'doctor', 'old lady', 'nurse', 'grandpa', 'doctor']

export const ROLES = {
  'kid': { job: 'a kid in town', at: ['suburb', 'park', 'school', 'street'], acts: ['run', 'wave', 'point'], hook: 'notices what grown-ups miss' },
  'brother': { job: 'big brother', at: ['suburb', 'park', 'street'], acts: ['laugh', 'point'], hook: 'always has a scheme' },
  'sister': { job: 'little sister', at: ['suburb', 'park', 'school'], acts: ['wave', 'cheer'], hook: 'tells on everyone' },
  'baby sister': { job: 'the baby', at: ['suburb', 'park'], acts: ['cheer'], hook: 'somehow causes everything' },
  'baby brother': { job: 'the baby', at: ['suburb', 'park'], acts: ['cheer'], hook: 'somehow causes everything' },
  'gorilla dad': { job: 'the silent giant dad', at: ['suburb', 'gym'], acts: ['flex', 'stomp'], hook: 'never speaks, always wins' },
  'dad': { job: 'a dad', at: ['suburb', 'street', 'store'], acts: ['facepalm', 'think'], hook: 'tries to fix things, makes them worse' },
  'mom': { job: 'a mom', at: ['suburb', 'store', 'school'], acts: ['point', 'think'], hook: 'knows everything already' },
  'grandma': { job: 'grandma', at: ['suburb', 'park', 'hospital'], acts: ['wave', 'nod'], hook: 'remembers how the town used to be' },
  'grandpa': { job: 'grandpa', at: ['suburb', 'park', 'hospital'], acts: ['nod', 'think'], hook: 'has a story about everything' },
  'bald principal': { job: 'the school principal', at: ['school', 'campus'], acts: ['point', 'no'], hook: 'runs the school with an iron fist' },
  'teacher': { job: 'a teacher', at: ['school', 'campus', 'library'], acts: ['point', 'think', 'nod'], hook: 'knows which kid did it' },
  'bully': { job: 'the school bully', at: ['school', 'park', 'street'], acts: ['stomp', 'laugh'], hook: 'secretly has a soft side' },
  'nerd': { job: 'the smart kid', at: ['school', 'library', 'campus'], acts: ['think', 'point'], hook: 'solves the mystery' },
  'lunch lady': { job: 'the lunch lady', at: ['school', 'diner'], acts: ['no', 'point'], hook: 'grumpy but kind' },
  'janitor': { job: 'the school janitor', at: ['school', 'hospital', 'campus'], acts: ['look', 'shrug'], hook: 'has a key to every room' },
  'karen': { job: 'the town complainer', at: ['store', 'street', 'diner', 'cinema'], acts: ['point', 'stomp'], hook: 'wants to see the manager' },
  'robber': { job: 'a robber', at: ['street', 'bank', 'store'], acts: ['look', 'laugh'], hook: 'the plan always goes wrong' },
  'cop': { job: 'a police officer', at: ['police station', 'street', 'bank'], acts: ['point', 'salute', 'look'], hook: 'on patrol, always one step late' },
  'scientist': { job: 'a scientist', at: ['campus', 'space', 'hospital'], acts: ['think', 'cheer'], hook: 'the experiment worked a bit too well' },
  'doctor': { job: 'a doctor', at: ['hospital'], acts: ['think', 'nod'], hook: 'has seen every weird injury in town' },
  'chef': { job: 'the cook', at: ['diner', 'cafe', 'restaurant'], acts: ['cheer', 'point'], hook: 'the secret recipe' },
  'pilot': { job: 'a pilot', at: ['airport', 'street'], acts: ['salute', 'wave'], hook: 'just landed from somewhere strange' },
  'bodybuilder': { job: 'the gym regular', at: ['gym', 'beach', 'sports'], acts: ['flex'], hook: 'never skips leg day' },
  'rich guy': { job: 'the richest man in town', at: ['street', 'mall', 'bank'], acts: ['laugh', 'shrug'], hook: 'owns half the town' },
  'ghost kid': { job: 'the quiet kid nobody remembers', at: ['school', 'park', 'street'], acts: ['look'], hook: 'was there the whole time' },
  'farmer': { job: 'the farmer', at: ['meadow', 'hills', 'market'], acts: ['wave', 'nod'], hook: 'up before everyone' },
  'old lady': { job: 'the old lady next door', at: ['suburb', 'park', 'hospital', 'market'], acts: ['wave', 'no'], hook: 'sees everything from her window' },
  'old man': { job: 'the old man on the bench', at: ['park', 'street', 'market'], acts: ['nod', 'think'], hook: 'was young once, and wild' },
  'coach': { job: 'the coach', at: ['sports', 'school', 'gym'], acts: ['point', 'clap', 'stomp'], hook: 'believes in the worst team' },
  'mailman': { job: 'the mailman', at: ['suburb', 'street'], acts: ['wave'], hook: 'knows everyone\'s secrets from their mail' },
  'nurse': { job: 'a nurse', at: ['hospital'], acts: ['nod', 'point'], hook: 'the calm one in every emergency' },
  'businessman': { job: 'an office worker', at: ['downtown', 'street', 'bank'], acts: ['think', 'facepalm'], hook: 'always late for a meeting' },
  'skater': { job: 'the skater', at: ['park', 'street', 'downtown'], acts: ['cheer', 'laugh'], hook: 'the ramp is calling' },
  'goth': { job: 'the goth teen', at: ['street', 'cinema', 'school'], acts: ['shrug'], hook: 'not impressed by anything' },
  'gamer': { job: 'the gamer', at: ['suburb', 'cinema', 'mall'], acts: ['cheer', 'facepalm'], hook: 'thinks life has a respawn' },
  'cheerleader': { job: 'a cheerleader', at: ['sports', 'school'], acts: ['cheer', 'clap'], hook: 'the loudest one at every game' },
  'runner': { job: 'a jogger', at: ['park', 'beach', 'sports', 'forest'], acts: ['run'], hook: 'runs past every scene' },
  'cozy girl': { job: 'a teen', at: ['cafe', 'library', 'cinema', 'park'], acts: ['laugh', 'wave'], hook: 'has the gossip' },
  'cozy boy': { job: 'a teen', at: ['cafe', 'library', 'cinema', 'park'], acts: ['shrug', 'laugh'], hook: 'too chill for drama' },
  'track kid': { job: 'a teen', at: ['street', 'sports', 'park'], acts: ['run', 'laugh'], hook: 'always on the move' },
  'drip teen': { job: 'the coolest teen', at: ['mall', 'street', 'cinema'], acts: ['shrug'], hook: 'rates everyone\'s outfit' },
  'e-boy': { job: 'a teen', at: ['street', 'cinema', 'mall'], acts: ['shrug'], hook: 'filming everything' },
  'e-girl': { job: 'a teen', at: ['street', 'cinema', 'mall'], acts: ['wave'], hook: 'filming everything' },
  'gen alpha kid': { job: 'a little kid', at: ['park', 'school', 'suburb'], acts: ['dance', 'cheer'], hook: 'speaks a language adults don\'t' },
  'flannel dad': { job: 'the handyman dad', at: ['suburb', 'store', 'forest'], acts: ['think', 'nod'], hook: 'can fix anything except his jokes' },
  'straw hat kid': { job: 'the farm kid', at: ['meadow', 'hills', 'forest'], acts: ['wave', 'run'], hook: 'found something in the field' },
  'cat kid': { job: 'a kid in a cat onesie', at: ['park', 'suburb', 'cinema'], acts: ['dance'], hook: 'acts like a real cat' },
  'fox kid': { job: 'a kid in a fox onesie', at: ['park', 'forest', 'suburb'], acts: ['laugh'], hook: 'the prankster' },
  'shark kid': { job: 'a kid in a shark onesie', at: ['beach', 'park'], acts: ['run'], hook: 'scares everyone at the pool' },
  'dino kid': { job: 'a kid in a dino onesie', at: ['park', 'museum', 'suburb'], acts: ['stomp'], hook: 'thinks he is a real dinosaur' },
  'panda kid': { job: 'a kid in a panda onesie', at: ['park', 'suburb'], acts: ['dance'], hook: 'always sleepy' },
  'bear kid': { job: 'a kid in a bear onesie', at: ['forest', 'park'], acts: ['stomp'], hook: 'looking for honey' },
  'bunny kid': { job: 'a kid in a bunny onesie', at: ['park', 'suburb', 'meadow'], acts: ['dance'], hook: 'can\'t sit still' },
  'cow kid': { job: 'a kid in a cow onesie', at: ['meadow', 'market', 'park'], acts: ['laugh'], hook: 'moo' },
  'penguin kid': { job: 'a kid in a penguin onesie', at: ['beach', 'park', 'snow'], acts: ['dance'], hook: 'always cold' },
  'tiger kid': { job: 'a kid in a tiger onesie', at: ['park', 'sports'], acts: ['stomp'], hook: 'fearless' },
  'ninja': { job: 'the town ninja', at: ['street', 'downtown', 'dojo'], acts: ['look', 'bow'], hook: 'nobody knows who it is' },
  'karate kid': { job: 'a karate student', at: ['gym', 'park', 'dojo'], acts: ['bow', 'cheer'], hook: 'one belt from the black belt' },
  'knight': { job: 'the museum knight', at: ['museum', 'oldtown', 'castle'], acts: ['salute'], hook: 'came to life at night' },
  'viking': { job: 'a viking re-enactor', at: ['oldtown', 'beach', 'market'], acts: ['cheer', 'stomp'], hook: 'takes the festival too seriously' },
  'astronaut': { job: 'an astronaut', at: ['space', 'campus', 'museum'], acts: ['salute', 'wave'], hook: 'the countdown is on' },
  'pirate': { job: 'a pirate', at: ['beach', 'market'], acts: ['point', 'laugh'], hook: 'buried something on the beach' },
  'firefighter': { job: 'a firefighter', at: ['fire station', 'street'], acts: ['run', 'point', 'salute'], hook: 'first in, last out' },
  'mechanic': { job: 'the mechanic', at: ['garage', 'street', 'store'], acts: ['think', 'nod'], hook: 'hears what is wrong with any car' },
  'football player': { job: 'a football player', at: ['sports', 'school', 'park'], acts: ['run', 'cheer'], hook: 'the big game is today' },
  'tennis player': { job: 'a tennis player', at: ['sports', 'park'], acts: ['cheer'], hook: 'never lost a match' },
  'ballerina': { job: 'a ballet dancer', at: ['theater', 'school', 'park'], acts: ['dance', 'bow'], hook: 'the recital is tonight' },
  'school kid': { job: 'a pupil', at: ['school', 'campus', 'library'], acts: ['wave', 'run', 'cheer'], hook: 'late for class again' },
  'steampunk': { job: 'the inventor', at: ['oldtown', 'museum', 'market'], acts: ['think', 'point'], hook: 'built a machine that should not work' },
  'goth girl': { job: 'the goth teen', at: ['cinema', 'oldtown', 'street'], acts: ['shrug'], hook: 'knows the town\'s ghost stories' },
  'y2k girl': { job: 'a teen', at: ['mall', 'cinema', 'street'], acts: ['wave', 'dance'], hook: 'the trend setter' },
  'techwear': { job: 'a tech worker', at: ['downtown', 'campus', 'street'], acts: ['think'], hook: 'built an app about the town' },
  'puffer kid': { job: 'a kid in winter clothes', at: ['snow', 'park', 'suburb'], acts: ['run', 'wave'], hook: 'first one out in the snow' },
  'windbreaker': { job: 'a hiker', at: ['forest', 'hills', 'park'], acts: ['point', 'wave'], hook: 'found a trail nobody knew' },
  'bomber': { job: 'a cool stranger', at: ['street', 'downtown'], acts: ['shrug'], hook: 'just moved to town' },
  'trench coat': { job: 'the detective', at: ['street', 'oldtown', 'police station'], acts: ['look', 'think'], hook: 'on the case' },
  'christmas kid': { job: 'a kid at the holidays', at: ['snow', 'suburb', 'market'], acts: ['cheer'], hook: 'waiting for the big night' },
  'alien': { job: 'a visitor', at: ['space', 'street', 'meadow'], acts: ['wave', 'look'], hook: 'pretends to be from here' },
}

// The people who belong at a kind of place (worlds and building types). Extras come from here.
const AT = {}
for (const [name, r] of Object.entries(ROLES)) for (const p of r.at) (AT[p] ??= []).push(name)
// worlds and building types that share a crowd
const SAME = { city: 'street', downtown: 'downtown', oldtown: 'oldtown', market: 'market', plaza: 'street', university: 'campus', 'high school': 'school', apartment: 'suburb', house: 'suburb', restaurant: 'diner', cafe: 'cafe', store: 'store', mall: 'mall' }
// story-only people: never a random passer-by (a baby alone on the street, a robber strolling past, a ghost, a knight)
const STORY_ONLY = new Set(['baby sister', 'baby brother', 'robber', 'ghost kid', 'alien', 'knight', 'gorilla dad', 'bald principal'])
const EVERYONE = ['dad', 'mom', 'kid', 'old lady', 'old man', 'businessman', 'cozy girl', 'cozy boy', 'mailman', 'runner']

/** The presets who belong at a place (world kind or building type), most fitting first. */
export function belongsAt(place) { const p = String(place ?? '').toLowerCase(); return [...new Set([...(AT[p] ?? []), ...(AT[SAME[p]] ?? [])])] }

/**
 * Extras for a place: n preset names, seeded, from the people who belong there (a few everyday townspeople mixed in
 * so it never looks like a uniform convention). places: one place or several (a street with a hospital and a school
 * on it: ['street', 'hospital', 'school']).
 */
export function crowdFor(places, n, seed = 1) {
  let s = 1 + ((seed * 7919) % 2147483646); const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const own = [...new Set([].concat(places).flatMap(belongsAt))].filter((x) => !STORY_ONLY.has(x)), out = []
  for (let i = 0; i < n; i++) { const pool = own.length && r() < 0.75 ? own : EVERYONE; out.push(pool[Math.floor(r() * pool.length) % pool.length]) }
  return out
}

/** What a preset does in town (for the plan, captions and the agent): 'a nurse · the calm one in every emergency'. */
export function roleOf(name) { const r = ROLES[String(name).toLowerCase()]; return r ? `${r.job} · ${r.hook}` : '' }
