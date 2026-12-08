// The hair lineup (v3.8): every Roblox hair in hair/index.json on a plain bald character, in a grid, each labelled with
// its number and name, so the hair tags (hair/index.json "tags") can be checked by eye. Run from a workspace whose story
// lines all say "scene": "hairs" (node render.mjs stills 1).
import { setThree, T, Classic, renderShot, loadFonts, world } from '../lib/blocky/index.js'
import { cast } from '../lib/blocky/cast.js'
import { loadHairs, attachHair } from '../lib/blocky/rbxhair.js'

export default {
  async create({ THREE, scene, camera }) {
    setThree(THREE)
    await loadFonts()
    const idx = await (await fetch('/hair/index.json')).json(), ids = Object.keys(idx)
    await loadHairs(ids)
    const w = world({ kind: 'park', theme: 'sunny', seed: 3 }); scene.add(w.root); scene.fog = null; w.clear?.(0, 0, 80)
    const people = []
    ids.forEach((id, i) => { const c = Classic(cast('kid', { name: 'h' + i, seed: 40 + i, hair: { style: 'none' } })); const k = i % 6, col = k % 3, row = Math.floor(k / 3)
      c.root.position.set((col - 1) * 4.2, 0, -row * 6); c.root.rotation.y = 0.35; scene.add(c.root); attachHair(c, id); people.push({ c, id, name: idx[id].name, n: i + 1, page: Math.floor(i / 6) }) })
    // measure (v3.8): does this hair cover the face? From straight in front, rays to the eye line and the mouth: a ray that
    // meets the hair before the face counts. Printed as HAIRFACE <id> <share of rays blocked> for hair/index.json "coversFace".
    for (const p of people) { const c = p.c, r0 = c.root.rotation.y; c.root.rotation.y = 0; c.root.updateMatrixWorld(true)
      const hb = new T.Box3().setFromObject(c.parts.head), hc = hb.getCenter(new T.Vector3()), hs = hb.getSize(new T.Vector3()), hairM = []
      c.root.traverse((o) => { if (o.userData.rbxHair !== undefined) o.traverse((m) => { if (m.isMesh) hairM.push(m) }) })
      const rc = new T.Raycaster(); let hit = 0, n = 0
      for (const fx of [-0.3, -0.15, 0, 0.15, 0.3]) for (const fy of [0.12, 0.02, -0.18]) { const tgt = new T.Vector3(hc.x + fx * hs.x, hc.y + fy * hs.y, hb.max.z), from = tgt.clone().add(new T.Vector3(0, 0, 6)); rc.set(from, new T.Vector3(0, 0, -1)); rc.far = 6.2; n++; if (rc.intersectObjects(hairM, true).length) hit++ }
      console.error('HAIRFACE', p.id, (hit / n).toFixed(2), hairM.length)
      // a hair that covers the face: the smallest lift (up, then back on the head) that clears it, for hair/index.json "nudge"
      if (hit / n >= 0.15) { const g = c.parts.rbxHair?.children[0], base = g?.position.clone(), share = () => { c.root.updateMatrixWorld(true); let h2 = 0; for (const fx of [-0.3, -0.15, 0, 0.15, 0.3]) for (const fy of [0.12, 0.02, -0.18]) { const tgt = new T.Vector3(hc.x + fx * hs.x, hc.y + fy * hs.y, hb.max.z); rc.set(tgt.clone().add(new T.Vector3(0, 0, 6)), new T.Vector3(0, 0, -1)); rc.far = 6.2; if (rc.intersectObjects(hairM, true).length) h2++ } return h2 / n }
        let best = null; if (g) for (let k = 1; k <= 12 && !best; k++) for (let dy = 0; dy <= k; dy++) { const dz = k - dy; if (dy > 7 || dz > 7) continue; g.position.set(base.x, base.y + dy * 0.04, base.z + dz * 0.04); const f = share(); if (f < 0.1) { best = [0, +(dy * 0.04).toFixed(2), +(dz * 0.04).toFixed(2), f]; break } }
        if (g) g.position.copy(base); console.error('HAIRFIT', p.id, best ? best.slice(0, 3).join(',') : 'none', best ? best[3].toFixed(2) : '-') }
      c.root.rotation.y = r0 }
    return { people }
  },
  update(env) {
    const { camera, state: S } = env
    const page = Math.floor((env.globalT ?? 0) / 2)   // a page of 6 every 2 seconds
    for (const p of S.people) { p.c.root.visible = p.page === page; p.c.setFace?.('neutral') }
    camera.fov = 32; camera.position.set(0, 11, 30); camera.lookAt(0, 4.6, -3); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true)
  },
  render({ renderer, scene, camera }) { renderShot(renderer, scene, camera, {}) },
  overlay(env) { const { ctx, W, H, state, camera } = env; ctx.save(); ctx.textAlign = 'center'; ctx.font = `800 ${Math.round(W * 0.022)}px Montserrat`
    for (const p of state.people) { if (!p.c.root.visible) continue; const v = p.c.parts.head.getWorldPosition(new T.Vector3()); v.y += 2.6; v.project(camera); const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H
      ctx.lineWidth = W * 0.006; ctx.strokeStyle = '#000'; ctx.fillStyle = '#fff'; const t = `${p.n}`; ctx.font = `800 ${Math.round(W * 0.05)}px Montserrat`; ctx.strokeText(t, x, y); ctx.fillText(t, x, y) }
    ctx.restore() },
}
