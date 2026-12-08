// The engine: reads story.json (+ voice/timing.json), loads one style + one scene per beat,
// and draws any moment `t` on demand. render.mjs calls window.frame(t) for every frame.
//
// Open http://localhost:PORT/?play (node render.mjs preview) to watch it live with sound.

import * as util from './lib/util.js'
import { shapes, drawCharacter, basicPainter } from './lib/kit2d.js'
import { makeCharacter } from './lib/kit3d.js'

const SIZES = { vertical: [1080, 1920], wide: [1920, 1080], square: [1080, 1080] }

async function json(url) {
  const r = await fetch(url, { cache: 'no-store' })
  return r.ok ? r.json() : null
}

function chunkWords(words, max = 3) {
  const out = []
  let cur = []
  for (const w of words) {
    cur.push(w)
    if (cur.length >= max || /[.,!?;:]$/.test(w.word)) { out.push(cur); cur = [] }
  }
  if (cur.length) out.push(cur)
  return out
}

function drawCaptions(ctx, b, raw, W, H, story) {
  const chunks = b.chunks
  const i = chunks.findIndex((c, k) => raw >= c[0].start && (k === chunks.length - 1 || raw < chunks[k + 1][0].start))
  if (i < 0) return
  const chunk = chunks[i]
  const size = Math.round((W < H ? W : H) * (story.captionSize ?? 0.075))
  ctx.save()
  ctx.font = `900 ${size}px 'Arial Black', 'Helvetica Neue', Arial, sans-serif`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.lineJoin = 'round'
  // In this town: optional caption case, key words (story.captionKeys + beat.keys) in ALL CAPS and their own colour,
  // no active-word colour (captionActive: false), a thinner edge (captionStroke) and a soft shadow (captionShadow).
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9']/g, '')
  const keys = new Set([...(story.captionKeys ?? []), ...(b.keys ?? [])].map(norm))
  const isKey = chunk.map((w) => keys.has(norm(w.word)))
  const cased = (t) => story.captionCase === 'upper' ? t.toUpperCase() : story.captionCase === 'lower' ? t.toLowerCase() : t
  const punct = (t) => story.captionPunct === false ? t.replace(/[.,;:"\u201c\u201d]/g, '') : t
  const text = chunk.map((w, k) => punct(isKey[k] ? w.word.toUpperCase() : cased(w.word)))
  const space = ctx.measureText(' ').width
  const widths = text.map((t) => ctx.measureText(t).width)
  const total = widths.reduce((a, b2) => a + b2, 0) + space * (text.length - 1)
  let x = (W - total) / 2
  const y = H * (story.captionY ?? (W < H ? 0.74 : 0.86))
  chunk.forEach((w, k) => {
    const next = chunk[k + 1]
    const active = raw >= w.start && raw < (next ? next.start : w.end + 0.25)
    const sh = story.captionShadow ?? 0
    if (sh) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = size * sh; ctx.shadowOffsetY = size * sh * 0.4; ctx.fillStyle = '#000'; ctx.fillText(text[k], x, y); ctx.restore() }
    ctx.lineWidth = size * (story.captionStroke ?? 0.2)
    ctx.strokeStyle = '#000'
    if (ctx.lineWidth > 0) ctx.strokeText(text[k], x, y)
    ctx.fillStyle = isKey[k] ? (story.captionKeyColor ?? '#E8452C') : active && story.captionActive !== false ? (story.captionColor ?? '#FFE600') : '#FFFFFF'
    ctx.fillText(text[k], x, y)
    x += widths[k] + space
  })
  ctx.restore()
}

async function main() {
  const story = await json('story.json')
  globalThis.FK_STORY = story   // cast() reads the video's seed from it: every video its own people
  if (story.look === 'natural') Object.assign(globalThis, { FK_NATURAL: true, FK_TREE_STYLE: 'photo', FK_PHOTO_BACKGROUND: true, FK_MOUNTAINS: false })   // the In this town reference look
  if (!story) throw new Error('story.json not found')
  const timing = await json('voice/timing.json')
  if (timing && timing.lines.length !== story.beats.length) {
    throw new Error(`voice/timing.json has ${timing.lines.length} lines but story.json has ${story.beats.length} beats. Re-run the voice step.`)
  }
  const RES = Number(new URLSearchParams(location.search).get('res')) || 0   // ?res=720: the whole video smaller (faster); 1080 is full
  const [W, H] = (SIZES[story.format ?? 'vertical'] ?? SIZES.vertical).map((v) => (RES && RES < 1080 ? Math.round((v * RES) / 1080 / 2) * 2 : v))
  const fps = Number(new URLSearchParams(location.search).get('fps')) || (story.fps ?? 60)   // ?fps=30: a quick draft of a 60 fps story
  window.FK_FPS = fps
  const out = document.getElementById('out')
  out.width = W; out.height = H
  const ctx = out.getContext('2d')

  let cursor = 0
  const beats = story.beats.map((b, i) => {
    const L = timing?.lines?.[i]
    let start, dur
    if (L) {
      start = L.start
      const next = timing.lines[i + 1]
      dur = (next ? next.start : timing.duration) - start
    } else {
      start = cursor
      dur = b.seconds ?? 2.5
    }
    cursor = start + dur
    const words = (L?.words ?? []).map((w) => ({ ...w, start: w.start - start, end: w.end - start }))
    return { ...b, index: i, start, dur, words, chunks: chunkWords(words, story.captionWords ?? 3) }
  })
  const DUR = cursor

  for (const b of beats) {
    if (!b.style) throw new Error(`beat ${b.index + 1} has no "style"`)
    b.styleMod = (await import(`./styles/${b.style}.js`)).default
    b.sceneMod = (await import(`./scenes/${b.scene ?? 'beat' + (b.index + 1)}.js`)).default
  }

  for (const [k, v] of new URLSearchParams(location.search)) if (k.startsWith('fk_')) globalThis['FK_' + k.slice(3).toUpperCase()] = v === '0' ? false : v === '1' ? true : v   // look knobs from the command line: FK_Q='fk_ao=0&fk_bloom=0'
  const QS = new URLSearchParams(location.search), LITE = Math.min(1, Math.max(0.3, Number(QS.get('lite')) || 1)), SHADOW = QS.get('shadow')   // test knobs: ?shadow=off|512|1024
  let gl = null
  async function getGL() {
    if (!gl) {
      const THREE = await import('three')
      const canvas = document.createElement('canvas')
      // ?lite=0.6: the 3D picture drawn smaller and stretched to the frame (for computers with no graphics card: far fewer
      // pixels to work out; captions and overlays are still drawn at full size on top, so text stays sharp)
      const w3 = Math.round(W * LITE / 2) * 2, h3 = Math.round(H * LITE / 2) * 2
      canvas.width = w3; canvas.height = h3
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: LITE === 1, preserveDrawingBuffer: true })
      renderer.setPixelRatio(1)
      renderer.setSize(w3, h3, false)
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = LITE === 1 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap
      gl = { THREE, renderer, canvas }
    }
    return gl
  }

  // Real models (downloaded with `node assets.mjs get <slug>` into assets/). Cached per slug, cloned per use.
  const models = new Map()
  async function loadModel(THREE, slug) {
    if (!models.has(slug)) {
      models.set(slug, (async () => {
        const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
        try { return await new GLTFLoader().loadAsync(`assets/${slug}.glb`) }
        catch { throw new Error(`Model "${slug}" isn't downloaded. Run: node assets.mjs get ${slug}`) }
      })())
    }
    const gltf = await models.get(slug)
    const { clone } = await import('three/addons/utils/SkeletonUtils.js')
    const obj = clone(gltf.scene)
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
    obj.userData.clips = gltf.animations
    return obj
  }
  /** Scale a model so it's `height` units tall and stands on y = 0. */
  function fit(THREE, obj, height) {
    const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3())
    obj.scale.multiplyScalar(height / (size.y || 1))
    const b2 = new THREE.Box3().setFromObject(obj)
    obj.position.y -= b2.min.y
    return obj
  }
  /** Play a model's built-in animation. Call .at(t) in update(): frame-exact for any t. */
  function play(THREE, obj, name, { speed = 1 } = {}) {
    const clips = obj.userData.clips ?? []
    const clip = THREE.AnimationClip.findByName(clips, name) ?? clips[0]
    const mixer = new THREE.AnimationMixer(obj)
    if (clip) mixer.clipAction(clip).play()
    return { mixer, clip, at: (t) => mixer.setTime(t * speed) }
  }

  const beatAt = (t) => { for (let i = beats.length - 1; i >= 0; i--) if (t >= beats[i].start) return beats[i]; return beats[0] }

  async function draw(t) {
    globalThis.FK_SCENE_CAPTIONS = false
    window.FK_ISSUES = [] // a scene that skips report() must not inherit the last frame's collisions
    t = util.clamp(t, 0, DUR - 1e-6)
    const b = beatAt(t)
    const st = b.styleMod
    const raw = t - b.start
    const lt = st.poseFps ? Math.floor(raw * st.poseFps) / st.poseFps : raw
    const env = {
      W, H, t: lt, raw, dur: b.dur, p: util.clamp(lt / b.dur), globalT: t,
      beat: b, index: b.index, line: b.line, words: b.words, story,
      util, ease: util.ease, shapes, drawCharacter, rand: util.rng(b.index * 7919 + 1),
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    ctx.imageSmoothingEnabled = true
    ctx.clearRect(0, 0, W, H)

    if (st.kind === '3d') {
      const g = await getGL()
      // one built scene per scene file, shared by every line that uses it (the scenes build all their places once and switch
      // by line): building it again for every line cost seconds per line and piled a whole town per line into graphics
      // memory (a laptop's shared graphics memory slowed to seconds a frame). A scene with "perBeat: true" is built per line.
      if (!b.three && !b.sceneMod.perBeat && (window.__SHARED ??= new Map()).has(b.sceneMod)) b.three = window.__SHARED.get(b.sceneMod)
      if (!b.three) {
        const scene = new g.THREE.Scene(); window.FK_SCENE = scene   // for render.mjs profile --who
        const camera = new g.THREE.PerspectiveCamera(40, W / H, 0.3, 600); window.FK_CAMERA = camera; window.FK_THREE = g.THREE   // for render.mjs profile --who
        camera.position.set(0, 2, 8)
        camera.lookAt(0, 1, 0)
        const kit = st.kit(g.THREE)
        st.setup?.({ THREE: g.THREE, scene, camera, renderer: g.renderer, kit, W, H, beat: b })
        const ctx3 = {
          ...env, THREE: g.THREE, scene, camera, kit, makeCharacter: (o) => makeCharacter(g.THREE, kit, o),
          load: (slug) => loadModel(g.THREE, slug), fit: (obj, h) => fit(g.THREE, obj, h), play: (obj, name, o) => play(g.THREE, obj, name, o),
          tint: (obj, color) => { const c = new g.THREE.Color(color); obj.traverse((o) => { if (o.isMesh) { if (!o.userData.ownMat) { o.material = o.material.clone(); o.userData.ownMat = true } o.material.color.copy(c) } }); return obj },
        }
        const state = (await b.sceneMod.create?.(ctx3)) ?? {}
        b.three = { scene, camera, kit, state }
        if (!b.sceneMod.perBeat) (window.__SHARED ??= new Map()).set(b.sceneMod, b.three)
        if (LITE < 1 || SHADOW) { const cap = SHADOW === 'off' ? 0 : Number(SHADOW) || 1024; scene.traverse((o) => { if (o.isLight && o.castShadow) { if (!cap) o.castShadow = false; else if (o.shadow.mapSize.x > cap) { o.shadow.mapSize.set(cap, cap); o.shadow.map?.dispose(); o.shadow.map = null } } }) }   // a smaller shadow picture on a computer with no graphics card
      }
      const { scene, camera, kit, state } = b.three
      b.sceneMod.update?.({ ...env, THREE: g.THREE, scene, camera, kit, state })
      if (window.FK_CHECK_ONLY) return   // the fast check pass: the scene's update and its safety checks, nothing drawn
      if (b.sceneMod.render) b.sceneMod.render({ THREE: g.THREE, renderer: g.renderer, scene, camera, state, W, H }) // a scene may run its own passes (depth of field)
      else g.renderer.render(scene, camera)
      ctx.imageSmoothingQuality = 'high'; ctx.drawImage(g.canvas, 0, 0, W, H)
      st.post?.(ctx, env)
      // Optional 2D layer on top of a 3D beat: labels, numbers, arrows.
      if (b.sceneMod.overlay) b.sceneMod.overlay({ ...env, ctx, state, camera, scene, paint: basicPainter(ctx, st.palette ?? {}) })
    } else {
      st.render(ctx, env, (paint) => b.sceneMod.draw({ ...env, paint }))
    }

    if (story.captions !== false && b.sceneMod.captions !== false && !globalThis.FK_SCENE_CAPTIONS && b.chunks.length) drawCaptions(ctx, b, raw, W, H, story)   // the scene drew its own captions: never a second set
  }

  window.SIZE = [W, H]
  window.DUR = DUR
  window.FPS = fps
  window.BEATS = beats.map((b) => ({ index: b.index, style: b.style, scene: b.scene ?? `beat${b.index + 1}`, start: b.start, dur: b.dur, line: b.line, words: (b.words ?? []).map((w) => ({ word: w.word, start: w.start })) }))   // v3.8: word times, for the director's one clock (a car's drive across shots)
  window.seek = draw
  window.frame = async (t) => { await draw(t); return out.toDataURL('image/jpeg', 0.92).split(',')[1] }
  // how bright the last drawn frame is, 0-255 (the darkness check in render.mjs)
  window.FK_LUMA = () => { const c = Object.assign(document.createElement('canvas'), { width: 36, height: 64 }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(out, 0, 0, 36, 64); const d = g.getImageData(0, 0, 36, 64).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; return s / (d.length / 4) }
  /** The safety checks for a stretch of frames without drawing them: [[frame, issues], ...] for the frames with a problem. */
  // FK_SHOTS: the frames where a new shot starts (a new sub-shot, a camera jump, an insert card), for the pace check
  // the shots whose camera got a planned correction are checked again with it, so the check sees exactly what is drawn
  window.recheckFrames = async (list) => { const bad = []; window.FK_CHECK_ONLY = true; window.FK_REPLAN = true; try { for (const n of list) { await draw(n / fps); if (window.FK_ISSUES?.length) bad.push([n, window.FK_ISSUES.slice()]) } } finally { window.FK_CHECK_ONLY = false; window.FK_REPLAN = false } return bad }
  window.checkFrames = async (n0, n1) => { const bad = []; window.FK_CHECK_ONLY = true; if (n0 === 0) { window.FK_CAMCACHE = {}; window.FK_MIRROR = {}; window.FK_SHOTS = []; window.FK_SHOTAT = {}; window.FK_SHOTWHO = {}; window.FK_LASTSHOT = null } try { for (let n = n0; n < n1; n++) { window.FK_SHOT = undefined; window.FK_CUT = false; await draw(n / fps); if (window.FK_ISSUES?.length) bad.push([n, window.FK_ISSUES.slice()]); if (window.FK_SHOT !== undefined) { const k = `${window.FK_SHOT}`; if (k !== window.FK_LASTSHOT || window.FK_CUT) { window.FK_SHOTS.push(n); (window.FK_SHOTAT ??= {})[n] = window.FK_CAMAT } const s0 = window.FK_SHOTS[window.FK_SHOTS.length - 1], W = (window.FK_SHOTWHO ??= {}); W[s0] = [...new Set([...(W[s0] ?? []), ...(window.FK_INSHOT ?? [])])]; window.FK_LASTSHOT = k } } } finally { window.FK_CHECK_ONLY = false } return bad }
  await draw(0)
  window.READY = true

  if (new URLSearchParams(location.search).has('play')) {
    const audio = timing ? new Audio('voice/voice.mp3') : null
    let t0 = null
    document.body.addEventListener('click', () => { t0 = performance.now(); audio?.play() })
    console.log('Click the page to play.')
    const loop = async () => {
      if (t0 !== null) {
        const t = (performance.now() - t0) / 1000
        if (t >= DUR) { t0 = null; audio?.pause(); if (audio) audio.currentTime = 0 } else await draw(t)
      }
      requestAnimationFrame(loop)
    }
    loop()
  }
}

main().catch((e) => { window.FAILED = String(e?.stack ?? e); console.error(e) })
