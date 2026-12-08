// v3.8 directing rules: every generation must behave the same. Runs plan-scene on small directed stories and checks
// that each engine rule still refuses (or accepts) as designed. Usage: node tests/directed.test.mjs
// (needs node_modules next to the template, or FK_BASE=<a story folder that has them>)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const T = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), BASE = process.env.FK_BASE ?? T
const mk = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fk-directed-'))
  for (const f of fs.readdirSync(T)) if (!['story.json', 'scenes', 'voice', 'out', 'stills', 'tests', 'ledger.txt', 'world.json', 'world.txt', 'node_modules'].includes(f)) (/\.(mjs|js)$/.test(f) ? fs.copyFileSync : fs.symlinkSync)(path.join(T, f), path.join(d, f))   // scripts are copied: they find their folder from their own path
  const nm = [path.join(BASE, 'node_modules'), path.join(T, 'node_modules')].find((p) => fs.existsSync(p)); if (nm) fs.symlinkSync(fs.realpathSync(nm), path.join(d, 'node_modules'))
  fs.mkdirSync(path.join(d, 'voice')); fs.mkdirSync(path.join(d, 'scenes')); return d }
const words = (line, t0) => line.split(/\s+/).map((w, i) => ({ word: w, start: +(t0 + i * 0.32).toFixed(2), end: +(t0 + i * 0.32 + 0.28).toFixed(2) }))
const run = (story, strict = true) => { const d = mk(); let t = 0; const lines = story.beats.map((b, i) => { const ws = words(b.line, t), L = { index: i, text: b.line, start: t, end: ws.at(-1).end, words: ws }; t = L.end + 0.1; return L })
  fs.writeFileSync(path.join(d, 'voice', 'timing.json'), JSON.stringify({ duration: t, lines })); fs.writeFileSync(path.join(d, 'story.json'), JSON.stringify(story))
  const r = spawnSync(process.execPath, ['plan-scene.mjs', 'story', '--force', ...(strict ? ['--strict'] : [])], { cwd: d, encoding: 'utf8', env: { ...process.env, FK_ANIM_LIBRARY: path.join(d, 'anim.json') } })
  const after = fs.readFileSync(path.join(d, 'story.json'), 'utf8'); if (process.env.FK_DIFF && after !== JSON.stringify(story)) { const a = JSON.parse(after), keys = new Set([...Object.keys(a), ...Object.keys(story)]); for (const k of keys) if (JSON.stringify(a[k]) !== JSON.stringify(story[k])) console.log('CHANGED', k, JSON.stringify(a[k]).slice(0, 300)) } fs.rmSync(d, { recursive: true, force: true }); return { out: r.stdout + r.stderr, code: r.status, rewritten: JSON.stringify({ ...JSON.parse(after), beats: JSON.parse(after).beats.map(({ scene, style, ...b }) => b) }) !== JSON.stringify({ ...story, beats: story.beats.map(({ style, ...b }) => b) }) }   /* the scene pointer is bookkeeping, not directing */ }

const base = () => ({ device: 'fridge', title: 'T', format: 'vertical', fps: 30, kind: 'comedy', directed: true, narrator: 'me',
  cast: [{ name: 'me', why: 'tells it', outfit: '2m4pqtf8fr' }, { name: 'dad', why: 'dad', outfit: 'xv2sj2qfbn' }, { name: 'mom', why: 'mom', outfit: '4p5hkj3tjp' }],
  places: [{ name: 'the kitchen', lines: ['1-2'], build: 'building:house:kitchen', pieces: ['fridge', 'stove'], only: true }],
  beats: [
    { line: 'Dad looked at the fridge and smiled.', see: 'Dad stands at the fridge and grins while Mom stares at him', how: ['action', 'reaction'], place: 'the kitchen', blocking: { dad: { at: 'fridge', facing: 'camera' }, mom: { at: 'center', facing: 'dad' } },
      shots: [{ on: 0, who: ['dad'], subject: 'dad', camera: 'front', frame: 'medium', face: { dad: 'smirk' }, act: { dad: [{ on: 'fridge', pose: 'hands_on_hips', face: 'grin' }] } },
              { on: 'and', who: ['mom'], subject: 'mom', camera: 'front', frame: 'medium', face: { mom: 'stare' } }] },
    { line: 'Mom said nothing at all.', see: 'Mom squints, then turns angry, and Dad looks surprised', how: ['reaction'], place: 'the kitchen',
      shots: [{ on: 0, who: ['mom'], subject: 'mom', camera: 'front', frame: 'face', act: { mom: [{ on: 0, face: 'squint' }, { on: 'nothing', face: 'angry' }] } },
              { on: 'all', who: ['dad'], subject: 'dad', camera: 'front', frame: 'medium', face: { dad: 'oh' } }] }] })

