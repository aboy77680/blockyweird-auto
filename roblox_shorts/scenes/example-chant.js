// EXAMPLE for a chant story (kind "chant"): copy this file, keep its shape, change the story.
// Why it works: loadChant() turns every shouted "Huss!" into one beat; everyone doing the move calls dribble() (or
// beatPose) with the same phase, so the ball lands on each shout; a new camera angle on each shout (d.cut on the chant
// word); one place per proof (street, bus stop, library, school hall) far apart; the crowd joins at the end.
// Its script (11 lines):
//   1. My grandma learned one move. Huss! Huss! Huss!
//   2. Now she does it everywhere.
//   3. At the bus stop. Huss! Huss!
//   4. In the library. Huss! Huss!
//   5. At my parent teacher meeting. Huss! Huss!
//   6. My teacher said, "Ma'am, please stop."
//   7. Grandma said, "Make me."
//   8. So my teacher tried it. Huss!
//   9. Then the principal. Huss!
//   10. Then the whole school. Huss! Huss! Huss!
//   11. Now nobody learns anything. Except Grandma. She found a new move.
import { setThree, T, Classic, someone, cast, world, indoor, grade, renderShot, loadFonts, loadMouth, direct, captions, box, sign, texturize, loadChant, ball, dribble, beatPose } from '../lib/blocky/index.js'
const LX = 300, CX = 380, SX = -3

