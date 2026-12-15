#!/usr/bin/env python3
"""Procedural background music and location ambience (numpy only, fully original, royalty-free).

  music(mood, seconds, seed)   -> mono float32 @ 44.1 kHz
      moods: mystery, tension, happy, sad, epic, spooky, chase, wonder, funny, calm
  ambience(kind, seconds, seed) -> mono float32 @ 44.1 kHz
      kinds: birds, crickets, waves, city, city_night, forest, room, night_room, classroom, office, lab, wind,
             plaza, schoolyard, farm, rain
"""
import numpy as np

SR = 44100

def _t(n): return np.arange(n) / SR
def fft_filter(x, lo=0.0, hi=None, soft=.15):
    """Zero-phase band filter via FFT with soft edges (fast for long buffers)."""
    n = len(x); X = np.fft.rfft(x); f = np.fft.rfftfreq(n, 1 / SR); g = np.ones_like(f)
    if lo > 0: g *= 1 / (1 + (lo / np.maximum(f, 1e-3)) ** (2 / soft * .1 + 2))
    if hi: g *= 1 / (1 + (f / hi) ** 4)
    return np.fft.irfft(X * g, n)
def norm(x, peak=.8): m = np.max(np.abs(x)) + 1e-9; return x / m * peak
def mtof(m): return 440.0 * 2 ** ((m - 69) / 12)
def adsr(n, a=.01, d=.1, s=.7, r=.2):
    e = np.ones(n) * s; na, nd, nr = int(a * SR), int(d * SR), int(r * SR)
    na = min(na, n); e[:na] = np.linspace(0, 1, na) if na else e[:na]
    nd = min(nd, n - na); e[na:na + nd] = np.linspace(1, s, nd) if nd > 0 else e[na:na + nd]
    nr = min(nr, n); e[n - nr:] *= np.linspace(1, 0, nr) if nr else 1
    return e
def saw(f, n, detune=0.0):
    ph = (np.cumsum(np.full(n, f * (1 + detune))) / SR) % 1; return 2 * ph - 1
def tri(f, n): ph = (np.cumsum(np.full(n, f)) / SR) % 1; return 2 * np.abs(2 * ph - 1) - 1
def sine(f, n): return np.sin(2 * np.pi * f * _t(n))
def reverb(x, mix=.3, decay=1.6):
    n = int(SR * decay); ir = np.random.default_rng(1).standard_normal(n) * np.exp(-np.linspace(0, 7, n)); ir = fft_filter(ir, 200, 6000); ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
    L = len(x) + n; F = 1 << (L - 1).bit_length(); y = np.fft.irfft(np.fft.rfft(x, F) * np.fft.rfft(ir, F), F)[:len(x)]
    return x * (1 - mix) + y * mix * 2.2

# ------------------------------------------------------------------ instruments
def pluck(f, dur, bright=.6, seed=0):
    """Karplus-Strong-ish pluck rendered with a few decaying partials (fast, no loops)."""
    n = int(dur * SR); tt = _t(n); y = np.zeros(n)
    for k in range(1, 7): y += (bright ** (k - 1)) / k * np.sin(2 * np.pi * f * k * tt + k) * np.exp(-tt * (3 + 2.5 * k))
    y[:int(.004 * SR)] *= np.linspace(0, 1, int(.004 * SR)); return y
def piano(f, dur):
    n = int(dur * SR); tt = _t(n); y = sum(a * np.sin(2 * np.pi * f * k * tt) * np.exp(-tt * (1.2 + .9 * k)) for k, a in [(1, 1), (2, .45), (3, .22), (4, .12), (5, .06)])
    y[:int(.003 * SR)] *= np.linspace(0, 1, int(.003 * SR)); return y
def pad(freqs, dur, warm=1200):
    n = int(dur * SR); y = np.zeros(n)
    for f in freqs:
        for d in (-.004, 0, .004): y += saw(f, n, d)
    y = fft_filter(y, 60, warm); return y * adsr(n, a=min(.6, dur * .3), d=.2, s=.85, r=min(.8, dur * .3)) / (3 * len(freqs))
def bass(f, dur, kind='sine'):
    n = int(dur * SR); y = sine(f, n) + .3 * tri(f, n) if kind == 'sine' else fft_filter(saw(f, n), 0, 500)
    return y * adsr(n, .005, .08, .8, .06)
