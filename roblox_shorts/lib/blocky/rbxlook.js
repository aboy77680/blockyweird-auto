// A classic Roblox outfit record (Avatar RBX's format: body parts, colours, hair, face + Shirt / Pants template images)
// turned into Classic() options, 1:1: the template on the same faces Roblox uses, the body package mapped to our shapes,
// their skin colour kept. dir: a folder the page can read holding outfit.json and the images (shirt.png, pants.png).
import { loadTemplate } from './classic.js'
const SHAPE = { classic: 'normal', robloxian: 'r15', man: 'man', woman: 'woman', boy: 'boy', girl: 'girl' }
const HAIR = { none: { style: 'none' }, brown: { style: 'swept', color: '#5b3a26' }, blonde: { style: 'swept', color: '#e9d18a' }, bigbrown: { style: 'fluffy', color: '#5b3a26' }, bun: { style: 'bun', color: '#3a2620' }, anime: { style: 'spiky', color: '#e9d18a' }, bedhead: { style: 'messy', color: '#5b3a26' }, pal: { style: 'swept', color: '#3a2620' } }
const FACE = { smile: 'smile', woman: 'lash', man: 'smile', stare: 'stare', oh: 'oh' }
export async function rbxLook(dir, name) {
  const rec = await fetch(dir + '/outfit.json').then((r) => r.json()), b = rec.body ?? {}, f = rec.files ?? {}
  const kv = (a) => { const o = {}; for (let i = 0; i + 1 < (a ?? []).length; i += 2) o[a[i]] = a[i + 1]; return o }
  const parts = kv(b.parts), colors = kv(b.colors), used = new Set(Object.values(parts))
  const body = used.has('robloxian') && (used.has('woman') || used.has('girl')) ? 'r15woman' : SHAPE[parts.torso] ?? 'normal'
  const hair = { ...(HAIR[b.hair] ?? HAIR.none), ...(b.hairColor ? { color: b.hairColor } : {}) }
  const shirt = f.shirt ? await loadTemplate(dir + '/' + f.shirt).catch(() => null) : null, pants = f.pants ? await loadTemplate(dir + '/' + f.pants).catch(() => null) : null
  return { name: name ?? 'rbx' + rec.id, skin: colors.head ?? '#EABE99', skinKeep: true, body, hair, face: FACE[b.face] ?? 'smile', template: { shirt, pants }, title: rec.name }
}
