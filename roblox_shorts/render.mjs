// node render.mjs check                 list beats, styles and timing
// node render.mjs stills                one picture per beat (middle of each) + stills/sheet.jpg
// node render.mjs stills 1.5,4,9        pictures at those seconds of the whole video
// node render.mjs video                 out/video.mp4 with the full soundtrack (voice + a score + SFX + beds, made in code by
//                                        audio/soundtrack.mjs; story.sound sets it up). SFX are always in; music can be off
//                                        (sound.music: false) or a track the person owns (story.music).
// node render.mjs preview               serve the project, open the printed URL to watch it live
// node render.mjs history              the recent videos' places, themes and seeds (pick others for a new one)
// options for video: --until <sec> (render only the start, e.g. a preview loop), --out <file>, --silent (no audio)
// Every command checks the place plan (story.json "places") and the history; video refuses until both are clean.

import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { checkPlaces, checkRepeat, addHistory, printHistory } from './places-check.mjs'
import { checkPlan, checkPlanFilmed } from './plan-check.mjs'
import { ffmpegPath } from './lib/ffmpeg.mjs'
const FF = await ffmpegPath().catch(() => 'ffmpeg')   // the computer's ffmpeg, else the bundled copy (node setup.mjs)

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.png': 'image/png', '.jpg': 'image/jpeg', '.css': 'text/css', '.glb': 'model/gltf-binary' }

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x')
  const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname))
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end() }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
    res.end(buf)
  })
})

const cmd = process.argv[2] ?? 'help'
{ const sj = path.join(ROOT, 'story.json'), sp = path.join(ROOT, 'scenes', 'story.js'); try { if (['stills', 'video', 'line', 'world'].includes(cmd) && fs.statSync(sj).mtimeMs > fs.statSync(sp).mtimeMs + 1000) { console.log('STALE PLAN: story.json changed after the last plan (or plan-scene refused it): run node plan-scene.mjs story --force first; this would render the OLD plan.'); if (!process.argv.includes('--stale-ok')) process.exit(1) } } catch {} }   // v3.8
const hasFfmpeg = () => spawnSync(FF, ['-version']).status === 0

if (cmd === 'help') {
  console.log('Usage: node render.mjs check | stills [t1,t2,...] | video | preview | history')
  process.exit(0)
}
if (cmd === 'history') { printHistory(); process.exit(0) }
// ONE render at a time on this computer: two or three drawing browsers at once can freeze a laptop (it happened). A lock in the
// home folder holds the running render's pid; a second check / stills / video / preview waits for it, then runs.
{ const os = await import('node:os'), dir = path.join(os.homedir(), '.faceless-kit'), lock = path.join(dir, 'render.lock'); fs.mkdirSync(dir, { recursive: true })
  const alive = (pid) => { try { process.kill(pid, 0); return true } catch { return false } }
  const read = () => { try { return JSON.parse(fs.readFileSync(lock, 'utf8')) } catch { return null } }
  let told = false
  for (;;) { const L = read(); if (!L || !alive(L.pid) || L.pid === process.pid) break
    if (!told) { console.log(`WAIT: another render is running on this computer (pid ${L.pid}: ${L.what} in ${L.dir}). Two at once can freeze it, so this one waits and starts by itself when that one ends. Do not start more renders meanwhile.`); told = true }
    await new Promise((r) => setTimeout(r, 3000)) }
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, what: process.argv.slice(2).join(' ').slice(0, 80), dir: ROOT, at: new Date().toISOString() }))
  const free = () => { try { if (read()?.pid === process.pid) fs.unlinkSync(lock) } catch {} }
  process.on('exit', free); for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { free(); process.exit(130) }) }