def kick(): n = int(.35 * SR); tt = _t(n); return np.sin(2 * np.pi * np.cumsum(55 + 90 * np.exp(-tt * 30)) / SR) * np.exp(-tt * 9)
def snare(): n = int(.25 * SR); tt = _t(n); r = np.random.default_rng(2).standard_normal(n); return (fft_filter(r, 1200, 8000) * .8 + .4 * np.sin(2 * np.pi * 190 * tt)) * np.exp(-tt * 18)
def hat(open_=False): n = int((.2 if open_ else .05) * SR); tt = _t(n); r = np.random.default_rng(3).standard_normal(n); return fft_filter(r, 7000) * np.exp(-tt * (12 if open_ else 70))

def place(buf, x, t, gain=1.0):
    i = int(t * SR)
    if i >= len(buf) or i < 0: return
    m = min(len(x), len(buf) - i); buf[i:i + m] += x[:m] * gain

# ------------------------------------------------------------------ music
# each mood: tempo, key root (midi), scale chords (as semitone offsets of triads from root), layers
MOODS = {
    'mystery': dict(bpm=92, root=50, prog=[[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]], arp='pluck', drums='soft', bass=True, pad=True, bright=.45),
    'tension': dict(bpm=110, root=45, prog=[[0, 3, 7], [0, 3, 7], [1, 5, 8], [-1, 3, 6]], arp='pulse', drums='tension', bass=True, pad=True, bright=.5),
    'happy': dict(bpm=118, root=60, prog=[[0, 4, 7], [5, 9, 12], [-3, 0, 4], [7, 11, 14]], arp='pluck', drums='pop', bass=True, pad=False, bright=.7),
    'funny': dict(bpm=124, root=62, prog=[[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], arp='bounce', drums='pop', bass=True, pad=False, bright=.75),
    'sad': dict(bpm=72, root=57, prog=[[0, 3, 7], [-4, 0, 3], [-7, -3, 0], [-5, -1, 2]], arp='piano', drums=None, bass=True, pad=True, bright=.4),
    'epic': dict(bpm=100, root=50, prog=[[0, 3, 7], [-4, 0, 3], [-7, -3, 0], [-2, 2, 5]], arp='pulse', drums='epic', bass=True, pad=True, bright=.6),
    'spooky': dict(bpm=80, root=48, prog=[[0, 3, 6], [1, 4, 7], [0, 3, 6], [-1, 2, 5]], arp='music_box', drums=None, bass=True, pad=True, bright=.5),
    'chase': dict(bpm=140, root=45, prog=[[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-2, 2, 5]], arp='pulse', drums='chase', bass=True, pad=False, bright=.6),
    'wonder': dict(bpm=96, root=62, prog=[[0, 4, 7, 11], [5, 9, 12, 16], [-3, 0, 4, 7], [7, 11, 14, 17]], arp='music_box', drums='soft', bass=True, pad=True, bright=.6),
    'calm': dict(bpm=84, root=60, prog=[[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], arp='piano', drums=None, bass=True, pad=True, bright=.5),
}
def music(mood='mystery', seconds=60.0, seed=0):
    M = MOODS.get(mood, MOODS['mystery']); rng = np.random.default_rng(seed + hash(mood) % 1000)
    beat = 60 / M['bpm']; bar = beat * 4; n = int((seconds + 2) * SR); buf = np.zeros(n); bars = int(np.ceil(seconds / bar)) + 1
    for b in range(bars):
        t0 = b * bar; ch = M['prog'][b % len(M['prog'])]; root = M['root']
        if M['pad']: place(buf, pad([mtof(root + 12 + c) for c in ch], bar + .4, 1400 if mood != 'spooky' else 900), t0, .55)
        if M['bass']:
            if M['drums'] in ('chase', 'tension', 'epic'):
                for k in range(8): place(buf, bass(mtof(root - 12 + ch[0]), beat / 2 * .9, 'saw'), t0 + k * beat / 2, .5)
            else:
                for k in (0, 2.5) if mood in ('happy', 'funny') else (0, 2): place(buf, bass(mtof(root - 12 + ch[0]), beat * 1.4), t0 + k * beat, .55)
        a = M['arp']; notes = [root + 12 + c for c in ch] + [root + 24 + ch[0]]
        if a == 'pluck':
            for k in range(8): place(buf, pluck(mtof(notes[[0, 1, 2, 3, 2, 1, 2, 1][k] % len(notes)]), beat * 1.2, M['bright']), t0 + k * beat / 2, .32 * (1 if k % 2 == 0 else .75))
        elif a == 'pulse':
            for k in range(16): place(buf, pluck(mtof(notes[k % 2 * (1 + (k // 4) % 2)]), beat * .4, .7) * (1 if k % 4 == 0 else .6), t0 + k * beat / 4, .22)
        elif a == 'bounce':
            for k in range(8): place(buf, pluck(mtof(notes[[0, 2, 1, 3][k % 4]] + (12 if k % 4 == 3 else 0)), beat * .5, .8), t0 + k * beat / 2, .3)
        elif a == 'piano':
            for k, i in enumerate([0, 1, 2, 1]): place(buf, piano(mtof(notes[i]), beat * 2), t0 + k * beat, .3)
            if b % 2 == 0: place(buf, piano(mtof(root + 24 + ch[-1]), bar), t0 + beat * .5, .18)
        elif a == 'music_box':
            for k in range(8):
                if rng.random() < .8: place(buf, pluck(mtof(notes[int(rng.integers(0, len(notes)))] + 12), beat * 1.5, .3), t0 + k * beat / 2, .22)
        d = M['drums']
        if d == 'soft':
            for k in range(4): place(buf, hat(), t0 + k * beat + beat / 2, .1)
            place(buf, kick(), t0, .35); place(buf, kick(), t0 + 2 * beat, .25)
        elif d == 'pop':
            for k in range(4): place(buf, kick(), t0 + k * beat, .45 if k % 2 == 0 else .2); place(buf, hat(), t0 + k * beat + beat / 2, .16)
            place(buf, snare(), t0 + beat, .3); place(buf, snare(), t0 + 3 * beat, .3)
        elif d == 'tension':
            for k in range(8): place(buf, hat(), t0 + k * beat / 2, .1)
            place(buf, kick(), t0, .5); place(buf, kick(), t0 + 2.5 * beat, .35)
        elif d == 'epic':
            for k in (0, 1.5, 2, 3.5): place(buf, kick(), t0 + k * beat, .55)
            place(buf, snare(), t0 + beat, .35); place(buf, snare(), t0 + 3 * beat, .45)
        elif d == 'chase':
            for k in range(8): place(buf, kick() if k % 2 == 0 else hat(True), t0 + k * beat / 2, .5 if k % 2 == 0 else .12)
            place(buf, snare(), t0 + beat, .4); place(buf, snare(), t0 + 3 * beat, .4)
    buf = reverb(buf, .22 if mood not in ('spooky', 'sad', 'wonder') else .35)
    return norm(buf[:int(seconds * SR)], .7).astype(np.float32)

# ------------------------------------------------------------------ ambience
def _noise(n, seed): return np.random.default_rng(seed).standard_normal(n)
def _chirp(rng, kind=0):
    d = rng.uniform(.06, .16); n = int(d * SR); tt = _t(n); f0 = rng.uniform(2500, 5200)
    f = f0 * (1 + (.35 if kind else -.3) * np.linspace(0, 1, n)) + 250 * np.sin(2 * np.pi * rng.uniform(25, 60) * tt)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * np.linspace(0, 1, n)) ** 2
def _birds(n, rng, density=1.0):
    y = np.zeros(n); t = 0.0
    while t < n / SR:
        t += rng.exponential(1.1 / density); k = int(rng.integers(1, 5)); g = rng.uniform(.15, .6); kind = int(rng.integers(0, 2))
        for i in range(k): place(y, _chirp(rng, kind) * g, t + i * rng.uniform(.08, .16))
    return y
def _murmur(n, seed, voices=20):
    rng = np.random.default_rng(seed); y = np.zeros(n)
    for v in range(voices):
        f0 = rng.uniform(300, 900); src = fft_filter(_noise(n, seed + v), f0 * .7, f0 * 1.4)
        env = np.repeat(np.clip(np.random.default_rng(seed * 3 + v).random(n // 4410 + 2) * 1.6 - .5, 0, 1), 4410)[:n]; env = fft_filter(env, 0, 6)
        y += src * env
    return y / voices
def ambience(kind='birds', seconds=30.0, seed=0):
    n = int(seconds * SR); rng = np.random.default_rng(seed + 11); wind = fft_filter(_noise(n, seed), 80, 700) * (.6 + .4 * np.sin(2 * np.pi * .07 * _t(n)))
    if kind == 'birds': y = .35 * wind + _birds(n, rng, 1.0)
    elif kind == 'forest': y = .5 * wind + _birds(n, rng, 1.6) + .25 * fft_filter(_noise(n, seed + 5), 2000, 7000) * (.5 + .5 * np.sin(2 * np.pi * .13 * _t(n)))
    elif kind == 'farm': y = .4 * wind + _birds(n, rng, .7)
    elif kind == 'crickets':
        y = .2 * wind; tt = _t(n)
        for c in range(3): f = 4200 + 700 * c; gate = (np.sin(2 * np.pi * (14 + 3 * c) * tt) > .3) * (np.sin(2 * np.pi * (.45 + .1 * c) * tt + c) > -.2); y += .25 * np.sin(2 * np.pi * f * tt) * fft_filter(gate.astype(float), 0, 200)
    elif kind == 'waves':
        tt = _t(n); swell = .55 + .45 * np.sin(2 * np.pi * tt / 7.5) ** 2; y = fft_filter(_noise(n, seed), 120, 2500) * swell + .3 * fft_filter(_noise(n, seed + 1), 2500, 9000) * swell ** 3 + .4 * _birds(n, rng, .25)
    elif kind in ('city', 'city_night'):
        y = .8 * fft_filter(_noise(n, seed), 40, 400); t = 0.0
        while t < seconds:
            t += rng.uniform(3, 8); d = rng.uniform(2.5, 4); m = int(d * SR); e = np.sin(np.pi * np.linspace(0, 1, m)) ** 2; place(y, fft_filter(_noise(m, int(t * 10)), 150, 1800) * e * .9, t)
        if kind == 'city': y += .25 * _murmur(n, seed, 10)
    elif kind in ('room', 'night_room'): y = .25 * fft_filter(_noise(n, seed), 60, 300) + (.0 if kind == 'room' else .1 * fft_filter(_noise(n, seed + 3), 3000, 6000))
    elif kind == 'classroom': y = .2 * fft_filter(_noise(n, seed), 60, 300) + .45 * _murmur(n, seed, 8)
    elif kind == 'office': y = .3 * fft_filter(_noise(n, seed), 60, 400) + .2 * _murmur(n, seed, 6)
    elif kind == 'lab':
        tt = _t(n); y = .35 * (np.sin(2 * np.pi * 60 * tt) + .5 * np.sin(2 * np.pi * 120 * tt) + .25 * np.sin(2 * np.pi * 180 * tt)) * (1 + .1 * np.sin(2 * np.pi * .3 * tt)) + .2 * fft_filter(_noise(n, seed), 100, 900); t = 0.0
        while t < seconds: t += rng.uniform(1.5, 4); place(y, sine(rng.choice([880, 1320, 1760]), int(.08 * SR)) * .25, t)
    elif kind == 'wind': tt = _t(n); y = fft_filter(_noise(n, seed), 150, 1200) * (.5 + .5 * np.sin(2 * np.pi * .09 * tt) ** 2) + .3 * fft_filter(_noise(n, seed + 1), 800, 3000) * (.5 + .5 * np.sin(2 * np.pi * .05 * tt + 1))
    elif kind == 'plaza': y = .3 * wind + .7 * _murmur(n, seed, 16) + .5 * _birds(n, rng, .5) + .25 * fft_filter(_noise(n, seed + 9), 1500, 6000)
    elif kind == 'schoolyard': y = .3 * wind + .8 * _murmur(n, seed, 18) + .5 * _birds(n, rng, .6)
    elif kind == 'rain': y = fft_filter(_noise(n, seed), 400, 9000) + .4 * fft_filter(_noise(n, seed + 1), 60, 300)
    else: y = .3 * wind
    # seamless-ish loop edges
    f = int(.3 * SR); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f)
    return norm(y, .7).astype(np.float32)

if __name__ == '__main__':
    import sys, wave
    what, name, secs = sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 20
    x = music(name, secs) if what == 'music' else ambience(name, secs)
    with wave.open(f'{what}_{name}.wav', 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
    print('wrote', f'{what}_{name}.wav')
