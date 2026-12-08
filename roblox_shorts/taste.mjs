// A taste: everything about HOW a video looks and moves, learned from videos the person likes, saved once and used in
// every story ("taste": "<name>" in story.json). The engine's rules stay (no walls in shot, no cut heads, the checks);
// the taste only moves the engine's own settings inside safe ranges. 1 (or the default) is the engine's own taste.
//   node taste.mjs learn <name> <video.mp4 | link> [more...]   measure the videos, write a frame sheet, save the measured part
//   node taste.mjs show <name> | list | check <file.json>
//   node taste.mjs save <name> <taste.json>                    save (or replace) after you filled in what you saw
// Measured by learn: pace (seconds per shot), look (brightness, saturation, contrast, warmth), sound (loudness).
// Filled in by the agent from the frame sheet (taste/<name>/sheet.jpg): shots mix, camera, acting, life, theme, cast, captions.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawnSync } from 'node:child_process'

export const TASTE_DIR = path.join(os.homedir(), '.config', 'roblox-shorts', 'tastes')
const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))

/** Every setting a taste can hold: [min, max] for numbers, a list for choices. */
export const RANGES = {
  pace: { shot: [0.5, 3], gap: [0.35, 1.2], hold: [0.8, 4], speed: [0.85, 1.6] },
  shots: { wide: [0, 1], medium: [0, 1], face: [0, 1], low: [0, 1], top: [0, 1], ots: [0, 1], two: [0, 1] },
  camera: { lens: [0.8, 1.25], shake: [0, 1], push: [0, 1], low: [0, 1] },
  look: { time: ['morning', 'noon', 'golden'], saturation: [0.6, 1.4], contrast: [0.85, 1.3], warmth: [-1, 1], brightness: [0.8, 1.2], bloom: [0, 2.2], ambient: [0, 2], bounce: [0, 2], sun: [0.5, 1.6], blur: [0, 2.5] },
  life: { people: [0, 16], cars: [0, 8] },
  acting: { energy: [0.5, 1.6], idle: [0, 2], often: [0, 2] },
  sound: { sfx: [-12, 6], music: [0, 0.5] },
}
const TOP = ['theme', 'moves', 'palette', 'tops', 'caption', 'notes', 'source', 'from', 'script', 'rooms', 'staging']   // script: how their scripts are written (shape, hook, rhythm, ending), for the agent writing the next one
const THEMES = ['sunny', 'pastel', 'autumn', 'snow', 'night']
const MOVES = ['wave', 'point', 'cheer', 'laugh', 'dance', 'dance2', 'shrug', 'facepalm', 'clap', 'nod', 'no', 'think', 'cry', 'stomp', 'flex', 'bow', 'scratch', 'salute', 'jacks', 'look', 'knock', 'yell', 'argue', 'carry', 'holdup', 'lift', 'recoil', 'peek', 'jump', 'push', 'swing', 'give', 'take', 'hug', 'highfive']