if (cmd === 'preview') {
  server.listen(Number(process.env.PORT ?? 5173), () => {
    console.log(`Open http://localhost:${server.address().port}/?play and click the page to play. Ctrl+C to stop.`)
  })
} else {
  let puppeteer
  try { puppeteer = (await import('puppeteer')).default } catch { console.error('Missing packages. Run: npm i'); process.exit(1) }
  await new Promise((r) => server.listen(0, '127.0.0.1', r))   // 127.0.0.1, not localhost: on Windows localhost can resolve to IPv6 (::1) and the page load aborts
  // The graphics card first (a software renderer takes hours on the same video), software only as the fallback.
  // FK_GL=software forces the fallback; FK_GL=<angle backend> tries that one first.
  const SOFT = 'swiftshader', hard = process.platform === 'darwin' ? ['metal'] : process.platform === 'win32' ? ['d3d11', 'gl'] : ['gl-egl', 'vulkan']
  // What worked last time on this computer is remembered (.fk-gl in the workspace), so a graphics mode that hangs or
  // gives no real card is tried once, never again. `node setup.mjs` (or deleting .fk-gl) tests it afresh.
  const glFile = path.join(ROOT, '.fk-gl'), known = (() => { try { const [m, at] = fs.readFileSync(glFile, 'utf8').trim().split(' '); return m === SOFT && Date.now() - Number(at || 0) > 3 * 864e5 ? '' : m } catch { return '' } })()   /* a remembered 'software' is tested again after 3 days (a driver update, or a one-off hiccup) */
  // a remembered mode that isn't one of this computer's (a project copied from a Mac to Windows) is ignored, and a remembered
  // graphics mode that fails still falls back to the other graphics modes before software
  const mine = known && (known === SOFT || hard.includes(known)) ? known : ''
  const order = process.env.FK_GL === 'software' ? [SOFT] : process.env.FK_GL ? [process.env.FK_GL, ...hard, SOFT] : mine === SOFT ? [SOFT] : mine ? [...new Set([mine, ...hard, SOFT])] : [...hard, SOFT]
  let browser, lastErr, softGL = false
  const withLimit = (p, ms, what) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(`${what} did not answer in ${ms / 1000} s`)), ms))])
  for (const gl of order) {
    const hardTry = gl !== SOFT
    if (order.length > 1 && !mine) console.log(`starting the drawing browser (${hardTry ? 'graphics card: ' + gl : 'software'})...`)
    try {
      // a graphics mode gets 15 s to start and answer (a healthy one takes 2-4 s; a broken driver hangs for minutes)
      browser = await puppeteer.launch({ headless: true, protocolTimeout: 600000, timeout: hardTry ? 30000 : 90000, args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-gpu', `--use-angle=${gl}`, ...(gl === SOFT ? ['--enable-unsafe-swiftshader'] : []), '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] })   /* several drawing pages at once: none of them may be treated as a background tab (they would stop painting) */
      const probe = await withLimit(browser.newPage(), hardTry ? 25000 : 60000, 'the browser')
      const name = await withLimit(probe.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return null; const x = g.getExtension('WEBGL_debug_renderer_info'); return String(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)) }), hardTry ? 25000 : 60000, 'the graphics test')
      await probe.close()
      const soft = !name || /swiftshader|llvmpipe|software|basic render/i.test(name)
      if (soft && gl !== SOFT) { await browser.close(); browser = null; continue }   /* this backend gave no real graphics card: try the next */
      if (!name) { await browser.close(); browser = null; lastErr = new Error('no WebGL'); continue }
      softGL = soft; console.log(soft ? `drawing with: software (no usable graphics card found)` : `drawing with: ${name}`)
      if (!process.env.FK_GL && !soft) try { fs.writeFileSync(glFile, `${gl} ${Date.now()}`) } catch {}   /* only a real graphics card is remembered: a card that was slow to start once (a first run, an antivirus scan) is tried again every time, never written off */
      if (soft) console.log('  (if this computer has a graphics card, NVIDIA, AMD or Intel Arc, its graphics mode did not start: the lines above say why. Updating the card\'s driver usually fixes it.)')
      break
    } catch (e) { lastErr = e; if (hardTry) console.log(`  that graphics mode did not start (${String(e.message).split('\n')[0].slice(0, 80)}), trying the next`); try { browser?.process()?.kill('SIGKILL') } catch {} try { await withLimit(browser?.close() ?? Promise.resolve(), 3000, 'close') } catch {} browser = null }
  }
  if (!browser) { console.error(`FAIL: the rendering browser could not start (${String(lastErr?.message).split('\n')[0]}). Run: node setup.mjs   (it installs the browser), then run the same command again.`); process.exit(1) }
  // No graphics card: the 3D picture is drawn at 60 % size and stretched (captions stay sharp), about 2-3 times faster.
  // --full keeps full size anyway; --lite forces the small size on any computer. --draft: half the frames, for a quick look.
  const LITE = process.argv.includes('--full') ? 1 : softGL || process.argv.includes('--lite') ? 0.6 : 1
  const draftFps = process.argv.includes('--draft') ? Math.max(12, Math.round((JSON.parse(fs.readFileSync(path.join(ROOT, 'story.json'), 'utf8').replace(/^\uFEFF/, '')).fps ?? 60) / 2)) : 0
  // --res 720 (or 540): the whole video at that size: about twice as fast, a little softer. 1080 is the default.
  const resOpt = (() => { const i = process.argv.indexOf('--res'); return i > 0 ? Number(process.argv[i + 1]) : 0 })(), RES = [540, 720].includes(resOpt) ? resOpt : ['stills', 'line'].includes(process.argv[2]) && !process.argv.includes('--full') ? 540 : 0   /* stills check at 540 (sharpness doesn't matter for a check; --full for full size) */
  if (resOpt && !RES) console.log('--res takes 720 or 540 (1080 is the default); drawing at full size')
  const QUERY = '?' + [draftFps ? `fps=${draftFps}` : '', LITE < 1 ? `lite=${LITE}` : '', RES ? `res=${RES}` : '', process.env.FK_Q ?? ''].filter(Boolean).join('&')
  if (LITE < 1) console.log('no graphics card: drawing the 3D picture at 60 % size to save time (captions stay sharp; --full for full size, much slower)')
  // a page that has loaded the scene (the render can run several at once: --workers)
  const openPage = async () => { const page = await browser.newPage()
  // Missing optional files (no voice yet, favicon) show up as 404s: not worth reporting.
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) console.error('[page]', m.text()); else if (/^(MOVED|CAM MOVED|SMARTCAM):?/.test(m.text())) console.log(m.text()) })   // MOVED: someone placed inside a prop (game.js)
  page.on('pageerror', (e) => console.error('[page]', e.message))
  for (let tries = 1; ; tries++) {   // a page load aborted by a firewall or antivirus scan is retried, then explained
    try { await page.goto(`http://127.0.0.1:${server.address().port}/index.html${QUERY}`, { waitUntil: 'load', timeout: Number(process.env.FK_READY_TIMEOUT) || 120000 }); break }   // --draft: 30 frames a second (half the time), for a look before the final
    catch (e) { if (tries >= 4) { console.error(`FAIL: the renderer could not open its local page (${e.message}). Allow Node.js through the firewall/antivirus (it only talks to this computer: 127.0.0.1), then run the same command again.`); throw e }
      console.log(`page load failed (${e.message.split('\n')[0]}), retrying ${tries}/3...`); await new Promise((r) => setTimeout(r, 1500 * tries)) }
  }
  await page.waitForFunction(() => window.READY || window.FAILED, { timeout: Number(process.env.FK_READY_TIMEOUT) || 120000 })   // a slow computer (an i3 laptop) needs longer to build the scene: FK_READY_TIMEOUT=600000
  const failed = await page.evaluate(() => window.FAILED)
  if (failed) { console.error(failed); await browser.close(); server.close(); process.exit(1) }

  return page }
  const page = await openPage()
  if (cmd === 'world') {   // node render.mjs world: the engine builds every place of story.json and tells the agent what is there (world.json, world.txt)
    const W = await page.evaluate(() => window.FK_WORLDMAP?.() ?? null); if (!W) { console.log('FAIL: no world map (run node plan-scene.mjs first)'); await browser.close(); server.close(); process.exit(1) }
    fs.writeFileSync(path.join(ROOT, 'world.json'), JSON.stringify(W, null, 1))
    const txt = Object.entries(W).map(([pl, P]) => [`== ${pl}  (${P.kind}${P.size ? `, ${P.size[0]} x ${P.size[1]} studs` : ''})`, ...(P.note ? [P.note] : []), ...(P.map ?? []), ...P.pieces.map((x) => `  ${x.id} at [${x.at}] ${x.size[0]}x${x.size[1]}, faces ${x.faces}${x.sit ? `, sit ${x.sit}` : ''}: ${Object.entries(x.marks).map(([k, v]) => `${k} [${v}]`).join(', ')}`)].join('\n')).join('\n\n')
    fs.writeFileSync(path.join(ROOT, 'world.txt'), txt + '\n'); console.log(txt); console.log('\nwrote world.json and world.txt: direct on these marks (blocking "at")'); await browser.close(); server.close(); process.exit(0) }

  const [DUR, FPS, BEATS] = await page.evaluate(() => [window.DUR, window.FPS, window.BEATS])
  const frame = (t) => page.evaluate((v) => window.frame(v), t)
  const story = JSON.parse(fs.readFileSync(path.join(ROOT, 'story.json'), 'utf8').replace(/^\uFEFF/, ''))
  // the place plan and the history: what the scene really built, against what the story says and the recent videos
  const [built, usedModels] = await page.evaluate(() => [window.FK_PLACES ?? [], [...(window.FK_MODELS ?? [])]])
  const pc = checkPlaces(story, built, usedModels, BEATS.length), rc = checkRepeat(story, built, usedModels, ROOT), placeErrors = [...pc.errors, ...rc.errors]
  for (const n of [...pc.notes, ...rc.notes]) console.log(`places: ${n}`)
  for (const e of placeErrors) console.log(`PLACES: ${e}`)
  if (cmd === 'video' && placeErrors.length && process.argv.includes('--strict')) { console.log('REFUSED: fix the place plan above (or pick other places), then render again.'); await browser.close(); server.close(); process.exit(1) }
  // the shot plan (plan-check.mjs, playbook.md): the directing is decided before the scene, and checked like a collision
  const plan = checkPlan(story, BEATS)
  for (const n of plan.notes) console.log(`plan: ${n}`)
  for (const e of plan.errors) console.log(`PLAN: ${e}`)
  if (cmd === 'video' && plan.errors.length && process.argv.includes('--strict')) { console.log('REFUSED: fix the shot plan above (story.json "shots", see playbook.md), then render again.'); await browser.close(); server.close(); process.exit(1) }

  if (cmd === 'profile') {   // node render.mjs profile [frames] [at seconds] [--draw]: where the check pass spends its time (the slowest code first)
    const n = Number(process.argv[3]) || 60, cdp = await page.createCDPSession(); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start')
    const at = Number(process.argv[4]) || 0, draw = process.argv.includes('--draw'), F = (await page.evaluate(() => window.FPS)) || 30
    if (process.argv.includes('--who')) { await page.evaluate((v) => window.frame(v), at); console.log('WHO', await page.evaluate(() => { const sc = window.FK_SCENE, out = []; sc?.traverse((o) => { if (o.userData.castRoot && o.visible) { const p = o.getWorldPosition(new o.position.constructor()); out.push(`${o.userData.name ?? o.name ?? '?'}@${p.x.toFixed(1)},${p.z.toFixed(1)}`) } }); const cam = window.FK_CAMERA, hits = []; if (cam) { const T3 = cam.position.constructor, rc = new (window.FK_THREE.Raycaster)(); for (const [u, v] of [[0, 0.3], [-0.6, 0.3], [0.6, 0.3]]) { rc.setFromCamera({ x: u, y: v }, cam); const h = rc.intersectObject(sc, true).find((x) => { for (let q = x.object; q; q = q.parent) if (!q.visible) return false; return true }); if (h) { const m = h.object, mt = [].concat(m.material)[0]; let tag = ''; for (let q = m; q && !tag; q = q.parent) tag = Object.keys(q.userData).filter((k) => !['tex'].includes(k)).slice(0, 3).join(','); hits.push(`${u},${v}: ${m.geometry?.type} color #${mt?.color?.getHexString()} opacity ${mt?.opacity} transparent ${mt?.transparent} dist ${h.distance.toFixed(1)} tags ${tag}`) } } } return hits.join(' || ') + ' ## ' + JSON.stringify(window.FK_CAMAT) + ' look ' + JSON.stringify((window.FK_LOOK ?? []).map((x) => +x.toFixed(1))) + ' | ' + out.join(' ') })); process.exit(0) }   // where everyone and the camera are on one frame (debugging a shot)
    if (draw) for (let k = 0; k < 3; k++) await page.evaluate((v) => window.frame(v), at + k / F)   // warm up: the place's first-time loading is not what we measure
    const t0 = Date.now(); if (draw) { for (let k = 0; k < n; k++) await page.evaluate((v) => window.frame(v), at + (k + 3) / F) } else await page.evaluate((a, b) => window.checkFrames(a, b), 0, n); const ms = Date.now() - t0
    const { profile } = await cdp.send('Profiler.stop'), self = new Map(), dt = profile.timeDeltas, tot = new Map(), byId = new Map(profile.nodes.map((x) => [x.id, x]))
    const cnt = new Map(); for (const id of profile.samples) cnt.set(id, (cnt.get(id) ?? 0) + 1)
    const parent = new Map(); for (const x of profile.nodes) for (const c of x.children ?? []) parent.set(c, x.id)
    const name = (x) => `${x.callFrame.functionName || '(anon)'} ${x.callFrame.url.split('/').slice(-1)[0]}:${x.callFrame.lineNumber + 1}`
    for (const [id, c] of cnt) { const x = byId.get(id); self.set(name(x), (self.get(name(x)) ?? 0) + c); const seen = new Set(); for (let q = id; q != null; q = parent.get(q)) { const k = name(byId.get(q)); if (!seen.has(k)) { seen.add(k); tot.set(k, (tot.get(k) ?? 0) + c) } } }
    const all = profile.samples.length, show = (m, t) => { console.log(t); for (const [k, v] of [...m].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`${(100 * v / all).toFixed(1).padStart(5)}%  ${k}`) }
    console.log(`${n} frames checked in ${(ms / 1000).toFixed(1)} s (${(ms / n).toFixed(0)} ms a frame)`); show(self, '-- own time'); show(tot, '-- with what it calls')
  } else if (cmd === 'check') {
    for (const b of BEATS) console.log(`${String(b.index + 1).padStart(2)}  ${b.start.toFixed(2)}s +${b.dur.toFixed(2)}s  ${b.style.padEnd(10)} ${b.scene.padEnd(10)} ${b.line ?? ''}`)
    console.log(`Total ${DUR.toFixed(2)}s at ${FPS} fps.`)
  } else if (cmd === 'stills') {
    await page.evaluate(() => { window.FK_STILLS = true }) // stills show collision problems as a red banner
    const dir = path.join(ROOT, 'stills')
    fs.rmSync(dir, { recursive: true, force: true })
    fs.mkdirSync(dir, { recursive: true })
    const custom = process.argv.slice(3).find((a, i, A) => /^[\d.,]+$/.test(a) && A[i - 1] !== "--res")   /* times like 1.2,4,7.5; flags such as --res 540 are not times */
    let times = custom ? custom.split(',').map(Number).filter((x) => Number.isFinite(x)) : null, most = Math.max(12, BEATS.length * 3)
    if (times && times.length > most && !process.argv.includes('--all')) { const keep = []; for (let i = 0; i < most; i++) keep.push(times[Math.round((i * (times.length - 1)) / (most - 1))]); console.log(`STILLS: ${times.length} asked; checking ${most} spread over the video (3 per line is enough to see each shot; each still costs a few seconds, much more on a slow PC). --all checks every one.`); times = [...new Set(keep)] }
    const shots = times
      ? times.map((t) => ({ t, name: `t${t.toFixed(2).padStart(6, '0')}.jpg` }))
      : (() => {   // one still in every planned shot (0.45 s after its cut): what an agent must see to judge the plan; one per line hid most problems
          let TM = null; try { TM = JSON.parse(fs.readFileSync(path.join(ROOT, 'voice/timing.json'), 'utf8').replace(/^\uFEFF/, '')).lines } catch {}
          const norm = (w) => String(w).toLowerCase().replace(/[^a-z0-9']/g, ''), out = []
          for (const b of BEATS) { const sb = (story.beats ?? [])[b.index], L = TM?.[b.index], sh = Array.isArray(sb?.shots) ? sb.shots : []
            if (!L || sh.length < 2) { out.push({ t: b.start + b.dur * 0.6, name: `beat${String(b.index + 1).padStart(2, '0')}.jpg` }); continue }
            let last = -1; const cuts = sh.map((q) => { if (q.on === 0 || q.on == null) return (last = L.start); const w = norm([].concat(q.on)[0]), hit = (L.words ?? []).find((x) => norm(x.word) === w && x.start > last + 1e-3); return (last = hit ? hit.start : last + 0.8) })
            cuts.forEach((c, j) => { const next = cuts[j + 1] ?? b.start + b.dur; out.push({ t: Math.min(c + 0.45, (c + next) / 2), name: `beat${String(b.index + 1).padStart(2, '0')}-${j + 1}.jpg` }) }) }
          return out })()
    for (const s of shots) {
      await page.evaluate(async (t) => { if (window.checkFrames) { const n = Math.max(1, Math.round(t * window.FK_FPS) - 2); window.FK_SHOTS ??= []; window.FK_SHOTAT ??= {}; window.FK_SHOTWHO ??= {}; await window.checkFrames(n, n + 2) } }, s.t).catch(() => {})   // two frames just before, not drawn: the shot's own camera is known, as in the video
      fs.writeFileSync(path.join(dir, s.name), Buffer.from(await frame(s.t), 'base64'))
      { const iss = await page.evaluate(() => window.FK_ISSUES ?? []); for (const x of iss) console.log(`ISSUE at ${s.name}: ${x}`) }   // the agent reads these before the video
      console.log(`stills/${s.name}`)
    }
    // always one sheet of every still (the app shows stills/sheet.jpg), for beat stills and custom times alike
    if (hasFfmpeg()) {
      const cols = Math.min(shots.length, 6), rows = Math.ceil(shots.length / cols)
      const pics = fs.readdirSync(dir).filter((f) => (custom ? /^t.*\.jpg$/ : /^beat.*\.jpg$/).test(f)).sort(), list = path.join(dir, '.sheet.txt'); fs.writeFileSync(list, pics.map((f) => `file '${path.join(dir, f).replace(/\\/g, '/').replace(/'/g, "'\\''")}'\nduration 1`).join('\n') + '\n')   // a file list, not a glob: Windows ffmpeg has no glob patterns
      spawnSync(FF, ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=320:-1,tile=${cols}x${rows}:padding=6:color=black`, '-frames:v', '1', path.join(dir, 'sheet.jpg')])
      console.log('stills/sheet.jpg  (all stills on one picture)')
    }
    // v3.8 the storyboard review (stills/board.html): every still above its line, the planned picture ("see") and the
    // picture types ("how"). Look at the frames first with the text covered: does the picture alone tell that sentence?
    if (!custom) { const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])), pics = fs.readdirSync(dir).filter((f) => /^beat\d+.*\.jpg$/.test(f)).sort()
      const rows = (story.beats ?? []).map((b, i) => { const mine = pics.filter((f) => Number(/^beat(\d+)/.exec(f)[1]) === i + 1)
        return `<section><div class="pics">${mine.map((f) => `<img src="${esc(f)}" alt="line ${i + 1}">`).join('')}</div><div class="txt"><b>${i + 1}. ${esc(b.line)}</b><p class="see">${b.see ? 'SEE: ' + esc(b.see) : '<i>no storyboard sentence ("see") for this line</i>'}</p><p class="how">${esc([].concat(b.how ?? []).join(' + '))}${b.place ? ' · ' + esc(b.place) : ''}${b.time ? ' · ' + esc(b.time) : ''}</p></div></section>` })
      fs.writeFileSync(path.join(dir, 'board.html'), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Storyboard review</title><style>body{font:15px/1.45 system-ui,sans-serif;margin:16px;background:#14161a;color:#e8e8ea}h1{font-size:20px}section{display:flex;gap:14px;align-items:flex-start;border-top:1px solid #33363d;padding:12px 0;flex-wrap:wrap}.pics{display:flex;gap:6px;flex-wrap:wrap}img{height:230px;border-radius:6px}.txt{flex:1;min-width:240px}.see{color:#ffd76a;margin:6px 0}.how{color:#9aa3ad;margin:0}</style><h1>${esc(story.title ?? 'Storyboard')}: does each picture tell its sentence with the sound off?</h1>${rows.join('')}`)
      console.log('stills/board.html  (each still above its line and its planned picture: the sound-off review)') }
  } else if (cmd === 'line') {   // node render.mjs line <n> [--res 540|720]: one line as a short clip with its voice (seconds, not minutes), plus any frame problems
    const k = Number(process.argv[3]) - 1, TLp = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'voice/timing.json'), 'utf8').replace(/^\uFEFF/, '')).lines } catch { return null } })()
    if (!TLp || !(k >= 0 && k < TLp.length)) { console.log(`usage: node render.mjs line <1-${TLp?.length ?? '?'}>`); await browser.close(); server.close(); process.exit(1) }
    const a = Math.max(0, TLp[k].start - 0.15), b = Math.min(DUR, (TLp[k + 1]?.start ?? TLp[k].end + 0.6)), n0 = Math.floor(a * FPS), n1 = Math.ceil(b * FPS), t0 = Date.now()
    // v3.8: the saved check (cameras fixed per shot, who sits out) is reused only when it belongs to this exact story and engine
    // (the same fingerprint the video uses): a preview after an engine or story change used to replay the old cameras
    const ckHashL = await (async () => { const { createHash } = await import('node:crypto'), h = createHash('sha1'), walk = (d) => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : /\.(js|mjs|json)$/.test(e.name) ? [path.join(d, e.name)] : []) : []
      for (const f of [path.join(ROOT, 'story.json'), path.join(ROOT, 'voice/timing.json'), path.join(ROOT, 'engine.js'), ...walk(path.join(ROOT, 'scenes')), ...walk(path.join(ROOT, 'lib'))].sort()) if (fs.existsSync(f)) h.update(f).update(fs.readFileSync(f)); return h.update(`${FPS}:${Math.round(DUR * FPS)}`).digest('hex') })()
    try { const c = JSON.parse(fs.readFileSync(path.join(ROOT, 'out', '.check.json'), 'utf8')); if (c.hash !== ckHashL) throw 0; await page.evaluate((x) => { const o = JSON.parse(x); if (o.M) window.FK_FIXMAX = o.M; if (o.K) window.FK_FRAMEKEY = o.K; if (o.O) window.FK_LENSOUT = o.O; if (o.B) window.FK_BGOUT = o.B; if (o.C) window.FK_CAMCACHE = o.C }, c.state) } catch {}   // the last clean check's per-shot decisions, so the clip matches the video
    await page.evaluate(() => { window.FK_SHOTS ??= []; window.FK_SHOTAT ??= {}; window.FK_SHOTWHO ??= {}; window.FK_LASTSHOT ??= null })
    const out = path.join(ROOT, 'out', `line-${k + 1}.mp4`), voice = path.join(ROOT, 'voice', 'voice.mp3'); fs.mkdirSync(path.dirname(out), { recursive: true })
    const ff = spawn(FF, ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', ...(fs.existsSync(voice) ? ['-ss', a.toFixed(3), '-t', (b - a).toFixed(3), '-i', voice, '-map', '0:v', '-map', '1:a', '-c:a', 'aac'] : []), '-vf', 'scale=in_range=pc:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', '-preset', 'veryfast', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] })
    const probs = new Map()
    for (let n = n0; n < n1; n++) { const buf = Buffer.from(await frame(n / FPS), 'base64'); const iss = await page.evaluate(() => window.FK_ISSUES ?? []); for (const x of iss) if (!probs.has(x)) probs.set(x, n / FPS); if (!ff.stdin.write(buf)) await once(ff.stdin, 'drain') }
    ff.stdin.end(); await once(ff, 'close')
    for (const [x, t] of probs) console.log(`ISSUE at ${t.toFixed(2)}s: ${x}`)
    console.log(`line ${k + 1} (${a.toFixed(2)}-${b.toFixed(2)} s, ${n1 - n0} frames) drawn in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${out}${probs.size ? '' : '  (no problems)'}`)
  } else if (cmd === 'video') {
    if (!hasFfmpeg()) { console.error('ffmpeg is missing. In the workspace folder run: node setup.mjs'); process.exit(1) }
    fs.mkdirSync(path.join(ROOT, 'out'), { recursive: true })
    const opt = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null }
    const silent = process.argv.includes('--silent')
    const until = opt('--until') ? Math.min(DUR, Number(opt('--until'))) : DUR
    const voice = !silent && fs.existsSync(path.join(ROOT, 'voice/voice.mp3')) ? path.join(ROOT, 'voice/voice.mp3') : null
    const music = !silent && story.music && fs.existsSync(path.resolve(ROOT, story.music)) ? path.resolve(ROOT, story.music) : null
    // 1. the sound under the picture: the soundtrack made in code (voice + score or the person's music), or the voice and music as they are
    let base = null
    if (!silent) {
      try { base = await (await import('./audio/soundtrack.mjs')).soundtrack(ROOT, story) } catch (e) { console.error('soundtrack failed, using the voice alone:', e.message) }
      if (!base && (voice || music)) {
        const mv = story.musicVolume ?? (voice ? 0.15 : 0.8), b = path.join(ROOT, 'out', 'base.wav'), a = []
        if (voice) a.push('-i', voice); if (music) a.push('-stream_loop', '-1', '-i', music)
        const f = voice && music ? `[1:a]volume=${mv}[m];[0:a][m]amix=inputs=2:duration=first:normalize=0[a]` : voice ? '[0:a]anull[a]' : `[0:a]volume=${mv}[a]`
        if (spawnSync(FF, ['-v', 'error', '-y', ...a, '-filter_complex', f, '-map', '[a]', '-t', until.toFixed(3), b]).status === 0) base = b
      }
    }
    // 2. the picture, rendered silent; the directing helpers log what appears on screen as it goes (for the sound effects)
    const outFile = opt('--out') ? path.resolve(opt('--out')) : path.join(ROOT, 'out', 'video.mp4')
    const partFile = outFile.replace(/\.mp4$/, '') + '.part.mp4', pictureFile = outFile.replace(/\.mp4$/, '') + '.picture.mp4'
    const args = ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-t', until.toFixed(3), '-vf', 'scale=in_range=pc:out_range=tv,format=yuv420p', '-color_range', 'tv', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-movflags', '+faststart', pictureFile]
    const N = Math.round(until * FPS), clips = [], events = []
    // v3.8: frame problems are NOTES by default: the video is always made, the problems are listed once at the end and in
    // out/problems.txt (fix the ones that matter in one pass). --strict refuses the video on any problem, as before.
    const STRICT = process.argv.includes('--strict'), notes = [], note = (c) => { if (!notes.some((x) => Math.abs(x.t - c.t) < 1e-6)) notes.push(c) }
    // 1b. the fast check pass: every frame's safety checks without drawing anything (seconds, not minutes). A problem
    // stops here, before the long render.
    // the check depends only on the story, the voice timing, the scenes and the engine: when none of those changed since
    // the last clean check (a re-render for the look, a crash, a new size) its result is reused, not run again
    const ckHash = await (async () => { const { createHash } = await import('node:crypto'), h = createHash('sha1'), walk = (d) => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : /\.(js|mjs|json)$/.test(e.name) ? [path.join(d, e.name)] : []) : []
      for (const f of [path.join(ROOT, 'story.json'), path.join(ROOT, 'voice/timing.json'), path.join(ROOT, 'engine.js'), ...walk(path.join(ROOT, 'scenes')), ...walk(path.join(ROOT, 'lib'))].sort()) if (fs.existsSync(f)) h.update(f).update(fs.readFileSync(f)); return h.update(`${FPS}:${N}`).digest('hex') })()
    // v3.8: per-line fingerprints. A story edit re-checks (and later redraws) only the lines it touched; an engine change
    // (lib/, engine.js) still re-checks everything, because every frame may look different.
    const { createHash: CH } = await import('node:crypto'), sha = (x) => CH('sha1').update(x).digest('hex').slice(0, 16)
    let PLANJ0 = null; try { const src = fs.readFileSync(path.join(ROOT, 'scenes', `${BEATS[0]?.scene ?? 'story'}.js`), 'utf8'), a = src.indexOf('director('); if (a >= 0) PLANJ0 = JSON.parse(src.slice(a + 9, src.lastIndexOf(')'))) } catch { PLANJ0 = null }
    const TL0 = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'voice/timing.json'), 'utf8').replace(/^\uFEFF/, '')).lines } catch { return null } })()
    const animUsed = (L) => { const A = PLANJ0?.anim ?? {}, out = {}; for (const sh of L?.shots ?? []) for (const q of sh.people ?? []) for (const k of q.author ?? []) { for (const [kind, n] of [['gestures', k.pose], ['loops', k.loop], ['sequences', k.seq]]) if (typeof n === 'string' && A[kind]?.[n]) out[`${kind}:${n}`] = A[kind][n] } return out }
    const lineFP = PLANJ0 && TL0 ? TL0.map((l, k) => sha(JSON.stringify(PLANJ0.lines[k] ?? null) + JSON.stringify(l) + JSON.stringify(animUsed(PLANJ0.lines[k])))) : null
    const walkC = (d) => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walkC(path.join(d, e.name)) : /\.(js|mjs|json)$/.test(e.name) ? [path.join(d, e.name)] : []) : []
    const sharedCk = lineFP ? (() => { const h = CH('sha1'); for (const f of [path.join(ROOT, 'engine.js'), ...walkC(path.join(ROOT, 'lib')), ...walkC(path.join(ROOT, 'custom'))].sort()) if (fs.existsSync(f)) h.update(f).update(fs.readFileSync(f)); return h.update(JSON.stringify({ ...PLANJ0, lines: undefined, anim: undefined })).update(`${FPS}:${N}:${TL0.length}`).digest('hex') })() : null
    const ckFile = path.join(ROOT, 'out', '.check.json'), ck = (() => { try { const c = JSON.parse(fs.readFileSync(ckFile, 'utf8')); return c.hash === ckHash ? c : null } catch { return null } })()
    if (ck) { await page.evaluate((x) => { const o = JSON.parse(x); if (o.M) window.FK_FIXMAX = o.M; if (o.K) window.FK_FRAMEKEY = o.K; if (o.S) window.FK_SHOTS = o.S; if (o.A) window.FK_SHOTAT = o.A; if (o.W) window.FK_SHOTWHO = o.W; if (o.O) window.FK_LENSOUT = o.O; if (o.B) window.FK_BGOUT = o.B; if (o.C) window.FK_CAMCACHE = o.C }, ck.state); console.log(`checked: nothing the check depends on changed since the last clean check, so it is skipped`) }
    // only some lines changed since the last clean check (same engine, same places and people): start from that check
    // and check just the changed lines' frames (with a little margin), not the whole video
    const prevCk = !ck && lineFP && !opt('--only') ? (() => { try { const c = JSON.parse(fs.readFileSync(ckFile, 'utf8')); return c.shared === sharedCk && c.lines?.length === lineFP.length ? c : null } catch { return null } })() : null
    const changed = prevCk ? lineFP.map((f, k) => (f !== prevCk.lines[k] ? k : -1)).filter((k) => k >= 0) : null
    const RANGES = changed && changed.length && changed.length < lineFP.length ? changed.map((k) => [Math.max(0, Math.floor((TL0[k].start - 0.6) * FPS)), Math.min(N, Math.ceil(((TL0[k + 1]?.start ?? TL0[k].end + 1) + 0.6) * FPS))]).reduce((a, r) => { const l = a.at(-1); if (l && r[0] <= l[1]) l[1] = Math.max(l[1], r[1]); else a.push(r); return a }, []) : null
    if (!ck) { const t0 = Date.now(); let bad = []
      const OC = (() => { const v = opt('--only'); if (!v) return null; const [a, b] = String(v).split('-').map(Number); return [Math.max(0, Math.floor((a - 1) * FPS)), Math.min(N, Math.ceil(((isFinite(b) ? b : a) + 1) * FPS))] })()   // --only: check just those frames
      const ranges = RANGES ?? (OC ? [OC] : [[0, N]])
      if (RANGES) { console.log(`checking only the changed line(s) ${changed.map((k) => k + 1).join(', ')} (${ranges.map(([a, b]) => `${(a / FPS).toFixed(1)}-${(b / FPS).toFixed(1)} s`).join(', ')}); the rest passed last time`)
        await page.evaluate((x, R) => { const o = JSON.parse(x), inR = (n) => R.some(([a, b]) => n >= a && n < b); if (o.M) window.FK_FIXMAX = o.M; if (o.K) window.FK_FRAMEKEY = Object.fromEntries(Object.entries(o.K).filter(([n]) => !inR(+n))); window.FK_SHOTS = (o.S ?? []).filter((n) => !inR(n)); window.FK_SHOTAT = Object.fromEntries(Object.entries(o.A ?? {}).filter(([n]) => !inR(+n))); window.FK_SHOTWHO = Object.fromEntries(Object.entries(o.W ?? {}).filter(([n]) => !inR(+n))); if (o.O) window.FK_LENSOUT = o.O; if (o.B) window.FK_BGOUT = o.B; if (o.C) window.FK_CAMCACHE = o.C; window.FK_LASTSHOT ??= null }, prevCk.state, ranges) }
      else console.log('checking every frame before drawing (nothing is drawn yet; usually under 2 minutes)...')
      if (OC) await page.evaluate(() => { window.FK_SHOTS ??= []; window.FK_SHOTAT ??= {}; window.FK_SHOTWHO ??= {}; window.FK_LASTSHOT ??= null })   // a check that starts mid-video sets up what frame 0 would
      const total = ranges.reduce((a, [x, y]) => a + y - x, 0); let doneF = 0
      for (const [r0, r1] of ranges) for (let n0 = r0; n0 < r1; n0 += 300) { bad = bad.concat(await page.evaluate((a, b) => window.checkFrames(a, b), n0, Math.min(r1, n0 + 300))); doneF += Math.min(r1, n0 + 300) - n0; process.stdout.write(`\rchecking ${Math.round((doneF / total) * 100)}%`) }
      if (RANGES) await page.evaluate(() => { if (window.FK_SHOTS) window.FK_SHOTS.sort((a, b) => a - b) })
      { const inRange = (n) => ranges.some(([a, b]) => n >= a && n < b), re = (await page.evaluate(() => { const M = window.FK_FIXMAX ?? {}, K = window.FK_FRAMEKEY ?? {}; return Object.keys(K).map(Number).filter((n) => (M[K[n]]?.score ?? 0) > 0.01).sort((a, b) => a - b) })).filter(inRange)
        if (re.length) { const again = []; for (let i = 0; i < re.length; i += 300) again.push(...(await page.evaluate((l) => window.recheckFrames(l), re.slice(i, i + 300))))
          // a shot where the planned position adds a problem drops its plan (it is drawn exactly as first checked); the others keep it
          const was = new Set(bad.map(([n]) => n)), worse = again.filter(([n]) => !was.has(n)).map(([n]) => n)
          const offKeys = await page.evaluate((l) => { const K = window.FK_FRAMEKEY, M = window.FK_FIXMAX, ks = [...new Set(l.map((n) => K[n]))]; for (const k of ks) if (M[k]) M[k].off = true; return ks }, worse)
          const K2 = await page.evaluate(() => window.FK_FRAMEKEY)
          const planned = new Set(re.filter((n) => !offKeys.includes(K2[n])))
          bad = bad.filter(([n]) => !planned.has(n)).concat(again.filter(([n]) => planned.has(n))) } }
      for (const [n, issues] of bad) { const b = BEATS.filter((x) => x.start <= n / FPS + 1e-6).pop(), c = { t: n / FPS, beat: (b?.index ?? 0) + 1, issues }; if (STRICT) clips.push(c); else note(c) }
      if (!STRICT && RANGES && prevCk?.problems) for (const c of prevCk.problems) if (!ranges.some(([a, b2]) => c.t * FPS >= a && c.t * FPS < b2)) note(c)   // the unchanged lines keep the notes they had
      if (!STRICT) bad = []
      if (!bad.length) console.log(`\rchecked ${RANGES ? ranges.reduce((a, [x, y]) => a + y - x, 0) : N} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${notes.length ? `${notes.length} frame(s) with notes (listed at the end)` : 'clean'}`)
      if (!bad.length) { const state = await page.evaluate(() => { try { return JSON.stringify({ M: window.FK_FIXMAX ?? null, K: window.FK_FRAMEKEY ?? null, S: window.FK_SHOTS ?? null, A: window.FK_SHOTAT ?? null, W: window.FK_SHOTWHO ?? null, O: window.FK_LENSOUT ?? null, B: window.FK_BGOUT ?? null, C: window.FK_CAMCACHE ?? null }) } catch { return null } }); globalThis.__ckState = state }   // saved once the pace and brightness checks below have passed too
      // the pace check: the playbook is about one shot a second and fast speech; slower videos feel flat, so they are refused
      // like a collision. story.json "pace": "<why>" allows a slower video on purpose (a calm story the person asked for).
      // limits by the story's kind (story.json "kind": comedy | town | school | chant | scary | own)
      const KINDS = { comedy: { avg: 1.4, max: 2.6, wps: 3.2, places: [2, 3], near: 45 }, school: { avg: 1.4, max: 2.6, wps: 3.2, places: [2, 2], near: 45 },
        chant: { avg: 1.4, max: 2.6, wps: 3.2, places: [3, 3], near: 45 }, town: { avg: 1.6, max: 3.0, wps: 3.0, places: [2, 3], near: 28 },
        scary: { avg: 2.0, max: 3.5, wps: 2.6, places: [0, 0], near: 45 }, own: { avg: 1.6, max: 3.0, wps: 3.0, places: [0, 0], near: 45 } }
      { const G = (await import('./genre.mjs')).GENRES[story.genre]; if (G) KINDS[story.genre] = { avg: G.shot * 1.3, max: G.shot * 2.6, wps: G.wps, places: G.onePlace >= 1 ? [0, 0] : [2, 2], near: 45 } }   // a genre's own pace (genre.mjs)
      const K0 = KINDS[story.genre] ?? KINDS[story.kind] ?? KINDS.comedy, TP = (await import('./taste.mjs')).resolveTaste(story.taste)?.pace, kk = Math.max(1, (TP?.shot ?? 1.1) / 1.1), K = { ...K0, avg: K0.avg * kk, max: K0.max * kk, wps: K0.wps / Math.max(1, (TP?.speed ?? 1)) * (TP?.shot > 1.6 ? 0.85 : 1) }   // a slower taste (a calm reference) moves the pace rules with it
      const shotAt = await page.evaluate(() => window.FK_SHOTAT ?? {})
      const shots = (await page.evaluate(() => window.FK_SHOTS ?? [])).filter((n, i, a) => !i || n - a[i - 1] >= FPS * 0.15), pace = []
      if (until >= DUR - 0.01 && !opt('--only')) pace.push(...checkPlanFilmed(story, BEATS, shots.map((n) => n / FPS), await page.evaluate(() => window.FK_SHOTWHO ?? {}), shots, FPS))
      if (shots.length && until >= DUR - 0.01 && !opt('--only')) {
        const starts = shots.map((n) => n / FPS).concat([until]), lens = starts.slice(1).map((s, i) => s - starts[i]), avg = until / shots.length
        if (avg < (story.kind === "chant" ? 0.5 : 0.8)) pace.push(`PACE: ${shots.length} shots in ${until.toFixed(0)} s, one every ${avg.toFixed(2)} s: too fast to follow (cuts at ${starts.slice(0, -1).map((x) => x.toFixed(1)).join(', ')} s). Hold each shot about a second (fewer d.cut words per line).`)
        if (avg > K.avg) pace.push(`PACE: ${shots.length} shots in ${until.toFixed(0)} s, one every ${avg.toFixed(1)} s. The playbook cuts about once a second: split each line into 2-3 shots with d.cut('word', 'word') and a different d.shot per part.`)
        const ending = DUR > 40 ? until * 0.82 : until   // a long video slows down for its ending: one held reveal is the playbook
        lens.forEach((l, i) => { if (l > K.max && starts[i] < ending) { const s = starts[i], b = BEATS.filter((x) => x.start <= s + 1e-6).pop(); pace.push(`PACE: line ${(b?.index ?? 0) + 1} holds one shot for ${l.toFixed(1)} s (from ${s.toFixed(1)} s). Cut it on a word in the middle.`) } })
      }
      try { const tm = JSON.parse(fs.readFileSync(path.join(ROOT, 'voice/timing.json'), 'utf8').replace(/^\uFEFF/, '')), words = (tm.lines ?? []).reduce((a, l) => a + (l.words?.length ?? 0), 0), wps = words / (tm.duration || 1)
        if (words > 8 && wps < K.wps) pace.push(`PACE: the voice is ${wps.toFixed(1)} words a second; the playbook is 3.8-5. Voice it again faster: node voice.mjs make --speed ${Math.min(1.4, 3.9 / wps).toFixed(2)} (then render again).`) } catch {}
      // places: the playbook moves around (a new place every few lines); a video that never leaves one spot feels flat
      { const need = DUR > 30 ? K.places[1] : DUR > 15 ? K.places[0] : 0, spots = []
        if (need > 1 && shots.length && until >= DUR - 0.01) {
          for (const n of shots) { const c = shotAt[n]; if (c && !spots.some((s) => Math.hypot(s[0] - c[0], s[1] - c[1]) < K.near)) spots.push(c) }
          if (spots.length && spots.length < need) pace.push(`PLACES: the whole ${DUR.toFixed(0)} s video happens in ${spots.length === 1 ? 'one place' : spots.length + ' places'}; this kind of story needs at least ${need}. Move some lines somewhere else (another room with indoor({ kind, at: [600, 0, 0] }), a world(...) spot, another part of the town ${K.near}+ studs away) and cut there.`) } }
      if (pace.length && !opt('--only')) { if (story.pace) console.log(`pace allowed (story.pace: ${story.pace}):\n` + pace.join('\n'))
        else if (process.argv.includes('--strict')) { console.log('\nREFUSED: slower or flatter than the playbook (pace or places).\n' + pace.slice(0, 8).join('\n')); await browser.close(); server.close(); process.exit(1) } else console.log('\nPACE NOTES (the video is still made; --strict refuses):\n' + pace.slice(0, 8).join('\n')) } }
    // 2b. the picture in 10-second pieces (out/.pieces). A render that was stopped (the computer slept, the session
    // restarted, the agent ran out of time) carries on from the last finished piece when the same command runs again;
    // any change to the story, the voice timing, the scenes or the engine starts it afresh.
    // 2a. how long will it take on this computer? Three frames from across the video are timed before the long render.
    // an incremental render (only some lines changed, or nothing the check depends on): no timing pass; the pieces that are
    // kept were measured and brightness-checked when they were drawn
    if (!clips.length && !(ck || RANGES)) { let ms = 0; const luma = [], steadyL = [], firstL = []
      // five spots across the video: the first frame at each spot pays a place's first-time cost (its room light capture,
      // textures onto the graphics card), the next one is the steady pace. Medians, so one heavy frame can't skew it.
      for (const u of [0.1, 0.3, 0.5, 0.7, 0.9]) { const n = Math.min(N - 2, Math.floor(u * N)); const a0 = Date.now(); await frame(n / FPS); const a1 = Date.now(); await frame((n + 1) / FPS); const a2 = Date.now(); steadyL.push(a2 - a1); firstL.push(Math.max(0, (a1 - a0) - (a2 - a1))); luma.push(await page.evaluate(() => window.FK_LUMA())) }
      const med = (A) => A.slice().sort((x, y) => x - y)[Math.floor(A.length / 2)], steady = med(steadyL), firstCost = med(firstL)
      const changes = (story.beats ?? []).reduce((k, b, i, B) => k + (i === 0 || (b.place ?? b.scene) !== (B[i - 1].place ?? B[i - 1].scene) ? 1 : 0), 0) || BEATS.length
      ms = steady * 3   /* the first frame of a place loads everything onto the graphics card (many times slower on a weak one): time the next one */
      const mins = (steady * N * 1.85 + firstCost * changes) / 60000 + 0.5,   /* x1.85: saving each frame into the video and checking it (measured on an M1 and an Intel laptop: the timed frames alone run about twice as fast as the real render) */   /* every frame at the steady pace, each place's first-time cost once, a small margin, plus the sound mix */ eta = mins < 1.5 ? 'about a minute' : mins < 90 ? `about ${Math.round(mins)} minutes` : `about ${(mins / 60).toFixed(1)} hours`
      globalThis.__est = { firstCost, changes, printed: false }
      console.log(`ESTIMATE (first guess): ${eta} from now to finish this ${until.toFixed(0)} s video on this computer (${ms < 3000 ? (3000 / ms).toFixed(1) + ' frames a second' : (ms / 3000).toFixed(1) + ' s a frame'}${softGL ? ', no graphics card' : ''}).${mins > 25 && !draftFps ? ' For a quick look first: node render.mjs video --draft (half the frames, half the time).' : ''}`)
      // too dark: the playbook is bright midday; night is for scary stories (or when the person asked: story.json "dark")
      const L = luma.reduce((x, y) => x + y, 0) / Math.max(1, luma.length)
      console.log(`brightness: ${L.toFixed(0)} of 255 (the playbook's daylight is about 110+)`)
      if (!['scary', 'town'].includes(story.kind ?? 'comedy') && !['horror', 'heist', 'adventure', 'heartfelt'].includes(story.genre) && !story.dark && !(story.beats ?? []).some((b) => ['night', 'evening'].includes(b.time)) && !(story.places ?? []).some((p) => p.time === 'night' || p.theme === 'night') && L < 65 && process.argv.includes('--strict'))   /* a place the story itself sets at night is a night scene asked for */ { console.log(`\nREFUSED: the video is too dark (brightness ${L.toFixed(0)} of 255; the playbook is bright midday, about 110+). Use daylight: world(...) with theme sunny or pastel, rooms with mood('day'), no 'night' tone. Night is only for a scary story (kind "scary"); if the person asked for a night scene, add "dark": "<their reason>" to story.json.`); await browser.close(); server.close(); process.exit(1) } }
    if (globalThis.__ckState && !clips.length && !opt('--only')) { fs.mkdirSync(path.dirname(ckFile), { recursive: true }); fs.writeFileSync(ckFile, JSON.stringify({ hash: ckHash, shared: sharedCk, lines: lineFP, state: globalThis.__ckState, problems: notes })) }
    const skip = clips.length > 0, SEG = Math.max(1, Math.round(10 * FPS)), segDir = path.join(ROOT, 'out', '.pieces'), segs = []
    let code = skip ? 1 : 0
    if (!skip) {
      // fingerprints per piece: a piece is drawn again only when something it shows changed (the lines playing in it, their
      // timing) or something every piece shares (the engine, the places and people, the voice, the size). A fix to one line
      // redraws its 10 s, not the whole video. Scenes that are not the director's plan keep one fingerprint for everything.
      const { createHash } = await import('node:crypto'), h = createHash('sha1')
      const walk = (d) => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : /\.(js|mjs|json|png)$/.test(e.name) ? [path.join(d, e.name)] : []) : []
      let PLANJ = null; try { const src = fs.readFileSync(path.join(ROOT, 'scenes', `${BEATS[0]?.scene ?? 'story'}.js`), 'utf8'), a = src.indexOf('director('); if (a >= 0) PLANJ = JSON.parse(src.slice(a + 9, src.lastIndexOf(')'))) } catch { PLANJ = null }
      const TL = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'voice/timing.json'), 'utf8').replace(/^\uFEFF/, '')).lines } catch { return null } })()
      const shared = [path.join(ROOT, 'voice/mouth.json'), path.join(ROOT, 'engine.js'), ...walk(path.join(ROOT, 'lib')), ...walk(path.join(ROOT, 'custom')), ...walk(path.join(ROOT, 'characters'))].concat(PLANJ && TL ? [] : [path.join(ROOT, 'story.json'), path.join(ROOT, 'voice/timing.json'), ...walk(path.join(ROOT, 'scenes'))])
      for (const f of shared.sort()) if (fs.existsSync(f)) h.update(f).update(fs.readFileSync(f))
      if (PLANJ && TL) h.update(JSON.stringify({ ...PLANJ, lines: undefined, anim: undefined })).update(String(TL.length))   // the move library goes per line (animUsed): a new gesture redraws only the lines that use it
      const print = h.update(`${RES}:${LITE}:${FPS}:${N}:${page.viewport()?.width ?? 0}`).digest('hex').slice(0, 12), stamp = path.join(segDir, 'print.txt')
      // --only 30-36: redraw only the pieces covering those seconds (a fix known to touch one moment); every other piece is
      // kept as it was drawn, whatever changed
      const ONLY = (() => { const v = opt('--only'); if (!v) return null; const [a, b] = String(v).split('-').map(Number); return [a, isFinite(b) ? b : a] })()
      const keptAny = (i) => { try { return fs.readdirSync(segDir).filter((f) => f.startsWith(`piece-${String(i).padStart(4, '0')}-`) && f.endsWith('.mp4')).map((f) => path.join(segDir, f))[0] ?? null } catch { return null } }
      const pieceFile0 = (i, n0, n1) => { if (ONLY && (n1 / FPS < ONLY[0] || n0 / FPS > ONLY[1])) { const k = keptAny(i); if (k && fs.existsSync(k.replace(/\.mp4$/, '.json'))) return k } return pieceFileX(i, n0, n1) }
      const pieceFile = pieceFile0
      const pieceFileX = (i, n0, n1) => { if (!PLANJ || !TL) return path.join(segDir, `piece-${String(i).padStart(4, '0')}-${print}.mp4`); const mg = lineAligned ? -0.01 : 0.6, a = n0 / FPS - mg, b = n1 / FPS + mg, h2 = createHash('sha1').update(print)
        TL.forEach((l, k) => { const end = TL[k + 1]?.start ?? l.end + 1; if (l.start < b && end > a) h2.update(JSON.stringify(PLANJ.lines[k] ?? null)).update(JSON.stringify(l)).update(JSON.stringify(animUsed(PLANJ.lines[k]))) }); return path.join(segDir, `piece-${String(i).padStart(4, '0')}-${h2.digest('hex').slice(0, 12)}.mp4`) }
      fs.mkdirSync(segDir, { recursive: true }); fs.writeFileSync(stamp, print)
      // v3.8: one piece per line (cut where each line starts), so editing a line redraws only that line. Without the
      // director's plan and the voice timing: 10-second pieces as before.
      const PIECES = (() => { if (!PLANJ || !TL || TL.length < 2) { const a = []; for (let n0 = 0; n0 < N; n0 += SEG) a.push([n0, Math.min(N, n0 + SEG)]); return a }
        const cuts = [0, ...TL.slice(1).map((l) => Math.round(l.start * FPS)).filter((n) => n > 0 && n < N), N]; const a = []; for (let k = 0; k < cuts.length - 1; k++) if (cuts[k + 1] > cuts[k]) a.push([cuts[k], cuts[k + 1]]); return a })()
      const lineAligned = !!(PLANJ && TL && TL.length >= 2)
      if (ONLY) for (const [i, [n0, n1]] of PIECES.entries()) { if (!(n1 / FPS < ONLY[0] || n0 / FPS > ONLY[1])) for (const f of fs.readdirSync(segDir)) if (f.startsWith(`piece-${String(i).padStart(4, '0')}-`)) fs.rmSync(path.join(segDir, f), { force: true }) }
      const t0 = Date.now(); let drawn = 0, kept = 0, lastTick = 0
      // several pages draw different 10-second pieces at the same time (every frame depends only on its time, so the
      // pieces don't need each other): the way browser video renderers use all the cores. --workers N sets how many;
      // by default 2 on a computer with 8+ cores and 8 GB, 3 with 12+ cores and 16 GB, else 1 (no graphics card: 1).
      const os = await import('node:os'), WK = opt('--workers') ? Math.max(1, Math.min(4, Number(opt('--workers')) || 1)) : 1   /* off by default for now: two pages drew black frames on an M1 (being fixed); --workers 2 to try it */
      if (WK > 1) {
        const todo = [], pieceEv = []
        for (const [i, [n0, n1]] of PIECES.entries()) { const seg = pieceFile(i, n0, n1), evf = seg.replace(/\.mp4$/, '.json'); segs.push(seg)
          if (fs.existsSync(seg) && fs.existsSync(evf)) { pieceEv[i] = JSON.parse(fs.readFileSync(evf, 'utf8').replace(/^\uFEFF/, '')); kept += n1 - n0 } else todo.push({ i, n0, n1, seg, evf }) }
        const fix = await page.evaluate(() => { try { return JSON.stringify({ M: window.FK_FIXMAX ?? null, K: window.FK_FRAMEKEY ?? null, S: window.FK_SHOTS ?? null, A: window.FK_SHOTAT ?? null, W: window.FK_SHOTWHO ?? null, O: window.FK_LENSOUT ?? null, B: window.FK_BGOUT ?? null, C: window.FK_CAMCACHE ?? null }) } catch { return null } })
        const pages = [page]; if (fix) for (let w = 1; w < Math.min(WK, todo.length); w++) { const p2 = await openPage(); await p2.evaluate((x) => { const o = JSON.parse(x); if (o.M) window.FK_FIXMAX = o.M; if (o.K) window.FK_FRAMEKEY = o.K; if (o.S) window.FK_SHOTS = o.S; if (o.A) window.FK_SHOTAT = o.A; if (o.W) window.FK_SHOTWHO = o.W; if (o.O) window.FK_LENSOUT = o.O; if (o.B) window.FK_BGOUT = o.B; if (o.C) window.FK_CAMCACHE = o.C }, fix); pages.push(p2) }
        console.log(`\ndrawing with ${pages.length} pages at once (${todo.length} pieces${kept ? `, ${Math.round(kept / FPS)} s already drawn` : ''})`)
        let piecesDone = 0, failed = 0
        const work = async (p) => { while (todo.length && !clips.length && !failed) { const job = todo.shift(), evs = []
          const sa = args.slice(0, -1).filter((x, k, A) => x !== '-t' && A[k - 1] !== '-t'), ff = spawn(FF, [...sa, job.seg + '.tmp.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] })
          for (let n = job.n0; n < job.n1; n++) { const buf = Buffer.from(await p.evaluate((v) => window.frame(v), n / FPS), 'base64'), [issues, ev] = await p.evaluate(() => [window.FK_ISSUES ?? [], window.FK_EVENTS ?? []])
            if (issues.length) { const b = BEATS.filter((x) => x.start <= n / FPS + 1e-6).pop(), c = { t: n / FPS, beat: (b?.index ?? 0) + 1, issues }; if (STRICT) clips.push(c); else note(c) }
            evs.push(...ev); if (!ff.stdin.write(buf)) await once(ff.stdin, 'drain'); drawn++ }
          ff.stdin.end(); const [c] = await once(ff, 'close'); if (c !== 0) failed = c
          if (c === 0 && !clips.length) { fs.renameSync(job.seg + '.tmp.mp4', job.seg); fs.writeFileSync(job.evf, JSON.stringify(evs)) } else fs.rmSync(job.seg + '.tmp.mp4', { force: true })
          pieceEv[job.i] = evs; piecesDone++
          const el = (Date.now() - t0) / 60000, left = (el / drawn) * (N - kept - drawn)
          process.stdout.write(`\rdrawing ${Math.round(((kept + drawn) / N) * 100)}%  (${(drawn / ((Date.now() - t0) / 1000)).toFixed(1)} frames a second, about ${Math.max(1, Math.round(left))} min left)   `) } }
        await Promise.all(pages.map(work)); code = failed
        for (const p2 of pages.slice(1)) await p2.close().catch(() => {})
        for (const ev of pieceEv) if (ev) events.push(...ev)
      }
      for (const [i, [n0, n1]] of PIECES.entries()) { if (WK !== 1 || code !== 0) break
        const seg = pieceFile(i, n0, n1), evf = seg.replace(/\.mp4$/, '.json'); segs.push(seg)
        if (fs.existsSync(seg) && fs.existsSync(evf)) { events.push(...JSON.parse(fs.readFileSync(evf, 'utf8').replace(/^\uFEFF/, ''))); kept += n1 - n0; continue }
        if (kept && !drawn) console.log(`\rcarrying on from ${(n0 / FPS).toFixed(0)}s (the earlier part is already drawn)        `)
        const sa = args.slice(0, -1).filter((x, k, A) => x !== '-t' && A[k - 1] !== '-t'), ff = spawn(FF, [...sa, seg + '.tmp.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] }), evs = []
        for (let n = n0; n < n1; n++) {
          const buf = Buffer.from(await frame(n / FPS), 'base64')
          const [issues, ev] = await page.evaluate(() => [window.FK_ISSUES ?? [], window.FK_EVENTS ?? []])
          if (issues.length) { const b = BEATS.filter((x) => x.start <= n / FPS + 1e-6).pop(), c = { t: n / FPS, beat: (b?.index ?? 0) + 1, issues }; if (STRICT) clips.push(c); else note(c) }
          evs.push(...ev)
          if (!ff.stdin.write(buf)) await once(ff.stdin, 'drain')
          drawn++
          if (globalThis.__est && !globalThis.__est.printed && drawn >= Math.min(N - kept, FPS * 3)) { globalThis.__est.printed = true   /* the real pace (drawing, saving, checking each frame), measured on the first 3 s */
            const per = Math.max(10, (Date.now() - t0 - globalThis.__est.firstCost) / drawn), left = (per * (N - kept - drawn) + globalThis.__est.firstCost * Math.max(0, globalThis.__est.changes - 1) * 0.7) / 60000 + 0.4
            console.log(`\nESTIMATE: ${left < 1.5 ? 'about a minute' : left < 90 ? `about ${Math.round(left)} minutes` : `about ${(left / 60).toFixed(1)} hours`} from now to finish (measured on the first ${Math.round(drawn / FPS)} s drawn: ${(1000 / per).toFixed(1)} frames a second).`) }
          if (n % FPS === 0) { const now = Date.now(), recent = lastTick ? (now - lastTick) / FPS : 0; lastTick = now; globalThis.__pace = globalThis.__pace ? globalThis.__pace * 0.8 + recent * 0.2 : recent || (now - t0) / drawn; const left = (0.5 * (now - t0) / drawn + 0.5 * globalThis.__pace) * (N - kept - drawn) * 1.1 / 60000;   /* a smoothed pace (the first second of a new scene is slow: building it), so the countdown goes down steadily */ process.stdout.write(`\rrendering ${Math.round((n / N) * 100)}%  (${(n / FPS).toFixed(0)}s of ${DUR.toFixed(0)}s${drawn > FPS * 2 ? `, about ${left < 1 ? 'under a minute' : Math.round(left) + ' min'} left` : ''})   `) }
        }
        ff.stdin.end(); const [c] = await once(ff, 'close'); code = c
        if (c === 0 && !clips.length) { fs.renameSync(seg + '.tmp.mp4', seg); fs.writeFileSync(evf, JSON.stringify(evs)) } else fs.rmSync(seg + '.tmp.mp4', { force: true })
        events.push(...evs)
        if (clips.length) break
      }
      if (code === 0 && !clips.length) {   // join the pieces (no re-encode)
        const list = path.join(segDir, 'list.txt'); fs.writeFileSync(list, segs.map((f) => `file '${f.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'))
        code = spawnSync(FF, ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-t', until.toFixed(3), pictureFile]).status ?? 1
      }
    }
    if (ck?.problems && !notes.length) for (const c of ck.problems) note(c)   // nothing changed since the last check: its notes still stand
    { const pf = path.join(ROOT, 'out', 'problems.txt'); notes.sort((a, b) => a.t - b.t); const groups = []; for (const c of notes) { const k = c.beat + '|' + c.issues.join('|'), g = groups.at(-1); if (g && g.k === k && c.t - g.t1 < 0.2) g.t1 = c.t; else groups.push({ k, t0: c.t, t1: c.t, beat: c.beat, issues: c.issues }) }
      const lines = groups.map((g) => `line ${g.beat}, ${g.t0.toFixed(2)}-${(g.t1 + 1 / FPS).toFixed(2)} s: ${g.issues.join('; ')}`)
      if (lines.length) { fs.mkdirSync(path.dirname(pf), { recursive: true }); fs.writeFileSync(pf, lines.join('\n') + '\n'); console.log(`\nNOTES (${lines.length}): the video was made; these moments may not read well (out/problems.txt). Fix the ones that matter in one pass, check each with: node render.mjs line <n>\n  ${lines.slice(0, 20).join('\n  ')}${lines.length > 20 ? `\n  ... ${lines.length - 20} more in out/problems.txt` : ''}`) } else fs.rmSync(pf, { force: true }) }
    // --strict: any frame problem blocks the video. Group frames with the same problems.
    if (clips.length) {
      fs.rmSync(pictureFile, { force: true })
      console.log(`\nREFUSED: ${clips.length} frame(s) have problems (parts passing through each other, or a framing problem). Fix them, check with stills, render again.`)
      let last = ''
      for (const c of clips) { const k = c.beat + c.issues.join('|'); if (k !== last) console.log(`CLIP at ${c.t.toFixed(2)}s (beat ${c.beat}): ${c.issues.join('; ')}`); last = k }
      process.exitCode = 1
    } else if (code === 0) {
      // 3. the sound effects (one per thing that appears, out/sfx-plan.json), mixed onto the soundtrack, then picture + sound
      let audio = base
      if (base && story.sfx !== false) {
        try {
          const { planSfx, savePlan } = await import('./audio/sfx-plan.mjs'), { mixSfx } = await import('./audio/sfx-mix.mjs')
          const plan = planSfx(events.filter((e) => e.at <= until)); savePlan(ROOT, plan)
          audio = mixSfx(base, voice, plan, path.join(ROOT, 'out', 'final.wav')); console.log(`\nsfx: ${plan.length} sounds (out/sfx-plan.json)`)
        } catch (e) { console.error('\nsfx skipped:', e.message) }
      }
      const mux = audio ? ['-i', pictureFile, '-i', audio, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest'] : ['-i', pictureFile, '-c', 'copy']
      const m = spawnSync(FF, ['-v', 'error', '-y', ...mux, '-movflags', '+faststart', partFile])
      fs.rmSync(pictureFile, { force: true })
      // the flicker check, on the finished picture: a frame that differs sharply from the frames on both sides of it while
      // those two match each other is a blink (something shown and hidden on alternate frames, a fade stepping back and
      // forth, two surfaces fighting). Every blink is listed with its time; out/flicker.json keeps them.
      const flickerCheck = (file) => { try { const w = 64, h = Math.round(64 * 16 / 9), r = spawnSync(FF, ['-v', 'error', '-i', file, '-vf', `scale=${w}:${h},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 30 }); const buf = r.stdout, n = Math.floor(buf.length / (w * h)), d = (a, b) => { let s = 0; for (let i = 0; i < w * h; i++) s += Math.abs(buf[a * w * h + i] - buf[b * w * h + i]); return s / (w * h) }, hits = []
        for (let i = 1; i < n - 1; i++) { const a = d(i, i - 1), b = d(i + 1, i), c = d(i + 1, i - 1); if (a > 6 && b > 6 && c < Math.min(a, b) * 0.35) hits.push(+(i / FPS).toFixed(2)) }
        fs.writeFileSync(path.join(ROOT, 'out', 'flicker.json'), JSON.stringify(hits)); if (hits.length) { const groups = []; for (const t of hits) { const g = groups[groups.length - 1]; if (g && t - g[1] < 0.3) g[1] = t; else groups.push([t, t]) } console.log(`\nFLICKER: ${hits.length} blinking frame(s), at ${groups.slice(0, 12).map(([a, b]) => a === b ? `${a}s` : `${a}-${b}s`).join(', ')} (out/flicker.json). Look at those moments; it is an engine problem to report, not the story's.`) } else console.log('\nflicker check: no blinking frames') } catch (e) { console.log('flicker check skipped:', e.message) } }
      if (m.status === 0) flickerCheck(partFile)
      if (m.status === 0) { fs.renameSync(partFile, outFile); try { const keep = new Set(segs.flatMap((f) => [path.basename(f), path.basename(f).replace(/\.mp4$/, '.json')])); for (const f of fs.readdirSync(segDir)) if (/^piece-/.test(f) && !keep.has(f)) fs.rmSync(path.join(segDir, f), { force: true }) } catch {}   /* the finished pieces stay: a fix to one line redraws only its pieces next time (out-of-date ones go) */ if (until >= DUR - 0.01) addHistory(story, built, usedModels, ROOT); console.log(`\rDone: ${path.relative(ROOT, outFile)} (${until.toFixed(1)}s)            \nThe video is here: ${outFile}`) } else console.log('\nmuxing failed: ' + (m.stderr?.toString().slice(-300) ?? ''))
    }
    else console.log(`\nffmpeg failed (${code})`)
  }
    // always end: a browser that won't close or a kept-open connection must never keep this render (and its lock) alive
  await Promise.race([browser.close().catch(() => {}), new Promise((ok) => setTimeout(ok, 8000))])
  server.closeAllConnections?.(); server.close()
  process.exit(process.exitCode ?? 0)
}
