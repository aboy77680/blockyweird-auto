// Free 3D models from Shuriken Studio (shuriken.studio): 54 themed kits, ~1,300 low-poly models made for Roblox-style
// games (towns, houses, school, hospital, police & fire, shops, farm, Japanese town, pirate cove, Christmas, Halloween,
// sci-fi, dinosaur park...). Only what the story needs is downloaded, straight from Shuriken's site onto this computer,
// into ./models/ (the scene loads them with loadModels() and model() from lib/blocky, like Polyfork's).
//   node sk.mjs kits [words]            the kits (shuriken.json is the list of names and links that comes with the skill)
//   node sk.mjs kit <kit>               every model in one kit (models from one kit share colours and scale)
//   node sk.mjs search <words>          models whose names match (red brick school, fire truck, christmas tree...)
//   node sk.mjs get <name> [<name>...]  download them into ./models/ as sk-<name>.glb and note them in models/index.json
// Licence (Shuriken Studio free model license, https://shuriken.studio/legal/models): free to use in your own videos,
// commercial or not, no credit needed. Never share or upload the model files themselves (alone or as a pack): they stay
// in this project. Sizes are in studs already (a school bus is ~40 long).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.dirname(fileURLToPath(import.meta.url)), DIR = path.join(ROOT, 'models'), SITE = 'https://shuriken.studio'
const UA = { 'user-agent': 'roblox-shorts-skill/3.5 (video toolkit; fetches only what a story needs)' }
const CAT = JSON.parse(fs.readFileSync(path.join(ROOT, 'shuriken.json'), 'utf8'))
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
const CLASS = { buildings: 'building', vehicles: 'vehicle', characters: 'character', animals: 'animal', nature: 'prop' }
const words = process.argv.slice(3), cmd = process.argv[2]
const all = () => Object.entries(CAT.kits).flatMap(([kit, k]) => Object.entries(k.models).map(([name, cat]) => ({ name, cat, kit })))
const index = () => (fs.existsSync(path.join(DIR, 'index.json')) ? JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8').replace(/^﻿/, '')) : {})
async function get(url, as = 'text') {
  for (let i = 0; i < 5; i++) {
    try { const r = await fetch(url, { headers: UA }); if (r.status === 429 || r.status >= 500) throw new Error('busy'); if (!r.ok) throw new Error(`${r.status} for ${url}`); return as === 'text' ? r.text() : Buffer.from(await r.arrayBuffer()) }
    catch (e) { if (i === 4 || /^\d{3} for/.test(e.message) && !/^5/.test(e.message)) throw e; await sleep(1500 * 2 ** i) }
  }
}

if (cmd === 'kits') {
  const w = words.map((x) => x.toLowerCase())
  for (const [id, k] of Object.entries(CAT.kits)) if (!w.length || w.some((x) => (id + ' ' + k.title).toLowerCase().includes(x))) console.log(`${id.padEnd(26)} ${k.title} · ${Object.keys(k.models).length} models`)
} else if (cmd === 'kit') {
  const k = CAT.kits[words[0]]; if (!k) { console.log(`no kit "${words[0]}": node sk.mjs kits`); process.exit(1) }
  for (const [name, cat] of Object.entries(k.models)) console.log(`${name.padEnd(40)} ${cat}`)
} else if (cmd === 'search') {
  const w = words.map((x) => x.toLowerCase()), hits = all().map((m) => ({ ...m, s: w.filter((x) => m.name.includes(x)).length + (w.some((x) => m.kit.includes(x)) ? 0.5 : 0) })).filter((m) => m.s > 0).sort((a, b) => b.s - a.s).slice(0, 20)
  if (!hits.length) console.log(`nothing named like "${words.join(' ')}"; try other words, or: node sk.mjs kits`)
  for (const m of hits) console.log(`${m.name.padEnd(40)} ${m.cat.padEnd(10)} kit ${m.kit}`)
} else if (cmd === 'get') {
  fs.mkdirSync(DIR, { recursive: true }); const idx = index(), cat = Object.fromEntries(all().map((m) => [m.name, m]))
  for (const raw of words) {
    const name = raw.replace(/^sk-/, ''), m = cat[name]; if (!m) { console.log(`unknown "${name}": node sk.mjs search <words>`); continue }
    const id = 'sk-' + name, f = path.join(DIR, id + '.glb')
    if (!fs.existsSync(f)) { const page = await get(`${SITE}/models/${m.cat}/${name}`), url = (page.match(/https:\/\/media\.shuriken\.studio\/[^"'\\\s]+\.glb/) ?? [])[0]
      if (!url) { console.log(`could not find the download for ${name} (the site may have changed)`); continue }
      fs.writeFileSync(f, await get(url, 'buf')); await sleep(600) }
    idx[id] = { title: name.replace(/-/g, ' '), class: CLASS[m.cat] ?? 'prop', kit: 'shuriken:' + m.kit, units: 'studs', source: 'shuriken.studio', rigged: {}, night: null }
    console.log(`got ${id} · ${m.cat} · kit ${m.kit}`)
  }
  fs.writeFileSync(path.join(DIR, 'index.json'), JSON.stringify(idx, null, 1))
} else console.log('node sk.mjs kits [words] | kit <kit> | search <words> | get <name> [<name>...]')