/** The problems with a taste (empty = good). */
export function checkTaste(t, { extraMoves = [] } = {}) {
  const bad = []
  for (const [k, v] of Object.entries(t ?? {})) {
    if (TOP.includes(k)) continue
    const R = RANGES[k]; if (!R) { bad.push(`"${k}" is not part of a taste. Parts: ${[...Object.keys(RANGES), ...TOP].join(', ')}`); continue }
    if (typeof v !== 'object' || Array.isArray(v)) { bad.push(`"${k}" is an object: { ${Object.keys(R).join(', ')} }`); continue }
    for (const [s, x] of Object.entries(v)) { const r = R[s]; if (!r) { bad.push(`${k}.${s} is not a setting. ${k}: ${Object.keys(R).join(', ')}`); continue }
      if (typeof r[0] === 'string') { if (!r.includes(x)) bad.push(`${k}.${s} "${x}": use ${r.join(', ')}`) }
      else if (!(typeof x === 'number' && x >= r[0] && x <= r[1])) bad.push(`${k}.${s} = ${x}: keep it between ${r[0]} and ${r[1]}`) } }
  if (t?.staging && !['standing', 'seated'].includes(t.staging)) bad.push(`staging "${t.staging}": standing (the engine's) or seated (students at their desks in rooms with seats)`)
  if (t?.theme && !THEMES.includes(t.theme)) bad.push(`theme "${t.theme}": use ${THEMES.join(', ')}`)
  for (const m of [].concat(t?.moves ?? [])) if (![...MOVES, ...extraMoves].includes(m)) bad.push(`moves: "${m}" is not a move (${MOVES.join(', ')}, or one the story defines in "moves")`)
  for (const [rk, rv] of Object.entries(t?.rooms ?? {})) for (const [k, v] of Object.entries(rv ?? {})) { if (k === 'floorType') { if (!['planks', 'tiles', 'carpet', 'checker', 'rubber'].includes(v)) bad.push(`rooms.${rk}.floorType "${v}": planks, tiles, carpet, checker or rubber`) } else if (k === 'signs') { if (!Array.isArray(v) || v.some((x) => String(x).length > 30)) bad.push(`rooms.${rk}.signs: a list of short sign texts ("READ | EVERY DAY")`) } else if (k === 'desks') { for (const [dk, dv] of Object.entries(v ?? {})) if (!['top', 'legs', 'chair'].includes(dk) || !/^#[0-9a-f]{6}$/i.test(dv)) bad.push(`rooms.${rk}.desks.${dk}: top, legs, chair colours`) } else if (!['wall', 'floor'].includes(k)) bad.push(`rooms.${rk}.${k}: use wall, floor, floorType, signs, desks`); else if (!/^#[0-9a-f]{6}$/i.test(v)) bad.push(`rooms.${rk}.${k} "${v}" is not a colour`) }
  for (const c of [].concat(t?.palette ?? [])) if (!/^#[0-9a-f]{6}$/i.test(c)) bad.push(`palette: "${c}" is not a colour like "#2f7de8"`)
  return bad
}

/** A saved taste by name (a "from" inside it is merged under it), or null. */
export function loadTaste(name, seen = new Set()) {
  const f = path.join(TASTE_DIR, `${name}.json`); if (!fs.existsSync(f) || seen.has(name)) return null; seen.add(name)
  const t = JSON.parse(fs.readFileSync(f, 'utf8')); return t.from ? mergeTaste(loadTaste(t.from, seen) ?? {}, t) : t
}
export function mergeTaste(a, b) { const out = { ...a }; for (const [k, v] of Object.entries(b ?? {})) out[k] = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' ? { ...a[k], ...v } : v; return out }
/** story.json "taste": a saved name, or an object (with an optional "from": "<saved name>" under it). */
export function resolveTaste(st) { if (!st) return {}; if (typeof st === 'string') return loadTaste(st); return st.from ? mergeTaste(loadTaste(st.from) ?? {}, st) : st }

// ---- learning from videos: what can be measured is measured; the rest the agent fills in from the sheet
const FF = (() => { const local = path.join(ROOT, 'tools', 'bin', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'); return fs.existsSync(local) ? local : 'ffmpeg' })()
function measure(file) {
  const dur = Number((spawnSync(FF.replace(/ffmpeg(\.exe)?$/, 'ffprobe$1'), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout || '0').trim()) || 0
  const sc = spawnSync(FF, ['-hide_banner', '-i', file, '-vf', "scale=270:-1,select='gt(scene,0.32)',showinfo", '-an', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 }).stderr ?? ''
  const cuts = [...sc.matchAll(/pts_time:([\d.]+)/g)].map((m) => +m[1])
  const st = spawnSync(FF, ['-hide_banner', '-i', file, '-vf', 'fps=2,scale=270:-1,signalstats,metadata=print', '-an', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 }).stderr ?? ''
  const avg = (key) => { const v = [...st.matchAll(new RegExp(`lavfi\\.signalstats\\.${key}=([\\d.]+)`, 'g'))].map((m) => +m[1]); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null }
  const Y = avg('YAVG'), SAT = avg('SATAVG'), YL = avg('YLOW'), YH = avg('YHIGH'), U = avg('UAVG'), V = avg('VAVG')
  const ld = spawnSync(FF, ['-hide_banner', '-i', file, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 }).stderr ?? '', lufs = +((ld.match(/I:\s+(-?[\d.]+) LUFS/g) ?? []).pop()?.match(/-?[\d.]+/)?.[0] ?? NaN)
  return { file, dur, cuts, Y, SAT, YL, YH, U, V, lufs }
}
const r2 = (x) => Math.round(x * 100) / 100, clamp = (x, [a, b]) => Math.min(b, Math.max(a, x))
function fromMeasures(ms) {
  const shots = ms.reduce((a, m) => a + m.cuts.length + 1, 0), dur = ms.reduce((a, m) => a + m.dur, 0), mean = (k) => { const v = ms.map((m) => m[k]).filter((x) => x != null && !Number.isNaN(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null }
  const Y = mean('Y'), SAT = mean('SAT'), YL = mean('YL'), YH = mean('YH'), U = mean('U'), V = mean('V'), L = mean('lufs')
  // our engine's own picture (the town-tour video, measured 2026-11-23): Y 112, SAT 20.6, spread (YHIGH - YLOW) 116, V - U -6.8: the taste is the ratio
  const look = {}
  if (Y != null) look.brightness = r2(clamp(Y / 112, RANGES.look.brightness))
  if (SAT != null) look.saturation = r2(clamp(1 + (SAT / 20.6 - 1) * 0.5, RANGES.look.saturation))
  if (YL != null && YH != null) look.contrast = r2(clamp((YH - YL) / 116, RANGES.look.contrast))
  if (U != null && V != null) look.warmth = r2(clamp(((V - U) + 6.8) / 14, RANGES.look.warmth))
  return { pace: { shot: r2(clamp(dur / Math.max(1, shots), RANGES.pace.shot)) }, look, sound: L != null && !Number.isNaN(L) ? { sfx: r2(clamp((L + 14) * 0.5, RANGES.sound.sfx)) } : undefined,
    source: { videos: ms.map((m) => path.basename(m.file)), seconds: r2(dur), cuts: shots - ms.length, measured: { Y: Y && r2(Y), SAT: SAT && r2(SAT), spread: YL != null && YH != null ? r2(YH - YL) : null, lufs: L && r2(L) } } }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
if (isMain) {
  const [cmd, name, ...rest] = process.argv.slice(2)
  const ok = (n) => /^[a-z0-9-]+$/i.test(n ?? '') || (console.error('name: letters, numbers and dashes only'), process.exit(1))
  if (cmd === 'learn' && name && rest.length) { ok(name)
    const work = path.join(ROOT, 'taste', name); fs.mkdirSync(work, { recursive: true }); const files = []
    for (const src of rest) { if (/^https?:\/\//.test(src)) { const out = path.join(work, `ref-${files.length + 1}.%(ext)s`); const r = spawnSync('yt-dlp', ['-f', 'mp4/best', '-o', out, src], { stdio: 'inherit' }); if (r.status !== 0) { console.error(`could not download ${src} (download it yourself and pass the file)`); process.exit(1) } files.push(fs.readdirSync(work).map((f) => path.join(work, f)).find((f) => f.includes(`ref-${files.length + 1}.`))) } else if (fs.existsSync(src)) files.push(path.resolve(src)); else { console.error(`no file ${src}`); process.exit(1) } }
    const ms = files.map(measure), t = fromMeasures(ms)
    spawnSync(FF, ['-v', 'error', '-y', '-i', files[0], '-vf', `fps=${Math.max(0.5, Math.min(2, 24 / Math.max(1, ms[0].dur)))},scale=240:-1,tile=6x4:padding=4`, '-frames:v', '1', path.join(work, 'sheet.jpg')])
    fs.writeFileSync(path.join(work, 'cuts.json'), JSON.stringify(ms.map((m) => ({ file: path.basename(m.file), dur: r2(m.dur), cuts: m.cuts.map(r2) })), null, 1))
    fs.mkdirSync(TASTE_DIR, { recursive: true }); fs.writeFileSync(path.join(TASTE_DIR, `${name}.json`), JSON.stringify(t, null, 1)); fs.writeFileSync(path.join(work, 'taste.json'), JSON.stringify(t, null, 1))
    console.log(`measured ${files.length} video(s), ${t.source.seconds} s, ${t.source.cuts} cuts: saved the measured part of "${name}".\n${JSON.stringify(t, null, 1)}\n\nNow look at taste/${name}/sheet.jpg (and the reference itself) and fill in what measuring can't see, in taste/${name}/taste.json:\n  shots { wide, medium, face, low, top, ots, two } (share of each, adds to about 1), camera { lens, shake, push }, acting { energy, idle }, moves [the gestures they use],\n  life { people, cars } (background people and cars per place), theme, palette [their clothing colours], tops [their top kinds], look.time, caption { style, words, keyColors, y }.\nThen: node taste.mjs save ${name} taste/${name}/taste.json, and put "taste": "${name}" in story.json.`)
  } else if (cmd === 'save' && name && rest[0]) { ok(name); const t = JSON.parse(fs.readFileSync(rest[0], 'utf8')), bad = checkTaste(t); if (bad.length) { console.error('Fix these, then save again:\n  ' + bad.join('\n  ')); process.exit(1) } fs.mkdirSync(TASTE_DIR, { recursive: true }); fs.writeFileSync(path.join(TASTE_DIR, `${name}.json`), JSON.stringify(t, null, 1)); console.log(`saved taste "${name}". Use it: "taste": "${name}" in story.json (or { "from": "${name}", ...changes } to change one thing for one video).`) }
  else if (cmd === 'check' && name) { const bad = checkTaste(JSON.parse(fs.readFileSync(name, 'utf8'))); console.log(bad.length ? bad.join('\n') : 'good'); process.exit(bad.length ? 1 : 0) }
  else if (cmd === 'show' && name) { const t = loadTaste(name); console.log(t ? JSON.stringify(t, null, 1) : `no taste "${name}"`) }
  else if (cmd === 'list') { const all = fs.existsSync(TASTE_DIR) ? fs.readdirSync(TASTE_DIR).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)) : []; console.log(all.length ? all.join('\n') : 'no saved tastes yet') }
  else { console.log('node taste.mjs learn <name> <video|link>... | save <name> <taste.json> | show <name> | list | check <taste.json>'); process.exit(cmd ? 1 : 0) }
}
