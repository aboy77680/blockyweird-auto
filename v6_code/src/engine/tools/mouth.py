#!/usr/bin/env python3
"""ENGINE tool (Roblox lip sync): voice loudness per video frame (0..1) -> src/videos/<id>/mouth.ts
usage: python3 mouth.py <voice.wav|mp3> <out mouth.ts> [fps=30]
The Roblox characters open their mouth with this number, but ONLY during their own words
(see talkAt() in src/videos/02_roblox_midnight/set.tsx). Needs ffmpeg + numpy."""
import sys, subprocess
import numpy as np
src, out = sys.argv[1], sys.argv[2]
fps = int(sys.argv[3]) if len(sys.argv) > 3 else 30
sr = 16000
raw = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', src, '-ac', '1', '-ar', str(sr), '-f', 's16le', '-'], capture_output=True, check=True).stdout
x = np.frombuffer(raw, np.int16).astype(np.float32) / 32768.0
hop = sr // fps
n = len(x) // hop
rms = np.array([np.sqrt(np.mean(x[i * hop:(i + 1) * hop] ** 2) + 1e-12) for i in range(n)])
db = 20 * np.log10(rms + 1e-9)
lo, hi = np.percentile(db, 20), np.percentile(db, 98)
v = np.clip((db - lo - 6) / max(1e-6, hi - lo - 6), 0, 1)
v = np.convolve(v, [0.25, 0.5, 0.25], mode='same')          # a little smoothing, no lag
with open(out, 'w') as f:
    f.write(f'// voice loudness per frame ({fps} fps, 0..1) from {src.split("/")[-1]} -> mouth opening for lip sync (made by engine/tools/mouth.py)\n')
    f.write('export const MOUTH: number[] = [' + ','.join(f'{a:.2f}' for a in v) + '];\n')
print(f'{out}: {n} frames ({n / fps:.1f} s)')