const cases = [
  ['a good directed story plans', (s) => s, (r) => r.code === 0 && /wrote scenes/.test(r.out)],
  ['two names that draw the same face count as one face', (s) => { s.beats[1].line = 'Mom said nothing at all, not one single word to him.'; s.beats[1].holds = 1; s.beats[1].shots = [{ ...s.beats[1].shots[0], act: { mom: [{ on: 0, face: 'neutral' }, { on: 'single', face: 'talk' }] } }]; return s }, (r) => r.code !== 0 && /has not changed for/.test(r.out)],
  ['by default problems are notes: the plan is still written', (s) => { delete s.beats[0].shots[1].face; delete s.beats[1].see; return s }, (r) => r.code === 0 && /DIRECTOR'S NOTES/.test(r.out) && /wrote scenes/.test(r.out), false],
  ['a line without a storyboard sentence is flagged', (s) => { delete s.beats[1].see; return s }, (r) => r.code !== 0 && /write "see" first/.test(r.out)],
  ['a picture type the shots do not contain is flagged', (s) => { s.beats[1].how = ['insert']; return s }, (r) => r.code !== 0 && /"how" says insert/.test(r.out)],
  ['missing subject/camera is refused', (s) => { delete s.beats[0].shots[0].camera; return s }, (r) => r.code !== 0 && /say "subject"/.test(r.out)],
  ['missing face is refused', (s) => { delete s.beats[0].shots[1].face; return s }, (r) => r.code !== 0 && /say mom's face/.test(r.out)],
  ['missing blocking is refused', (s) => { delete s.beats[0].blocking.mom; return s }, (r) => r.code !== 0 && /mom has no place/.test(r.out)],
  ['two held things are refused', (s) => { s.beats[0].shots[0].has = [{ thing: 'lettuce', hold: true }]; s.beats[1].shots[1].has = [{ thing: 'steak', hold: true }]; return s }, (r) => r.code !== 0 && /holding .* at once/.test(r.out)],
  ['a frozen face is refused', (s) => { s.beats[1].line = 'Mom said nothing at all, not one single word to him.'; s.beats[1].shots[0].act.mom = [{ on: 0, face: 'stare' }]; s.beats[1].shots = [s.beats[1].shots[0]]; s.beats[1].holds = 1; s.beats[0].shots[1].face.mom = 'stare'; return s }, (r) => r.code !== 0 && /has not changed for/.test(r.out)],
  ['a too-short shot is reported, never dropped', (s) => { s.beats[1].shots[1].on = 'nothing'; s.beats[1].shots.splice(1, 0, { ...s.beats[1].shots[1], on: 'said' }); return s }, (r) => r.code !== 0 && /shots don't fit the voice/.test(r.out) && !r.rewritten],
  ['story.json is never rewritten', (s) => s, (r) => !r.rewritten],
  ['a shot too short to see at the line end is refused', (s) => { s.beats[0].shots[1].on = 'smiled'; return s }, (r) => r.code !== 0 && /shots don't fit the voice/.test(r.out)],
  ['an invented gesture is accepted and checked', (s) => { s.gestures = { proud_chest: { why: 'chest out, proud', torso: [-10, 0, 0], armL: [-20, 20], armR: [-20, 20] } }; s.beats[0].shots[0].act.dad.push({ on: 'fridge', pose: 'proud_chest' }); return s }, (r) => r.code === 0 && /saved to/.test(r.out)],
  ['an invented move past the limits is refused', (s) => { s.sequences = { fly: [{ t: 0, rise: 40 }] }; return s }, (r) => r.code !== 0 && /rise is 0-14/.test(r.out)],
  ['walking to a mark needs no guess', (s) => { s.beats[1].shots[1].move = { dad: { to: 'stove', speed: 'sneak' } }; return s }, (r) => r.code === 0],
  ['a kind parent never gets villain eyes', (s) => { s.cast[1].personality = 'kind'; s.cast[2].personality = 'kind'; return s }, (r) => r.code === 0 && /faces: /.test(r.out) && !/= evil/.test(r.out)],
  ['a villain gets villain eyes', (s) => { s.cast[1].personality = 'villain'; return s }, (r) => r.code === 0 && /dad = (evil|sharp)/.test(r.out)],
  ['an unknown personality is refused', (s) => { s.cast[1].personality = 'banana'; return s }, (r) => r.code !== 0 && /"personality": "banana"/.test(r.out)],
  ['a pinned face is kept (recurring character)', (s) => { s.cast[1].face = 'sleepy'; return s }, (r) => r.code === 0 && /dad = sleepy \(pinned\)/.test(r.out)],
  ['a said action not shown is refused (say it, show it)', (s) => { s.beats[1].line = 'Mom cried and said nothing at all.'; return s }, (r) => r.code !== 0 && /says "cried" but nobody does it/.test(r.out)],
  ['a said action shown another way may be marked unseen', (s) => { s.beats[1].line = 'Mom cried and said nothing at all.'; s.beats[1].unseen = ['cried']; return s }, (r) => r.code === 0],
  ['a told event must be filmed or shown', (s) => { s.beats[0].line = 'Dad looked at the fridge and smiled after the race.'; s.beats[0].holds = 2; return s }, (r) => r.code !== 0 && /says "race" \(an event\)/.test(r.out)],
  ['a named drawable thing must be on screen', (s) => { s.beats[0].line = 'Dad looked at the fridge and the balloon.'; return s }, (r) => r.code !== 0 && /says "balloon" but no shot shows it/.test(r.out)],
  ['an unknown genre is refused', (s) => { s.genre = 'opera'; return s }, (r) => r.code !== 0 && /"genre": "opera"/.test(r.out)],
  ['a horror story holds faces longer than comedy', (s) => { s.genre = 'horror'; s.beats[1].line = 'Mom said nothing at all, not one single word to him.'; s.beats[1].shots[0].act.mom = [{ on: 0, face: 'stare' }]; s.beats[1].shots = [s.beats[1].shots[0]]; s.beats[1].holds = 1; s.beats[1].how = ['hold']; s.beats[0].shots[1].face.mom = 'stare'; return s }, (r) => r.code === 0],
  ['a hold picture type wants one shot', (s) => { s.beats[0].how = ['hold']; return s }, (r) => r.code !== 0 && /"how" says hold/.test(r.out)],
  ['talk must be someone in the shot', (s) => { s.beats[1].shots[0].talk = 'dad'; return s }, (r) => r.code !== 0 && /"talk": "dad" is not in/.test(r.out)],
]
let bad = 0
{ // every engine file loads (a stray // comment once swallowed code on a one-line statement)
  const files = ['plan-scene.mjs', 'render.mjs', 'plan-check.mjs', 'genre.mjs', 'lists.mjs', 'audio/soundtrack.mjs', ...fs.readdirSync(path.join(T, 'lib', 'blocky')).filter((f) => f.endsWith('.js')).map((f) => 'lib/blocky/' + f)]
  const broken = files.filter((f) => spawnSync(process.execPath, ['--check', path.join(T, f)], { encoding: 'utf8' }).status !== 0)
  console.log(`${broken.length ? 'FAIL' : 'PASS'}  every engine file loads${broken.length ? ': ' + broken.join(', ') : ''}`); if (broken.length) bad++ }
for (const [name, edit, ok, strict] of cases) { const r = run(edit(base()), strict !== false); const pass = ok(r); if (!pass) bad++; console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${pass ? '' : `\n      ${r.out.trim().split('\n').slice(-4).join('\n      ')}`}`) }
console.log(bad ? `\n${bad} rule(s) broken` : '\nall directing rules hold'); process.exit(bad ? 1 : 0)
