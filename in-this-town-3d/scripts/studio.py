#!/usr/bin/env python3
"""In-This-Town 3D — timing, audio and assembly CLI (needs: python3, numpy, ffmpeg; faster-whisper recommended).

  studio.py init     <project>                       create folders (audio/, build/, out/, sfx/)
  studio.py script   <project>                       script.txt -> build/vo_script.txt (clean text for the TTS) + length estimate
  studio.py align    <project> [--audio audio/vo.mp3] [--model base.en] [--no-whisper] [--srt file.srt]
                                                     voice-over -> build/words.json + build/chunks.json (word-exact timing)
  studio.py chunks   <project>                       print the chunk timeline again (for writing story.json)
  studio.py mix      <project> [--music-db -21] [--amb-db -30] [--sfx-db 0] [--no-music] [--no-amb]
                                                     VO + sound events + generated music + ambience -> build/mix.wav (-14 LUFS)
  studio.py encode   <project> [--crf 18] [--preset veryfast]
                                                     frames + mix -> out/<title>.mp4
  studio.py estimate <project> [--wps 3.1]           (testing only) fake word timing without a voice-over
  studio.py sfx-pack                                 regenerate the bundled sound effects
"""
import json, os, re, sys, subprocess, math, random, difflib, shutil

HERE = os.path.dirname(os.path.abspath(__file__)); SKILL = os.path.dirname(HERE)
sys.path.insert(0, HERE)
SR = 44100
AUDIO_EXT = ('.mp3', '.wav', '.m4a', '.ogg', '.flac', '.aac', '.opus', '.webm')

def args_of(argv):
    pos, opt = [], {}; i = 0
    while i < len(argv):
        a = argv[i]
        if a.startswith('--'):
            k = a[2:]
            if i + 1 < len(argv) and not argv[i + 1].startswith('--'): opt[k] = argv[i + 1]; i += 1
            else: opt[k] = True
        else: pos.append(a)
        i += 1
    return pos, opt
def need_numpy():
    try:
        import numpy as np; return np
    except ImportError: sys.exit('numpy is required: pip install numpy')
def ffmpeg_decode(path, sr=SR):
    np = need_numpy(); raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(sr), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()