export default {
  async create({ THREE, scene }) {
    setThree(THREE); await loadFonts()
    const w = world({ kind: 'suburb', theme: 'sunny', seed: 21 }); scene.add(w.root); scene.fog = w.fog
    const S = { mouth: await loadMouth(), mood: w.mood, chant: await loadChant(/^huss/i), balls: {} }
    scene.add(indoor({ kind: 'library', at: [LX, 0, 0], seed: 4 }))
    // the school hall, built by hand: an open floor (room for a crowd), a back wall with a chalkboard and a banner
    const hall = new T.Group(); box(hall, 44, 0.4, 34, '#c9a878', 0, -0.2, 2); box(hall, 44, 16, 0.6, '#f1ead8', 0, 8, -9); for (const sx of [-1, 1]) box(hall, 0.6, 16, 34, '#e9e0c9', sx * 22, 8, 2); box(hall, 44, 0.5, 34, '#f6f1e4', 0, 16.2, 2)
    box(hall, 18, 6.4, 0.3, '#2f5d46', 0, 6.4, -8.6); box(hall, 18.8, 0.4, 0.5, '#8a5a2c', 0, 3, -8.5); box(hall, 44, 1.2, 0.3, '#3b6fb5', 0, 1, -8.6)
    const bn = sign('PARENT TEACHER MEETING', 20, 2.2, '#d8322c', '#ffffff', 120); bn.position.set(0, 12, -8.55); hall.add(bn)
    hall.position.set(CX, 0, 0); texturize(hall); scene.add(hall)
    // a bus stop sign on the pavement
    const stop = new T.Group(); box(stop, 0.3, 9, 0.3, '#8d939c', 0, 4.5, 0); box(stop, 3.2, 2.2, 0.25, '#2f7de8', 0, 8.6, 0); box(stop, 2.4, 0.5, 0.3, '#ffffff', 0, 8.6, 0.02)
    stop.position.set(SX - 3.5, 0, -2); texturize(stop); scene.add(stop)
    const C = (o) => { const c = Classic(o); scene.add(c.root); return c }
    S.gran = C(cast('grandma', { name: 'grandma', seed: 3, wear: ['nerd'] })); S.kid = C(cast('kid', { name: 'kid', seed: 31 }))
    S.teach = C(cast('teacher', { name: 'teacher', seed: 14 })); S.prin = C(cast('bald principal', { name: 'principal', seed: 5 })); S.lib = C(cast('nerd', { name: 'librarian', seed: 44, scale: 1 }))
    S.by1 = someone(71, { name: 'by1' }); S.by2 = someone(72, { name: 'by2' }); scene.add(S.by1.root, S.by2.root)
    S.kids = []; for (let i = 0; i < 12; i++) { const c = someone(100 + i, { name: 'k' + i, scale: 0.78 }); scene.add(c.root); S.kids.push(c) }
    S.cast = [S.gran, S.kid, S.teach, S.prin, S.lib, S.by1, S.by2, ...S.kids]
    for (const c of [S.gran, S.teach, S.prin, ...S.kids]) { const b = ball(c.root.scale.x); scene.add(b); S.balls[c.name] = b }
    return S
  },
  update(env) {
    const { state: S, index: k, globalT: t } = env, d = direct(env, S.cast), { gran, kid, teach, prin, lib, by1, by2, kids } = S
    for (const b of Object.values(S.balls)) b.visible = false
    const ph = S.chant.phase(t), huss = (c, amp) => dribble(c, S.balls[c.name], ph, { amp })
    let place = [SX, 0, 0]
    // grandma, hussing, seen from a new angle on every shout
    const angles = (c, n) => { if (n % 3 === 0) d.shot('medium', c, { side: 12 }); else if (n % 3 === 1) d.shot('low', c, { side: -18 }); else d.shot('wide', c, { side: 24 }) }
    if (k === 0) { // My grandma learned one move. Huss! Huss! Huss!
      const n = d.cut('huss', 'huss', 'huss')
      d.show(gran, SX, 0, 6, 10, n ? 'determined' : 'smile'); if (n) huss(gran); angles(gran, n)
    } else if (k === 1) { // Now she does it everywhere.
      d.show(gran, SX + 1.5, 0, 5, 20, 'determined'); huss(gran); d.show(kid, SX - 4, 0, 7.5, 40, 'worried'); d.shot('wide', gran, { side: -25 })
    } else if (k === 2) { // At the bus stop. Huss! Huss!
      const n = d.cut('huss', 'huss')
      d.show(gran, SX, 0, 0, 0, 'determined'); huss(gran); d.show(by1, SX + 6, 0, 2, -60, 'shock'); d.show(by2, SX + 7.5, 0, -3.5, -50, 'stare')
      if (n === 0) d.cam([SX + 1, 4.2, 15], [SX + 0.5, 3.6, 0], 48); else if (n === 1) d.shot('low', gran, { side: -15 }); else d.shot('face', by1, { side: 25 })
    } else if (k === 3) { // In the library. Huss! Huss!
      place = [LX, 0, 0]; const n = d.cut('huss', 'huss')
      d.show(gran, LX, 0, 2, 0, 'determined'); huss(gran); d.show(lib, LX + 5, 0, 0, -45, n === 2 ? 'mad' : 'shock')
      if (n === 0) d.cam([LX, 4, 14], [LX + 1.5, 3.4, 0], 48); else if (n === 1) d.shot('low', gran, { side: 15 }); else d.shot('face', gran, { side: -12 })
    } else {
      place = [CX, 0, 0]; const tx = CX - 5, gx = CX + 2
      const seats = (on) => kids.forEach((c, i) => { const x = CX - 9 + (i % 4) * 6 + (Math.floor(i / 4) % 2) * 3 - 1.5, z = -6 + Math.floor(i / 4) * 3.2; d.show(c, x, 0, z, 0, on ? 'grin' : i % 3 ? 'oh' : 'stare'); if (on) huss(c, 0.8) })
      if (k === 4) { // At my parent teacher meeting. Huss! Huss!
        const n = d.cut('huss', 'huss')
        d.show(gran, gx, 0, -2, 0, 'determined'); huss(gran); d.show(teach, tx, 0, -3, 40, n ? 'shock' : 'smile'); d.show(kid, gx + 5, 0, -1, -30, 'sweat')
        if (n === 0) d.cam([CX, 4.2, 14], [CX, 3.6, -2], 50); else if (n === 1) d.shot('low', gran, { side: -12 }); else d.shot('face', kid, { side: 8 })
      } else if (k === 5) { // My teacher said, "Ma'am, please stop."
        d.show(teach, tx, 0, -3, 40, 'mad'); d.talk(teach); d.show(gran, gx, 0, -2, -40, 'determined'); huss(gran); d.shot('medium', teach, { side: -15 })
      } else if (k === 6) { // Grandma said, "Make me."
        const n = d.cut('make')
        d.show(gran, gx, 0, -2, -40, 'smirk'); d.talk(gran); huss(gran); d.show(teach, tx, 0, -3, 40, 'mad'); if (n === 0) d.shot('medium', gran, { side: 15 }); else d.shot('face', gran, { side: 8 })
      } else if (k === 7) { // So my teacher tried it. Huss!
        const n = d.cut('huss')
        d.show(teach, tx, 0, -3, 20, n ? 'grin' : 'determined'); huss(teach); d.show(gran, gx, 0, -2, -40, 'smirk'); huss(gran); if (n === 0) d.shot('medium', teach, { side: -10 }); else d.shot('low', teach, { side: 14 })
      } else if (k === 8) { // Then the principal. Huss!
        const n = d.cut('huss')
        d.show(prin, CX - 0.5, 0, 2.5, 0, n ? 'grin' : 'determined'); huss(prin); if (n === 0) d.shot('medium', prin, { side: 10 }); else d.shot('low', prin, { side: -14 })
      } else if (k === 9) { // Then the whole school. Huss! Huss! Huss!
        const n = d.cut('huss', 'huss', 'huss')
        seats(true); d.show(gran, CX, 0, 5, 0, 'grin'); huss(gran); d.show(teach, CX - 6.5, 0, 3.8, 0, 'grin'); huss(teach); d.show(prin, CX + 6.5, 0, 3.8, 0, 'grin'); huss(prin)
        if (n === 0) d.camFree([CX, 10, 24], [CX, 2.6, 0], 52); else if (n === 1) d.camFree([CX - 14, 1.8, 21], [CX, 3.2, 0], 56); else if (n === 2) d.camFree([CX + 13, 9, 23], [CX, 2, 0], 54); else d.camFree([CX, 4.4, 25], [CX, 3, 0], 50)
      } else { // Now nobody learns anything. Except Grandma. She found a new move.
        const n = d.cut('except', 'she')
        if (n === 0) { seats(true); d.show(kid, CX, 0, 7, 0, 'worried'); d.talk(kid); d.shot('medium', kid, { side: 12 }) }
        else { place = [SX, 0, 0]; d.show(gran, SX, 0, 6, 0, n === 1 ? 'smirk' : 'grin'); if (n === 1) huss(gran); else beatPose(gran, ph); if (n === 1) d.shot('medium', gran, { side: -12 }); else d.shot('wide', gran, { side: 15 }) }
      }
    }
    S.mood('day', place); d.done()
  },
  render({ renderer, scene, camera, state }) { renderer.toneMapping = T.NoToneMapping; renderShot(renderer, scene, camera, { dof: state.dof }) },
  overlay(env) { grade(env.ctx, env.W, env.H, { look: env.state.tone ?? 'none' }); captions(env) },
}
