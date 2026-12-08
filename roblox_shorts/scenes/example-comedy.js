// EXAMPLE for family comedy, school drama and your own script: copy this file, keep its shape, change the story.
// Why it works (the playbook): every line is cut on its key words (d.cut) into 2-3 shots, each a different framing;
// the story moves between places (the street, then the living room far away at x 300); each shot shows something
// happening (a poof, a sparkle, someone walking in), not just people standing; faces change on the word that causes it.
// Its script (8 lines):
//   1. My baby sister can turn into anyone she looks at.
//   2. She looked at dad. Poof. Tiny dad.
//   3. She looked at mom, and started yelling about the dishes.
//   4. Then she saw the mailman, and ran off with all the mail.
//   5. Mom panicked and covered her eyes.
//   6. But she peeked at the mirror.
//   7. Now we have two babies.
//   8. Comment who she should copy next.
import { setThree, T, D, cl, Classic, world, indoor, grade, renderShot, loadFonts, loadMouth, direct, captions, box, texturize } from '../lib/blocky/index.js'
const RX = 300, X = 10.5

export default {
  async create({ THREE, scene }) {
    setThree(THREE); await loadFonts()
    const w = world({ kind: 'suburb', theme: 'sunny', seed: 8 }); scene.add(w.root); scene.fog = w.fog
    for (const o of [...w.root.children]) if (o.userData.vehicle && Math.abs(o.position.x - X) < 14 && Math.abs(o.position.z) < 16) w.root.remove(o)   // keep the front path clear for the mailman (no parked van in the shot)
    const S = { mouth: await loadMouth(), mood: w.mood }
    S.room = indoor({ kind: 'living', at: [RX, 0, 0], seed: 11 }); scene.add(S.room)
    // a stand-up mirror: a frame and see-through glass (her "reflection" stands behind it)
    S.mirror = new T.Group(); box(S.mirror, 4.4, 0.4, 0.5, '#8a5a2c', 0, 6.9, 0); box(S.mirror, 4.4, 0.4, 0.5, '#8a5a2c', 0, 0.2, 0); for (const x of [-2, 2]) box(S.mirror, 0.4, 7, 0.5, '#8a5a2c', x, 3.5, 0)
    const glass = new T.Mesh(new T.PlaneGeometry(3.6, 6.3), new T.MeshStandardMaterial({ color: '#d8eeff', metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.28 })); glass.position.set(0, 3.55, 0.01); S.mirror.add(glass)
    S.mirror.position.set(RX + 4.5, 0, -3); texturize(S.mirror); scene.add(S.mirror)
    const C = (o) => { const c = Classic(o); scene.add(c.root); return c }
    const DAD = { top: { kind: 'tee', color: '#2a2d34' }, pants: { kind: 'plain', color: '#3a3f4c' }, hair: { style: 'swept', color: '#3a2620' } }
    const MOM = { top: { kind: 'zip', color: '#f06aa8' }, pants: { kind: 'jeans' }, hair: { style: 'long', color: '#6b3b25' } }
    const MAIL = { top: { kind: 'uniform', color: '#2f5aa8' }, pants: { kind: 'plain', color: '#22305a' }, hair: { style: 'swept', color: '#1f1c20' } }
    const SIS = { top: { kind: 'tee', color: '#ffb3d1' }, pants: { kind: 'shorts', color: '#ff7fb0' }, hair: { style: 'bun', color: '#e8c070' } }
    S.me = C({ name: 'me', top: { kind: 'hoodie', color: '#2f7de8' }, pants: { kind: 'jeans' }, hair: { style: 'messy', color: '#231d1c' }, scale: 0.8, seed: 61 })
    S.dad = C({ name: 'dad', ...DAD, seed: 62 }); S.mom = C({ name: 'mom', ...MOM, seed: 63 }); S.mail = C({ name: 'mailman', ...MAIL, seed: 64 }); S.mail.wear('cap', '#2f5aa8')
    S.sis = C({ name: 'sis', ...SIS, scale: 0.45, seed: 65 }); S.sis.wear('bow', '#ff5fb0')
    S.sis2 = C({ name: 'sis2', ...SIS, scale: 0.45, seed: 66 }); S.sis2.wear('bow', '#ff5fb0')
    S.tDad = C({ name: 'tinydad', ...DAD, scale: 0.45, seed: 67 }); S.tMom = C({ name: 'tinymom', ...MOM, scale: 0.45, seed: 68 }); S.tMail = C({ name: 'tinymail', ...MAIL, scale: 0.45, seed: 69 }); S.tMail.wear('cap', '#2f5aa8')
    S.cast = [S.me, S.dad, S.mom, S.mail, S.sis, S.sis2, S.tDad, S.tMom, S.tMail]
    return S
  },
  update(env) {
    const { state: S, index: k, raw } = env, d = direct(env, S.cast), { me, dad, mom, mail, sis, sis2, tDad, tMom, tMail } = S
    let place = [RX, 0, 0]; S.mirror.visible = k >= 5 && k <= 6
    const at = (x, z) => [RX + x, 0, z]
    const poofOn = (c, word) => { const p = c.root.position; d.burst('poof', word, [p.x, p.y + 1.2, p.z], { size: 1.5 }) }
    if (k === 0) { // My baby sister can turn into anyone she looks at.
      const n = d.cut('sister', 'anyone')
      if (n === 0) { d.show(me, ...at(-1, 2), 0, 'grin'); d.talk(me); d.shot('medium', me) }
      else { d.show(sis, ...at(0.5, 1), 0, n === 1 ? 'shine' : 'grin'); if (n === 2) { const p = sis.root.position; d.burst('sparkle', 'anyone', [p.x, 2.2, p.z], { size: 1, spread: 1.2 }) } d.cam([RX + 0.5, 1.6, 7.5], [RX + 0.5, 1.5, 1], 46) }
    } else if (k === 1) { // She looked at dad. Poof. Tiny dad.
      const n = d.cut('dad', 'poof', 'tiny')
      if (n === 0) { d.show(sis, ...at(0.5, 1), 180, 'stare'); d.show(dad, ...at(0.5, -3.5), 0, 'neutral'); d.cam([RX + 3, 1.2, 5], [RX + 0.5, 3.5, -2], 52) }   // looking up at dad over her head
      else if (n === 1) { d.show(dad, ...at(0.5, -3.5), 0, 'oh'); d.shot('medium', dad) }
      else { d.show(tDad, ...at(0.5, 1), 0, n === 2 ? 'smirk' : 'cool'); poofOn(tDad, 'poof')
        if (n === 2) d.cam([RX + 0.5, 1.6, 7.5], [RX + 0.5, 1.5, 1], 46)
        else { d.show(dad, ...at(-2.2, -1.5), 30, 'shock'); d.cam([RX - 0.3, 2.2, 10], [RX - 0.5, 2.6, -0.5], 52) } }
    } else if (k === 2) { // She looked at mom, and started yelling about the dishes.
      const n = d.cut('mom', 'and', 'yelling')
      if (n <= 1) { d.show(mom, ...at(-1, -2), 20, n ? 'oh' : 'smile'); d.shot('medium', mom) }
      else { d.show(tMom, ...at(0.5, 1), 0, n === 2 ? 'shout' : 'mad'); poofOn(tMom, 'and'); d.talk(tMom)
        if (n === 2) d.cam([RX + 0.5, 1.6, 7], [RX + 0.5, 1.5, 1], 46)
        else { d.show(mom, ...at(-2.4, -1), 30, 'shock'); d.cam([RX - 0.6, 2.2, 10], [RX - 0.8, 2.6, -0.2], 52) } }
    } else if (k === 3) { // outside: Then she saw the mailman, and ran off with all the mail.
      place = [X, 0, 0]; const n = d.cut('mailman', 'and', 'ran')
      if (n <= 1) { d.show(mail, X + 1.5, 0, -1, -15, n ? 'smile' : 'neutral'); d.emote(mail, 'wave', 'mailman'); d.shot('medium', mail) }
      else if (n === 2) { d.show(tMail, X, 0, 2, 0, 'grin'); poofOn(tMail, 'and'); d.cam([X, 1.6, 8.5], [X, 1.5, 2], 46) }
      else { const u = d.u; d.walk(tMail, X - 1, 0, 1, 90, 'grin', 5.4); const p = tMail.root.position; d.burst('confetti', 'ran', [p.x - 0.6, 1.4, p.z], { color: '#ffffff', size: 2.2, n: 18 })
        d.show(mail, X - 2.5, 0, -2, 60, 'shock'); d.cam([X + 1.5, 2.6, 13], [X + 1.5, 2, 0], 50) }
    } else if (k === 4) { // Mom panicked and covered her eyes.
      const n = d.cut('panicked', 'covered')
      if (n <= 1) { d.show(mom, ...at(0, -1), 0, 'scream'); d.shot('face', mom) }
      else { d.show(sis, ...at(0.4, 1.4), 0, 'blank'); d.show(mom, ...at(0.4, -0.4), 0, 'worried'); mom.pose({ armL: [62, 0], armR: [62, 0], head: [22, 0, 0] }); mom.allow = ['mom: armL in sis', 'mom: armR in sis', 'sis: head in mom']
        d.cam([RX + 0.6, 2.4, 8], [RX + 0.5, 2.2, 0.5], 48) }
    } else if (k === 5) { // But she peeked at the mirror.
      const n = d.cut('mirror')
      if (n === 0) { d.show(sis, ...at(4.5, 0.4), 140, 'smirk'); d.shot('face', sis, { side: 10 }) }
      else { d.show(sis, ...at(4.5, 0.4), 180, 'stare'); d.show(sis2, ...at(4.5, -6.4), 0, 'stare'); d.camFree([RX + 10, 5.4, 7], [RX + 4.5, 3, -3], 50); d.allowEmpty() }
    } else if (k === 6) { // Now we have two babies.
      const n = d.cut('two')
      if (n === 0) { d.show(me, ...at(-1, 2), 0, 'shock'); d.shot('face', me) }
      else { d.show(sis, ...at(-0.6, 1), 10, 'grin'); d.show(sis2, ...at(1.6, 1), -10, 'grin'); poofOn(sis2, 'two'); d.cam([RX + 0.5, 1.7, 8], [RX + 0.5, 1.5, 1], 46) }
    } else { // Comment who she should copy next.
      const n = d.cut('copy')
      if (n === 0) { d.show(me, ...at(-1, 2), 0, 'grin'); d.talk(me); d.shot('medium', me) }
      else { d.show(sis, ...at(-0.6, 1), 10, 'smirk'); d.show(sis2, ...at(1.6, 1), -10, 'cool'); d.cam([RX + 0.5, 1.7, 7.5], [RX + 0.5, 1.5, 1], 46) }
    }
    S.mood('day', place); d.done()
  },
  render({ renderer, scene, camera, state }) { renderer.toneMapping = T.NoToneMapping; renderShot(renderer, scene, camera, { dof: state.dof }) },
  overlay(env) { grade(env.ctx, env.W, env.H, { look: env.state.tone ?? 'none' }); captions(env) },
}