def write_wav(path, x, sr=SR):
    np = need_numpy(); import wave
    x = np.clip(x, -1, 1)
    if x.ndim == 1: x = np.stack([x, x], 1)
    with wave.open(path, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((x * 32767).astype('<i2').tobytes())
def B(proj, *p): return os.path.join(proj, 'build', *p)

# ------------------------------------------------------------------ script
def read_script(proj):
    p = os.path.join(proj, 'script.txt')
    if not os.path.exists(p): sys.exit('script.txt missing in ' + proj)
    return open(p, encoding='utf-8').read()
def clean_text(s):
    s = re.sub(r'^\s*#.*$', '', s, flags=re.M)                  # comment / notes lines
    s = re.sub(r'\[[^\]]*\]', '', s)                             # [shot notes]
    return s.replace('**', '').replace('*', '')
WORD_RE = re.compile(r"\*\*[^*]+\*\*|\*[^*]+\*|[^\s*]+")
def script_words(txt):
    """-> [{text, w, hl}] ; *x* = highlight 1, **x** = highlight 2 (multi-word marks are split)."""
    txt = re.sub(r'^\s*#.*$', '', txt, flags=re.M); txt = re.sub(r'\[[^\]]*\]', ' ', txt)
    out = []
    for m in WORD_RE.finditer(txt):
        tok = m.group(0); hl = 2 if tok.startswith('**') else 1 if tok.startswith('*') else 0
        inner = tok.strip('*')
        for part in inner.split():
            for p in re.split(r'(?<=[a-zA-Z])[—–](?=[a-zA-Z])', part):
                n = norm(p)
                if not n:
                    if out: out[-1]['text'] += p
                    continue
                out.append({'text': p, 'w': n, 'hl': hl})
    return out
def norm(w): return re.sub(r"[^a-z0-9']", '', w.lower().replace('’', "'")).strip("'")
def syl(word):
    w = re.sub(r'[^a-z]', '', word.lower())
    if re.search(r'\d', word): return max(2, len(re.sub(r'\D', '', word)) * 1.5)
    if not w: return 1.0
    n = len(re.findall(r'[aeiouy]+', w)); n -= 1 if w.endswith('e') and n > 1 and not w.endswith(('le', 'ee')) else 0
    return max(1, n) + .1 * len(w) / 4
def cmd_script(proj):
    txt = clean_text(read_script(proj)); txt = re.sub(r'[ \t]+', ' ', txt); txt = re.sub(r'\n{3,}', '\n\n', txt).strip()
    os.makedirs(B(proj), exist_ok=True); open(B(proj, 'vo_script.txt'), 'w', encoding='utf-8').write(txt + '\n')
    n = len(script_words(read_script(proj)))
    print(txt); print(f'\n--- {n} words  ≈ {n / 3.1:.0f}–{n / 2.7:.0f} s of narration (Fish Audio "In this town" pace ≈ 2.8–3.1 words/s)')

# ------------------------------------------------------------------ transcription (faster-whisper / openai-whisper)
def transcribe(wav16, model, prompt):
    try: return _transcribe(wav16, model, prompt)
    except Exception as e:
        print(f'  speech recognition failed ({type(e).__name__}: {str(e).splitlines()[0][:160] if str(e) else ""}) → using energy-based timing instead')
        return None, None
def _transcribe(wav16, model, prompt):
    try:
        from faster_whisper import WhisperModel
        m = WhisperModel(model, device='auto', compute_type='int8')
        segs, info = m.transcribe(wav16, language='en', word_timestamps=True, vad_filter=False, initial_prompt=prompt[:900], beam_size=5, condition_on_previous_text=False)
        out = [{'w': w.word.strip(), 'start': float(w.start), 'end': float(w.end)} for s in segs for w in (s.words or [])]
        return out, 'faster-whisper:' + model
    except ImportError: pass
    try:
        import whisper
        m = whisper.load_model(model.replace('.en', '') if model.startswith('large') else model)
        r = m.transcribe(wav16, language='en', word_timestamps=True, initial_prompt=prompt[:900])
        out = [{'w': w['word'].strip(), 'start': float(w['start']), 'end': float(w['end'])} for s in r['segments'] for w in s.get('words', [])]
        return out, 'openai-whisper:' + model
    except ImportError: return None, None

def align_to_script(words, src):
    """Map each script word onto recognized words (difflib on normalized tokens); interpolate the rest by syllables."""
    a = [w['w'] for w in words]; b = [norm(x['w']) for x in src]
    sm = difflib.SequenceMatcher(None, a, b, autojunk=False); T = [None] * len(words); equal = 0
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == 'equal':
            for k in range(i2 - i1): T[i1 + k] = (src[j1 + k]['start'], src[j1 + k]['end']); equal += 1
        elif tag == 'replace':
            if i2 - i1 == j2 - j1:
                for k in range(i2 - i1): T[i1 + k] = (src[j1 + k]['start'], src[j1 + k]['end'])
            else:  # spread script words across the recognized span
                s0, s1 = src[j1]['start'], src[j2 - 1]['end']; ws = [syl(words[k]['text']) for k in range(i1, i2)]; tot = sum(ws); t = s0
                for k, wgt in zip(range(i1, i2), ws): d = (s1 - s0) * wgt / tot; T[k] = (t, t + d); t += d
    # fill gaps (script words the recognizer missed) between known neighbours
    n = len(T); i = 0
    while i < n:
        if T[i] is not None: i += 1; continue
        j = i
        while j < n and T[j] is None: j += 1
        lo = T[i - 1][1] if i > 0 else (T[j][0] - .3 * (j - i) if j < n else 0)
        hi = T[j][0] if j < n else lo + .32 * (j - i)
        ws = [syl(words[k]['text']) for k in range(i, j)]; tot = sum(ws) or 1; t = max(0, lo)
        for k, wgt in zip(range(i, j), ws): d = max(.05, (hi - lo) * wgt / tot); T[k] = (t, t + d); t += d
        i = j
    # monotonic clean-up
    for k in range(1, n):
        s, e = T[k]; ps, pe = T[k - 1]
        if s < ps + .03: s = ps + .03
        T[k] = (s, max(e, s + .05))
    return T, equal / max(1, len(words))

# ------------------------------------------------------------------ energy fallback (no recognizer available)
def speech_segments(x, sr=16000):
    np = need_numpy(); hop = int(sr * .01); win = int(sr * .03); n = max(1, (len(x) - win) // hop)
    e = np.array([np.sqrt(np.mean(x[i * hop:i * hop + win] ** 2) + 1e-12) for i in range(n)]); db = 20 * np.log10(e + 1e-9)
    dbs = np.convolve(db, np.ones(5) / 5, mode='same'); floor = np.percentile(dbs, 10); peak = np.percentile(dbs, 95)
    act = dbs > floor + max(6, (peak - floor) * .28); segs = []; i = 0
    while i < n:
        if act[i]:
            j = i
            while j < n and act[j]: j += 1
            segs.append([i * .01, j * .01]); i = j
        else: i += 1
    merged = []
    for s in segs:
        if merged and s[0] - merged[-1][1] < .07: merged[-1][1] = s[1]
        else: merged.append(s)
    return [s for s in merged if s[1] - s[0] > .05]
def align_by_energy(words, x):
    """Fallback without a recognizer: DP-match detected pauses to likely word boundaries (sentence > comma > phrase),
    then distribute words inside each speech stretch by syllable weight."""
    np = need_numpy(); segs = speech_segments(x)
    if not segs: sys.exit('no speech detected in the audio')
    K = len(words) - 1
    if K <= 0: return [(segs[0][0], segs[-1][1])]
    wts = [syl(w['text']) for w in words]; cum = np.cumsum([0] + wts); tot = cum[-1]
    seg_d = [b - a for a, b in segs]; Ts = sum(seg_d)
    gaps = []; acc = 0
    for i in range(len(segs) - 1): acc += seg_d[i]; gaps.append({'s': acc / Ts, 'len': segs[i + 1][0] - segs[i][1], 'i': i})
    def bscore(k):
        t = words[k]['text']
        if re.search(r'[.!?…]["”’)]?$', t): return 1.0
        if re.search(r'[,;:—–]["”’)]?$', t): return .6
        return .06
    BS = [bscore(k) for k in range(K)]; bpos = [cum[k + 1] / tot for k in range(K)]
    J = len(gaps); GS = [min(g['len'], .45) / .45 for g in gaps]; INF = 1e18
    dp = np.full((J + 1, K + 1), INF); bt = np.zeros((J + 1, K + 1), dtype=np.int8); dp[0, 0] = 0
    A = 80.0
    for i in range(J + 1):
        for k in range(K + 1):
            if i == 0 and k == 0: continue
            best = INF; how = 0
            if i > 0 and k > 0:
                c = dp[i - 1, k - 1] + A * (bpos[k - 1] - gaps[i - 1]['s']) ** 2 - 1.4 * GS[i - 1] * BS[k - 1]
                if c < best: best, how = c, 1
            if k > 0:
                c = dp[i, k - 1] + 1.0 * BS[k - 1]
                if c < best: best, how = c, 2
            if i > 0:
                c = dp[i - 1, k] + .2 + 1.1 * GS[i - 1]
                if c < best: best, how = c, 3
            dp[i, k] = best; bt[i, k] = how
    anchors = {}; i, k = J, K
    while i > 0 or k > 0:
        h = bt[i, k]
        if h == 1: anchors[k - 1] = gaps[i - 1]; i -= 1; k -= 1
        elif h == 2: k -= 1
        else: i -= 1
    def s2r(sv):
        sv = min(max(sv, 0), 1) * Ts; acc = 0
        for a, b in segs:
            if sv <= acc + (b - a) + 1e-9: return a + (sv - acc)
            acc += b - a
        return segs[-1][1]
    keys = sorted(anchors); pts = [(-1, 0.0)] + [(k, anchors[k]['s']) for k in keys] + [(K, 1.0)]
    bs = []
    for k in range(K):
        if k in anchors: bs.append(anchors[k]['s']); continue
        lo = max(p for p in pts if p[0] < k); hi = min(p for p in pts if p[0] > k)
        wlo = cum[lo[0] + 1] if lo[0] >= 0 else 0; whi = cum[hi[0] + 1] if hi[0] < K else tot
        f = (cum[k + 1] - wlo) / max(1e-9, whi - wlo); bs.append(lo[1] + (hi[1] - lo[1]) * f)
    out = []
    for i, w in enumerate(words):
        st = segs[0][0] if i == 0 else segs[anchors[i - 1]['i'] + 1][0] if (i - 1) in anchors else s2r(bs[i - 1])
        en = segs[-1][1] if i == K else segs[anchors[i]['i']][1] if i in anchors else s2r(bs[i])
        out.append((st, max(en, st + .05)))
    print(f'  energy timing: {len(segs)} speech stretches, {len(anchors)} pauses matched to sentence/comma ends')
    return out

# ------------------------------------------------------------------ chunks (caption groups of 1–3 words)
FUNC = set('a an the to of in on at my his her our your their and or but so for with from is was are were be by as it its'.split())
def make_chunks(W, max_words=3, max_chars=16):
    chunks = []; cur = []
    def flush():
        if cur: chunks.append(list(cur)); cur.clear()
    for i, w in enumerate(W):
        cur.append(i)
        nxt = W[i + 1] if i + 1 < len(W) else None
        chars = sum(len(W[k]['text']) + 1 for k in cur)
        gap = (nxt['start'] - w['end']) if nxt else 9
        stop = bool(re.search(r'[.!?…:;]["”’)]?$', w['text'])); comma = bool(re.search(r'[,—–-]["”’)]?$', w['text']))
        if not nxt or stop or gap > .28 or (comma and len(cur) >= 1) or len(cur) >= max_words: flush(); continue
        if nxt and chars + len(nxt['text']) > max_chars: flush(); continue
        if nxt and nxt['hl'] and not w['hl'] and len(cur) >= 2 and w['w'] not in FUNC: flush(); continue          # highlighted word starts its own chunk
        if len(cur) == 2 and nxt and w['w'] not in FUNC and nxt['w'] in FUNC and i + 2 < len(W) and not re.search(r'[.!?,]$', nxt['text']): flush(); continue
    flush()
    # never end a chunk on a function word ("to the" | "academy"): push it into the next chunk
    for k in range(len(chunks) - 1):
        while len(chunks[k]) > 1 and W[chunks[k][-1]]['w'] in FUNC and len(chunks[k + 1]) < max_words and not re.search(r'[.!?,;:]$', W[chunks[k][-1]]['text']):
            chunks[k + 1].insert(0, chunks[k].pop())
    # merge lone function words forward ("the" + "town")
    out = []
    for c in chunks:
        if out and len(out[-1]) == 1 and W[out[-1][0]]['w'] in FUNC and len(c) < max_words and not re.search(r'[.!?,]$', W[out[-1][0]]['text']): out[-1] += c
        else: out.append(c)
    return out
def disp(t):  # caption text: drop trailing commas/periods, keep ? and !
    return re.sub(r'[.,;:…]+(["”’)]?)$', r'\1', t).replace('"', '').replace('“', '').replace('”', '')
def save_timing(proj, W, total, source, match=None):
    for w in W: w['start'] = round(w['start'], 3); w['end'] = round(w['end'], 3); w['raw'] = w['text']; w['text'] = disp(w['text'])
    groups = make_chunks([{**w, 'text': w['raw']} for w in W])
    chunks = []
    for g in groups:
        txt = ' '.join(('**' + W[k]['raw'] + '**') if W[k]['hl'] == 2 else ('*' + W[k]['raw'] + '*') if W[k]['hl'] == 1 else W[k]['raw'] for k in g)
        chunks.append({'text': txt, 'start': W[g[0]]['start'], 'end': W[g[-1]]['end'], 'w0': g[0], 'w1': g[-1]})
    js = {'source': source, 'total': round(total, 3), 'match': match, 'words': W, 'chunks': chunks}
    os.makedirs(B(proj), exist_ok=True); json.dump(js, open(B(proj, 'chunks.json'), 'w'), indent=0)
    print_chunks(js)
def print_chunks(js):
    print(f"timing source: {js['source']}   voice-over: {js['total']:.2f}s   words: {len(js['words'])}   chunks: {len(js['chunks'])}" + (f"   script match: {js['match'] * 100:.0f}%" if js.get('match') is not None else ''))
    print('  chunk   start   gap   text')
    prev = None
    for i, c in enumerate(js['chunks']):
        gap = c['start'] - prev if prev is not None else 0; prev = c['end']
        print(f"  c{i:<5} {c['start']:6.2f}  {'·' * min(6, int(gap / .15)) if gap > .25 else '':<5} {c['text']}")
def cmd_chunks(proj):
    p = B(proj, 'chunks.json')
    if not os.path.exists(p): sys.exit('no build/chunks.json yet — run align first')
    print_chunks(json.load(open(p)))

def find_vo(proj, opt):
    a = opt.get('audio')
    if a: return a if os.path.isabs(a) else os.path.join(proj, a)
    d = os.path.join(proj, 'audio')
    if os.path.isdir(d):
        c = [f for f in sorted(os.listdir(d)) if f.lower().endswith(AUDIO_EXT) and not f.lower().startswith('music')]
        c.sort(key=lambda f: (not f.lower().startswith('vo'), f))
        if c: return os.path.join(d, c[0])
    sys.exit('no voice-over found: save it as <project>/audio/vo.mp3 (or pass --audio path)')
def cmd_align(proj, opt):
    np = need_numpy(); words = script_words(read_script(proj))
    if not words: sys.exit('script.txt has no words')
    vo = find_vo(proj, opt); os.makedirs(B(proj), exist_ok=True)
    # trim leading/trailing silence so the video starts on the first word
    wav16 = B(proj, 'vo16.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', vo, '-ac', '1', '-ar', '16000', wav16], check=True)
    x16 = ffmpeg_decode(wav16, 16000); total = len(x16) / 16000
    src, source = (None, None)
    if opt.get('srt'): src = srt_words(opt['srt']); source = 'srt'
    elif not opt.get('no-whisper'):
        print('transcribing the voice-over (word timestamps)…', flush=True)
        src, source = transcribe(wav16, opt.get('model', 'base.en'), ' '.join(w['text'] for w in words))
        if src is None and source is None: print('  (for word-exact timing: python3 -m pip install faster-whisper, with internet access for the one-time model download)')
    if src:
        T, match = align_to_script(words, src)
        if match < .7:
            print(f'\nWARNING: only {match * 100:.0f}% of the script words were heard in the voice-over. Heard text:')
            print('  ' + ' '.join(x['w'] for x in src)[:1500])
            print('If the narrator changed the wording, edit script.txt to match what was said, then run align again.\n')
    else:
        T = align_by_energy(words, x16); source = 'energy'; match = None
    W = [{**w, 'start': s, 'end': e} for w, (s, e) in zip(words, T)]
    save_timing(proj, W, total, source, match)
def srt_words(path):
    txt = open(path, encoding='utf-8').read(); out = []
    for b in re.split(r'\n\s*\n', txt.strip()):
        m = re.search(r'(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)', b)
        if not m: continue
        g = list(map(int, m.groups())); a = g[0] * 3600 + g[1] * 60 + g[2] + g[3] / 1000; e = g[4] * 3600 + g[5] * 60 + g[6] + g[7] / 1000
        lines = [l for l in b.split('\n') if '-->' not in l and not re.match(r'^\d+$', l.strip())]; toks = ' '.join(lines).split(); ws = [syl(t) for t in toks]; tot = sum(ws) or 1; t = a
        for tk, wg in zip(toks, ws): d = (e - a) * wg / tot; out.append({'w': tk, 'start': t, 'end': t + d}); t += d
    return out
def cmd_estimate(proj, opt):
    words = script_words(read_script(proj)); wps = float(opt.get('wps', 3.1)); t = .15; W = []
    for w in words:
        d = syl(w['text']) / (wps * 1.35); W.append({**w, 'start': t, 'end': t + d}); t += d + (.32 if re.search(r'[.!?…]$', w['text']) else .12 if re.search(r'[,;:]$', w['text']) else .03)
    save_timing(proj, W, t + .3, 'estimate')

# ------------------------------------------------------------------ mixer
def sfx_files(name, proj):
    for d in (os.path.join(proj, 'sfx'), os.path.join(SKILL, 'assets', 'sfx')):
        if not os.path.isdir(d): continue
        fs = sorted(f for f in os.listdir(d) if re.match(rf'^{re.escape(name)}(_\d+)?\.(wav|mp3|ogg|m4a|flac|aiff?)$', f, re.I))
        if fs: return [os.path.join(d, f) for f in fs]
    return []
def cmd_mix(proj, opt):
    np = need_numpy(); import audio_synth as AS
    evp = B(proj, 'events.json')
    if not os.path.exists(evp): sys.exit('build/events.json missing — run: node scripts/render.mjs check <project>')
    ev = json.load(open(evp)); dur = ev['duration']; n = int(math.ceil(dur * SR)) + SR; mix = np.zeros(n, dtype=np.float32)
    db = lambda x: 10 ** (float(x) / 20)
    vo = ffmpeg_decode(find_vo(proj, opt)); vo = vo[:n]; mix[:len(vo)] += vo * db(opt.get('vo-db', 0))
    # VO envelope for ducking
    hop = 441; v = np.abs(np.pad(vo, (0, max(0, n - len(vo)))))[:n]; e = np.array([v[i:i + hop].mean() for i in range(0, n, hop)]); on = (e > .015).astype(float); sm = np.zeros_like(on); a = 0
    for i, val in enumerate(on): a = a + (val - a) * (.45 if val > a else .05); sm[i] = a
    duck = np.repeat(sm, hop)[:n]
    # sound effects
    cache = {}; rnd = random.Random(7); missing = set(); placed = 0
    if not opt.get('no-sfx'):
        for e_ in ev['sfx']:
            fs = cache.get(e_['sfx'])
            if fs is None: fs = [ffmpeg_decode(p) for p in sfx_files(e_['sfx'], proj)]; cache[e_['sfx']] = fs
            if not fs: missing.add(e_['sfx']); continue
            x = fs[rnd.randrange(len(fs))]
            if e_['sfx'] in ('clap', 'pop_small', 'blip', 'tick', 'step', 'pop'): r = rnd.uniform(.94, 1.06); x = np.interp(np.arange(0, len(x), r), np.arange(len(x)), x).astype(np.float32)
            i = int(e_['t'] * SR); g = float(e_.get('gain', 1)) * db(opt.get('sfx-db', 0)) * .5
            seg = x[:max(0, n - i)] * g; mix[i:i + len(seg)] += seg; placed += 1
    print(f'SFX: {placed} placed' + (f'; no file for: {", ".join(sorted(missing))}' if missing else ''))
    # music: generated per cue, crossfaded (or audio/music.mp3 if the user supplied one)
    user_music = next((os.path.join(proj, 'audio', f) for f in sorted(os.listdir(os.path.join(proj, 'audio'))) if f.lower().startswith('music') and f.lower().endswith(AUDIO_EXT)), None) if os.path.isdir(os.path.join(proj, 'audio')) else None
    if not opt.get('no-music'):
        mus = np.zeros(n, dtype=np.float32)
        if user_music:
            m = ffmpeg_decode(user_music); mus = np.tile(m, int(math.ceil(n / max(1, len(m)))))[:n]; print('music: ' + os.path.basename(user_music))
        else:
            cues = ev.get('music') or [{'t': 0, 'mood': 'mystery'}]; xf = int(1.2 * SR)
            for k, c in enumerate(cues):
                t0 = c['t']; t1 = cues[k + 1]['t'] if k + 1 < len(cues) else dur + 1
                m = AS.music(c['mood'], t1 - t0 + 2.5, seed=k) * float(c.get('gain', 1)); i0 = int(t0 * SR); i1 = min(n, i0 + len(m)); seg = m[:i1 - i0].copy()
                if k > 0: seg[:xf] *= np.linspace(0, 1, xf)
                if k + 1 < len(cues): j = int((t1 - t0) * SR); seg[j:] *= np.linspace(1, 0, len(seg) - j) if len(seg) > j else 1; seg[j + xf:] = 0
                mus[i0:i1] += seg
            print('music: ' + ' → '.join(f"{c['mood']}@{c['t']:.1f}s" for c in cues))
        mus *= db(opt.get('music-db', -21)) * (1 - .5 * duck); f = int(SR * 1.5); mus[int(dur * SR) - f:int(dur * SR)] *= np.linspace(1, 0, f); mus[int(dur * SR):] = 0
        mix += mus
    # ambience beds per shot
    if not opt.get('no-amb'):
        amb = np.zeros(n, dtype=np.float32); beds = {}; xf = int(.12 * SR)
        for s in ev.get('ambience', []):
            k = s.get('amb')
            if not k: continue
            if k not in beds: beds[k] = AS.ambience(k, 30.0, seed=len(beds))
            bed = beds[k]; i0 = int(s['t0'] * SR); i1 = min(n, int(s['t1'] * SR) + xf); L = i1 - i0
            if L <= 0: continue
            off = int((s['t0'] * 1.7 % 25) * SR); seg = np.tile(bed, int(math.ceil((L + off) / len(bed))) + 1)[off:off + L].copy()
            seg[:min(xf, L)] *= np.linspace(0, 1, min(xf, L)); seg[-min(xf, L):] *= np.linspace(1, 0, min(xf, L)); amb[i0:i1] += seg
        mix += amb * db(opt.get('amb-db', -30)) * (1 - .3 * duck)
        print('ambience: ' + ', '.join(sorted(beds)))
    peak = np.max(np.abs(mix)) + 1e-9
    if peak > .98: mix = np.tanh(mix * 1.1) / np.tanh(1.1)
    raw = B(proj, 'mix_raw.wav'); write_wav(raw, mix[:int(dur * SR)])
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-af', 'loudnorm=I=-14:TP=-1.0:LRA=11', '-ar', str(SR), B(proj, 'mix.wav')], check=True)
    print(f'mix: build/mix.wav ({dur:.2f}s, -14 LUFS)')

def cmd_encode(proj, opt):
    rj = json.load(open(B(proj, 'render.json'))); frames = B(proj, 'frames'); count = len([f for f in os.listdir(frames) if f.endswith('.jpg')])
    if count < rj['frames']: sys.exit(f'only {count}/{rj["frames"]} frames rendered — run render.mjs frames again first')
    st = json.load(open(os.path.join(proj, 'story.json'))); title = re.sub(r'[^\w\- ]+', '', st.get('title', 'short')).strip() or 'short'
    out = opt.get('out') or os.path.join(proj, 'out', f'{title}.mp4'); os.makedirs(os.path.dirname(out), exist_ok=True)
    cmd = ['ffmpeg', '-v', 'error', '-y', '-framerate', str(rj['fps']), '-i', os.path.join(frames, '%05d.jpg')]
    mix = B(proj, 'mix.wav'); audio = os.path.exists(mix) and not opt.get('no-audio')
    if audio: cmd += ['-i', mix]
    cmd += ['-c:v', 'libx264', '-preset', opt.get('preset', 'veryfast'), '-crf', str(opt.get('crf', 18)), '-pix_fmt', 'yuv420p', '-movflags', '+faststart']
    if audio: cmd += ['-c:a', 'aac', '-b:a', '192k', '-shortest']
    cmd += [out]; subprocess.run(cmd, check=True)
    print(f'video: {out}  ({rj["width"]}x{rj["height"]} @ {rj["fps"]}fps, {rj["duration"]:.2f}s, audio: {"yes" if audio else "no"})')

def cmd_init(proj):
    for d in ['audio', 'sfx', 'build', 'out']: os.makedirs(os.path.join(proj, d), exist_ok=True)
    print('project ready: ' + proj)

def main():
    if len(sys.argv) < 2: print(__doc__); return
    cmd = sys.argv[1]; pos, opt = args_of(sys.argv[2:])
    if cmd == 'sfx-pack':
        import sfx_synth; sfx_synth.build(opt.get('out') or os.path.join(SKILL, 'assets', 'sfx')); return
    if not pos: print(__doc__); return
    proj = os.path.abspath(os.path.expanduser(pos[0]))
    {'init': lambda: cmd_init(proj), 'script': lambda: cmd_script(proj), 'align': lambda: cmd_align(proj, opt), 'chunks': lambda: cmd_chunks(proj), 'estimate': lambda: cmd_estimate(proj, opt),
     'mix': lambda: cmd_mix(proj, opt), 'encode': lambda: cmd_encode(proj, opt)}.get(cmd, lambda: print(__doc__))()

if __name__ == '__main__': main()
