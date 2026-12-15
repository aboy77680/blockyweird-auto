#!/bin/bash
# ENGINE tool: the "Roblox voice trick" — any narrator (your own voice, a free AI voice) -> the fast, childish Roblox-short voice.
# Measured against the big channels: pitch x1.36, speed x1.25 (their voices sit around 200 Hz).
# usage: bash voice_roblox.sh <in.wav|mp3> <out.wav> [pitch=1.36] [speed=1.25]
# Needs ffmpeg. asetrate raises pitch AND speed by <pitch>; atempo then sets the final speed to <speed>.
set -e
IN="$1"; OUT="$2"; P="${3:-1.36}"; S="${4:-1.25}"
[ -n "$IN" ] && [ -n "$OUT" ] || { echo "usage: bash voice_roblox.sh in.wav out.wav [pitch] [speed]"; exit 1; }
T=$(python3 -c "print(round($S/$P, 4))")
ffmpeg -v error -y -i "$IN" -af "aresample=44100,asetrate=44100*$P,aresample=44100,atempo=$T,loudnorm=I=-16:TP=-1.5:LRA=11" -ar 44100 "$OUT"
echo "Saved $OUT  (pitch x$P, speed x$S)"
